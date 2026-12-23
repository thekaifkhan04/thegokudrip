import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { slugify } from "@/lib/utils/format";
import { recordAdminAudit } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";
import { revalidateStorefront } from "@/lib/utils/revalidate";

const categorySchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  imageUrl: z.string().trim().nullable().optional(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const categories = await prisma.category.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { sortOrder: "asc" },
    });
    return NextResponse.json({ ok: true, categories });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) return apiError(parsed.error.issues[0]?.message || "Invalid category", 400);

    const slug = slugify(parsed.data.slug || parsed.data.name);
    const category = await prisma.category.create({
      data: {
        name: parsed.data.name,
        slug,
        description: parsed.data.description || null,
        imageUrl: parsed.data.imageUrl || null,
        sortOrder: parsed.data.sortOrder,
        isActive: parsed.data.isActive,
      },
    });
    await recordAdminAudit({
      admin,
      action: "CATEGORY_CREATE",
      entityType: "Category",
      entityId: category.id,
      summary: `Created category ${category.name}`,
      request,
    });
    revalidateStorefront();
    return NextResponse.json({ ok: true, category }, { status: 201 });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success || !parsed.data.id || !isValidObjectId(parsed.data.id)) {
      return apiError("Valid category id and fields are required.", 400);
    }

    const category = await prisma.category.update({
      where: { id: parsed.data.id },
      data: {
        name: parsed.data.name,
        slug: slugify(parsed.data.slug || parsed.data.name),
        description: parsed.data.description || null,
        imageUrl: parsed.data.imageUrl || null,
        sortOrder: parsed.data.sortOrder,
        isActive: parsed.data.isActive,
      },
    });
    await recordAdminAudit({
      admin,
      action: "CATEGORY_UPDATE",
      entityType: "Category",
      entityId: category.id,
      summary: `Updated category ${category.name}`,
      request,
    });
    revalidateStorefront();
    return NextResponse.json({ ok: true, category });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id || !isValidObjectId(id)) return apiError("Valid category id required.", 400);

    const count = await prisma.product.count({ where: { categoryId: id } });
    if (count > 0) {
      const archived = await prisma.category.update({
        where: { id },
        data: { isActive: false },
      });
      await recordAdminAudit({
        admin,
        action: "CATEGORY_ARCHIVE",
        entityType: "Category",
        entityId: id,
        summary: `Archived category ${archived.name}`,
        request,
      });
      revalidateStorefront();
      return NextResponse.json({ ok: true, archived: true, category: archived });
    }

    await prisma.category.delete({ where: { id } });
    await recordAdminAudit({
      admin,
      action: "CATEGORY_DELETE",
      entityType: "Category",
      entityId: id,
      summary: `Deleted category ${id}`,
      request,
    });
    revalidateStorefront();
    return NextResponse.json({ ok: true, deleted: true });
  } catch (err) {
    return handleAdminError(err);
  }
}
