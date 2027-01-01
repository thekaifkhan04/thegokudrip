import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import {
  GUEST_CART_COOKIE,
  ORDER_ACCESS_COOKIE,
  cookieOptions,
  getCustomerSession,
  readCookieValue,
  signOrderAccessToken,
} from "@/lib/auth/session";
import { calculateOrderQuote, type OrderPricingQuote } from "@/lib/services/pricing";
import { clearPurchasedCartItems } from "@/lib/services/cart";
import { restoreOrderInventory } from "@/lib/services/inventory";
import { extractOrderCartMeta, mergePaymentRawPayload } from "@/lib/services/orders";
import { sendOrderConfirmationEmail } from "@/lib/services/email";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { checkoutOrderSchema, normalizeIndianPhone } from "@/lib/validations/schemas";
import { generateOrderNumber } from "@/lib/utils/format";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";
import { apiError, handleCheckoutError } from "@/lib/utils/api-response";

function isReplicaSetRequiredError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err && typeof err.code === "string" ? err.code : "";
  const msg = "message" in err && typeof err.message === "string" ? err.message : "";
  return code === "P2031" || /replica set/i.test(msg);
}

async function persistOrderAndDecrementStock(params: {
  tx: Prisma.TransactionClient | typeof prisma;
  quote: OrderPricingQuote;
  orderNumber: string;
  userId: string | null;
  address: {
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
  normalizedPhone: string;
  paymentMethod: "RAZORPAY" | "COD";
  razorpayMode: string;
  reservedUntil: Date | null;
  idempotencyKey: string | null;
  notes: string | null;
  guestSessionId: string | null;
}) {
  const { tx, quote, orderNumber, address, normalizedPhone, paymentMethod } = params;
  const inventoryLogs: {
    variantId: string;
    delta: number;
    previousStock: number;
    newStock: number;
    reason: string;
    referenceId: string;
  }[] = [];
  const decrementedRollback: { variantId: string; quantity: number }[] = [];

  try {
    for (const item of quote.items) {
      const decremented = await tx.productVariant.updateMany({
        where: {
          id: item.variantId,
          isActive: true,
          stock: { gte: item.quantity },
        },
        data: {
          stock: { decrement: item.quantity },
        },
      });

      if (decremented.count !== 1) {
        throw new Error(
          `Out of stock: ${item.productName} (${item.size}) does not have ${item.quantity} units available.`,
        );
      }

      decrementedRollback.push({ variantId: item.variantId, quantity: item.quantity });

      const updatedVariant = await tx.productVariant.findUnique({
        where: { id: item.variantId },
        select: { stock: true },
      });
      const newStock = updatedVariant?.stock ?? 0;
      const prevStock = newStock + item.quantity;

      inventoryLogs.push({
        variantId: item.variantId,
        delta: -item.quantity,
        previousStock: prevStock,
        newStock,
        reason: "ORDER_RESERVATION",
        referenceId: orderNumber,
      });
    }

    if (inventoryLogs.length > 0) {
      await tx.inventoryLog.createMany({ data: inventoryLogs });
    }

    if (quote.couponCode) {
      const coupon = await tx.coupon.findUnique({
        where: { code: quote.couponCode },
        select: { usageLimit: true },
      });
      if (coupon && coupon.usageLimit !== null) {
        const couponRes = await tx.coupon.updateMany({
          where: {
            code: quote.couponCode,
            isActive: true,
            usedCount: { lt: coupon.usageLimit },
          },
          data: { usedCount: { increment: 1 } },
        });
        if (couponRes.count !== 1) {
          throw new Error(`Coupon "${quote.couponCode}" has reached its usage limit.`);
        }
      } else {
        await tx.coupon.update({
          where: { code: quote.couponCode },
          data: { usedCount: { increment: 1 } },
        });
      }
    }

    const now = new Date();
    const purchasedVariantIds = quote.items.map((item) => item.variantId);
    const initialPaymentMeta = {
      guestSessionId: params.guestSessionId,
      purchasedVariantIds,
    };

    return await tx.order.create({
      data: {
        orderNumber,
        userId: params.userId,
        guestEmail: address.email,
        guestName: address.fullName,
        guestPhone: normalizedPhone,
        shippingAddress: {
          fullName: address.fullName,
          email: address.email,
          phone: normalizedPhone,
          houseNumber: address.houseNumber,
          street: address.street,
          landmark: address.landmark || null,
          city: address.city,
          state: address.state,
          pinCode: address.pinCode,
        },
        subtotal: quote.subtotal,
        shippingCharge: quote.shippingCharge,
        discountAmount: quote.discountAmount,
        taxAmount: quote.taxAmount,
        totalAmount: quote.totalAmount,
        couponCode: quote.couponCode,
        paymentMethod,
        paymentStatus: "PENDING",
        fulfillmentStatus: paymentMethod === "COD" ? "CONFIRMED" : "PENDING",
        reservedUntil: params.reservedUntil,
        idempotencyKey: params.idempotencyKey,
        notes: params.notes,
        statusHistory: [
          {
            status: paymentMethod === "COD" ? "CONFIRMED" : "PENDING",
            note:
              paymentMethod === "COD"
                ? "Order placed with Cash on Delivery."
                : "Order created; awaiting verified Razorpay payment.",
            updatedBy: address.email,
            createdAt: now,
          },
        ],
        items: {
          create: quote.items.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            productName: item.productName,
            productSlug: item.productSlug,
            productImage: item.productImage,
            sku: item.sku,
            size: item.size,
            color: item.color,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.totalPrice,
          })),
        },
        payments: {
          create: {
            provider: paymentMethod === "RAZORPAY" ? "razorpay" : "cod",
            amount: quote.totalAmount,
            currency: "INR",
            status: "PENDING",
            mode: paymentMethod === "RAZORPAY" ? params.razorpayMode : "cod",
            rawPayload: initialPaymentMeta,
          },
        },
      },
      include: { items: true, payments: true },
    });
  } catch (err) {
    // Compensating rollback when running outside a MongoDB replica-set transaction
    if (tx === prisma && decrementedRollback.length > 0) {
      for (const dec of decrementedRollback) {
        await prisma.productVariant
          .update({
            where: { id: dec.variantId },
            data: { stock: { increment: dec.quantity } },
          })
          .catch(() => {});
      }
    }
    throw err;
  }
}

