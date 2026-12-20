import { NextResponse } from "next/server";
import { queryShopProducts } from "@/lib/services/storefront";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sortRaw = searchParams.get("sort");
  const sort =
    sortRaw === "price-asc" || sortRaw === "price-desc" || sortRaw === "bestselling"
      ? sortRaw
      : "newest";

  const result = await queryShopProducts({
    q: searchParams.get("q") || undefined,
    category: searchParams.get("category") || undefined,
    collection: searchParams.get("collection") || undefined,
    size: searchParams.get("size") || undefined,
    minPrice: searchParams.get("minPrice") ? Number(searchParams.get("minPrice")) : undefined,
    maxPrice: searchParams.get("maxPrice") ? Number(searchParams.get("maxPrice")) : undefined,
    inStockOnly: searchParams.get("inStock") === "true",
    sort,
    page: searchParams.get("page") ? Number(searchParams.get("page")) : 1,
    limit: searchParams.get("limit") ? Number(searchParams.get("limit")) : 12,
  });

  return NextResponse.json({ ok: true, ...result });
}
