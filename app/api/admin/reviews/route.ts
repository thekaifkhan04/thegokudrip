import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { scheduleAdminAudit } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";
import { revalidateStorefront } from "@/lib/utils/revalidate";

const reviewModerationSchema = z.object({
  id: z.string().min(1),
  isApproved: z.boolean(),
});

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const reviews = await prisma.review.findMany({
      include: {
        product: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json({ ok: true, reviews });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdminSession(["SUPER_ADMIN", "ADMIN", "CUSTOMER_SUPPORT"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = reviewModerationSchema.safeParse(body);
    if (!parsed.success || !isValidObjectId(parsed.data.id)) {
      return apiError("Valid review id and approval status are required.", 400);
    }

    const review = await prisma.review.update({
      where: { id: parsed.data.id },
      data: { isApproved: parsed.data.isApproved },
    });

    revalidateStorefront();
    return NextResponse.json({ ok: true, review });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const id = new URL(request.url).searchParams.get("id");
    if (!id || !isValidObjectId(id)) return apiError("Valid review id is required.", 400);

    await prisma.review.delete({ where: { id } });

    scheduleAdminAudit({
      admin,
      action: "REVIEW_DELETE",
      entityType: "Review",
      entityId: id,
      summary: `Deleted product review ${id}`,
      request,
    });

    revalidateStorefront();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAdminError(err);
  }
}
