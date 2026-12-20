"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductCard } from "@/components/products/ProductCard";
import type { ProductWithRelations } from "@/lib/services/storefront";

export function LatestDropsSection({
  newArrivals,
  bestsellers,
}: {
  newArrivals: ProductWithRelations[];
  bestsellers: ProductWithRelations[];
}) {
  const [activeTab, setActiveTab] = useState<"new" | "bestsellers">("new");

  const rawProducts = activeTab === "new" ? newArrivals : bestsellers;
  if (!newArrivals.length && !bestsellers.length) return null;

  const seenIds = new Set<string>();
  const seenImages = new Set<string>();
  const products = rawProducts.filter((p) => {
    if (seenIds.has(p.id)) return false;
    const primaryUrl = p.images.find((i) => i.isPrimary)?.url ?? p.images[0]?.url ?? "";
    if (primaryUrl && seenImages.has(primaryUrl)) return false;
    seenIds.add(p.id);
    if (primaryUrl) seenImages.add(primaryUrl);
    return true;
  });

  return (
    <section className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-16 sm:py-24 border-b border-[#E4EAF2]">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 mb-10 border-b border-[#E4EAF2]">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1677FF] mb-2">
            02 / Curated Drops
          </p>
          <h2 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl uppercase tracking-[0.04em] text-[#07111F]">
            THE LATEST FROM TGD
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div
            role="tablist"
            aria-label="Product collections"
            className="inline-flex items-center gap-5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "new"}
              onClick={() => setActiveTab("new")}
              className={`relative pb-1.5 text-xs font-bold uppercase tracking-[0.14em] transition-colors ${
                activeTab === "new"
                  ? "text-[#07111F] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#07111F]"
                  : "text-[#7D8795] hover:text-[#07111F]"
              }`}
            >
              New Arrivals
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "bestsellers"}
              onClick={() => setActiveTab("bestsellers")}
              className={`relative pb-1.5 text-xs font-bold uppercase tracking-[0.14em] transition-colors ${
                activeTab === "bestsellers"
                  ? "text-[#07111F] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#07111F]"
                  : "text-[#7D8795] hover:text-[#07111F]"
              }`}
            >
              Bestsellers
            </button>
          </div>

          <Link
            href="/shop"
            className="text-xs font-bold uppercase tracking-[0.14em] text-[#07111F] hover:text-[#1677FF] inline-flex items-center gap-1.5 transition-colors"
          >
            View All <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10">
        {products.slice(0, 8).map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}
