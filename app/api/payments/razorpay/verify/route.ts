import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { sendOrderConfirmationEmail } from "@/lib/services/email";
import { apiError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

const verifySchema = z.object({
  orderId: z.string().min(1),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

  try {
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return apiError("Missing Razorpay payment verification parameters.", 400);
    }

    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
    if (!isValidObjectId(orderId)) {
      return apiError("Invalid order reference.", 400);
    }

    const payment = await prisma.payment.findFirst({
      where: { orderId, providerOrderId: razorpay_order_id },
      include: { order: { include: { items: true } } },
    });

    if (!payment) {
      return apiError("Matching payment record not found.", 404);
    }

    if (payment.status === "CAPTURED") {
      return NextResponse.json({ ok: true, order: payment.order, alreadyVerified: true });
    }

    let isValid = await razorpayProvider.verifySignatureAsync({
      providerOrderId: razorpay_order_id,
      providerPaymentId: razorpay_payment_id,
      providerSignature: razorpay_signature,
    });

    if (!isValid) {
      isValid = await razorpayProvider.verifyCapturedPaymentFromApi({
        providerOrderId: razorpay_order_id,
        providerPaymentId: razorpay_payment_id,
        expectedAmountInPaise: Math.round(payment.amount * 100),
      });
    }

    if (!isValid) {
      await prisma.$transaction(
        async (tx) => {
          const now = new Date();
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: "FAILED",
              failureReason: "Signature verification failed",
              providerPaymentId: razorpay_payment_id,
            },
          });
          await tx.order.update({
            where: { id: orderId },
            data: {
              paymentStatus: "FAILED",
              statusHistory: {
                push: {
                  status: "PAYMENT_FAILED",
                  note: "Razorpay signature verification failed.",
                  updatedBy: "system",
                  createdAt: now,
                },
              },
            },
          });
        },
        { maxWait: 10000, timeout: 20000 },
      );
      return apiError("Payment signature verification failed.", 400);
    }

    const updatedOrder = await prisma.$transaction(
      async (tx) => {
        const now = new Date();
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: "CAPTURED",
            providerPaymentId: razorpay_payment_id,
            providerSignature: razorpay_signature,
          },
        });

        return tx.order.update({
          where: { id: orderId },
          data: {
            paymentStatus: "CAPTURED",
            fulfillmentStatus: "CONFIRMED",
            reservedUntil: null,
            statusHistory: {
              push: {
                status: "CONFIRMED",
                note: `Payment verified via Razorpay (${razorpay_payment_id}).`,
                updatedBy: "razorpay-verify",
                createdAt: now,
              },
            },
          },
          include: { items: true },
        });
      },
      { maxWait: 10000, timeout: 20000 },
    );

    if (updatedOrder) {
      await sendOrderConfirmationEmail({
        orderNumber: updatedOrder.orderNumber,
        guestName: updatedOrder.guestName,
        guestEmail: updatedOrder.guestEmail,
        totalAmount: updatedOrder.totalAmount,
        paymentMethod: updatedOrder.paymentMethod,
        items: updatedOrder.items,
      });
    }

    return NextResponse.json({ ok: true, order: updatedOrder });
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Payment verification failed", 500);
  }
}