export async function POST(request: Request) {
  const rl = await checkRateLimit(`checkout:${getClientIp(request)}`, 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many checkout attempts. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  if (!isDatabaseConfigured()) {
    return apiError("Database is not configured. Connect MongoDB Atlas before placing orders.", 503);
  }

  try {
    const guestSessionId = (await readCookieValue(GUEST_CART_COOKIE, request)) ?? null;
    const idempotencyKey = request.headers.get("idempotency-key")?.trim().slice(0, 120) || null;

    if (idempotencyKey) {
      const existingOrder = await prisma.order.findFirst({
        where: {
          idempotencyKey,
          fulfillmentStatus: { not: "CANCELLED" },
        },
        include: { items: true, payments: true },
        orderBy: { createdAt: "desc" },
      });

      if (existingOrder) {
        const orderAccessToken = await signOrderAccessToken({
          orderId: existingOrder.id,
          orderNumber: existingOrder.orderNumber,
        });

        if (
          existingOrder.paymentStatus === "CAPTURED" ||
          existingOrder.paymentMethod === "COD"
        ) {
          const res = NextResponse.json({
            ok: true,
            order: existingOrder,
            alreadyPaid: existingOrder.paymentStatus === "CAPTURED",
            idempotentReplay: true,
            orderAccessToken,
          });
          res.cookies.set(ORDER_ACCESS_COOKIE, orderAccessToken, cookieOptions(60 * 60 * 24));
          return res;
        }

        const existingRzpPayment = existingOrder.payments.find(
          (p) => p.provider === "razorpay" && Boolean(p.providerOrderId),
        );
        const isUnexpired =
          !existingOrder.reservedUntil || existingOrder.reservedUntil > new Date();

        if (existingRzpPayment?.providerOrderId && isUnexpired) {
          const rzpConfig = await razorpayProvider.getConfig();
          const meta = extractOrderCartMeta(existingRzpPayment.rawPayload);
          const res = NextResponse.json({
            ok: true,
            order: existingOrder,
            idempotentReplay: true,
            orderAccessToken,
            razorpay: {
              provider: "razorpay",
              providerOrderId: existingRzpPayment.providerOrderId,
              amountInPaise: Math.round(existingOrder.totalAmount * 100),
              currency: "INR",
              publicKeyId: meta.publicKeyId || rzpConfig.keyId,
              mode:
                existingRzpPayment.mode === "live" || existingRzpPayment.mode === "test"
                  ? existingRzpPayment.mode
                  : rzpConfig.mode,
            },
          });
          res.cookies.set(ORDER_ACCESS_COOKIE, orderAccessToken, cookieOptions(60 * 60 * 24));
          return res;
        }

        if (
          existingOrder.paymentMethod === "RAZORPAY" &&
          existingOrder.paymentStatus === "PENDING" &&
          Date.now() - existingOrder.createdAt.getTime() < 15_000
        ) {
          return apiError(
            "Your payment order is currently being initialized. Please wait a moment.",
            409,
          );
        }
      }
    }

    const body = await request.json();
    const parsed = checkoutOrderSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid checkout details", 400);
    }

    const { address, paymentMethod, couponCode, notes, items } = parsed.data;
    const settings = await prisma.siteSettings.findUnique({ where: { key: "default" } });
    const rzpConfig = await razorpayProvider.getConfig();

    if (paymentMethod === "COD" && !settings?.codEnabled) {
      return apiError("Cash on Delivery is currently disabled by store settings.", 400);
    }

    if (paymentMethod === "RAZORPAY" && !rzpConfig.enabled) {
      return apiError(
        "Online payment via Razorpay is not yet active. Configure merchant credentials on the server to enable online checkout.",
        503,
      );
    }

    const quote = await calculateOrderQuote({ items, couponCode });
    const session = await getCustomerSession(request);
    const orderNumber = generateOrderNumber();
    const normalizedPhone = normalizeIndianPhone(address.phone);
    const reservedUntil =
      paymentMethod === "RAZORPAY" ? new Date(Date.now() + 20 * 60_000) : null;

    let createdOrder;
    try {
      createdOrder = await prisma.$transaction(
        (tx) =>
          persistOrderAndDecrementStock({
            tx,
            quote,
            orderNumber,
            userId: session?.sub ?? null,
            address,
            normalizedPhone,
            paymentMethod,
            razorpayMode: rzpConfig.mode,
            reservedUntil,
            idempotencyKey,
            notes: notes || null,
            guestSessionId,
          }),
        { maxWait: 10000, timeout: 20000 },
      );
    } catch (txErr) {
      if (!isReplicaSetRequiredError(txErr)) {
        throw txErr;
      }
      createdOrder = await persistOrderAndDecrementStock({
        tx: prisma,
        quote,
        orderNumber,
        userId: session?.sub ?? null,
        address,
        normalizedPhone,
        paymentMethod,
        razorpayMode: rzpConfig.mode,
        reservedUntil,
        idempotencyKey,
        notes: notes || null,
        guestSessionId,
      });
    }

    const orderAccessToken = await signOrderAccessToken({
      orderId: createdOrder.id,
      orderNumber: createdOrder.orderNumber,
    });

    if (paymentMethod === "RAZORPAY") {
      try {
        const gatewayOrder = await razorpayProvider.createOrder({
          orderId: createdOrder.id,
          orderNumber: createdOrder.orderNumber,
          amountInPaise: Math.round(createdOrder.totalAmount * 100),
          currency: "INR",
          receipt: createdOrder.orderNumber,
        });

        const paymentRecord = createdOrder.payments[0];
        if (paymentRecord) {
          await prisma.payment.update({
            where: { id: paymentRecord.id },
            data: {
              providerOrderId: gatewayOrder.providerOrderId,
              status: "INITIATED",
              rawPayload: mergePaymentRawPayload(paymentRecord.rawPayload, {
                publicKeyId: gatewayOrder.publicKeyId,
                mode: gatewayOrder.mode,
              }),
            },
          });
        }

        await prisma.order.update({
          where: { id: createdOrder.id },
          data: { paymentStatus: "INITIATED" },
        });

        const res = NextResponse.json(
          {
            ok: true,
            order: createdOrder,
            razorpay: gatewayOrder,
            orderAccessToken,
          },
          { status: 201 },
        );
        res.cookies.set(ORDER_ACCESS_COOKIE, orderAccessToken, cookieOptions(60 * 60 * 24));
        return res;
      } catch (gatewayErr) {
        console.error("[checkout/orders] Razorpay gateway error:", gatewayErr);
        const failureMessage =
          gatewayErr instanceof Error ? gatewayErr.message : "Razorpay order creation failed";
        await restoreOrderInventory({
          orderId: createdOrder.id,
          reason: "GATEWAY_INIT_FAILED_RESTORE",
          nextPaymentStatus: "FAILED",
          statusLabel: "CANCELLED",
          statusNote: `Payment gateway failed during order initiation: ${failureMessage}`,
          updatedBy: "system",
        });

        const paymentRecord = createdOrder.payments[0];
        if (paymentRecord) {
          await prisma.payment.update({
            where: { id: paymentRecord.id },
            data: { status: "FAILED", failureReason: failureMessage },
          });
        }

        return apiError(
          "Payment gateway could not be initialized. Your cart stock was released — please retry.",
          502,
        );
      }
    }

    // COD order: immediately clear purchased items from server-side cart and send confirmation
    await clearPurchasedCartItems({
      userId: session?.sub ?? null,
      guestSessionId,
      variantIds: createdOrder.items.map((it) => it.variantId),
    });

    await sendOrderConfirmationEmail({
      orderNumber: createdOrder.orderNumber,
      guestName: createdOrder.guestName,
      guestEmail: createdOrder.guestEmail,
      totalAmount: createdOrder.totalAmount,
      paymentMethod: createdOrder.paymentMethod,
      items: createdOrder.items,
    });

    const res = NextResponse.json(
      { ok: true, order: createdOrder, orderAccessToken },
      { status: 201 },
    );
    res.cookies.set(ORDER_ACCESS_COOKIE, orderAccessToken, cookieOptions(60 * 60 * 24));
    return res;
  } catch (err) {
    return handleCheckoutError(err, "Order placement failed.");
  }
}
