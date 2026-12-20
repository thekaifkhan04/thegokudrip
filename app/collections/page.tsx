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

  return (
    <div className="bg-[var(--theme-bg)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-12 grid grid-cols-1 md:grid-cols-2 gap-6">
        {collections.map((col) => (
          <Link
            key={col.id}
            href={`/collections/${col.slug}`}
            className="group rounded-[18px] border border-[var(--theme-border)] hover:border-[var(--theme-primary)] transition-colors overflow-hidden bg-[#07111F] text-white"
          >
            <div className="relative aspect-[16/9] overflow-hidden">
              <Image
                src={col.bannerImageUrl || "/images/tgd-showcase-stage.webp"}
                alt={col.name}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07111F]/85 via-[#07111F]/25 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6">
                <h2 className="font-display text-3xl sm:text-4xl tracking-[0.03em] leading-none">{col.name}</h2>
                {col.description && (
                  <p className="text-sm text-white/75 mt-1.5 max-w-md">{col.description}</p>
                )}
                <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#A9D3FF]">
                  Explore Collection <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
