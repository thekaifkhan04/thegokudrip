import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import Image from "next/image";
import { queryShopProducts } from "@/lib/services/storefront";
import { formatINR } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Catalog & INR Pricing",
  description:
    "Transparent INR product pricing, shipping fees, and applicable tax information for THE GOKU DRIP apparel.",
};

export default async function PricingCatalogPage() {
  const { products } = await queryShopProducts({ limit: 48, sort: "newest" });

  return (
    <div className="bg-[var(--theme-bg)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-12">
        <div className="overflow-x-auto rounded-[16px] border border-[var(--theme-border)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--theme-surface)] text-xs uppercase tracking-wider font-semibold border-b border-[var(--theme-border)]">
              <tr>
                <th className="p-4">Product</th>
                <th className="p-4">Category</th>
                <th className="p-4">Sizes</th>
                <th className="p-4">MRP</th>
                <th className="p-4">Selling Price (INR)</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--theme-border)]">
              {products.map((p) => {
                const img = p.images[0]?.url || "/images/products/goku-ronin-tee.webp";
                const sizes = p.variants.filter((v) => v.isActive).map((v) => v.size);
                return (
                  <tr key={p.id} className="hover:bg-[var(--theme-surface)]/70">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="relative w-12 h-14 rounded-[10px] bg-[var(--theme-surface)] flex-shrink-0 overflow-hidden">
                          <Image src={img} alt={p.name} fill sizes="48px" className="object-cover" />
                        </div>
                        <div>
                          <Link
                            href={`/product/${p.slug}`}
                            className="font-semibold hover:text-[var(--theme-primary)]"
                          >
                            {p.name}
                          </Link>
                          <p className="text-xs text-[var(--theme-muted)]">SKU: {p.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-xs font-medium">{p.category.name}</td>
                    <td className="p-4 text-xs text-[var(--theme-muted)]">{sizes.join(", ")}</td>
                    <td className="p-4 text-xs text-[var(--theme-muted)]">
                      {p.compareAtPrice ? formatINR(p.compareAtPrice) : "—"}
                    </td>
                    <td className="p-4 font-bold text-base">{formatINR(p.price)}</td>
                    <td className="p-4 text-right">
                      <Link
                        href={`/product/${p.slug}`}
                        className="inline-block tgd-btn-primary px-4 py-2 text-xs"
                      >
                        Select Size
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
