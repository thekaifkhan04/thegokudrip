import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import {
  DEFAULT_CAROUSEL_SLIDES,
  isSlideScheduledActive,
  resolveThemeConfig,
  type CarouselSlideData,
  type ThemeConfigData,
} from "@/lib/theme";
import {
  DEFAULT_POLICIES,
  DEFAULT_SITE_SETTINGS,
  SEED_CATEGORIES,
  SEED_COLLECTIONS,
  SEED_PRODUCTS,
} from "./default-catalog";

export type ProductWithRelations = Prisma.ProductGetPayload<{
  include: {
    category: true;
    images: true;
    variants: true;
  };
}>;

export interface PublicSiteSettings {
  brandName: string;
  brandIdentity: string;
  tagline: string;
  logoUrl: string;
  legalBusinessName: string | null;
  officialEmail: string | null;
  supportEmail: string | null;
  contactPhone: string | null;
  registeredAddress: string | null;
  operatingAddress: string | null;
  supportHours: string | null;
  governingJurisdiction: string | null;
  instagramUrl: string | null;
  twitterUrl: string | null;
  youtubeUrl: string | null;
  shippingCharge: number;
  freeShippingThreshold: number;
  estimatedProcessingDays: string | null;
  estimatedDeliveryDays: string | null;
  taxPercentage: number;
  returnWindowDays: number | null;
  refundProcessingDays: string | null;
  codEnabled: boolean;
  razorpayEnabled: boolean;
  razorpayMode: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaText: string;
  heroBgAccent: string;
  heroProductIds: string[];
  marqueeEnabled: boolean;
  marqueeItems: string[];
  marqueeSpeed: number;
  marqueeBgColor: string;
  marqueeTextColor: string;
  wardrobeTitle: string;
  wardrobeSubtitle: string;
  wardrobeProductIds: string[];
  campaignHeading: string;
  campaignSubheading: string;
  campaignCtaText: string;
  campaignImageUrl: string;
  brandStoryHeading: string;
  brandStoryBody: string;
  newsletterHeading: string;
  newsletterSubheading: string;
  newsletterCtaText: string;
  themeConfig: ThemeConfigData;
  carouselSlides: CarouselSlideData[];
  sizeChart: typeof DEFAULT_SITE_SETTINGS.sizeChart;
}

export interface ResolvedCarouselSlide extends CarouselSlideData {
  product: ProductWithRelations | null;
}

function normalizeCarouselSlides(rawSlides: unknown): CarouselSlideData[] {
  if (!Array.isArray(rawSlides) || rawSlides.length === 0) {
    return DEFAULT_CAROUSEL_SLIDES;
  }
  return rawSlides.map((s, idx) => {
    const row = s as Partial<CarouselSlideData>;
    return {
      id: row.id || `slide-${idx + 1}`,
      slideType: (row.slideType as CarouselSlideData["slideType"]) || "PRODUCT",
      productId: row.productId ?? null,
      badge: row.badge ?? null,
      heading: row.heading || "Featured Drop",
      subtitle: row.subtitle ?? null,
      promoText: row.promoText ?? null,
      ctaLabel: row.ctaLabel || "Shop Now",
      ctaHref: row.ctaHref || "/shop",
      secondaryCtaLabel: row.secondaryCtaLabel ?? null,
      secondaryCtaHref: row.secondaryCtaHref ?? null,
      imageUrl: row.imageUrl ?? null,
      sortOrder: typeof row.sortOrder === "number" ? row.sortOrder : idx + 1,
      isActive: typeof row.isActive === "boolean" ? row.isActive : true,
      startsAt: row.startsAt ?? null,
      endsAt: row.endsAt ?? null,
    };
  });
}

