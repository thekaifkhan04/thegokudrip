import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { slugify } from "@/lib/utils/format";
import { recordAdminAudit } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";
import { revalidateStorefront } from "@/lib/utils/revalidate";

const collectionSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().optional(),
  description: z.string().trim().max(300).nullable().optional(),
  bannerImageUrl: z.string().trim().nullable().optional(),
  isFeatured: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);
    const collections = await prisma.collection.findMany({ orderBy: { sortOrder: "asc" } });
    return NextResponse.json({ ok: true, collections });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = collectionSchema.safeParse(body);
    if (!parsed.success) return apiError(parsed.error.issues[0]?.message || "Invalid collection", 400);

    const collection = await prisma.collection.create({
      data: {
        name: parsed.data.name,
        slug: slugify(parsed.data.slug || parsed.data.name),
        description: parsed.data.description || null,
        bannerImageUrl: parsed.data.bannerImageUrl || null,
        isFeatured: parsed.data.isFeatured,
        sortOrder: parsed.data.sortOrder,
        isActive: parsed.data.isActive,
      },
    });
    await recordAdminAudit({
      admin,
      action: "COLLECTION_CREATE",
      entityType: "Collection",
      entityId: collection.id,
      summary: `Created collection ${collection.name}`,
      request,
    });
    revalidateStorefront([`/collections/${collection.slug}`]);
    return NextResponse.json({ ok: true, collection }, { status: 201 });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = collectionSchema.safeParse(body);
    if (!parsed.success || !parsed.data.id || !isValidObjectId(parsed.data.id)) {
      return apiError("Valid collection id and fields required.", 400);
    }

    const collection = await prisma.collection.update({
      where: { id: parsed.data.id },
      data: {
        name: parsed.data.name,
        slug: slugify(parsed.data.slug || parsed.data.name),
        description: parsed.data.description || null,
        bannerImageUrl: parsed.data.bannerImageUrl || null,
        isFeatured: parsed.data.isFeatured,
        sortOrder: parsed.data.sortOrder,
        isActive: parsed.data.isActive,
      },
    });
    await recordAdminAudit({
      admin,
      action: "COLLECTION_UPDATE",
      entityType: "Collection",
      entityId: collection.id,
      summary: `Updated collection ${collection.name}`,
      request,
    });
    revalidateStorefront([`/collections/${collection.slug}`]);
    return NextResponse.json({ ok: true, collection });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);
    const id = new URL(request.url).searchParams.get("id");
    if (!id || !isValidObjectId(id)) return apiError("Valid collection id required.", 400);
    await prisma.collection.delete({ where: { id } });
    await recordAdminAudit({
      admin,
      action: "COLLECTION_DELETE",
      entityType: "Collection",
      entityId: id,
      summary: `Deleted collection ${id}`,
      request,
    });
    revalidateStorefront();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAdminError(err);
  }
}
