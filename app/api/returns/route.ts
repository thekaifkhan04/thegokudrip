import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { getCustomerSession } from "@/lib/auth/session";
import { returnRequestSchema } from "@/lib/validations/schemas";
import { apiError } from "@/lib/utils/api-response";

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

  try {
    const body = await request.json();
    const parsed = returnRequestSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid return request", 400);
    }

    const order = await prisma.order.findFirst({
      where: {
        orderNumber: parsed.data.orderNumber.toUpperCase(),
        guestEmail: parsed.data.email,
      },
    });
    if (!order) {
      return apiError("Order not found for that order number and email.", 404);
    }
    if (order.fulfillmentStatus !== "DELIVERED") {
      return apiError("Returns can only be requested for delivered orders.", 400);
    }

    const session = await getCustomerSession();
    const returnReq = await prisma.returnRequest.create({
      data: {
        orderId: order.id,
        userId: session?.sub ?? order.userId,
        reason: parsed.data.reason,
        details: parsed.data.details || null,
      },
    });

    await prisma.order.update({
      where: { id: order.id },
      data: {
        fulfillmentStatus: "RETURN_REQUESTED",
        statusHistory: {
          push: {
            status: "RETURN_REQUESTED",
            note: `Return requested: ${parsed.data.reason}`,
            updatedBy: parsed.data.email,
            createdAt: new Date(),
          },
        },
      },
    });

    return NextResponse.json({ ok: true, returnRequest: returnReq }, { status: 201 });
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Could not submit return", 500);
  }
}
