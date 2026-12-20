import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { restoreOrderInventory } from "@/lib/services/inventory";
import { apiError } from "@/lib/utils/api-response";

function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token.length !== secret.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(secret));
}

async function expirePendingOrders(request: Request) {
  if (!isAuthorizedCron(request)) {
    return apiError("Unauthorized cron request.", 401);
  }
  if (!isDatabaseConfigured()) {
    return apiError("Database is not configured.", 503);
  }

  const now = new Date();
  const staleOrders = await prisma.order.findMany({
    where: {
      paymentMethod: "RAZORPAY",
      paymentStatus: { in: ["PENDING", "INITIATED"] },
      fulfillmentStatus: "PENDING",
      reservedUntil: { lt: now },
    },
    select: { id: true, orderNumber: true },
    take: 50,
  });

  const expiredOrderNumbers: string[] = [];
  for (const order of staleOrders) {
    const res = await restoreOrderInventory({
      orderId: order.id,
      reason: "RESERVATION_EXPIRED_RESTORE",
      nextPaymentStatus: "FAILED",
      statusLabel: "CANCELLED",
      statusNote: "Unpaid Razorpay reservation expired automatically; stock restored.",
      updatedBy: "cron-expire-orders",
    });
    if (res.restored) {
      expiredOrderNumbers.push(order.orderNumber);
    }
  }

  return NextResponse.json({
    ok: true,
    checked: staleOrders.length,
    expiredCount: expiredOrderNumbers.length,
    expiredOrderNumbers,
  });
}

export async function GET(request: Request) {
  return expirePendingOrders(request);
}

export async function POST(request: Request) {
  return expirePendingOrders(request);
}
