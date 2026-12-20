import crypto from "crypto";
import { NextResponse } from "next/server";
import type { FulfillmentStatus } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { apiError } from "@/lib/utils/api-response";

function verifyCourierSecret(request: Request): boolean {
  const expected = process.env.SHIPPING_WEBHOOK_SECRET?.trim();
  if (!expected) return false;
  const received =
    request.headers.get("x-api-key") ||
    request.headers.get("x-shipping-webhook-secret") ||
    "";
  if (!received || received.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected));
}

function mapCourierStatus(rawStatus: string): FulfillmentStatus | null {
  const normalized = rawStatus.trim().toUpperCase();
  if (["PICKED UP", "SHIPPED", "IN TRANSIT"].includes(normalized)) return "SHIPPED";
  if (["OUT FOR DELIVERY"].includes(normalized)) return "OUT_FOR_DELIVERY";
  if (["DELIVERED"].includes(normalized)) return "DELIVERED";
  if (["CANCELED", "CANCELLED"].includes(normalized)) return "CANCELLED";
  if (["RTO DELIVERED", "RETURNED"].includes(normalized)) return "RETURNED";
  return null;
}

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);
  if (!verifyCourierSecret(request)) {
    return apiError("Invalid shipping webhook secret.", 401);
  }

  const rawBody = await request.text();
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return apiError("Invalid JSON payload.", 400);
  }

  const awb = payload.awb ? String(payload.awb) : null;
  const orderNumber = payload.order_id ? String(payload.order_id) : null;
  const currentStatus = String(payload.current_status || payload.status || "");
  const mapped = mapCourierStatus(currentStatus);

  const eventId = `ship-${crypto.createHash("sha256").update(rawBody).digest("hex")}`;
  const existing = await prisma.webhookEvent.findUnique({ where: { eventId } });
  if (existing) {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  await prisma.webhookEvent.create({
    data: {
      provider: process.env.SHIPPING_PROVIDER || "shiprocket",
      eventId,
      eventType: currentStatus || "shipping.update",
      signatureValid: true,
      payload: payload as object,
      status: "RECEIVED",
    },
  });

  if (mapped && (awb || orderNumber)) {
    const order = await prisma.order.findFirst({
      where: awb ? { OR: [{ awbCode: awb }, { trackingNumber: awb }] } : { orderNumber: orderNumber! },
    });

    if (order) {
      await prisma.order.update({
        where: { id: order.id },
        data: {
          fulfillmentStatus: mapped,
          ...(awb ? { awbCode: awb, trackingNumber: awb } : {}),
          statusHistory: {
            push: {
              status: mapped,
              note: `Courier tracking update: ${currentStatus}`,
              updatedBy: "shipping-webhook",
              createdAt: new Date(),
            },
          },
        },
      });
    }
  }

  await prisma.webhookEvent.update({
    where: { eventId },
    data: { status: "PROCESSED", processedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
