import type { Metadata } from "next";
import React from "react";
import { notFound } from "next/navigation";
import { queryShopProducts } from "@/lib/services/storefront";
import { ShopCatalogClient } from "@/components/products/ShopCatalogClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const label = slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    title: `${label} Collection`,
    description: `Shop ${label} streetwear drops at THE GOKU DRIP.`,
  };
}

export default async function CollectionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const getStr = (k: string) => (typeof sp[k] === "string" ? sp[k] : "");
  const sortRaw = getStr("sort");
  const sort =
    sortRaw === "price-asc" || sortRaw === "price-desc" || sortRaw === "bestselling"
      ? sortRaw
      : "newest";

  const data = await queryShopProducts({
    q: getStr("q") || undefined,
    category: getStr("category") || undefined,
    collection: slug,
    size: getStr("size") || undefined,
    minPrice: getStr("minPrice") ? Number(getStr("minPrice")) : undefined,
    maxPrice: getStr("maxPrice") ? Number(getStr("maxPrice")) : undefined,
    inStockOnly: getStr("inStock") === "true",
    sort,
    page: getStr("page") ? Number(getStr("page")) : 1,
    limit: 12,
  });

  const currentCol = data.collections.find((c) => c.slug === slug);
  if (!currentCol) {
    notFound();
  }

  return (
    <div className="bg-[var(--theme-bg)]">
      <ShopCatalogClient
        products={data.products}
        total={data.total}
        page={data.page}
        totalPages={data.totalPages}
        categories={data.categories}
        collections={data.collections}
        basePath={`/collections/${slug}`}
        initialFilters={{
          q: getStr("q"),
          category: getStr("category"),
          collection: slug,
          size: getStr("size"),
          minPrice: getStr("minPrice"),
          maxPrice: getStr("maxPrice"),
          inStock: getStr("inStock") === "true",
          sort,
        }}
      />
    </div>
  );
}
