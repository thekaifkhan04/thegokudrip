import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { recordAdminAudit } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

const returnPatchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["PENDING", "APPROVED", "REJECTED", "PICKUP_SCHEDULED", "RECEIVED", "REFUNDED"]),
  adminNotes: z.string().trim().max(500).optional(),
});

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const status = new URL(request.url).searchParams.get("status");
    const returns = await prisma.returnRequest.findMany({
      where: status && status !== "ALL" ? { status: status as never } : undefined,
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            guestName: true,
            guestEmail: true,
            totalAmount: true,
            fulfillmentStatus: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ ok: true, returns });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN", "CUSTOMER_SUPPORT"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = returnPatchSchema.safeParse(body);
    if (!parsed.success || !isValidObjectId(parsed.data.id)) {
      return apiError("Valid return request id and status are required.", 400);
    }

    const updated = await prisma.returnRequest.update({
      where: { id: parsed.data.id },
      data: {
        status: parsed.data.status,
        adminNotes: parsed.data.adminNotes ?? undefined,
      },
    });

    await recordAdminAudit({
      admin,
      action: "RETURN_STATUS_UPDATE",
      entityType: "ReturnRequest",
      entityId: updated.id,
      summary: `Updated return request to ${updated.status}`,
      metadata: { orderId: updated.orderId, status: updated.status },
      request,
    });

    return NextResponse.json({ ok: true, returnRequest: updated });
  } catch (err) {
    return handleAdminError(err);
  }
}
