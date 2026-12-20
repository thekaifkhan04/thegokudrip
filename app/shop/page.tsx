import type { Metadata } from "next";
import React from "react";
import { queryShopProducts } from "@/lib/services/storefront";
import { ShopCatalogClient } from "@/components/products/ShopCatalogClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shop All Streetwear",
  description:
    "Browse THE GOKU DRIP oversized t-shirts, athletic compression tees, puff print tees, and wide-leg trousers.",
};

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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
    collection: getStr("collection") || undefined,
    size: getStr("size") || undefined,
    minPrice: getStr("minPrice") ? Number(getStr("minPrice")) : undefined,
    maxPrice: getStr("maxPrice") ? Number(getStr("maxPrice")) : undefined,
    inStockOnly: getStr("inStock") === "true",
    sort,
    page: getStr("page") ? Number(getStr("page")) : 1,
    limit: 12,
  });

  return (
    <div className="bg-[var(--theme-bg)]">
      <ShopCatalogClient
        products={data.products}
        total={data.total}
        page={data.page}
        totalPages={data.totalPages}
        categories={data.categories}
        collections={data.collections}
        initialFilters={{
          q: getStr("q"),
          category: getStr("category"),
          collection: getStr("collection"),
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
