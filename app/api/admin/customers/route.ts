import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { recordAdminAudit } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const customers = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        createdAt: true,
        orders: {
          select: {
            id: true,
            orderNumber: true,
            totalAmount: true,
            fulfillmentStatus: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ ok: true, customers });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = z.object({ id: z.string(), isActive: z.boolean() }).safeParse(body);
    if (!parsed.success || !isValidObjectId(parsed.data.id)) {
      return apiError("Invalid customer update.", 400);
    }

    const customer = await prisma.user.update({
      where: { id: parsed.data.id },
      data: { isActive: parsed.data.isActive },
      select: { id: true, email: true, isActive: true },
    });

    await recordAdminAudit({
      admin,
      action: "CUSTOMER_STATUS_UPDATE",
      entityType: "User",
      entityId: customer.id,
      summary: `${customer.isActive ? "Activated" : "Suspended"} customer ${customer.email}`,
      request,
    });

    return NextResponse.json({ ok: true, customer });
  } catch (err) {
    return handleAdminError(err);
  }
}
