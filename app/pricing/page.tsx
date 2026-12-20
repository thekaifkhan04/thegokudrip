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
    <div className="bg-white text-[#07111F]">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-10 sm:py-14 space-y-8">
        <div className="pb-6 border-b border-[#E4EAF2]">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
            Transparent Catalog
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em]">
            INR Pricing
          </h1>
        </div>

        <div className="overflow-x-auto rounded-none border border-[#E4EAF2]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F5F8FC] text-[10px] uppercase tracking-[0.16em] font-bold text-[#7D8795] border-b border-[#E4EAF2]">
              <tr>
                <th className="p-4">Product</th>
                <th className="p-4">Category</th>
                <th className="p-4">Sizes</th>
                <th className="p-4">MRP</th>
                <th className="p-4">Selling Price (INR)</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4EAF2]">
              {products.map((p) => {
                const img = p.images[0]?.url || "/images/products/goku-ronin-tee.webp";
                const sizes = p.variants.filter((v) => v.isActive).map((v) => v.size);
                return (
                  <tr key={p.id} className="hover:bg-[#F5F8FC]/60 transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="relative w-12 h-14 rounded-none bg-[#F5F8FC] flex-shrink-0 overflow-hidden">
                          <Image src={img} alt={p.name} fill sizes="48px" className="object-cover" />
                        </div>
                        <div>
                          <Link
                            href={`/product/${p.slug}`}
                            className="font-semibold text-[#07111F] hover:opacity-65 transition-opacity"
                          >
                            {p.name}
                          </Link>
                          <p className="text-xs text-[#7D8795]">SKU: {p.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-xs font-medium text-[#07111F]/80">{p.category.name}</td>
                    <td className="p-4 text-xs text-[#7D8795]">{sizes.join(", ")}</td>
                    <td className="p-4 text-xs text-[#7D8795] tabular-nums">
                      {p.compareAtPrice ? formatINR(p.compareAtPrice) : "—"}
                    </td>
                    <td className="p-4 font-bold text-base tabular-nums">{formatINR(p.price)}</td>
                    <td className="p-4 text-right">
                      <Link
                        href={`/product/${p.slug}`}
                        className="inline-block rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors"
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
