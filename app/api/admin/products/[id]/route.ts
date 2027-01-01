import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { productUpsertSchema } from "@/lib/validations/schemas";
import { slugify } from "@/lib/utils/format";
import { scheduleAdminAudit } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";
import { revalidateStorefront } from "@/lib/utils/revalidate";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const { id } = await context.params;
    if (!isValidObjectId(id)) return apiError("Invalid product id.", 400);
    const body = await request.json();
    const parsed = productUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid product update", 400);
    }

    const data = parsed.data;
    const slug = slugify(data.slug || data.name);

    const [, existingVariants] = await Promise.all([
      prisma.productImage.deleteMany({ where: { productId: id } }),
      prisma.productVariant.findMany({ where: { productId: id } }),
    ]);

    const existingIds = new Set(existingVariants.map((v) => v.id));
    const incomingIds = new Set(data.variants.map((v) => v.id).filter(Boolean) as string[]);

    const variantOps: Promise<unknown>[] = [];

    // Soft-deactivate variants removed in edit rather than breaking historical OrderItem links
    for (const old of existingVariants) {
      if (!incomingIds.has(old.id) && old.isActive) {
        variantOps.push(
          prisma.productVariant.update({
            where: { id: old.id },
            data: { isActive: false },
          }),
        );
      }
    }

    for (const v of data.variants) {
      if (v.id && existingIds.has(v.id)) {
        variantOps.push(
          prisma.productVariant.update({
            where: { id: v.id },
            data: {
              size: v.size,
              color: v.color,
              colorHex: v.colorHex ?? null,
              sku: v.sku.toUpperCase(),
              stock: v.stock,
              priceOverride: v.priceOverride ?? null,
              isActive: v.isActive,
            },
          }),
        );
      } else {
        variantOps.push(
          prisma.productVariant.create({
            data: {
              productId: id,
              size: v.size,
              color: v.color,
              colorHex: v.colorHex ?? null,
              sku: v.sku.toUpperCase(),
              stock: v.stock,
              priceOverride: v.priceOverride ?? null,
              isActive: v.isActive,
            },
          }),
        );
      }
    }

    await Promise.all(variantOps);

    const updated = await prisma.product.update({
      where: { id },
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
      },
      include: {
        category: true,
        images: { orderBy: { sortOrder: "asc" } },
        variants: { where: { isActive: true } },
      },
    });

    revalidateStorefront([
      `/product/${updated.slug}`,
      ...updated.collectionSlugs.map((c) => `/collections/${c}`),
    ]);
    return NextResponse.json({ ok: true, product: updated });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const { id } = await context.params;
    if (!isValidObjectId(id)) return apiError("Invalid product id.", 400);
    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "true";

    if (permanent) {
      const orderCount = await prisma.orderItem.count({ where: { productId: id } });
      if (orderCount > 0) {
        const archived = await prisma.product.update({
          where: { id },
          data: { isActive: false },
        });
        scheduleAdminAudit({
          admin,
          action: "PRODUCT_ARCHIVE",
          entityType: "Product",
          entityId: id,
          summary: `Archived product ${archived.name} (has historical orders)`,
          request,
        });
        revalidateStorefront([`/product/${archived.slug}`]);
        return NextResponse.json({
          ok: true,
          archived: true,
          product: archived,
          message: "Product has historical orders, so it was archived instead of deleted.",
        });
      }
      await prisma.product.delete({ where: { id } });
      scheduleAdminAudit({
        admin,
        action: "PRODUCT_DELETE",
        entityType: "Product",
        entityId: id,
        summary: `Permanently deleted product ${id}`,
        request,
      });
      revalidateStorefront();
      return NextResponse.json({ ok: true, deleted: true });
    }

    const archived = await prisma.product.update({
      where: { id },
      data: { isActive: false },
    });
    scheduleAdminAudit({
      admin,
      action: "PRODUCT_ARCHIVE",
      entityType: "Product",
      entityId: id,
      summary: `Archived product ${archived.name}`,
      request,
    });
    revalidateStorefront([`/product/${archived.slug}`]);
    return NextResponse.json({ ok: true, archived: true, product: archived });
  } catch (err) {
    return handleAdminError(err);
  }
}
