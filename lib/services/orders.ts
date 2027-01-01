import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma/client";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { clearPurchasedCartItems } from "@/lib/services/cart";
import { sendOrderConfirmationEmail } from "@/lib/services/email";
import { restoreOrderInventory } from "@/lib/services/inventory";
import type { OrderAccessTokenPayload } from "@/lib/auth/session";
import type { CustomerTokenPayload } from "@/lib/auth/session";

export interface OrderCartContextMeta {
  guestSessionId?: string | null;
  purchasedVariantIds?: string[];
  publicKeyId?: string | null;
}

export function extractOrderCartMeta(rawPayload: unknown): OrderCartContextMeta {
  if (!rawPayload || typeof rawPayload !== "object") return {};
  const obj = rawPayload as Record<string, unknown>;
  return {
    guestSessionId: typeof obj.guestSessionId === "string" ? obj.guestSessionId : null,
    purchasedVariantIds: Array.isArray(obj.purchasedVariantIds)
      ? obj.purchasedVariantIds.filter((v): v is string => typeof v === "string")
      : [],
    publicKeyId: typeof obj.publicKeyId === "string" ? obj.publicKeyId : null,
  };
}

export function mergePaymentRawPayload(
  existing: unknown,
  incoming: Record<string, unknown>,
): Prisma.InputJsonValue {
  const base =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? (existing as Record<string, unknown>)
      : {};
  return { ...base, ...incoming } as Prisma.InputJsonValue;
}

export interface VerifiedOrderReceipt {
  id: string;
  orderNumber: string;
  createdAt: string;
  subtotal: number;
  shippingCharge: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode: string | null;
  paymentMethod: "RAZORPAY" | "COD";
  paymentStatus: string;
  fulfillmentStatus: string;
  trackingNumber: string | null;
  courierName: string | null;
  shippingAddress: {
    fullName: string;
    email: string;
    phone: string;
    houseNumber: string;
    street: string;
    landmark?: string | null;
    city: string;
    state: string;
    pinCode: string;
  };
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
  statusHistory: {
    status: string;
    note?: string | null;
    createdAt: string;
  }[];
  paymentRef: string | null;
  providerOrderId: string | null;
  paymentMode: string | null;
  failureReason: string | null;
  canRetryPayment: boolean;
}

export function serializeOrderReceipt(order: {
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
  trackingNumber?: string | null;
  courierName?: string | null;
  statusHistory?: { status: string; note?: string | null; createdAt: Date | string }[];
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
}): VerifiedOrderReceipt {
  const rzpPayment = order.payments.find((p) => p.provider === "razorpay");
  const canRetryPayment =
    order.paymentMethod === "RAZORPAY" &&
    !["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(order.paymentStatus) &&
    order.fulfillmentStatus !== "CANCELLED" &&
    (!order.reservedUntil || order.reservedUntil > new Date());

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    createdAt:
      order.createdAt instanceof Date
        ? order.createdAt.toISOString()
        : String(order.createdAt),
    subtotal: order.subtotal,
    shippingCharge: order.shippingCharge,
    discountAmount: order.discountAmount,
    taxAmount: order.taxAmount,
    totalAmount: order.totalAmount,
    couponCode: order.couponCode,
    paymentMethod: order.paymentMethod === "COD" ? "COD" : "RAZORPAY",
    paymentStatus: order.paymentStatus,
    fulfillmentStatus: order.fulfillmentStatus,
    trackingNumber: order.trackingNumber ?? null,
    courierName: order.courierName ?? null,
    shippingAddress: order.shippingAddress as VerifiedOrderReceipt["shippingAddress"],
    items: order.items,
    statusHistory: Array.isArray(order.statusHistory)
      ? order.statusHistory.map((ev) => ({
          status: String(ev.status || ""),
          note: ev.note ?? null,
          createdAt:
            ev.createdAt instanceof Date
              ? ev.createdAt.toISOString()
              : String(ev.createdAt || order.createdAt),
        }))
      : [],
    paymentRef: rzpPayment?.providerPaymentId ?? null,
    providerOrderId: rzpPayment?.providerOrderId ?? null,
    paymentMode: rzpPayment?.mode ?? null,
    failureReason: rzpPayment?.failureReason ?? null,
    canRetryPayment,
  };
}

