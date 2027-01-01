import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import {
  ORDER_ACCESS_COOKIE,
  cookieOptions,
  getCustomerSession,
  readCookieValue,
  signOrderAccessToken,
  verifyOrderAccessToken,
} from "@/lib/auth/session";
import {
  isOrderAccessAuthorized,
  markRazorpayPaymentFailed,
  reconcileRazorpayOrderStatus,
} from "@/lib/services/orders";
import { apiError } from "@/lib/utils/api-response";

const actionSchema = z.object({
  orderNumber: z.string().trim().min(4).max(60),
  token: z.string().optional(),
  action: z.enum(["RECONCILE", "MARK_FAILED", "LOG_GATEWAY_CLIENT_FAILURE"]),
  providerPaymentId: z.string().optional(),
  reason: z.string().trim().max(300).optional(),
  attemptId: z.string().trim().max(80).optional(),
  diagnosticCode: z.string().trim().max(80).optional(),
  stage: z.string().trim().max(60).optional(),
});

function serializeOrderReceipt(order: {
  id: string;
  orderNumber: string;
  createdAt: Date;
  subtotal: number;
  shippingCharge: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode: string | null;
  paymentMethod: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  reservedUntil: Date | null;
  shippingAddress: unknown;
  items: {
    id: string;
    productId: string;
    variantId: string;
    productName: string;
    productSlug: string;
    productImage: string | null;
    size: string;
    color: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }[];
  payments: {
    provider: string;
    providerOrderId: string | null;
    providerPaymentId: string | null;
    status: string;
    mode: string;
    failureReason: string | null;
  }[];
}) {
  const rzpPayment = order.payments.find((p) => p.provider === "razorpay");
  const canRetryPayment =
    order.paymentMethod === "RAZORPAY" &&
    !["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(order.paymentStatus) &&
    order.fulfillmentStatus !== "CANCELLED" &&
    (!order.reservedUntil || order.reservedUntil > new Date());

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    subtotal: order.subtotal,
    shippingCharge: order.shippingCharge,
    discountAmount: order.discountAmount,
    taxAmount: order.taxAmount,
    totalAmount: order.totalAmount,
    couponCode: order.couponCode,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    shippingAddress: order.shippingAddress,
    items: order.items,
    paymentRef: rzpPayment?.providerPaymentId ?? null,
    providerOrderId: rzpPayment?.providerOrderId ?? null,
    paymentMode: rzpPayment?.mode ?? null,
    failureReason: rzpPayment?.failureReason ?? null,
    canRetryPayment,
  };
}

export async function GET(request: Request) {
  if (!isDatabaseConfigured()) {
    return apiError("Database is not configured.", 503);
  }

  const { searchParams } = new URL(request.url);
  const orderNumber = searchParams.get("orderNumber")?.trim().toUpperCase();
  const rawToken = searchParams.get("token")?.trim();
  const reconcile = searchParams.get("reconcile") !== "0";

  if (!orderNumber) {
    return apiError("Order number is required.", 400);
  }

  const cookieToken = await readCookieValue(ORDER_ACCESS_COOKIE, request);
  const [session, accessToken] = await Promise.all([
    getCustomerSession(request),
    rawToken
      ? verifyOrderAccessToken(rawToken)
      : cookieToken
        ? verifyOrderAccessToken(cookieToken)
        : Promise.resolve(null),
  ]);

  let order = await prisma.order.findUnique({
    where: { orderNumber },
    include: { items: true, payments: true },
  });

  if (!order) {
    return apiError("Order not found.", 404);
  }

  if (!isOrderAccessAuthorized({ order, session, accessToken })) {
    return apiError("Order verification requires your signed-in session or checkout access token.", 403);
  }

  if (
    reconcile &&
    order.paymentMethod === "RAZORPAY" &&
    ["PENDING", "INITIATED", "AUTHORIZED", "FAILED"].includes(order.paymentStatus)
  ) {
    const reconciled = await reconcileRazorpayOrderStatus(order.id);
    if (reconciled) order = reconciled;
  }

  if (!order) {
    return apiError("Order not found.", 404);
  }

  const refreshedToken = await signOrderAccessToken({
    orderId: order.id,
    orderNumber: order.orderNumber,
  });

  const res = NextResponse.json({
    ok: true,
    order: serializeOrderReceipt(order),
  });
  res.cookies.set(ORDER_ACCESS_COOKIE, refreshedToken, cookieOptions(60 * 60 * 24));
  return res;
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return apiError("Database is not configured.", 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON request body.", 400);
  }

  try {
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid status request.", 400);
    }

    const cookieToken = await readCookieValue(ORDER_ACCESS_COOKIE, request);
    const [session, accessToken] = await Promise.all([
      getCustomerSession(request),
      parsed.data.token
        ? verifyOrderAccessToken(parsed.data.token)
        : cookieToken
          ? verifyOrderAccessToken(cookieToken)
          : Promise.resolve(null),
    ]);

    const orderNumber = parsed.data.orderNumber.toUpperCase();
    let order = await prisma.order.findUnique({
      where: { orderNumber },
      include: { items: true, payments: true },
    });
    if (!order) return apiError("Order not found.", 404);

    if (!isOrderAccessAuthorized({ order, session, accessToken })) {
      return apiError("Unauthorized order status update.", 403);
    }

    if (parsed.data.action === "MARK_FAILED") {
      const rzpPayment = order.payments.find(
        (p) => p.provider === "razorpay" && Boolean(p.providerOrderId),
      );
      if (rzpPayment?.providerOrderId) {
        await markRazorpayPaymentFailed({
          orderId: order.id,
          providerOrderId: rzpPayment.providerOrderId,
          providerPaymentId: parsed.data.providerPaymentId ?? null,
          reason: parsed.data.reason || "Payment failed or declined in Razorpay Checkout.",
          source: "razorpay-checkout",
          restoreInventory: false,
        });
      }
      const reloaded = await prisma.order.findUnique({
        where: { id: order.id },
        include: { items: true, payments: true },
      });
      if (reloaded) order = reloaded;
    } else if (parsed.data.action === "LOG_GATEWAY_CLIENT_FAILURE") {
      console.error("[checkout/orders/status] Client gateway initialization diagnostic", {
        attemptId: parsed.data.attemptId ?? null,
        orderNumber: order.orderNumber,
        diagnosticCode: parsed.data.diagnosticCode ?? "CLIENT_GATEWAY_ERROR",
        stage: parsed.data.stage ?? "client_checkout_init",
        reason: parsed.data.reason ?? "Client checkout initialization error",
      });
    } else if (parsed.data.action === "RECONCILE") {
      const reconciled = await reconcileRazorpayOrderStatus(order.id);
      if (reconciled) order = reconciled;
    }

    if (!order) return apiError("Order not found.", 404);

    return NextResponse.json({
      ok: true,
      order: serializeOrderReceipt(order),
    });
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Failed to inspect order status", 500);
  }
}