function resolveHomepageSlides(
  configuredSlides: CarouselSlideData[],
  activeProducts: ProductWithRelations[],
): ResolvedCarouselSlide[] {
  const productById = new Map(activeProducts.map((p) => [p.id, p]));
  const productBySlug = new Map(activeProducts.map((p) => [p.slug, p]));
  const now = new Date();

  const resolved: ResolvedCarouselSlide[] = [];
  const sorted = [...configuredSlides].sort((a, b) => a.sortOrder - b.sortOrder);

  for (const slide of sorted) {
    if (!isSlideScheduledActive(slide, now)) continue;

    let linkedProduct: ProductWithRelations | null = null;
    if (slide.productId) {
      linkedProduct = productById.get(slide.productId) ?? null;
      if (!linkedProduct && slide.slideType === "PRODUCT") {
        // Skip broken product slides if the product was archived or removed
        continue;
      }
    } else if (slide.ctaHref?.startsWith("/product/")) {
      const slug = slide.ctaHref.replace("/product/", "").split("?")[0].split("#")[0];
      linkedProduct = productBySlug.get(slug) ?? null;
    }

    resolved.push({
      ...slide,
      product: linkedProduct,
    });
  }

  if (resolved.length > 0) {
    return resolved;
  }

  // Graceful fallback to active featured products if all configured slides expired or became unavailable
  const featured = activeProducts.filter((p) => p.isFeatured);
  const fallbackPool = featured.length > 0 ? featured : activeProducts;
  return fallbackPool.slice(0, 3).map((p, idx) => ({
    id: `fallback-slide-${idx + 1}`,
    slideType: "PRODUCT" as const,
    productId: p.id,
    badge: p.isNewArrival ? "NEW ARRIVAL" : p.isBestseller ? "BESTSELLER" : p.category.name,
    heading: p.name,
    subtitle: p.shortDescription || p.description,
    promoText: null,
    ctaLabel: "Shop Now",
    ctaHref: `/product/${p.slug}`,
    secondaryCtaLabel: "View Collection",
    secondaryCtaHref: `/shop?category=${p.category.slug}`,
    imageUrl: p.images.find((i) => i.isPrimary)?.url ?? p.images[0]?.url ?? null,
    sortOrder: idx + 1,
    isActive: true,
    startsAt: null,
    endsAt: null,
    product: p,
  }));
}

type RawSiteSettingsInput = Partial<
  Omit<PublicSiteSettings, "campaignImageUrl" | "themeConfig" | "carouselSlides">
> & {
  campaignImageUrl?: string | null;
  razorpayKeyId?: string | null;
  razorpayKeySecret?: string | null;
  themeConfig?: Partial<Record<keyof ThemeConfigData, string | boolean | null | undefined>> | null;
  carouselSlides?: unknown;
};

