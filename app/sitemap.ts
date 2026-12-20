import type { MetadataRoute } from "next";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { SEED_CATEGORIES, SEED_COLLECTIONS, SEED_PRODUCTS } from "@/lib/services/default-catalog";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.thegokudrip.com";
  const staticRoutes = [
    "",
    "/shop",
    "/collections",
    "/pricing",
    "/about-us",
    "/contact-us",
    "/return-policy",
    "/refund-policy",
    "/cancellation-policy",
    "/shipping-policy",
    "/privacy-policy",
    "/terms-and-conditions",
    "/faqs",
    "/track-order",
  ].map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: new Date(),
  }));

  let productSlugs = SEED_PRODUCTS.map((p) => p.slug);
  let collectionSlugs = SEED_COLLECTIONS.map((c) => c.slug);

  if (isDatabaseConfigured()) {
    try {
      const [prods, cols] = await Promise.all([
        prisma.product.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
        prisma.collection.findMany({ where: { isActive: true }, select: { slug: true, updatedAt: true } }),
      ]);
      if (prods.length) productSlugs = prods.map((p) => p.slug);
      if (cols.length) collectionSlugs = cols.map((c) => c.slug);
    } catch {
      // use fallback slugs
    }
  }

  return [
    ...staticRoutes,
    ...SEED_CATEGORIES.map((c) => ({
      url: `${baseUrl}/shop?category=${c.slug}`,
      lastModified: new Date(),
    })),
    ...collectionSlugs.map((slug) => ({
      url: `${baseUrl}/collections/${slug}`,
      lastModified: new Date(),
    })),
    ...productSlugs.map((slug) => ({
      url: `${baseUrl}/product/${slug}`,
      lastModified: new Date(),
    })),
  ];
}
