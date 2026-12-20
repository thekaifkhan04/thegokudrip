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
    <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
        <h2 className="tgd-display-section text-[var(--theme-text)]">
          THE LATEST FROM TGD
        </h2>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Product collections"
            className="inline-flex rounded-[12px] p-1 bg-[var(--theme-surface)] border border-[var(--theme-border)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "new"}
              onClick={() => setActiveTab("new")}
              className={`px-4 py-2 rounded-[9px] text-xs font-semibold transition-colors ${
                activeTab === "new"
                  ? "bg-[var(--theme-button-bg)] text-[var(--theme-button-text)]"
                  : "text-[var(--theme-muted)] hover:text-[var(--theme-text)]"
              }`}
            >
              New Arrivals
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "bestsellers"}
              onClick={() => setActiveTab("bestsellers")}
              className={`px-4 py-2 rounded-[9px] text-xs font-semibold transition-colors ${
                activeTab === "bestsellers"
                  ? "bg-[var(--theme-button-bg)] text-[var(--theme-button-text)]"
                  : "text-[var(--theme-muted)] hover:text-[var(--theme-text)]"
              }`}
            >
              Bestsellers
            </button>
          </div>

          <Link
            href="/shop"
            className="tgd-btn-secondary px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
          >
            View All Products <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {products.slice(0, 8).map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}
