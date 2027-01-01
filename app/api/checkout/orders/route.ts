import { NextResponse, after } from "next/server";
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
import { RazorpayGatewayError, razorpayProvider } from "@/lib/payments/razorpay";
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
    }

    if (quote.items.length > 0) {
      const updatedVariants = await tx.productVariant.findMany({
        where: { id: { in: quote.items.map((it) => it.variantId) } },
        select: { id: true, stock: true },
      });
      const stockMap = new Map(updatedVariants.map((v) => [v.id, v.stock]));
      for (const item of quote.items) {
        const newStock = stockMap.get(item.variantId) ?? Math.max(0, item.availableStock - item.quantity);
        inventoryLogs.push({
          variantId: item.variantId,
          delta: -item.quantity,
          previousStock: newStock + item.quantity,
          newStock,
          reason: "ORDER_RESERVATION",
          referenceId: orderNumber,
        });
      }
      await tx.inventoryLog.createMany({ data: inventoryLogs });
    }

    if (quote.couponCode) {
      if (quote.couponUsageLimit !== null && quote.couponUsageLimit !== undefined) {
        const couponRes = await tx.coupon.updateMany({
          where: {
            code: quote.couponCode,
            isActive: true,
            usedCount: { lt: quote.couponUsageLimit },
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
  if (!isDatabaseConfigured()) {
    return apiError("Database is not configured. Connect MongoDB Atlas before placing orders.", 503);
  }

  const attemptId =
    request.headers.get("x-checkout-attempt-id")?.trim().slice(0, 80) ||
    `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const reqStartMs = performance.now();

  try {
    const preTxStartMs = performance.now();
    const idempotencyKey = request.headers.get("idempotency-key")?.trim().slice(0, 120) || null;
    const rateLimitKey = `checkout:${getClientIp(request)}`;

    const [rl, guestSessionId, existingOrder, settings, session, body] = await Promise.all([
      checkRateLimit(rateLimitKey, 12, 60_000),
      readCookieValue(GUEST_CART_COOKIE, request).then((v) => v ?? null),
      idempotencyKey
        ? prisma.order.findFirst({
            where: {
              idempotencyKey,
              fulfillmentStatus: { not: "CANCELLED" },
            },
            include: { items: true, payments: true },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve(null),
      prisma.siteSettings.findUnique({
        where: { key: "default" },
        select: {
          codEnabled: true,
          shippingCharge: true,
          freeShippingThreshold: true,
          taxPercentage: true,
        },
      }),
      getCustomerSession(request),
      request.json(),
    ]);

    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many checkout attempts. Please wait a minute." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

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
          attemptId,
          order: existingOrder,
          alreadyPaid: existingOrder.paymentStatus === "CAPTURED",
          idempotentReplay: true,
          orderAccessToken,
          perf: { totalMs: Math.round(performance.now() - reqStartMs), idempotentReplay: true },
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
        const publicKeyId = meta.publicKeyId || rzpConfig.keyId;
        if (!publicKeyId) {
          console.error("[checkout/orders] Missing public Key ID on idempotent replay", {
            attemptId,
            orderNumber: existingOrder.orderNumber,
            mode: rzpConfig.mode,
          });
          return apiError(
            "Payment gateway configuration is incomplete. Please contact support or retry shortly.",
            503,
            { attemptId, diagnosticCode: "RAZORPAY_MISSING_KEY" },
          );
        }

        const totalMs = Math.round(performance.now() - reqStartMs);
        console.info("[checkout/orders] perf idempotentReplay", {
          attemptId,
          orderNumber: existingOrder.orderNumber,
          totalMs,
        });
        const res = NextResponse.json({
          ok: true,
          attemptId,
          order: existingOrder,
          idempotentReplay: true,
          orderAccessToken,
          perf: { totalMs, idempotentReplay: true },
          razorpay: {
            provider: "razorpay",
            providerOrderId: existingRzpPayment.providerOrderId,
            amountInPaise: Math.round(existingOrder.totalAmount * 100),
            currency: "INR",
            publicKeyId,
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
          { attemptId, diagnosticCode: "CHECKOUT_IN_PROGRESS" },
        );
      }
    }

    const parsed = checkoutOrderSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid checkout details", 400, {
        attemptId,
        diagnosticCode: "VALIDATION_FAILED",
      });
    }

    const { address, paymentMethod, couponCode, notes, items } = parsed.data;
    const rzpConfig = await razorpayProvider.getConfig();

    if (paymentMethod === "COD" && !settings?.codEnabled) {
      return apiError("Cash on Delivery is currently disabled by store settings.", 400, {
        attemptId,
        diagnosticCode: "COD_DISABLED",
      });
    }

    if (paymentMethod === "RAZORPAY" && !rzpConfig.enabled) {
      console.error("[checkout/orders] Razorpay requested while not active/configured", {
        attemptId,
        mode: rzpConfig.mode,
        hasKeyId: Boolean(rzpConfig.keyId),
        hasSecret: Boolean(rzpConfig.keySecret),
      });
      return apiError(
        "Online payment via Razorpay is not yet active. Configure merchant credentials on the server to enable online checkout.",
        503,
        {
          attemptId,
          diagnosticCode: !rzpConfig.keyId ? "RAZORPAY_MISSING_KEY" : "RAZORPAY_NOT_ENABLED",
        },
      );
    }

    const preTxMs = Math.round(performance.now() - preTxStartMs);
    const quoteStartMs = performance.now();
    const quote = await calculateOrderQuote({
      items,
      couponCode,
      prefetchedSettings: settings
        ? {
            shippingCharge: settings.shippingCharge,
            freeShippingThreshold: settings.freeShippingThreshold,
            taxPercentage: settings.taxPercentage,
          }
        : null,
    });
    const quoteMs = Math.round(performance.now() - quoteStartMs);

    const amountInPaise = Math.round(quote.totalAmount * 100);
    if (
      paymentMethod === "RAZORPAY" &&
      (!Number.isSafeInteger(amountInPaise) || amountInPaise < 100)
    ) {
      console.error("[checkout/orders] Invalid Razorpay payable amount", {
        attemptId,
        subtotal: quote.subtotal,
        discountAmount: quote.discountAmount,
        totalAmount: quote.totalAmount,
        amountInPaise,
      });
      return apiError(
        "Online payment via Razorpay requires a final payable total of at least ₹1.00.",
        400,
        { attemptId, diagnosticCode: "RAZORPAY_INVALID_AMOUNT" },
      );
    }

    const orderNumber = generateOrderNumber();
    const normalizedPhone = normalizeIndianPhone(address.phone);
    const reservedUntil =
      paymentMethod === "RAZORPAY" ? new Date(Date.now() + 20 * 60_000) : null;

    const persistStartMs = performance.now();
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
        console.error("[checkout/orders] Stock reservation / order persist failed", {
          attemptId,
          orderNumber,
          stage: "persist_order_tx",
          message: txErr instanceof Error ? txErr.message : String(txErr),
        });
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
    const persistTxMs = Math.round(performance.now() - persistStartMs);

    if (paymentMethod === "RAZORPAY") {
      try {
        const gatewayStartMs = performance.now();
        const [gatewayOrder, orderAccessToken] = await Promise.all([
          razorpayProvider.createOrder({
            orderId: createdOrder.id,
            orderNumber: createdOrder.orderNumber,
            amountInPaise,
            currency: "INR",
            receipt: createdOrder.orderNumber,
          }),
          signOrderAccessToken({
            orderId: createdOrder.id,
            orderNumber: createdOrder.orderNumber,
          }),
        ]);
        const gatewayCreateMs = Math.round(performance.now() - gatewayStartMs);

        const postUpdateStartMs = performance.now();
        const paymentRecord = createdOrder.payments[0];
        await Promise.all([
          paymentRecord
            ? prisma.payment.update({
                where: { id: paymentRecord.id },
                data: {
                  providerOrderId: gatewayOrder.providerOrderId,
                  mode: gatewayOrder.mode,
                  status: "INITIATED",
                  rawPayload: mergePaymentRawPayload(paymentRecord.rawPayload, {
                    attemptId,
                    publicKeyId: gatewayOrder.publicKeyId,
                    mode: gatewayOrder.mode,
                  }),
                },
              })
            : Promise.resolve(null),
          prisma.order.update({
            where: { id: createdOrder.id },
            data: { paymentStatus: "INITIATED" },
          }),
        ]);
        const postUpdateMs = Math.round(performance.now() - postUpdateStartMs);
        createdOrder.paymentStatus = "INITIATED";

        const totalMs = Math.round(performance.now() - reqStartMs);
        console.info("[checkout/orders] perf", {
          attemptId,
          orderNumber: createdOrder.orderNumber,
          preTxMs,
          quoteMs,
          persistTxMs,
          gatewayCreateMs,
          postUpdateMs,
          totalMs,
        });

        const res = NextResponse.json(
          {
            ok: true,
            attemptId,
            order: createdOrder,
            razorpay: gatewayOrder,
            orderAccessToken,
            perf: {
              preTxMs,
              quoteMs,
              persistTxMs,
              gatewayCreateMs,
              postUpdateMs,
              totalMs,
            },
          },
          { status: 201 },
        );
        res.cookies.set(ORDER_ACCESS_COOKIE, orderAccessToken, cookieOptions(60 * 60 * 24));
        return res;
      } catch (gatewayErr) {
        const isGatewayErr = gatewayErr instanceof RazorpayGatewayError;
        const diagnosticCode = isGatewayErr ? gatewayErr.code : "RAZORPAY_UPSTREAM_ERROR";
        const diagnosticMode = isGatewayErr ? gatewayErr.mode : rzpConfig.mode;
        const diagnosticSource = isGatewayErr ? gatewayErr.source : "unknown";
        const failureMessage =
          gatewayErr instanceof Error ? gatewayErr.message : "Razorpay order creation failed";

        console.error("[checkout/orders] Razorpay gateway error", {
          attemptId,
          orderNumber: createdOrder.orderNumber,
          diagnosticCode,
          mode: diagnosticMode,
          source: diagnosticSource,
          amountInPaise,
          razorpayErrorCode: isGatewayErr ? gatewayErr.razorpayErrorCode : null,
          message: failureMessage,
        });

        await restoreOrderInventory({
          orderId: createdOrder.id,
          reason: "GATEWAY_INIT_FAILED_RESTORE",
          nextPaymentStatus: "FAILED",
          statusLabel: "CANCELLED",
          statusNote: `Payment gateway failed during order initiation [${attemptId}/${diagnosticCode}]: ${failureMessage}`,
          updatedBy: "system",
        });

        const paymentRecord = createdOrder.payments[0];
        if (paymentRecord) {
          await prisma.payment.update({
            where: { id: paymentRecord.id },
            data: {
              status: "FAILED",
              failureReason: failureMessage,
              rawPayload: mergePaymentRawPayload(paymentRecord.rawPayload, {
                attemptId,
                diagnosticCode,
                stage: "gateway_create_order",
              }),
            },
          });
        }

        return apiError(
          "Payment gateway could not be initialized. Your cart stock was released — please retry.",
          isGatewayErr && gatewayErr.httpStatus === 400 ? 400 : 502,
          {
            attemptId,
            diagnosticCode,
            orderNumber: createdOrder.orderNumber,
            releasedStock: true,
          },
        );
      }
    }

    // COD order: clear purchased items immediately and defer confirmation email log
    const [orderAccessToken] = await Promise.all([
      signOrderAccessToken({
        orderId: createdOrder.id,
        orderNumber: createdOrder.orderNumber,
      }),
      clearPurchasedCartItems({
        userId: session?.sub ?? null,
        guestSessionId,
        variantIds: createdOrder.items.map((it) => it.variantId),
      }),
    ]);

    const codEmailPayload = {
      orderNumber: createdOrder.orderNumber,
      guestName: createdOrder.guestName,
      guestEmail: createdOrder.guestEmail,
      totalAmount: createdOrder.totalAmount,
      paymentMethod: createdOrder.paymentMethod,
      items: createdOrder.items,
    };
    try {
      after(() => sendOrderConfirmationEmail(codEmailPayload));
    } catch {
      void sendOrderConfirmationEmail(codEmailPayload);
    }

    const res = NextResponse.json(
      { ok: true, attemptId, order: createdOrder, orderAccessToken },
      { status: 201 },
    );
    res.cookies.set(ORDER_ACCESS_COOKIE, orderAccessToken, cookieOptions(60 * 60 * 24));
    return res;
  } catch (err) {
    console.error("[checkout/orders] Unhandled checkout failure", {
      attemptId,
      message: err instanceof Error ? err.message : String(err),
    });
    return handleCheckoutError(err, "Order placement failed.");
  }
}
