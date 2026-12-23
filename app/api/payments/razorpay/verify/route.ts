import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { withMongoTransaction } from "@/lib/prisma/mongoClient";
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

    const isValid = await razorpayProvider.verifySignatureAsync({
      providerOrderId: razorpay_order_id,
      providerPaymentId: razorpay_payment_id,
      providerSignature: razorpay_signature,
    });

    if (!isValid) {
      await withMongoTransaction(async (client, session) => {
        const db = client.db();
        const now = new Date();
        await db.collection("Payment").updateOne(
          { _id: new ObjectId(payment.id) },
          {
            $set: {
              status: "FAILED",
              failureReason: "Signature verification failed",
              providerPaymentId: razorpay_payment_id,
              updatedAt: now,
            },
          },
          { session },
        );
        await db.collection("Order").updateOne(
          { _id: new ObjectId(orderId) },
          {
            $set: { paymentStatus: "FAILED", updatedAt: now },
            $push: {
              statusHistory: {
                status: "PAYMENT_FAILED",
                note: "Razorpay signature verification failed.",
                updatedBy: "system",
                createdAt: now,
              },
            } as never,
          },
          { session },
        );
      });
      return apiError("Payment signature verification failed.", 400);
    }

    await withMongoTransaction(async (client, session) => {
      const db = client.db();
      const now = new Date();
      await db.collection("Payment").updateOne(
        { _id: new ObjectId(payment.id) },
        {
          $set: {
            status: "CAPTURED",
            providerPaymentId: razorpay_payment_id,
            providerSignature: razorpay_signature,
            updatedAt: now,
          },
        },
        { session },
      );

      await db.collection("Order").updateOne(
        { _id: new ObjectId(orderId) },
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
              note: `Payment verified via Razorpay (${razorpay_payment_id}).`,
              updatedBy: "razorpay-verify",
              createdAt: now,
            },
          } as never,
        },
        { session },
      );
    });

    const updatedOrder = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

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
