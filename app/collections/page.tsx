import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { queryShopProducts } from "@/lib/services/storefront";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Collections",
  description: "Explore curated streetwear drops and anime-inspired collections by THE GOKU DRIP.",
};

export default async function CollectionsPage() {
  const { collections } = await queryShopProducts({ limit: 1 });

  const fallbackImages = [
    "/images/hero/hero-1.jpg",
    "/images/hero/hero-2.jpg",
    "/images/hero/hero-3.jpg",
    "/images/campaign/tgd-world-v2.jpg",
  ];

  return (
    <div className="bg-white text-[#07111F]">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-10 sm:py-14 space-y-10">
        {/* Editorial Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E4EAF2]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
              Archive / {collections.length} Curated Drops
            </p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em] text-[#07111F]">
              Collections
            </h1>
          </div>

          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#07111F] hover:opacity-65 transition-opacity"
          >
            Shop All <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Borderless Editorial Collection Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
          {collections.map((col, idx) => {
            const isLead = idx === 0 && collections.length % 2 === 1;
            const imgSrc =
              col.bannerImageUrl || fallbackImages[idx % fallbackImages.length];

            return (
              <Link
                key={col.id}
                href={`/collections/${col.slug}`}
                className={`group block rounded-none overflow-hidden bg-black text-white ${
                  isLead ? "md:col-span-2" : ""
                }`}
              >
                <div
                  className={`relative overflow-hidden ${
                    isLead ? "aspect-[16/9] md:aspect-[21/9]" : "aspect-[16/10]"
                  }`}
                >
                  <Image
                    src={imgSrc}
                    alt={col.name}
                    fill
                    priority={idx === 0}
                    sizes={isLead ? "100vw" : "(max-width: 768px) 100vw, 50vw"}
                    className="object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

                  <div className="absolute bottom-6 left-6 right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="max-w-xl">
                      <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-white/55 mb-2">
                        0{idx + 1} / Collection
                      </span>
                      <h2 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl uppercase tracking-[0.04em] leading-tight">
                        {col.name}
                      </h2>
                      {col.description && (
                        <p className="text-xs sm:text-sm text-white/75 mt-2 line-clamp-2 max-w-md">
                          {col.description}
                        </p>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/80 group-hover:text-white shrink-0 transition-colors">
                      Explore{" "}
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
