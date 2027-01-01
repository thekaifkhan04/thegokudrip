import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { apiError, handleAdminError } from "@/lib/utils/api-response";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDayLabel(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  return `${String(d.getUTCDate()).padStart(2, "0")} ${SHORT_MONTHS[d.getUTCMonth()]}`;
}

function getUtcWeekStart(date: Date): string {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = copy.getUTCDay();
  const diff = (day + 6) % 7; // Monday start
  copy.setUTCDate(copy.getUTCDate() - diff);
  return copy.toISOString().slice(0, 10);
}

export async function GET(request?: Request) {
  try {
    await requireAdminSession(undefined, request);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const [
      ordersMeta,
      recentOrders,
      customerCount,
      productCount,
      outOfStockCount,
      lowStockCount,
      healthyStockCount,
      lowStockVariants,
      pendingReturns,
      unreadMessages,
    ] = await Promise.all([
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          totalAmount: true,
          paymentMethod: true,
          paymentStatus: true,
          fulfillmentStatus: true,
          createdAt: true,
        },
      }),
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        select: {
          id: true,
          orderNumber: true,
          guestName: true,
          guestEmail: true,
          totalAmount: true,
          paymentMethod: true,
          paymentStatus: true,
          fulfillmentStatus: true,
          createdAt: true,
          items: {
            select: {
              id: true,
              productName: true,
              size: true,
              quantity: true,
            },
          },
        },
      }),
      prisma.user.count(),
      prisma.product.count({ where: { isActive: true } }),
      prisma.productVariant.count({ where: { isActive: true, stock: 0 } }),
      prisma.productVariant.count({ where: { isActive: true, stock: { gt: 0, lte: 5 } } }),
      prisma.productVariant.count({ where: { isActive: true, stock: { gt: 5 } } }),
      prisma.productVariant.findMany({
        where: { isActive: true, stock: { lte: 5 } },
        include: { product: { select: { id: true, name: true, slug: true } } },
        orderBy: [{ stock: "asc" }, { updatedAt: "desc" }],
        take: 12,
      }),
      prisma.returnRequest.count({ where: { status: "PENDING" } }),
      prisma.contactMessage.count({ where: { status: "NEW" } }),
    ]);

    const paidOrders = ordersMeta.filter(
      (o) =>
        o.fulfillmentStatus !== "CANCELLED" &&
        (o.paymentStatus === "CAPTURED" || o.paymentMethod === "COD"),
    );

    const totalRevenue = paidOrders.reduce((acc, o) => acc + o.totalAmount, 0);
    const averageOrderValue = paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 0;

    const statusCounts: Record<string, number> = {
      PENDING: 0,
      CONFIRMED: 0,
      PROCESSING: 0,
      SHIPPED: 0,
      OUT_FOR_DELIVERY: 0,
      DELIVERED: 0,
      CANCELLED: 0,
      RETURNED: 0,
    };
    for (const o of ordersMeta) {
      if (o.fulfillmentStatus in statusCounts) {
        statusCounts[o.fulfillmentStatus] += 1;
      } else if (o.fulfillmentStatus === "RETURN_REQUESTED") {
        statusCounts.RETURNED += 1;
      }
    }

    const pendingOrders =
      statusCounts.PENDING +
      statusCounts.CONFIRMED +
      statusCounts.PROCESSING +
      statusCounts.SHIPPED +
      statusCounts.OUT_FOR_DELIVERY;

    // Daily (14d), Weekly (8w), Monthly (6m) sales analytics buckets from real DB orders
    const now = new Date();
    const dailyMap = new Map<string, { key: string; label: string; revenue: number; orders: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { key, label: formatDayLabel(key), revenue: 0, orders: 0 });
    }

    const weeklyMap = new Map<string, { key: string; label: string; revenue: number; orders: number }>();
    const currentWeekStart = new Date(`${getUtcWeekStart(now)}T00:00:00.000Z`);
    for (let i = 7; i >= 0; i--) {
      const d = new Date(currentWeekStart);
      d.setUTCDate(d.getUTCDate() - i * 7);
      const key = d.toISOString().slice(0, 10);
      weeklyMap.set(key, { key, label: `Wk ${formatDayLabel(key)}`, revenue: 0, orders: 0 });
    }

    const monthlyMap = new Map<string, { key: string; label: string; revenue: number; orders: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      const label = `${SHORT_MONTHS[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(-2)}`;
      monthlyMap.set(key, { key, label, revenue: 0, orders: 0 });
    }

    for (const o of paidOrders) {
      const dayKey = o.createdAt.toISOString().slice(0, 10);
      const dBucket = dailyMap.get(dayKey);
      if (dBucket) {
        dBucket.revenue += o.totalAmount;
        dBucket.orders += 1;
      }

      const weekKey = getUtcWeekStart(o.createdAt);
      const wBucket = weeklyMap.get(weekKey);
      if (wBucket) {
        wBucket.revenue += o.totalAmount;
        wBucket.orders += 1;
      }

      const monthKey = o.createdAt.toISOString().slice(0, 7);
      const mBucket = monthlyMap.get(monthKey);
      if (mBucket) {
        mBucket.revenue += o.totalAmount;
        mBucket.orders += 1;
      }
    }

    return NextResponse.json(
      {
        ok: true,
        metrics: {
          totalRevenue,
          totalOrders: ordersMeta.length,
          paidOrdersCount: paidOrders.length,
          averageOrderValue,
          totalProducts: productCount,
          totalCustomers: customerCount,
          pendingOrders,
          deliveredOrders: statusCounts.DELIVERED,
          cancelledOrders: statusCounts.CANCELLED,
          pendingReturns,
          unreadMessages,
        },
        inventorySummary: {
          outOfStockCount,
          lowStockCount,
          healthyStockCount,
          totalVariants: outOfStockCount + lowStockCount + healthyStockCount,
        },
        statusDistribution: [
          { status: "CONFIRMED", label: "Confirmed", count: statusCounts.CONFIRMED },
          { status: "PROCESSING", label: "Processing", count: statusCounts.PROCESSING },
          { status: "SHIPPED", label: "Shipped", count: statusCounts.SHIPPED + statusCounts.OUT_FOR_DELIVERY },
          { status: "DELIVERED", label: "Delivered", count: statusCounts.DELIVERED },
          { status: "PENDING", label: "Pending", count: statusCounts.PENDING },
          { status: "CANCELLED", label: "Cancelled", count: statusCounts.CANCELLED },
        ],
        lowStockVariants,
        recentOrders,
        salesAnalytics: {
          daily: Array.from(dailyMap.values()),
          weekly: Array.from(weeklyMap.values()),
          monthly: Array.from(monthlyMap.values()),
        },
        salesSeries: Array.from(dailyMap.values()).slice(-7).map((d) => ({
          date: d.key,
          revenue: d.revenue,
          orders: d.orders,
        })),
        runtimeRazorpay: razorpayProvider.getHealthDiagnosticsSync(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return handleAdminError(err);
  }
}
