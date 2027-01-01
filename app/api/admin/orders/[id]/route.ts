import { after, NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { restoreOrderInventory } from "@/lib/services/inventory";
import { scheduleAdminAudit } from "@/lib/services/audit";
import {
  sendOrderShippedEmail,
  sendRefundNotificationEmail,
} from "@/lib/services/email";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";
import { revalidateStorefront } from "@/lib/utils/revalidate";

function runDeferred(task: () => Promise<unknown>) {
  try {
    after(async () => {
      try {
        await task();
      } catch (err) {
        console.error("Deferred order notification failed:", err);
      }
    });
  } catch {
    void task().catch(() => undefined);
  }
}

const orderUpdateSchema = z.object({
  action: z.enum(["UPDATE_FULFILLMENT", "CANCEL_ORDER", "HANDLE_RETURN", "RECORD_REFUND"]),
  fulfillmentStatus: z
    .enum([
      "PENDING",
      "CONFIRMED",
      "PROCESSING",
      "SHIPPED",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
      "CANCELLED",
      "RETURN_REQUESTED",
      "RETURNED",
    ])
    .optional(),
  trackingNumber: z.string().trim().max(80).nullable().optional(),
  courierName: z.string().trim().max(80).nullable().optional(),
  note: z.string().trim().max(300).optional(),
  returnRequestId: z.string().optional(),
  returnDecision: z
    .enum(["APPROVED", "REJECTED", "PICKUP_SCHEDULED", "RECEIVED", "REFUNDED"])
    .optional(),
  refundAmount: z.number().positive().optional(),
  refundReason: z.string().trim().max(200).optional(),
  triggerGatewayRefund: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN", "CUSTOMER_SUPPORT"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const { id } = await context.params;
    if (!isValidObjectId(id)) return apiError("Invalid order id.", 400);

    const body = await request.json();
    const parsed = orderUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid order action", 400);
    }

    const order = await prisma.order.findUnique({
      where: { id },
      include: { items: true, payments: true, refunds: true },
    });
    if (!order) return apiError("Order not found.", 404);

    const data = parsed.data;

    if (data.action === "UPDATE_FULFILLMENT") {
      const nextStatus = data.fulfillmentStatus ?? order.fulfillmentStatus;
      const updated = await prisma.order.update({
        where: { id },
        data: {
          fulfillmentStatus: nextStatus,
          trackingNumber:
            data.trackingNumber !== undefined ? data.trackingNumber : order.trackingNumber,
          courierName: data.courierName !== undefined ? data.courierName : order.courierName,
          statusHistory: {
            push: {
              status: nextStatus,
              note: data.note || `Updated to ${nextStatus}`,
              updatedBy: admin.email,
              createdAt: new Date(),
            },
          },
        },
        include: { items: true, payments: true, returnRequests: true, refunds: true },
      });

      scheduleAdminAudit({
        admin,
        action: "ORDER_FULFILLMENT_UPDATE",
        entityType: "Order",
        entityId: id,
        summary: `Updated order ${order.orderNumber} to ${nextStatus}`,
        metadata: {
          fulfillmentStatus: nextStatus,
          trackingNumber: updated.trackingNumber,
          courierName: updated.courierName,
        },
        request,
      });

      if (nextStatus === "SHIPPED" && order.fulfillmentStatus !== "SHIPPED") {
        runDeferred(() =>
          sendOrderShippedEmail({
            orderNumber: updated.orderNumber,
            guestName: updated.guestName,
            guestEmail: updated.guestEmail,
            courierName: updated.courierName,
            trackingNumber: updated.trackingNumber,
          }),
        );
      }

      return NextResponse.json({ ok: true, order: updated });
    }

    if (data.action === "CANCEL_ORDER") {
      if (["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(order.fulfillmentStatus)) {
        return apiError("Orders already dispatched or delivered cannot be cancelled directly.", 400);
      }

      await restoreOrderInventory({
        orderId: id,
        reason: "ORDER_CANCELLED_RESTORE",
        statusLabel: "CANCELLED",
        statusNote: data.note || "Order cancelled by administrator.",
        updatedBy: admin.email,
      });

      const updated = await prisma.order.findUnique({
        where: { id },
        include: { items: true, payments: true, returnRequests: true, refunds: true },
      });

      scheduleAdminAudit({
        admin,
        action: "ORDER_CANCEL",
        entityType: "Order",
        entityId: id,
        summary: `Cancelled order ${order.orderNumber} and restored stock`,
        metadata: { note: data.note || null },
        request,
      });

      revalidateStorefront();
      return NextResponse.json({ ok: true, order: updated });
    }

    if (data.action === "HANDLE_RETURN" && data.returnRequestId && data.returnDecision) {
      if (!isValidObjectId(data.returnRequestId)) {
        return apiError("Invalid return request id.", 400);
      }

      await prisma.returnRequest.update({
        where: { id: data.returnRequestId },
        data: {
          status: data.returnDecision,
          adminNotes: data.note || null,
        },
      });

      const updated = await prisma.order.update({
        where: { id },
        data: {
          fulfillmentStatus:
            data.returnDecision === "REFUNDED" || data.returnDecision === "RECEIVED"
              ? "RETURNED"
              : order.fulfillmentStatus,
          statusHistory: {
            push: {
              status: `RETURN_${data.returnDecision}`,
              note: data.note || `Return marked ${data.returnDecision}`,
              updatedBy: admin.email,
              createdAt: new Date(),
            },
          },
        },
        include: { items: true, payments: true, returnRequests: true, refunds: true },
      });

      scheduleAdminAudit({
        admin,
        action: "ORDER_RETURN_DECISION",
        entityType: "ReturnRequest",
        entityId: data.returnRequestId,
        summary: `Marked return on ${order.orderNumber} as ${data.returnDecision}`,
        metadata: { orderId: id, decision: data.returnDecision },
        request,
      });

      return NextResponse.json({ ok: true, order: updated });
    }

    if (data.action === "RECORD_REFUND") {
      const alreadyRefunded = order.refunds
        .filter((r) => r.status !== "FAILED")
        .reduce((sum, r) => sum + r.amount, 0);
      const remainingRefundable = Math.max(
        0,
        Math.round((order.totalAmount - alreadyRefunded) * 100) / 100,
      );

      if (remainingRefundable <= 0) {
        return apiError("This order has already been fully refunded.", 400);
      }

      const amount = data.refundAmount ?? remainingRefundable;
      if (amount > remainingRefundable) {
        return apiError(
          `Refund amount exceeds remaining refundable balance (₹${remainingRefundable}).`,
          400,
        );
      }

      const capturedPayment = order.payments.find(
        (p) => p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED",
      );
      let providerRefundId: string | null = null;
      let status: "PENDING" | "INITIATED" | "PROCESSED" | "FAILED" = "INITIATED";

      if (
        data.triggerGatewayRefund &&
        capturedPayment?.providerPaymentId &&
        (await razorpayProvider.isEnabledAsync())
      ) {
        const res = await razorpayProvider.createRefund({
          providerPaymentId: capturedPayment.providerPaymentId,
          amountInPaise: Math.round(amount * 100),
          notes: { orderNumber: order.orderNumber, admin: admin.email },
        });
        providerRefundId = res.providerRefundId;
        status = res.status === "processed" ? "PROCESSED" : "INITIATED";
      }

      await prisma.refund.create({
        data: {
          orderId: order.id,
          paymentId: capturedPayment?.id ?? null,
          amount,
          reason: data.refundReason || "Approved refund",
          providerRefundId,
          status,
          processedBy: admin.email,
        },
      });

      const newTotalRefunded = alreadyRefunded + amount;
      const isPartial = newTotalRefunded < order.totalAmount;

      if (capturedPayment) {
        await prisma.payment.update({
          where: { id: capturedPayment.id },
          data: { status: isPartial ? "PARTIALLY_REFUNDED" : "REFUNDED" },
        });
      }

      const updated = await prisma.order.update({
        where: { id },
        data: {
          paymentStatus: isPartial ? "PARTIALLY_REFUNDED" : "REFUNDED",
          statusHistory: {
            push: {
              status: isPartial ? "PARTIALLY_REFUNDED" : "REFUNDED",
              note: `Refund recorded: ₹${amount} (${data.refundReason || "Refund"})`,
              updatedBy: admin.email,
              createdAt: new Date(),
            },
          },
        },
        include: { items: true, payments: true, returnRequests: true, refunds: true },
      });

      scheduleAdminAudit({
        admin,
        action: "ORDER_REFUND_RECORD",
        entityType: "Order",
        entityId: id,
        summary: `Recorded ₹${amount} refund on ${order.orderNumber}`,
        metadata: { amount, providerRefundId, status },
        request,
      });

      runDeferred(() =>
        sendRefundNotificationEmail({
          orderNumber: updated.orderNumber,
          guestName: updated.guestName,
          guestEmail: updated.guestEmail,
          refundAmount: amount,
          reason: data.refundReason || "Approved refund",
        }),
      );

      return NextResponse.json({ ok: true, order: updated });
    }

    return apiError("Unsupported order update action.", 400);
  } catch (err) {
    return handleAdminError(err);
  }
}
