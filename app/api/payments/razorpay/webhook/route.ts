import crypto from "crypto";
import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { withMongoTransaction } from "@/lib/prisma/mongoClient";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { restoreOrderInventory } from "@/lib/services/inventory";
import { sendOrderConfirmationEmail } from "@/lib/services/email";
import { apiError } from "@/lib/utils/api-response";

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return apiError("Database is not configured.", 503);
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";
  const headerEventId = request.headers.get("x-razorpay-event-id");

  const signatureValid = await razorpayProvider.verifyWebhookSignatureAsync(rawBody, signature);
  if (!signatureValid) {
    return apiError("Invalid webhook signature.", 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return apiError("Invalid JSON webhook payload.", 400);
  }

  const eventType = String(payload.event || "unknown");
  const eventId =
    headerEventId ||
    crypto.createHash("sha256").update(rawBody).digest("hex");

  // Duplicate webhook protection
  const existingEvent = await prisma.webhookEvent.findUnique({ where: { eventId } });
  if (existingEvent) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  await prisma.webhookEvent.create({
    data: {
      provider: "razorpay",
      eventId,
      eventType,
      signatureValid: true,
      payload: payload as object,
      status: "RECEIVED",
    },
  });

  try {
    const payloadObj = payload.payload as
      | Record<string, { entity?: Record<string, unknown> }>
      | undefined;

    if (eventType === "payment.captured" || eventType === "payment.failed") {
      const paymentEntity = payloadObj?.payment?.entity;
      const providerOrderId = paymentEntity?.order_id
        ? String(paymentEntity.order_id)
        : null;
      const providerPaymentId = paymentEntity?.id ? String(paymentEntity.id) : null;

      if (providerOrderId) {
        const payment = await prisma.payment.findFirst({
          where: { providerOrderId },
          include: { order: { include: { items: true } } },
        });

        if (payment) {
          if (eventType === "payment.captured" && payment.status !== "CAPTURED") {
            await withMongoTransaction(async (client, session) => {
              const db = client.db();
              const now = new Date();
              await db.collection("Payment").updateOne(
                { _id: new ObjectId(payment.id) },
                {
                  $set: {
                    status: "CAPTURED",
                    providerPaymentId,
                    rawPayload: payload,
                    updatedAt: now,
                  },
                },
                { session },
              );
              await db.collection("Order").updateOne(
                { _id: new ObjectId(payment.orderId) },
                {
                  $set: {
                    paymentStatus: "CAPTURED",
                    fulfillmentStatus: "CONFIRMED",
                    reservedUntil: null,
                    updatedAt: now,
                  },
                  $push: {
                    statusHistory: {
                      status: "CONFIRMED",
                      note: `Confirmed via Razorpay webhook (${eventType}).`,
                      updatedBy: "razorpay-webhook",
                      createdAt: now,
                    },
                  } as never,
                },
                { session },
              );
            });

            if (payment.order) {
              await sendOrderConfirmationEmail({
                orderNumber: payment.order.orderNumber,
                guestName: payment.order.guestName,
                guestEmail: payment.order.guestEmail,
                totalAmount: payment.order.totalAmount,
                paymentMethod: payment.order.paymentMethod,
                items: payment.order.items,
              });
            }
          } else if (eventType === "payment.failed" && payment.status !== "CAPTURED") {
            const reason = paymentEntity?.error_description
              ? String(paymentEntity.error_description)
              : "Payment failed at gateway";

            await prisma.payment.update({
              where: { id: payment.id },
              data: {
                status: "FAILED",
                providerPaymentId,
                failureReason: reason,
                rawPayload: payload as object,
              },
            });

            await restoreOrderInventory({
              orderId: payment.orderId,
              reason: "PAYMENT_FAILED_RESTORE",
              nextPaymentStatus: "FAILED",
              statusLabel: "PAYMENT_FAILED",
              statusNote: `${reason} — reserved inventory released.`,
              updatedBy: "razorpay-webhook",
            });
          }
        }
      }
    } else if (eventType === "refund.processed" || eventType === "refund.failed") {
      const refundEntity = payloadObj?.refund?.entity;
      const providerRefundId = refundEntity?.id ? String(refundEntity.id) : null;
      const providerPaymentId = refundEntity?.payment_id
        ? String(refundEntity.payment_id)
        : null;
      const amountInRupees = refundEntity?.amount
        ? Math.round(Number(refundEntity.amount)) / 100
        : 0;

      if (providerPaymentId) {
        const payment = await prisma.payment.findFirst({
          where: { providerPaymentId },
          include: { order: true },
        });

        if (payment?.order) {
          const existingRefund = providerRefundId
            ? await prisma.refund.findFirst({ where: { providerRefundId } })
            : null;

          const nextRefundStatus = eventType === "refund.processed" ? "PROCESSED" : "FAILED";
          if (existingRefund) {
            await prisma.refund.update({
              where: { id: existingRefund.id },
              data: { status: nextRefundStatus },
            });
          } else if (amountInRupees > 0) {
            await prisma.refund.create({
              data: {
                orderId: payment.orderId,
                paymentId: payment.id,
                amount: amountInRupees,
                reason: "Gateway dashboard refund",
                providerRefundId,
                status: nextRefundStatus,
                processedBy: "razorpay-webhook",
              },
            });
          }

          if (eventType === "refund.processed") {
            const processedRefunds = await prisma.refund.findMany({
              where: { orderId: payment.orderId, status: "PROCESSED" },
            });
            const totalRefunded = processedRefunds.reduce((sum, r) => sum + r.amount, 0);
            const isFullRefund = totalRefunded >= payment.order.totalAmount;

            await prisma.payment.update({
              where: { id: payment.id },
              data: { status: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED" },
            });

            await prisma.order.update({
              where: { id: payment.orderId },
              data: {
                paymentStatus: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED",
                statusHistory: {
                  push: {
                    status: isFullRefund ? "REFUNDED" : "PARTIALLY_REFUNDED",
                    note: `Razorpay refund processed (${providerRefundId || "webhook"}).`,
                    updatedBy: "razorpay-webhook",
                    createdAt: new Date(),
                  },
                },
              },
            });
          }
        }
      }
    }

    await prisma.webhookEvent.update({
      where: { eventId },
      data: { status: "PROCESSED", processedAt: new Date() },
    });
  } catch (err) {
    await prisma.webhookEvent.update({
      where: { eventId },
      data: {
        status: "FAILED",
        errorMessage: err instanceof Error ? err.message : "Processing error",
      },
    });
    return apiError("Webhook processing error", 500);
  }

  return NextResponse.json({ ok: true });
}
