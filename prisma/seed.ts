import bcrypt from "bcryptjs";
import { PrismaClient, AdminRole } from "@prisma/client";
import {
  DEFAULT_POLICIES,
  DEFAULT_SITE_SETTINGS,
  SEED_CATEGORIES,
  SEED_COLLECTIONS,
  SEED_PRODUCTS,
} from "../lib/services/default-catalog";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding THE GOKU DRIP database...");

  // 1. Site Settings
  const existingSettings = await prisma.siteSettings.findUnique({ where: { key: "default" } });
  if (!existingSettings) {
    await prisma.siteSettings.create({
      data: {
        ...DEFAULT_SITE_SETTINGS,
      },
    });
  }

  // 2. Policy Pages
  for (const policy of DEFAULT_POLICIES) {
    await prisma.policyPage.upsert({
      where: { slug: policy.slug },
      update: {},
      create: {
        slug: policy.slug,
        title: policy.title,
        effectiveDate: policy.effectiveDate,
        summary: policy.summary,
        sections: policy.sections,
        isPublished: policy.isPublished,
      },
    });
  }

  // 3. Categories
  const categoryIdBySlug = new Map<string, string>();
  for (const cat of SEED_CATEGORIES) {
    const saved = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        imageUrl: cat.imageUrl,
        sortOrder: cat.sortOrder,
      },
      create: {
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        imageUrl: cat.imageUrl,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });
    categoryIdBySlug.set(cat.slug, saved.id);
  }

  // 3b. Migrate any legacy "puff-print-t-shirts" category products to "oversized-t-shirts" safely
  const oversizedCatId = categoryIdBySlug.get("oversized-t-shirts");
  const legacyPuffCat = await prisma.category.findUnique({
    where: { slug: "puff-print-t-shirts" },
  });
  if (legacyPuffCat && oversizedCatId) {
    await prisma.product.updateMany({
      where: { categoryId: legacyPuffCat.id },
      data: { categoryId: oversizedCatId },
    });
    await prisma.category.update({
      where: { id: legacyPuffCat.id },
      data: { isActive: false },
    });
  }

  // 4. Collections
  for (const col of SEED_COLLECTIONS) {
    await prisma.collection.upsert({
      where: { slug: col.slug },
      update: {
        name: col.name,
        description: col.description,
        bannerImageUrl: col.bannerImageUrl,
        isFeatured: col.isFeatured,
        sortOrder: col.sortOrder,
      },
      create: {
        name: col.name,
        slug: col.slug,
        description: col.description,
        bannerImageUrl: col.bannerImageUrl,
        isFeatured: col.isFeatured,
        sortOrder: col.sortOrder,
        isActive: true,
      },
    });
  }

  // 5. Products, Images, Variants
  const heroIds: string[] = [];
  const wardrobeIds: string[] = [];

  for (const item of SEED_PRODUCTS) {
    const categoryId = categoryIdBySlug.get(item.categorySlug);
    if (!categoryId) continue;

    const existing = await prisma.product.findUnique({ where: { slug: item.slug } });
    if (existing) {
      if (item.isFeatured) heroIds.push(existing.id);
      if (item.isWardrobeItem) wardrobeIds.push(existing.id);
      continue;
    }

    const created = await prisma.product.create({
      data: {
        name: item.name,
        slug: item.slug,
        shortDescription: item.shortDescription,
        description: item.description,
        price: item.price,
        compareAtPrice: item.compareAtPrice,
        sku: item.sku,
        fabric: item.fabric,
        fit: item.fit,
        washCare: item.washCare,
        tags: item.tags,
        collectionSlugs: item.collectionSlugs,
        isFeatured: item.isFeatured,
        isBestseller: item.isBestseller,
        isNewArrival: item.isNewArrival,
        isWardrobeItem: item.isWardrobeItem,
        wardrobeImageUrl: item.wardrobeImageUrl,
        wardrobeOrder: item.wardrobeOrder,
        garmentType: item.garmentType,
        wardrobeScale: item.wardrobeScale,
        wardrobeOffsetY: item.wardrobeOffsetY,
        hangerStyle: item.hangerStyle,
        isActive: true,
        seoTitle: item.name,
        seoDescription: item.shortDescription,
        categoryId,
        images: {
          create: (() => {
            const colorList = item.colors as { name: string; hex: string; code?: string; imageUrl?: string }[];
            const colorImgs = colorList
              .filter((c) => Boolean(c.imageUrl))
              .map((c, idx) => ({
                url: c.imageUrl!,
                alt: c.name,
                sortOrder: idx,
                isPrimary: idx === 0,
              }));
            return colorImgs.length
              ? colorImgs
              : [
                  {
                    url: item.image,
                    alt: item.name,
                    sortOrder: 0,
                    isPrimary: true,
                  },
                ];
          })(),
        },
        variants: {
          create: (() => {
            const colorList = item.colors as { name: string; hex: string; code?: string; imageUrl?: string }[];
            const multiColor = colorList.length > 1;
            return colorList.flatMap((c) =>
              item.sizes.map((size) => {
                const sizeCode = size.replace(/[^A-Z0-9]/gi, "");
                const colorCode = c.code || c.name.replace(/[^A-Z0-9]/gi, "").slice(0, 3).toUpperCase();
                return {
                  size,
                  color: c.name,
                  colorHex: c.hex,
                  sku: multiColor ? `${item.sku}-${colorCode}-${sizeCode}` : `${item.sku}-${sizeCode}`,
                  stock: 20,
                  isActive: true,
                };
              }),
            );
          })(),
        },
      },
    });

    if (item.isFeatured) heroIds.push(created.id);
    if (item.isWardrobeItem) wardrobeIds.push(created.id);
  }

  const currentSettings = await prisma.siteSettings.findUnique({ where: { key: "default" } });
  if (
    currentSettings &&
    currentSettings.heroProductIds.length === 0 &&
    heroIds.length > 0
  ) {
    await prisma.siteSettings.update({
      where: { key: "default" },
      data: {
        heroProductIds: heroIds,
        wardrobeProductIds: wardrobeIds,
      },
    });
  }

  // 6. Optional Admin Allowlist Bootstrap via ENV (OAuth + optional password)
  const adminEmail = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase();
  const adminName = process.env.ADMIN_SEED_NAME?.trim() || "TGD Super Admin";
  const adminPassword = process.env.ADMIN_SEED_PASSWORD?.trim();
  const adminPasswordHash =
    adminPassword && adminPassword.length >= 8 ? await bcrypt.hash(adminPassword, 12) : undefined;

  if (adminEmail) {
    await prisma.adminUser.upsert({
      where: { email: adminEmail },
      update: {
        name: adminName,
        role: AdminRole.SUPER_ADMIN,
        isActive: true,
        ...(adminPasswordHash ? { passwordHash: adminPasswordHash } : {}),
      },
      create: {
        name: adminName,
        email: adminEmail,
        role: AdminRole.SUPER_ADMIN,
        isActive: true,
        ...(adminPasswordHash ? { passwordHash: adminPasswordHash } : {}),
      },
    });
    console.log(`Bootstrapped Super Admin account: ${adminEmail}`);
  } else {
    console.log("No ADMIN_SEED_EMAIL provided in env; skipped admin bootstrap.");
  }

  console.log("Database seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
