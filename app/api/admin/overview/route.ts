import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { evaluateLaunchReadiness } from "@/lib/services/launch-readiness";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { apiError, handleAdminError } from "@/lib/utils/api-response";

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const [
      orders,
      customerCount,
      productCount,
      lowStockVariants,
      settings,
      policies,
      pendingReturns,
      unreadMessages,
    ] = await Promise.all([
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        include: { items: true },
      }),
      prisma.user.count(),
      prisma.product.count({ where: { isActive: true } }),
      prisma.productVariant.findMany({
        where: { isActive: true, stock: { lte: 5 } },
        include: { product: { select: { id: true, name: true, slug: true } } },
        orderBy: { stock: "asc" },
        take: 20,
      }),
      prisma.siteSettings.findUnique({ where: { key: "default" } }),
      prisma.policyPage.findMany(),
      prisma.returnRequest.count({ where: { status: "PENDING" } }),
      prisma.contactMessage.count({ where: { status: "NEW" } }),
    ]);

    const paidOrders = orders.filter(
      (o) =>
        o.fulfillmentStatus !== "CANCELLED" &&
        (o.paymentStatus === "CAPTURED" || o.paymentMethod === "COD"),
    );

    const totalRevenue = paidOrders.reduce((acc, o) => acc + o.totalAmount, 0);
    const pendingOrders = orders.filter((o) =>
      ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY"].includes(
        o.fulfillmentStatus,
      ),
    ).length;
    const deliveredOrders = orders.filter((o) => o.fulfillmentStatus === "DELIVERED").length;
    const cancelledOrders = orders.filter((o) => o.fulfillmentStatus === "CANCELLED").length;

    // 7-day sales breakdown from real DB orders
    const salesByDay = new Map<string, { date: string; revenue: number; orders: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      salesByDay.set(key, { date: key, revenue: 0, orders: 0 });
    }
    for (const o of paidOrders) {
      const key = o.createdAt.toISOString().slice(0, 10);
      const bucket = salesByDay.get(key);
      if (bucket) {
        bucket.revenue += o.totalAmount;
        bucket.orders += 1;
      }
    }

    const [readiness, apiProbe] = await Promise.all([
      Promise.resolve(evaluateLaunchReadiness(settings, policies)),
      razorpayProvider.verifyCredentialsWithApi(),
    ]);

    if (apiProbe.checked && !apiProbe.verified) {
      const rzpItem = readiness.items.find((i) => i.key === "razorpayCredentials");
      if (rzpItem) {
        rzpItem.completed = false;
        rzpItem.currentValue = apiProbe.issue || "Credential verification failed";
      }
      readiness.completedCount = readiness.items.filter((i) => i.completed).length;
    }

    return NextResponse.json({
      ok: true,
      metrics: {
        totalRevenue,
        totalOrders: orders.length,
        totalProducts: productCount,
        totalCustomers: customerCount,
        pendingOrders,
        deliveredOrders,
        cancelledOrders,
        pendingReturns,
        unreadMessages,
      },
      lowStockVariants,
      recentOrders: orders.slice(0, 10),
      salesSeries: Array.from(salesByDay.values()),
      readiness,
      runtimeRazorpay: razorpayProvider.getHealthDiagnosticsSync(),
    });
  } catch (err) {
    return handleAdminError(err);
  }
}