export function isOrderAccessAuthorized(params: {
  order: { id: string; orderNumber: string; userId: string | null };
  session: CustomerTokenPayload | null;
  accessToken: OrderAccessTokenPayload | null;
}): boolean {
  if (params.session && params.order.userId && params.session.sub === params.order.userId) {
    return true;
  }
  if (
    params.accessToken &&
    params.accessToken.orderId === params.order.id &&
    params.accessToken.orderNumber === params.order.orderNumber
  ) {
    return true;
  }
  return false;
}

export type CapturedPaymentPrefetch = Prisma.PaymentGetPayload<{
  include: {
    order: {
      include: {
        items: true;
        payments: true;
      };
    };
  };
}>;

/**
 * Atomically transitions a Razorpay payment and order to CAPTURED/CONFIRMED.
 * Safe against simultaneous verify + webhook + reconciliation calls, and handles
 * late capture on previously expired/cancelled reservations without overselling.
 */
export async function markRazorpayPaymentCaptured(params: {
  orderId: string;
  providerOrderId: string;
  providerPaymentId: string;
  providerSignature?: string | null;
  source: "razorpay-verify" | "razorpay-webhook" | "razorpay-reconcile";
  rawPayload?: Record<string, unknown>;
  prefetchedPayment?: CapturedPaymentPrefetch | null;
  deferEmail?: boolean;
}) {
  const payment =
    params.prefetchedPayment ??
    (await prisma.payment.findFirst({
      where: { orderId: params.orderId, providerOrderId: params.providerOrderId },
      include: { order: { include: { items: true, payments: true } } },
    }));

  if (!payment || !payment.order) {
    return { found: false as const, transitioned: false as const, order: null, shouldSendEmail: false };
  }

  if (payment.status === "CAPTURED") {
    const meta = extractOrderCartMeta(payment.rawPayload);
    await clearPurchasedCartItems({
      userId: payment.order.userId,
      guestSessionId: meta.guestSessionId,
      variantIds:
        meta.purchasedVariantIds?.length
          ? meta.purchasedVariantIds
          : payment.order.items.map((it) => it.variantId),
    });
    return {
      found: true as const,
      transitioned: false as const,
      order: payment.order,
      shouldSendEmail: false,
    };
  }

  const mergedPayload = mergePaymentRawPayload(payment.rawPayload, {
    ...(params.rawPayload || {}),
    capturedSource: params.source,
    capturedAt: new Date().toISOString(),
  });

  const initialFulfillmentStatus = payment.order.fulfillmentStatus;

  const claimResult = await prisma.$transaction(
    async (tx) => {
      // Claim guard: only one concurrent caller can transition from non-CAPTURED -> CAPTURED
      const claimed = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: { not: "CAPTURED" },
        },
        data: {
          status: "CAPTURED",
          providerPaymentId: params.providerPaymentId,
          ...(params.providerSignature ? { providerSignature: params.providerSignature } : {}),
          failureReason: null,
          rawPayload: mergedPayload,
        },
      });

      if (claimed.count !== 1) {
        const currentOrder = await tx.order.findUnique({
          where: { id: params.orderId },
          include: { items: true, payments: true },
        });
        return { transitioned: false as const, order: currentOrder };
      }

      const now = new Date();
      let nextFulfillmentStatus: "CONFIRMED" | "PENDING" = "CONFIRMED";
      let statusNote = `Payment verified via ${params.source} (${params.providerPaymentId}).`;

      // Only query items for re-reservation when reservation previously expired/cancelled
      if (initialFulfillmentStatus === "CANCELLED") {
        const freshOrder = await tx.order.findUnique({
          where: { id: params.orderId },
          include: { items: true },
        });
        if (!freshOrder) {
          return { transitioned: false as const, order: null };
        }
        let stockReReserved = true;
        const decrementedItems: { variantId: string; quantity: number }[] = [];

        for (const item of freshOrder.items) {
          const updated = await tx.productVariant.updateMany({
            where: { id: item.variantId, isActive: true, stock: { gte: item.quantity } },
            data: { stock: { decrement: item.quantity } },
          });
          if (updated.count !== 1) {
            stockReReserved = false;
            break;
          }
          decrementedItems.push({ variantId: item.variantId, quantity: item.quantity });
        }

        if (stockReReserved) {
          for (const dec of decrementedItems) {
            const v = await tx.productVariant.findUnique({
              where: { id: dec.variantId },
              select: { stock: true },
            });
            const newStock = v?.stock ?? 0;
            await tx.inventoryLog.create({
              data: {
                variantId: dec.variantId,
                delta: -dec.quantity,
                previousStock: newStock + dec.quantity,
                newStock,
                reason: "LATE_CAPTURE_RE_RESERVE",
                referenceId: freshOrder.orderNumber,
              },
            });
          }
          statusNote = `Late payment captured (${params.providerPaymentId}); stock re-reserved.`;
        } else {
          for (const dec of decrementedItems) {
            await tx.productVariant.update({
              where: { id: dec.variantId },
              data: { stock: { increment: dec.quantity } },
            });
          }
          nextFulfillmentStatus = "PENDING";
          statusNote = `Payment captured (${params.providerPaymentId}) after expiry, but one or more items are now out of stock — requires admin review/refund.`;
        }
      }

      const updatedOrder = await tx.order.update({
        where: { id: params.orderId },
        data: {
          paymentStatus: "CAPTURED",
          fulfillmentStatus: nextFulfillmentStatus,
          reservedUntil: null,
          statusHistory: {
            push: {
              status: nextFulfillmentStatus === "CONFIRMED" ? "CONFIRMED" : "CAPTURED_REVIEW_REQUIRED",
              note: statusNote,
              updatedBy: params.source,
              createdAt: now,
            },
          },
        },
        include: { items: true, payments: true },
      });

      return { transitioned: true as const, order: updatedOrder };
    },
    { maxWait: 10000, timeout: 20000 },
  );

  const order = claimResult.order;
  if (order) {
    const meta = extractOrderCartMeta(payment.rawPayload);
    await clearPurchasedCartItems({
      userId: order.userId,
      guestSessionId: meta.guestSessionId,
      variantIds:
        meta.purchasedVariantIds?.length
          ? meta.purchasedVariantIds
          : order.items.map((it) => it.variantId),
    });

    if (claimResult.transitioned && !params.deferEmail) {
      await sendOrderConfirmationEmail({
        orderNumber: order.orderNumber,
        guestName: order.guestName,
        guestEmail: order.guestEmail,
        totalAmount: order.totalAmount,
        paymentMethod: order.paymentMethod,
        items: order.items,
      });
    }
  }

  return {
    found: true as const,
    transitioned: claimResult.transitioned,
    order,
    shouldSendEmail: Boolean(order && claimResult.transitioned && params.deferEmail),
  };
}

