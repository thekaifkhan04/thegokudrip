import crypto from "crypto";
import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { razorpayProvider } from "@/lib/payments/razorpay";
import {
  markRazorpayPaymentAuthorized,
  markRazorpayPaymentCaptured,
  markRazorpayPaymentFailed,
} from "@/lib/services/orders";
import { apiError } from "@/lib/utils/api-response";

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  return "code" in err && err.code === "P2002";
}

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
    headerEventId?.trim() ||
    crypto.createHash("sha256").update(rawBody).digest("hex");

  // Idempotent duplicate webhook protection (handles both sequential and concurrent retries)
  const existingEvent = await prisma.webhookEvent.findUnique({ where: { eventId } });
  if (existingEvent) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  try {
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
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    throw err;
  }

  try {
    const payloadObj = payload.payload as
      | Record<string, { entity?: Record<string, unknown> }>
      | undefined;

    if (
      eventType === "payment.authorized" ||
      eventType === "payment.captured" ||
      eventType === "order.paid" ||
      eventType === "payment.failed"
    ) {
      const paymentEntity = payloadObj?.payment?.entity;
      const orderEntity = payloadObj?.order?.entity;
      const providerOrderId = paymentEntity?.order_id
        ? String(paymentEntity.order_id)
        : orderEntity?.id
          ? String(orderEntity.id)
          : null;
      const providerPaymentId = paymentEntity?.id ? String(paymentEntity.id) : null;

      if (providerOrderId) {
        const payment = await prisma.payment.findFirst({
          where: { providerOrderId },
          include: { order: { include: { items: true } } },
        });

        if (payment && payment.order) {
          const expectedPaise = Math.round(payment.amount * 100);
          const entityCurrency = String(
            paymentEntity?.currency || orderEntity?.currency || "INR",
          ).toUpperCase();
          const entityAmountPaise = Number(
            paymentEntity?.amount ?? orderEntity?.amount_paid ?? orderEntity?.amount ?? 0,
          );

          if (eventType === "payment.authorized" && providerPaymentId) {
            if (entityCurrency === "INR" && entityAmountPaise >= expectedPaise) {
              await markRazorpayPaymentAuthorized({
                orderId: payment.orderId,
                providerOrderId,
                providerPaymentId,
                source: "razorpay-webhook",
                rawPayload: { webhookEventType: eventType, webhookPayload: payload },
              });
            }
          } else if (eventType === "payment.captured" || eventType === "order.paid") {
            const paidOrderStatus = orderEntity?.status ? String(orderEntity.status) : null;
            const amountOk = entityAmountPaise >= expectedPaise;
            const currencyOk = entityCurrency === "INR";
            const statusOk =
              eventType === "payment.captured" || paidOrderStatus === "paid" || Boolean(providerPaymentId);

            if (amountOk && currencyOk && statusOk) {
              await markRazorpayPaymentCaptured({
                orderId: payment.orderId,
                providerOrderId,
                providerPaymentId: providerPaymentId || payment.providerPaymentId || `order_paid_${providerOrderId}`,
                source: "razorpay-webhook",
                rawPayload: { webhookEventType: eventType, webhookPayload: payload },
              });
            }
          } else if (eventType === "payment.failed") {
            const reason = paymentEntity?.error_description
              ? String(paymentEntity.error_description)
              : "Payment failed at gateway";

            await markRazorpayPaymentFailed({
              orderId: payment.orderId,
              providerOrderId,
              providerPaymentId,
              reason,
              source: "razorpay-webhook",
              restoreInventory: true,
              rawPayload: { webhookEventType: eventType, webhookPayload: payload },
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
