import { after, NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { shiprocketProvider } from "@/lib/shipping/shiprocket";
import { scheduleAdminAudit } from "@/lib/services/audit";
import { sendOrderShippedEmail } from "@/lib/services/email";
import { shipOrderSchema } from "@/lib/validations/schemas";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN", "CUSTOMER_SUPPORT"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const { id } = await context.params;
    if (!isValidObjectId(id)) return apiError("Invalid order id.", 400);

    const body = await request.json().catch(() => ({}));
    const parsed = shipOrderSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid shipping payload", 400);
    }

    const order = await prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!order) return apiError("Order not found.", 404);
    if (order.fulfillmentStatus === "CANCELLED" || order.fulfillmentStatus === "DELIVERED") {
      return apiError(`Cannot create shipment for a ${order.fulfillmentStatus} order.`, 400);
    }

    let shippingProviderName = "manual";
    let providerOrderId: string | null = order.providerOrderId ?? null;
    let providerShipmentId: string | null = order.providerShipmentId ?? null;
    let awbCode: string | null = parsed.data.trackingNumber || order.awbCode || null;
    let courierName: string | null = parsed.data.courierName || order.courierName || null;
    let labelUrl: string | null = order.labelUrl ?? null;

    if (shiprocketProvider.isConfigured()) {
      const result = await shiprocketProvider.createShipment({
        orderId: order.id,
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        paymentMethod: order.paymentMethod,
        subtotal: order.subtotal,
        totalAmount: order.totalAmount,
        shippingAddress: order.shippingAddress,
        items: order.items.map((it) => ({
          productName: it.productName,
          sku: it.sku,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
        dimensions: {
          lengthCm: parsed.data.lengthCm,
          breadthCm: parsed.data.breadthCm,
          heightCm: parsed.data.heightCm,
          weightKg: parsed.data.weightKg,
        },
      });

      shippingProviderName = result.provider;
      providerOrderId = result.providerOrderId;
      providerShipmentId = result.providerShipmentId;
      awbCode = result.awbCode || awbCode;
      courierName = result.courierName || courierName;
      labelUrl = result.labelUrl;
    } else if (!awbCode || !courierName) {
      return apiError(
        "Shiprocket is not configured. Provide courierName and trackingNumber for manual dispatch.",
        400,
      );
    }

    const nextStatus = awbCode ? "SHIPPED" : "PROCESSING";
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        shippingProvider: shippingProviderName,
        providerOrderId,
        providerShipmentId,
        awbCode,
        trackingNumber: awbCode,
        courierName,
        labelUrl,
        pickupScheduledAt: new Date(),
        fulfillmentStatus: nextStatus,
        statusHistory: {
          push: {
            status: nextStatus,
            note: awbCode
              ? `Dispatched via ${courierName || shippingProviderName} (AWB: ${awbCode}).`
              : `Shipment registered with ${shippingProviderName}.`,
            updatedBy: admin.email,
            createdAt: new Date(),
          },
        },
      },
      include: { items: true, payments: true, returnRequests: true, refunds: true },
    });

    scheduleAdminAudit({
      admin,
      action: "ORDER_SHIPMENT_CREATED",
      entityType: "Order",
      entityId: order.id,
      summary: `Created ${shippingProviderName} shipment for ${order.orderNumber}`,
      metadata: { shippingProviderName, courierName, awbCode, providerShipmentId },
      request,
    });

    if (awbCode) {
      try {
        after(async () => {
          try {
            await sendOrderShippedEmail({
              orderNumber: updated.orderNumber,
              guestName: updated.guestName,
              guestEmail: updated.guestEmail,
              courierName: updated.courierName,
              trackingNumber: updated.trackingNumber,
            });
          } catch (err) {
            console.error("Deferred shipment email failed:", err);
          }
        });
      } catch {
        void sendOrderShippedEmail({
          orderNumber: updated.orderNumber,
          guestName: updated.guestName,
          guestEmail: updated.guestEmail,
          courierName: updated.courierName,
          trackingNumber: updated.trackingNumber,
        }).catch(() => undefined);
      }
    }

    return NextResponse.json({ ok: true, order: updated });
  } catch (err) {
    return handleAdminError(err);
  }
}