function cleanEnv(val: string | undefined | null): string {
  return (val || "").trim().replace(/^["']|["']$/g, "").trim();
}

function toPublicSettings(raw: RawSiteSettingsInput | null): PublicSiteSettings {
  const envEnabled = cleanEnv(process.env.RAZORPAY_ENABLED).toLowerCase() === "true";
  const envMode = cleanEnv(process.env.RAZORPAY_MODE).toLowerCase() === "live" ? "live" : "test";
  const envKeyId = cleanEnv(process.env.RAZORPAY_KEY_ID);
  const envKeySecret = cleanEnv(process.env.RAZORPAY_KEY_SECRET);
  const envReady =
    envEnabled &&
    Boolean(envKeySecret) &&
    (envMode === "live" ? envKeyId.startsWith("rzp_live_") : Boolean(envKeyId));

  const dbMode = cleanEnv(raw?.razorpayMode).toLowerCase() === "live" ? "live" : "test";
  const dbKeyId = cleanEnv(raw?.razorpayKeyId) || envKeyId;
  const dbKeySecret = cleanEnv(raw?.razorpayKeySecret) || envKeySecret;
  const dbReady =
    Boolean(raw?.razorpayEnabled) &&
    Boolean(dbKeySecret) &&
    (dbMode === "live" ? dbKeyId.startsWith("rzp_live_") : Boolean(dbKeyId));

  return {
    brandName: raw?.brandName ?? DEFAULT_SITE_SETTINGS.brandName,
    brandIdentity: raw?.brandIdentity ?? DEFAULT_SITE_SETTINGS.brandIdentity,
    tagline: raw?.tagline ?? DEFAULT_SITE_SETTINGS.tagline,
    logoUrl: raw?.logoUrl ?? DEFAULT_SITE_SETTINGS.logoUrl,
    legalBusinessName: raw?.legalBusinessName ?? null,
    officialEmail: raw?.officialEmail ?? null,
    supportEmail: raw?.supportEmail ?? null,
    contactPhone: raw?.contactPhone ?? null,
    registeredAddress: raw?.registeredAddress ?? null,
    operatingAddress: raw?.operatingAddress ?? null,
    supportHours: raw?.supportHours ?? null,
    governingJurisdiction: raw?.governingJurisdiction ?? null,
    instagramUrl: raw?.instagramUrl ?? DEFAULT_SITE_SETTINGS.instagramUrl,
    twitterUrl: raw?.twitterUrl ?? null,
    youtubeUrl: raw?.youtubeUrl ?? null,
    shippingCharge: raw?.shippingCharge ?? DEFAULT_SITE_SETTINGS.shippingCharge,
    freeShippingThreshold: raw?.freeShippingThreshold ?? DEFAULT_SITE_SETTINGS.freeShippingThreshold,
    estimatedProcessingDays: raw?.estimatedProcessingDays ?? null,
    estimatedDeliveryDays: raw?.estimatedDeliveryDays ?? null,
    taxPercentage: raw?.taxPercentage ?? 0,
    returnWindowDays: raw?.returnWindowDays ?? null,
    refundProcessingDays: raw?.refundProcessingDays ?? null,
    codEnabled: raw?.codEnabled ?? false,
    razorpayEnabled: envReady || dbReady,
    razorpayMode: envReady ? envMode : dbMode,
    heroBadge: raw?.heroBadge ?? DEFAULT_SITE_SETTINGS.heroBadge,
    heroTitle: raw?.heroTitle ?? DEFAULT_SITE_SETTINGS.heroTitle,
    heroSubtitle: raw?.heroSubtitle ?? DEFAULT_SITE_SETTINGS.heroSubtitle,
    heroCtaText: raw?.heroCtaText ?? DEFAULT_SITE_SETTINGS.heroCtaText,
    heroBgAccent: raw?.heroBgAccent ?? DEFAULT_SITE_SETTINGS.heroBgAccent,
    heroProductIds: raw?.heroProductIds ?? [],
    marqueeEnabled: raw?.marqueeEnabled ?? DEFAULT_SITE_SETTINGS.marqueeEnabled,
    marqueeItems: Array.isArray(raw?.marqueeItems)
      ? raw.marqueeItems.filter((item) => typeof item === "string" && item.trim().length > 0)
      : DEFAULT_SITE_SETTINGS.marqueeItems,
    marqueeSpeed:
      typeof raw?.marqueeSpeed === "number" && raw.marqueeSpeed >= 8
        ? raw.marqueeSpeed
        : DEFAULT_SITE_SETTINGS.marqueeSpeed,
    marqueeBgColor: raw?.marqueeBgColor ?? DEFAULT_SITE_SETTINGS.marqueeBgColor,
    marqueeTextColor: raw?.marqueeTextColor ?? DEFAULT_SITE_SETTINGS.marqueeTextColor,
    wardrobeTitle: raw?.wardrobeTitle ?? DEFAULT_SITE_SETTINGS.wardrobeTitle,
    wardrobeSubtitle: raw?.wardrobeSubtitle ?? DEFAULT_SITE_SETTINGS.wardrobeSubtitle,
    wardrobeProductIds: raw?.wardrobeProductIds ?? [],
    campaignHeading: raw?.campaignHeading ?? DEFAULT_SITE_SETTINGS.campaignHeading,
    campaignSubheading: raw?.campaignSubheading ?? DEFAULT_SITE_SETTINGS.campaignSubheading,
    campaignCtaText: raw?.campaignCtaText ?? DEFAULT_SITE_SETTINGS.campaignCtaText,
    campaignImageUrl: raw?.campaignImageUrl ?? DEFAULT_SITE_SETTINGS.campaignImageUrl,
    brandStoryHeading: raw?.brandStoryHeading ?? DEFAULT_SITE_SETTINGS.brandStoryHeading,
    brandStoryBody: raw?.brandStoryBody ?? DEFAULT_SITE_SETTINGS.brandStoryBody,
    newsletterHeading: raw?.newsletterHeading ?? DEFAULT_SITE_SETTINGS.newsletterHeading,
    newsletterSubheading: raw?.newsletterSubheading ?? DEFAULT_SITE_SETTINGS.newsletterSubheading,
    newsletterCtaText: raw?.newsletterCtaText ?? DEFAULT_SITE_SETTINGS.newsletterCtaText,
    themeConfig: resolveThemeConfig(raw?.themeConfig),
    carouselSlides: normalizeCarouselSlides(raw?.carouselSlides),
    sizeChart: raw?.sizeChart?.length ? raw.sizeChart : DEFAULT_SITE_SETTINGS.sizeChart,
  };
}

function getPreviewFallbackCatalog(): {
  categories: { id: string; name: string; slug: string; description: string | null; imageUrl: string | null; sortOrder: number; isActive: boolean; createdAt: Date; updatedAt: Date }[];
  collections: { id: string; name: string; slug: string; description: string | null; bannerImageUrl: string | null; isFeatured: boolean; sortOrder: number; isActive: boolean; createdAt: Date; updatedAt: Date }[];
  products: ProductWithRelations[];
} {
  const now = new Date();
  const categories = SEED_CATEGORIES.map((c, idx) => ({
    id: `preview-cat-${idx + 1}`,
    name: c.name,
    slug: c.slug,
    description: c.description,
    imageUrl: c.imageUrl,
    sortOrder: c.sortOrder,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }));
  const catMap = new Map(categories.map((c) => [c.slug, c]));

  const collections = SEED_COLLECTIONS.map((col, idx) => ({
    id: `preview-col-${idx + 1}`,
    name: col.name,
    slug: col.slug,
    description: col.description,
    bannerImageUrl: col.bannerImageUrl,
    isFeatured: col.isFeatured,
    sortOrder: col.sortOrder,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }));

  const products: ProductWithRelations[] = SEED_PRODUCTS.map((p, idx) => {
    const category = catMap.get(p.categorySlug) ?? categories[0];
    const productId = `preview-prod-${idx + 1}`;
    const colorList = p.colors as { name: string; hex: string; code?: string; imageUrl?: string }[];
    const colorImages = colorList
      .filter((c) => Boolean(c.imageUrl))
      .map((c, cIdx) => ({
        id: `preview-img-${idx + 1}-${cIdx + 1}`,
        productId,
        url: c.imageUrl!,
        publicId: null,
        alt: c.name,
        sortOrder: cIdx,
        isPrimary: cIdx === 0,
        createdAt: now,
      }));
    const productImages = colorImages.length
      ? colorImages
      : [
          {
            id: `preview-img-${idx + 1}`,
            productId,
            url: p.image,
            publicId: null,
            alt: p.name,
            sortOrder: 0,
            isPrimary: true,
            createdAt: now,
          },
        ];

    const multiColor = colorList.length > 1;
    const productVariants = colorList.flatMap((c, cIdx) =>
      p.sizes.map((size, sIdx) => {
        const sizeCode = size.replace(/[^A-Z0-9]/gi, "");
        const colorCode = c.code || c.name.replace(/[^A-Z0-9]/gi, "").slice(0, 3).toUpperCase();
        return {
          id: `preview-var-${idx + 1}-${cIdx + 1}-${sIdx + 1}`,
          productId,
          size,
          color: c.name,
          colorHex: c.hex,
          sku: multiColor ? `${p.sku}-${colorCode}-${sizeCode}` : `${p.sku}-${sizeCode}`,
          stock: 15,
          priceOverride: null,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };
      }),
    );

    return {
      id: productId,
      name: p.name,
      slug: p.slug,
      shortDescription: p.shortDescription,
      description: p.description,
      price: p.price,
      compareAtPrice: p.compareAtPrice ?? null,
      sku: p.sku,
      fabric: p.fabric,
      fit: p.fit,
      washCare: p.washCare,
      tags: p.tags,
      collectionSlugs: p.collectionSlugs,
      isFeatured: p.isFeatured,
      isBestseller: p.isBestseller,
      isNewArrival: p.isNewArrival,
      isWardrobeItem: p.isWardrobeItem,
      wardrobeImageUrl: p.wardrobeImageUrl ?? null,
      wardrobeImagePid: null,
      wardrobeOrder: p.wardrobeOrder ?? idx + 1,
      garmentType: p.garmentType ?? "TSHIRT",
      wardrobeScale: p.wardrobeScale ?? 1.0,
      wardrobeOffsetY: p.wardrobeOffsetY ?? 0,
      hangerStyle: p.hangerStyle ?? "BLACK",
      isActive: true,
      seoTitle: p.name,
      seoDescription: p.shortDescription,
      categoryId: category.id,
      category,
      images: productImages,
      variants: productVariants,
      createdAt: now,
      updatedAt: now,
    };
  });

  return { categories, collections, products };
}

async function runStorefrontCached<T>(keyParts: string[], fn: () => Promise<T>): Promise<T> {
  if (!isDatabaseConfigured()) {
    return fn();
  }
  try {
    return await unstable_cache(fn, keyParts, {
      tags: ["storefront"],
      revalidate: 300,
    })();
  } catch (err) {
    if (err instanceof Error && /incrementalCache/i.test(err.message)) {
      return fn();
    }
    throw err;
  }
}

export const getPublicSiteSettings = cache(async (): Promise<PublicSiteSettings> => {
  if (!isDatabaseConfigured()) {
    return toPublicSettings(null);
  }
  try {
    const settings = await runStorefrontCached(["storefront-site-settings"], async () => {
      return prisma.siteSettings.findUnique({ where: { key: "default" } });
    });
    return toPublicSettings(settings);
  } catch {
    return toPublicSettings(null);
  }
});

export const getLayoutNavigation = cache(async () => {
  const fallbackCategories = SEED_CATEGORIES.map((c) => ({ name: c.name, slug: c.slug }));
  const fallbackCollections = SEED_COLLECTIONS.map((c) => ({ name: c.name, slug: c.slug }));

  if (!isDatabaseConfigured()) {
    return { categories: fallbackCategories, collections: fallbackCollections };
  }

  try {
    return await runStorefrontCached(["storefront-layout-nav"], async () => {
      const [dbCats, dbCols] = await Promise.all([
        prisma.category.findMany({
          where: { isActive: true },
          select: { name: true, slug: true },
          orderBy: { sortOrder: "asc" },
        }),
        prisma.collection.findMany({
          where: { isActive: true },
          select: { name: true, slug: true },
          orderBy: { sortOrder: "asc" },
        }),
      ]);
      const categories = dbCats.length
        ? dbCats.filter((c) => c.slug !== "puff-print-t-shirts")
        : fallbackCategories;
      const collections = dbCols.length ? dbCols : fallbackCollections;
      return { categories, collections };
    });
  } catch {
    return { categories: fallbackCategories, collections: fallbackCollections };
  }
});

export const getHomepageData = cache(async () => {
  const settings = await getPublicSiteSettings();

  if (!isDatabaseConfigured()) {
    const preview = getPreviewFallbackCatalog();
    return {
      dbConnected: false,
      settings,
      categories: preview.categories,
      collections: preview.collections,
      carouselSlides: resolveHomepageSlides(settings.carouselSlides, preview.products),
      heroProducts: preview.products.filter((p) => p.isFeatured),
      wardrobeProducts: preview.products
        .filter((p) => p.isWardrobeItem)
        .sort((a, b) => a.wardrobeOrder - b.wardrobeOrder),
      newArrivals: preview.products.filter((p) => p.isNewArrival).slice(0, 8),
      bestsellers: preview.products.filter((p) => p.isBestseller).slice(0, 8),
      reviews: [],
    };
  }

  try {
    const { categories, collections, activeProducts, reviews } = await runStorefrontCached(
      ["storefront-homepage-catalog"],
      async () => {
        const [cats, cols, prods, revs] = await Promise.all([
          prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
          prisma.collection.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
          prisma.product.findMany({
            where: { isActive: true },
            include: {
              category: true,
              images: { orderBy: { sortOrder: "asc" } },
              variants: { where: { isActive: true } },
            },
            orderBy: { createdAt: "desc" },
          }),
          prisma.review.findMany({
            where: { isApproved: true },
            include: { product: { select: { name: true, slug: true } } },
            orderBy: { createdAt: "desc" },
            take: 6,
          }),
        ]);
        return { categories: cats, collections: cols, activeProducts: prods, reviews: revs };
      },
    );

    const heroProducts =
      settings.heroProductIds.length > 0
        ? activeProducts.filter((p) => settings.heroProductIds.includes(p.id))
        : activeProducts.filter((p) => p.isFeatured);

    const wardrobeIdSet = new Set(settings.wardrobeProductIds);
    const wardrobeProducts = activeProducts
      .filter(
        (p) =>
          (p.isWardrobeItem || wardrobeIdSet.has(p.id)) &&
          Boolean(p.wardrobeImageUrl || p.images[0]?.url),
      )
      .sort((a, b) => a.wardrobeOrder - b.wardrobeOrder);

    const visibleCategories = categories.filter((c) => c.slug !== "puff-print-t-shirts");

    return {
      dbConnected: true,
      settings,
      categories: visibleCategories,
      collections,
      carouselSlides: resolveHomepageSlides(settings.carouselSlides, activeProducts),
      heroProducts: heroProducts.length ? heroProducts : activeProducts.slice(0, 4),
      wardrobeProducts: wardrobeProducts.length ? wardrobeProducts : activeProducts.slice(0, 6),
      newArrivals: activeProducts.filter((p) => p.isNewArrival).slice(0, 8),
      bestsellers: activeProducts.filter((p) => p.isBestseller).slice(0, 8),
      reviews,
    };
  } catch {
    const preview = getPreviewFallbackCatalog();
    return {
      dbConnected: false,
      settings,
      categories: preview.categories,
      collections: preview.collections,
      carouselSlides: resolveHomepageSlides(settings.carouselSlides, preview.products),
      heroProducts: preview.products.filter((p) => p.isFeatured),
      wardrobeProducts: preview.products
        .filter((p) => p.isWardrobeItem)
        .sort((a, b) => a.wardrobeOrder - b.wardrobeOrder),
      newArrivals: preview.products.filter((p) => p.isNewArrival).slice(0, 8),
      bestsellers: preview.products.filter((p) => p.isBestseller).slice(0, 8),
      reviews: [],
    };
  }
});

export interface ShopFilterParams {
  q?: string;
  category?: string;
  collection?: string;
  size?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sort?: "newest" | "price-asc" | "price-desc" | "bestselling";
  page?: number;
  limit?: number;
}

function queryPreviewShopProducts(params: ShopFilterParams, page: number, limit: number) {
  const preview = getPreviewFallbackCatalog();
  let items = [...preview.products];
  if (params.q) {
    const q = params.q.toLowerCase();
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }
  if (params.category) {
    const catSlug =
      params.category === "puff-print-t-shirts" ? "oversized-t-shirts" : params.category;
    items = items.filter((p) => p.category.slug === catSlug);
  }
  if (params.collection) {
    items = items.filter((p) => p.collectionSlugs.includes(params.collection!));
  }
  if (params.size) {
    items = items.filter((p) => p.variants.some((v) => v.size === params.size && v.stock > 0));
  }
  if (typeof params.minPrice === "number") {
    items = items.filter((p) => p.price >= params.minPrice!);
  }
  if (typeof params.maxPrice === "number") {
    items = items.filter((p) => p.price <= params.maxPrice!);
  }
  if (params.inStockOnly) {
    items = items.filter((p) => p.variants.some((v) => v.stock > 0));
  }
  if (params.sort === "price-asc") items.sort((a, b) => a.price - b.price);
  else if (params.sort === "price-desc") items.sort((a, b) => b.price - a.price);
  else if (params.sort === "bestselling")
    items.sort((a, b) => Number(b.isBestseller) - Number(a.isBestseller));

  const total = items.length;
  const paged = items.slice((page - 1) * limit, page * limit);
  return {
    products: paged,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    categories: preview.categories,
    collections: preview.collections,
  };
}

function getPreviewProductBySlug(slug: string) {
  const preview = getPreviewFallbackCatalog();
  const product = preview.products.find((p) => p.slug === slug) ?? null;
  if (!product) return null;
  return {
    product,
    reviews: [],
    relatedProducts: preview.products
      .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
      .slice(0, 4),
  };
}

export const queryShopProducts = cache(async (params: ShopFilterParams) => {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(48, Math.max(1, params.limit ?? 12));

  if (!isDatabaseConfigured()) {
    return queryPreviewShopProducts(params, page, limit);
  }

  const cacheKey = JSON.stringify({
    q: params.q?.trim().toLowerCase() || "",
    category: params.category || "",
    collection: params.collection || "",
    size: params.size || "",
    minPrice: typeof params.minPrice === "number" ? params.minPrice : null,
    maxPrice: typeof params.maxPrice === "number" ? params.maxPrice : null,
    inStockOnly: Boolean(params.inStockOnly),
    sort: params.sort || "newest",
    page,
    limit,
  });

  try {
    return await runStorefrontCached(["storefront-shop-products", cacheKey], async () => {
      const [allCategories, collections] = await Promise.all([
        prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
        prisma.collection.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
      ]);
      const categories = allCategories.filter((c) => c.slug !== "puff-print-t-shirts");

      const where: Prisma.ProductWhereInput = { isActive: true };

      if (params.q?.trim()) {
        const q = params.q.trim();
        where.OR = [
          { name: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
          { tags: { has: q.toLowerCase() } },
        ];
      }

      if (params.category) {
        const requestedSlug =
          params.category === "puff-print-t-shirts" ? "oversized-t-shirts" : params.category;
        const cat = allCategories.find((c) => c.slug === requestedSlug);
        const legacyPuffCat =
          requestedSlug === "oversized-t-shirts"
            ? allCategories.find((c) => c.slug === "puff-print-t-shirts")
            : null;
        if (cat && legacyPuffCat) {
          where.categoryId = { in: [cat.id, legacyPuffCat.id] };
        } else if (cat) {
          where.categoryId = cat.id;
        } else {
          return { products: [], total: 0, page, totalPages: 1, categories, collections };
        }
      }

      if (params.collection) {
        where.collectionSlugs = { has: params.collection };
      }

      if (typeof params.minPrice === "number" || typeof params.maxPrice === "number") {
        where.price = {
          ...(typeof params.minPrice === "number" ? { gte: params.minPrice } : {}),
          ...(typeof params.maxPrice === "number" ? { lte: params.maxPrice } : {}),
        };
      }

      if (params.size || params.inStockOnly) {
        where.variants = {
          some: {
            isActive: true,
            ...(params.size ? { size: params.size } : {}),
            ...(params.inStockOnly ? { stock: { gt: 0 } } : {}),
          },
        };
      }

      const orderBy: Prisma.ProductOrderByWithRelationInput[] =
        params.sort === "price-asc"
          ? [{ price: "asc" }]
          : params.sort === "price-desc"
            ? [{ price: "desc" }]
            : params.sort === "bestselling"
              ? [{ isBestseller: "desc" }, { createdAt: "desc" }]
              : [{ isNewArrival: "desc" }, { createdAt: "desc" }];

      const [products, total] = await Promise.all([
        prisma.product.findMany({
          where,
          include: {
            category: true,
            images: { orderBy: { sortOrder: "asc" } },
            variants: { where: { isActive: true } },
          },
          orderBy,
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.product.count({ where }),
      ]);

      return {
        products,
        total,
        page,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        categories,
        collections,
      };
    });
  } catch {
    return queryPreviewShopProducts(params, page, limit);
  }
});

export const getProductBySlug = cache(async (slug: string) => {
  if (!isDatabaseConfigured()) {
    return getPreviewProductBySlug(slug);
  }

  try {
    return await runStorefrontCached(["storefront-product", slug], async () => {
      const product = await prisma.product.findUnique({
        where: { slug },
        include: {
          category: true,
          images: { orderBy: { sortOrder: "asc" } },
          variants: { where: { isActive: true } },
        },
      });

      if (!product || !product.isActive) return null;

      const [reviews, relatedProducts] = await Promise.all([
        prisma.review.findMany({
          where: { productId: product.id, isApproved: true },
          orderBy: { createdAt: "desc" },
        }),
        prisma.product.findMany({
          where: {
            isActive: true,
            categoryId: product.categoryId,
            id: { not: product.id },
          },
          include: {
            category: true,
            images: { orderBy: { sortOrder: "asc" } },
            variants: { where: { isActive: true } },
          },
          take: 4,
        }),
      ]);

      return { product, reviews, relatedProducts };
    });
  } catch {
    return getPreviewProductBySlug(slug);
  }
});

export const getPolicyBySlug = cache(async (slug: string) => {
  const settings = await getPublicSiteSettings();
  const fallback = DEFAULT_POLICIES.find((p) => p.slug === slug) ?? null;

  if (!isDatabaseConfigured()) {
    return { policy: fallback, settings };
  }

  try {
    const dbPolicy = await runStorefrontCached(["storefront-policy", slug], async () => {
      return prisma.policyPage.findUnique({ where: { slug } });
    });
    return { policy: dbPolicy ?? fallback, settings };
  } catch {
    return { policy: fallback, settings };
  }
});

export function interpolatePolicyText(text: string, settings: PublicSiteSettings): string {
  const replacements: Record<string, string> = {
    "{{legalBusinessName}}":
      settings.legalBusinessName?.trim() || "[Legal Business Name — Pending Admin Configuration]",
    "{{officialEmail}}":
      settings.officialEmail?.trim() || "[Official Support Email — Pending Admin Configuration]",
    "{{contactPhone}}":
      settings.contactPhone?.trim() || "[Support Phone — Pending Admin Configuration]",
    "{{registeredAddress}}":
      settings.registeredAddress?.trim() || "[Registered Address — Pending Admin Configuration]",
    "{{supportHours}}":
      settings.supportHours?.trim() || "[Support Hours — Pending Admin Configuration]",
    "{{governingJurisdiction}}":
      settings.governingJurisdiction?.trim() || "[Jurisdiction — Pending Admin Configuration]",
    "{{returnWindowDays}}":
      typeof settings.returnWindowDays === "number" && settings.returnWindowDays > 0
        ? `${settings.returnWindowDays} days from delivery`
        : "[Return Window — Pending Admin Configuration]",
    "{{refundProcessingDays}}":
      settings.refundProcessingDays?.trim() || "[Refund Timeline — Pending Admin Configuration]",
    "{{estimatedProcessingDays}}":
      settings.estimatedProcessingDays?.trim() || "[Order Processing Time — Pending Admin Configuration]",
    "{{estimatedDeliveryDays}}":
      settings.estimatedDeliveryDays?.trim() || "[Delivery Estimate — Pending Admin Configuration]",
    "{{shippingCharge}}": `₹${Math.round(settings.shippingCharge)}`,
    "{{freeShippingThreshold}}": `₹${Math.round(settings.freeShippingThreshold)}`,
  };

  let out = text;
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value);
  }
  return out;
}
