import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { recordAdminAudit } from "@/lib/services/audit";
import { couponSchema } from "@/lib/validations/schemas";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

const couponPatchSchema = couponSchema.partial().extend({
  id: z.string().min(1),
});

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);
    const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });
    return NextResponse.json({ ok: true, coupons });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = couponSchema.safeParse(body);
    if (!parsed.success) return apiError(parsed.error.issues[0]?.message || "Invalid coupon", 400);

    const data = parsed.data;
    const coupon = await prisma.coupon.create({
      data: {
        code: data.code,
        description: data.description || null,
        discountType: data.discountType,
        discountValue: data.discountValue,
        minCartValue: data.minCartValue,
        maxDiscountAmount: data.maxDiscountAmount ?? null,
        usageLimit: data.usageLimit ?? null,
        expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
        applicableCategoryIds: data.applicableCategoryIds,
        applicableProductIds: data.applicableProductIds,
        isActive: data.isActive,
      },
    });

    await recordAdminAudit({
      admin,
      action: "COUPON_CREATE",
      entityType: "Coupon",
      entityId: coupon.id,
      summary: `Created coupon ${coupon.code}`,
      request,
    });

    return NextResponse.json({ ok: true, coupon }, { status: 201 });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = couponPatchSchema.safeParse(body);
    if (!parsed.success || !isValidObjectId(parsed.data.id)) {
      return apiError("Valid coupon id and fields are required.", 400);
    }

    const { id, expiresAt, ...rest } = parsed.data;
    const coupon = await prisma.coupon.update({
      where: { id },
      data: {
        ...rest,
        ...(expiresAt !== undefined
          ? { expiresAt: expiresAt ? new Date(expiresAt) : null }
          : {}),
      },
    });

    await recordAdminAudit({
      admin,
      action: "COUPON_UPDATE",
      entityType: "Coupon",
      entityId: coupon.id,
      summary: `Updated coupon ${coupon.code} (active: ${coupon.isActive})`,
      request,
    });

    return NextResponse.json({ ok: true, coupon });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);
    const id = new URL(request.url).searchParams.get("id");
    if (!id || !isValidObjectId(id)) return apiError("Valid coupon id is required.", 400);
    await prisma.coupon.delete({ where: { id } });

    await recordAdminAudit({
      admin,
      action: "COUPON_DELETE",
      entityType: "Coupon",
      entityId: id,
      summary: `Deleted coupon ${id}`,
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAdminError(err);
  }
}
