import { NextResponse, after } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import {
  ORDER_ACCESS_COOKIE,
  cookieOptions,
  signOrderAccessToken,
} from "@/lib/auth/session";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { sendOrderConfirmationEmail } from "@/lib/services/email";
import {
  markRazorpayPaymentAuthorized,
  markRazorpayPaymentCaptured,
  markRazorpayPaymentFailed,
  type CapturedPaymentPrefetch,
} from "@/lib/services/orders";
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON request body.", 400);
  }

  const attemptId =
    request.headers.get("x-checkout-attempt-id")?.trim().slice(0, 80) || null;
  const reqStartMs = performance.now();

  try {
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return apiError("Missing Razorpay payment verification parameters.", 400);
    }

    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
    if (!isValidObjectId(orderId)) {
      return apiError("Invalid order reference.", 400);
    }

    const lookupStartMs = performance.now();
    const payment = await prisma.payment.findFirst({
      where: { orderId, providerOrderId: razorpay_order_id },
      include: { order: { include: { items: true, payments: true } } },
    });
    const lookupMs = Math.round(performance.now() - lookupStartMs);

    if (!payment || !payment.order) {
      return apiError("Matching payment record not found.", 404);
    }

    if (payment.currency.toUpperCase() !== "INR") {
      return apiError("Unsupported payment currency.", 400);
    }

    const orderAccessToken = await signOrderAccessToken({
      orderId: payment.order.id,
      orderNumber: payment.order.orderNumber,
    });

    if (payment.status === "CAPTURED") {
      const capturedRes = await markRazorpayPaymentCaptured({
        orderId,
        providerOrderId: razorpay_order_id,
        providerPaymentId: payment.providerPaymentId || razorpay_payment_id,
        providerSignature: payment.providerSignature || razorpay_signature,
        source: "razorpay-verify",
        prefetchedPayment: payment as unknown as CapturedPaymentPrefetch,
        deferEmail: true,
      });
      const res = NextResponse.json({
        ok: true,
        order: capturedRes.order ?? payment.order,
        alreadyVerified: true,
        cartClearedVariantIds: payment.order.items.map((it) => it.variantId),
        orderAccessToken,
      });
      res.cookies.set(ORDER_ACCESS_COOKIE, orderAccessToken, cookieOptions(60 * 60 * 24));
      return res;
    }

    const verifyStartMs = performance.now();
    const expectedPaise = Math.round(payment.amount * 100);
    let signatureValid = await razorpayProvider.verifySignatureAsync({
      providerOrderId: razorpay_order_id,
      providerPaymentId: razorpay_payment_id,
      providerSignature: razorpay_signature,
    });

    let apiFallbackUsed = false;
    let gatewaySnapshot = null;
    if (!signatureValid) {
      apiFallbackUsed = true;
      gatewaySnapshot = await razorpayProvider.fetchPaymentFromApi(razorpay_payment_id);
      if (
        gatewaySnapshot &&
        gatewaySnapshot.id === razorpay_payment_id &&
        gatewaySnapshot.orderId === razorpay_order_id &&
        gatewaySnapshot.currency === "INR" &&
        gatewaySnapshot.amountInPaise >= expectedPaise &&
        gatewaySnapshot.status === "captured" &&
        gatewaySnapshot.captured
      ) {
        signatureValid = true;
      }
    }
    const verifyMs = Math.round(performance.now() - verifyStartMs);

    if (!signatureValid) {
      // If payment is authorized at Razorpay (awaiting capture), keep pending instead of rejecting as failed
      if (
        gatewaySnapshot &&
        gatewaySnapshot.id === razorpay_payment_id &&
        gatewaySnapshot.orderId === razorpay_order_id &&
        gatewaySnapshot.currency === "INR" &&
        gatewaySnapshot.amountInPaise >= expectedPaise &&
        gatewaySnapshot.status === "authorized"
      ) {
        const authOrder = await markRazorpayPaymentAuthorized({
          orderId,
          providerOrderId: razorpay_order_id,
          providerPaymentId: razorpay_payment_id,
          source: "razorpay-verify",
          rawPayload: { gatewayPayment: gatewaySnapshot },
        });
        const res = NextResponse.json(
          {
            ok: true,
            pendingCapture: true,
            order: authOrder ?? payment.order,
            orderAccessToken,
          },
          { status: 202 },
        );
        res.cookies.set(ORDER_ACCESS_COOKIE, orderAccessToken, cookieOptions(60 * 60 * 24));
        return res;
      }

      await markRazorpayPaymentFailed({
        orderId,
        providerOrderId: razorpay_order_id,
        providerPaymentId: razorpay_payment_id,
        reason: "Razorpay signature verification failed.",
        source: "razorpay-verify",
        restoreInventory: false,
      });

      return apiError("Payment signature verification failed.", 400);
    }

    const captureStartMs = performance.now();
    const result = await markRazorpayPaymentCaptured({
      orderId,
      providerOrderId: razorpay_order_id,
      providerPaymentId: razorpay_payment_id,
      providerSignature: razorpay_signature,
      source: "razorpay-verify",
      prefetchedPayment: payment as unknown as CapturedPaymentPrefetch,
      deferEmail: true,
      ...(gatewaySnapshot ? { rawPayload: { gatewayPayment: gatewaySnapshot } } : {}),
    });
    const captureTxMs = Math.round(performance.now() - captureStartMs);

    const verifiedOrder = result.order ?? payment.order;
    if (result.shouldSendEmail && verifiedOrder) {
      const emailPayload = {
        orderNumber: verifiedOrder.orderNumber,
        guestName: verifiedOrder.guestName,
        guestEmail: verifiedOrder.guestEmail,
        totalAmount: verifiedOrder.totalAmount,
        paymentMethod: verifiedOrder.paymentMethod,
        items: verifiedOrder.items,
      };
      try {
        after(() => sendOrderConfirmationEmail(emailPayload));
      } catch {
        void sendOrderConfirmationEmail(emailPayload);
      }
    }

    const totalMs = Math.round(performance.now() - reqStartMs);
    console.info("[payments/razorpay/verify] perf", {
      attemptId,
      orderNumber: verifiedOrder.orderNumber,
      lookupMs,
      verifyMs,
      apiFallbackUsed,
      captureTxMs,
      totalMs,
    });

    const res = NextResponse.json({
      ok: true,
      order: verifiedOrder,
      cartClearedVariantIds: verifiedOrder.items.map((it) => it.variantId),
      orderAccessToken,
      perf: {
        lookupMs,
        verifyMs,
        captureTxMs,
        totalMs,
      },
    });
    res.cookies.set(ORDER_ACCESS_COOKIE, orderAccessToken, cookieOptions(60 * 60 * 24));
    return res;
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Payment verification failed", 500);
  }
}
