import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { getCustomerSession } from "@/lib/auth/session";
import { calculateOrderQuote } from "@/lib/services/pricing";
import { restoreOrderInventory } from "@/lib/services/inventory";
import { sendOrderConfirmationEmail } from "@/lib/services/email";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { checkoutOrderSchema, normalizeIndianPhone } from "@/lib/validations/schemas";
import { generateOrderNumber } from "@/lib/utils/format";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";
import { apiError, handleCheckoutError } from "@/lib/utils/api-response";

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
    const idempotencyKey = request.headers.get("idempotency-key")?.trim().slice(0, 120) || null;
    if (idempotencyKey) {
      const existingOrder = await prisma.order.findFirst({
        where: { idempotencyKey },
        include: { items: true, payments: true },
      });
      if (existingOrder) {
        return NextResponse.json({ ok: true, order: existingOrder, idempotentReplay: true });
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
    const session = await getCustomerSession();
    const orderNumber = generateOrderNumber();
    const normalizedPhone = normalizeIndianPhone(address.phone);
    const reservedUntil =
      paymentMethod === "RAZORPAY" ? new Date(Date.now() + 20 * 60_000) : null;

    // Atomically decrement inventory and create order inside a Prisma MongoDB transaction
    const createdOrder = await prisma.$transaction(
      async (tx) => {
        const inventoryLogs: {
          variantId: string;
          delta: number;
          previousStock: number;
          newStock: number;
          reason: string;
          referenceId: string;
        }[] = [];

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
          await tx.coupon.update({
            where: { code: quote.couponCode },
            data: { usedCount: { increment: 1 } },
          });
        }

        const now = new Date();
        return tx.order.create({
          data: {
            orderNumber,
            userId: session?.sub ?? null,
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
            reservedUntil,
            idempotencyKey,
            notes: notes || null,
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
                mode: paymentMethod === "RAZORPAY" ? rzpConfig.mode : "cod",
              },
            },
          },
          include: { items: true, payments: true },
        });
      },
      { maxWait: 10000, timeout: 20000 },
    );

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
            },
          });
        }

        await prisma.order.update({
          where: { id: createdOrder.id },
          data: { paymentStatus: "INITIATED" },
        });

        return NextResponse.json(
          {
            ok: true,
            order: createdOrder,
            razorpay: gatewayOrder,
          },
          { status: 201 },
        );
      } catch (gatewayErr) {
        console.error("[checkout/orders] Razorpay gateway error:", gatewayErr);
        // Compensating rollback so reserved stock and coupon count are never leaked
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

    await sendOrderConfirmationEmail({
      orderNumber: createdOrder.orderNumber,
      guestName: createdOrder.guestName,
      guestEmail: createdOrder.guestEmail,
      totalAmount: createdOrder.totalAmount,
      paymentMethod: createdOrder.paymentMethod,
      items: createdOrder.items,
    });

    return NextResponse.json({ ok: true, order: createdOrder }, { status: 201 });
  } catch (err) {
    return handleCheckoutError(err, "Order placement failed.");
  }
}
