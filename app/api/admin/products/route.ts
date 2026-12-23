import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { productUpsertSchema } from "@/lib/validations/schemas";
import { slugify } from "@/lib/utils/format";
import { recordAdminAudit } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";
import { revalidateStorefront } from "@/lib/utils/revalidate";

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const products = await prisma.product.findMany({
      include: {
        category: true,
        images: { orderBy: { sortOrder: "asc" } },
        variants: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ ok: true, products });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = productUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid product data", 400);
    }

    const data = parsed.data;
    if (!isValidObjectId(data.categoryId)) {
      return apiError("Invalid category id.", 400);
    }
    const slug = slugify(data.slug || data.name);
    const existingSlug = await prisma.product.findUnique({ where: { slug } });
    if (existingSlug) {
      return apiError(`A product with slug "${slug}" already exists.`, 409);
    }
    const existingSku = await prisma.product.findUnique({ where: { sku: data.sku.toUpperCase() } });
    if (existingSku) {
      return apiError(`A product with SKU "${data.sku.toUpperCase()}" already exists.`, 409);
    }

    const created = await prisma.product.create({
      data: {
        name: data.name,
        slug,
        shortDescription: data.shortDescription || null,
        description: data.description,
        price: data.price,
        compareAtPrice: data.compareAtPrice ?? null,
        sku: data.sku.toUpperCase(),
        fabric: data.fabric || null,
        fit: data.fit || null,
        washCare: data.washCare || null,
        tags: data.tags,
        collectionSlugs: data.collectionSlugs,
        categoryId: data.categoryId,
        isFeatured: data.isFeatured,
        isBestseller: data.isBestseller,
        isNewArrival: data.isNewArrival,
        isWardrobeItem: data.isWardrobeItem,
        wardrobeImageUrl: data.wardrobeImageUrl || null,
        wardrobeImagePid: data.wardrobeImagePid ?? null,
        wardrobeOrder: data.wardrobeOrder,
        garmentType: data.garmentType,
        wardrobeScale: data.wardrobeScale,
        wardrobeOffsetY: data.wardrobeOffsetY,
        hangerStyle: data.hangerStyle,
        isActive: data.isActive,
        seoTitle: data.seoTitle || data.name,
        seoDescription: data.seoDescription || data.shortDescription || null,
        images: {
          create: data.images.map((img, idx) => ({
            url: img.url,
            publicId: img.publicId ?? null,
            alt: img.alt ?? data.name,
            sortOrder: img.sortOrder ?? idx,
            isPrimary: idx === 0 ? true : img.isPrimary,
          })),
        },
        variants: {
          create: data.variants.map((v) => ({
            size: v.size,
            color: v.color,
            colorHex: v.colorHex ?? null,
            sku: v.sku.toUpperCase(),
            stock: v.stock,
            priceOverride: v.priceOverride ?? null,
            isActive: v.isActive,
          })),
        },
      },
      include: {
        category: true,
        images: true,
        variants: true,
      },
    });

    await recordAdminAudit({
      admin,
      action: "PRODUCT_CREATE",
      entityType: "Product",
      entityId: created.id,
      summary: `Created product ${created.name} (${created.sku})`,
      request,
    });

    revalidateStorefront([
      `/product/${created.slug}`,
      ...created.collectionSlugs.map((c) => `/collections/${c}`),
    ]);
    return NextResponse.json({ ok: true, product: created }, { status: 201 });
  } catch (err) {
    return handleAdminError(err);
  }
}