export async function markRazorpayPaymentAuthorized(params: {
  orderId: string;
  providerOrderId: string;
  providerPaymentId: string;
  source: "razorpay-verify" | "razorpay-webhook" | "razorpay-reconcile";
  rawPayload?: Record<string, unknown>;
}) {
  const payment = await prisma.payment.findFirst({
    where: { orderId: params.orderId, providerOrderId: params.providerOrderId },
  });
  if (!payment) return null;
  if (["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(payment.status)) {
    return null;
  }

  const mergedPayload = mergePaymentRawPayload(payment.rawPayload, {
    ...(params.rawPayload || {}),
    authorizedSource: params.source,
    authorizedAt: new Date().toISOString(),
  });

  await prisma.payment.updateMany({
    where: {
      id: payment.id,
      status: { notIn: ["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"] },
    },
    data: {
      status: "AUTHORIZED",
      providerPaymentId: params.providerPaymentId,
      rawPayload: mergedPayload,
    },
  });

  return prisma.order.update({
    where: { id: params.orderId },
    data: {
      paymentStatus: "AUTHORIZED",
      statusHistory: {
        push: {
          status: "PAYMENT_AUTHORIZED",
          note: `Payment authorized at Razorpay (${params.providerPaymentId}); awaiting capture.`,
          updatedBy: params.source,
          createdAt: new Date(),
        },
      },
    },
    include: { items: true, payments: true },
  });
}

export async function markRazorpayPaymentFailed(params: {
  orderId: string;
  providerOrderId: string;
  providerPaymentId?: string | null;
  reason: string;
  source: "razorpay-verify" | "razorpay-webhook" | "razorpay-reconcile" | "razorpay-checkout";
  restoreInventory?: boolean;
  rawPayload?: Record<string, unknown>;
}) {
  const payment = await prisma.payment.findFirst({
    where: { orderId: params.orderId, providerOrderId: params.providerOrderId },
    include: { order: true },
  });
  if (!payment || !payment.order) return { updated: false };

  // Never downgrade an already captured/authorized/refunded payment on out-of-order failure events
  if (
    ["CAPTURED", "AUTHORIZED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(payment.status) ||
    ["CAPTURED", "AUTHORIZED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(
      payment.order.paymentStatus,
    )
  ) {
    return { updated: false };
  }

  const mergedPayload = mergePaymentRawPayload(payment.rawPayload, {
    ...(params.rawPayload || {}),
    failedSource: params.source,
    failedAt: new Date().toISOString(),
  });

  await prisma.payment.updateMany({
    where: {
      id: payment.id,
      status: { notIn: ["CAPTURED", "AUTHORIZED", "REFUNDED", "PARTIALLY_REFUNDED"] },
    },
    data: {
      status: "FAILED",
      ...(params.providerPaymentId ? { providerPaymentId: params.providerPaymentId } : {}),
      failureReason: params.reason,
      rawPayload: mergedPayload,
    },
  });

  if (params.restoreInventory) {
    await restoreOrderInventory({
      orderId: params.orderId,
      reason: "PAYMENT_FAILED_RESTORE",
      nextPaymentStatus: "FAILED",
      statusLabel: "PAYMENT_FAILED",
      statusNote: `${params.reason} — reserved inventory released.`,
      updatedBy: params.source,
    });
  } else {
    await prisma.order.update({
      where: { id: params.orderId },
      data: {
        paymentStatus: "FAILED",
        statusHistory: {
          push: {
            status: "PAYMENT_FAILED",
            note: params.reason,
            updatedBy: params.source,
            createdAt: new Date(),
          },
        },
      },
    });
  }

  return { updated: true };
}

/**
 * Reconciles an open Razorpay order against Razorpay's authoritative Orders/Payments API
 * so browser disconnects, mobile UPI switches, or delayed webhooks never strand a paid customer.
 */
export async function reconcileRazorpayOrderStatus(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true, payments: true },
  });
  if (!order) return null;

  if (
    order.paymentMethod !== "RAZORPAY" ||
    ["CAPTURED", "REFUNDED", "PARTIALLY_REFUNDED"].includes(order.paymentStatus)
  ) {
    return order;
  }

  const rzpPaymentRecord = order.payments.find(
    (p) => p.provider === "razorpay" && Boolean(p.providerOrderId),
  );
  if (!rzpPaymentRecord?.providerOrderId) {
    return order;
  }

  const expectedPaise = Math.round(order.totalAmount * 100);
  const gatewayPayments = await razorpayProvider.fetchOrderPaymentsFromApi(
    rzpPaymentRecord.providerOrderId,
  );
  if (!gatewayPayments.length) {
    return order;
  }

  const captured = gatewayPayments.find(
    (gp) =>
      gp.orderId === rzpPaymentRecord.providerOrderId &&
      gp.currency === "INR" &&
      gp.status === "captured" &&
      gp.captured &&
      gp.amountInPaise >= expectedPaise,
  );
  if (captured) {
    const res = await markRazorpayPaymentCaptured({
      orderId: order.id,
      providerOrderId: rzpPaymentRecord.providerOrderId,
      providerPaymentId: captured.id,
      source: "razorpay-reconcile",
      rawPayload: { gatewayPayment: captured },
    });
    return res.order ?? order;
  }

  const authorized = gatewayPayments.find(
    (gp) =>
      gp.orderId === rzpPaymentRecord.providerOrderId &&
      gp.currency === "INR" &&
      gp.status === "authorized" &&
      gp.amountInPaise >= expectedPaise,
  );
  if (authorized) {
    const updated = await markRazorpayPaymentAuthorized({
      orderId: order.id,
      providerOrderId: rzpPaymentRecord.providerOrderId,
      providerPaymentId: authorized.id,
      source: "razorpay-reconcile",
      rawPayload: { gatewayPayment: authorized },
    });
    return updated ?? order;
  }

  const latestFailed = gatewayPayments.find(
    (gp) => gp.orderId === rzpPaymentRecord.providerOrderId && gp.status === "failed",
  );
  if (
    latestFailed &&
    order.paymentStatus !== "FAILED" &&
    order.fulfillmentStatus === "PENDING"
  ) {
    await markRazorpayPaymentFailed({
      orderId: order.id,
      providerOrderId: rzpPaymentRecord.providerOrderId,
      providerPaymentId: latestFailed.id,
      reason: latestFailed.errorDescription || "Payment attempt failed at Razorpay",
      source: "razorpay-reconcile",
      restoreInventory: false,
      rawPayload: { gatewayPayment: latestFailed },
    });
    return prisma.order.findUnique({
      where: { id: order.id },
      include: { items: true, payments: true },
    });
  }

  return order;
}
