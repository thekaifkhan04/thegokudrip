"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight } from "lucide-react";
import type { PublicSiteSettings } from "@/lib/services/storefront";

export function ShopByCategorySection({
  categories,
}: {
  categories: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    imageUrl: string | null;
    isActive?: boolean;
  }[];
}) {
  const prefersReducedMotion = useReducedMotion();
  const visible = categories.filter((c) => c.isActive !== false);
  if (!visible.length) return null;

  return (
    <section className="bg-[var(--theme-surface)] border-y border-[var(--theme-border)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <h2 className="tgd-display-section text-[var(--theme-text)]">
            Shop by Category
          </h2>
          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--theme-text)] hover:text-[var(--theme-primary)] transition-colors"
          >
            Explore Catalog <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div
          className={`grid gap-4 sm:gap-6 ${
            visible.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2 lg:grid-cols-4"
          }`}
        >
          {visible.map((cat, idx) => (
            <motion.div
              key={cat.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.35, delay: idx * 0.04 }}
            >
              <Link
                href={`/shop?category=${cat.slug}`}
                className="group block rounded-[16px] overflow-hidden border border-[var(--theme-border)] bg-[var(--theme-bg)] hover:border-[var(--theme-primary)] transition-colors"
              >
                <div className="relative aspect-[4/5] overflow-hidden bg-[#07111F]">
                  <Image
                    src={cat.imageUrl || "/images/products/goku-ronin-tee.webp"}
                    alt={cat.name}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07111F]/80 via-[#07111F]/15 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <h3 className="font-display text-2xl sm:text-3xl tracking-[0.03em] leading-none">
                      {cat.name}
                    </h3>
                    <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#A9D3FF] group-hover:text-white transition-colors">
                      Shop Now <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CampaignWorldSection({ settings }: { settings: PublicSiteSettings }) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-20">
      <div
        className="relative overflow-hidden rounded-[24px] text-white border border-white/10"
        style={{ backgroundColor: "#07111F" }}
      >
        {/* Subtle Electric Blue ambient light */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-[380px] h-[380px] rounded-full bg-[#1677FF]/20 blur-3xl"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center p-6 sm:p-10 lg:p-14">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-6 space-y-5"
          >
            <span className="inline-block rounded-[8px] bg-[#1677FF]/20 border border-[#318BFF]/30 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#A9D3FF]">
              The TGD World
            </span>
            <h2 className="tgd-display-hero">
              {settings.campaignHeading}
            </h2>
            <p className="text-sm sm:text-base text-white/75 leading-relaxed max-w-lg">
              {settings.campaignSubheading}
            </p>
            <div className="pt-2">
              <Link
                href="/collections/anime-collection"
                className="tgd-btn-primary px-7 py-3.5 text-sm inline-flex items-center gap-2"
              >
                {settings.campaignCtaText}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>

          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6"
          >
            <div className="relative aspect-[16/10] rounded-[18px] overflow-hidden border border-white/15 bg-[#0B1F3A]">
              <Image
                src={settings.campaignImageUrl || "/brand/tgd-world-banner.webp"}
                alt="THE GOKU DRIP Campaign"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
