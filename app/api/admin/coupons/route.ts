import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { scheduleAdminAudit } from "@/lib/services/audit";
import { couponSchema } from "@/lib/validations/schemas";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";
import { revalidateStorefront } from "@/lib/utils/revalidate";

const couponPatchSchema = couponSchema.partial().extend({
  id: z.string().min(1),
});

const COUPON_SELECT = {
  id: true,
  code: true,
  description: true,
  discountType: true,
  discountValue: true,
  minCartValue: true,
  maxDiscountAmount: true,
  usageLimit: true,
  usedCount: true,
  expiresAt: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function GET(request?: Request) {
  try {
    await requireAdminSession(undefined, request);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: "desc" },
      select: COUPON_SELECT,
    });
    return NextResponse.json(
      { ok: true, coupons },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"], request);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = couponSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid coupon details", 400);
    }

    const data = parsed.data;
    if (data.discountType === "PERCENTAGE" && data.discountValue > 100) {
      return apiError("Percentage discount cannot exceed 100%.", 400);
    }

    const existing = await prisma.coupon.findUnique({
      where: { code: data.code },
      select: { id: true },
    });
    if (existing) {
      return apiError(`A coupon with code "${data.code}" already exists.`, 409);
    }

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
      select: COUPON_SELECT,
    });

    scheduleAdminAudit({
      admin,
      action: "COUPON_CREATE",
      entityType: "Coupon",
      entityId: coupon.id,
      summary: `Created coupon ${coupon.code} (${coupon.discountType} ${coupon.discountValue})`,
      request,
    });

    revalidateStorefront(["/cart", "/checkout"]);
    return NextResponse.json({ ok: true, coupon }, { status: 201 });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"], request);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = couponPatchSchema.safeParse(body);
    if (!parsed.success || !isValidObjectId(parsed.data.id)) {
      return apiError(
        parsed.error?.issues[0]?.message || "Valid coupon id and fields are required.",
        400,
      );
    }

    const { id, expiresAt, description, ...rest } = parsed.data;
    if (rest.discountType === "PERCENTAGE" && rest.discountValue !== undefined && rest.discountValue > 100) {
      return apiError("Percentage discount cannot exceed 100%.", 400);
    }

    if (rest.code) {
      const conflict = await prisma.coupon.findFirst({
        where: { code: rest.code, NOT: { id } },
        select: { id: true },
      });
      if (conflict) {
        return apiError(`Another coupon already uses code "${rest.code}".`, 409);
      }
    }

    const coupon = await prisma.coupon.update({
      where: { id },
      data: {
        ...rest,
        ...(description !== undefined ? { description: description || null } : {}),
        ...(expiresAt !== undefined
          ? { expiresAt: expiresAt ? new Date(expiresAt) : null }
          : {}),
      },
      select: COUPON_SELECT,
    });

    scheduleAdminAudit({
      admin,
      action: "COUPON_UPDATE",
      entityType: "Coupon",
      entityId: coupon.id,
      summary: `Updated coupon ${coupon.code} (active: ${coupon.isActive})`,
      request,
    });

    revalidateStorefront(["/cart", "/checkout"]);
    return NextResponse.json({ ok: true, coupon });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"], request);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const id = new URL(request.url).searchParams.get("id");
    if (!id || !isValidObjectId(id)) return apiError("Valid coupon id is required.", 400);

    const deleted = await prisma.coupon.delete({
      where: { id },
      select: { id: true, code: true },
    });

    scheduleAdminAudit({
      admin,
      action: "COUPON_DELETE",
      entityType: "Coupon",
      entityId: id,
      summary: `Deleted coupon ${deleted.code}`,
      request,
    });

    revalidateStorefront(["/cart", "/checkout"]);
    return NextResponse.json({ ok: true, id: deleted.id });
  } catch (err) {
    return handleAdminError(err);
  }
}
