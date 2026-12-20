"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { formatINR } from "@/lib/utils/format";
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
    <section className="bg-white border-b border-[#E4EAF2]">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-16 sm:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-10 border-b border-[#E4EAF2]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1677FF] mb-2">
              03 / Silhouettes
            </p>
            <h2 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl uppercase tracking-[0.04em] text-[#07111F]">
              Shop by Category
            </h2>
          </div>
          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#07111F] hover:text-[#1677FF] transition-colors"
          >
            Explore Catalog <ArrowRight className="w-3.5 h-3.5" />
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
                className="group block rounded-none overflow-hidden bg-[#07111F]"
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
                  <div className="absolute bottom-5 left-5 right-5 text-white">
                    <h3 className="font-display font-bold text-base sm:text-lg uppercase tracking-[0.04em] leading-snug">
                      {cat.name}
                    </h3>
                    <span className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/75 group-hover:text-[#318BFF] transition-colors">
                      Shop <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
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
    <section
      aria-label="The TGD World Campaign"
      className="relative w-full min-h-[520px] sm:min-h-[600px] lg:min-h-[640px] overflow-hidden bg-black text-white flex flex-col justify-between"
    >
      {/* Full-Bleed Campaign Background (object-top keeps models' faces visible) */}
      <Image
        src={settings.campaignImageUrl || "/images/campaign/tgd-world-v2.jpg"}
        alt="THE GOKU DRIP Campaign"
        fill
        sizes="100vw"
        className="object-cover object-top"
      />

      {/* Editorial Scrims for Contrast (fades seamlessly into #000000 footer) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/90 via-black/50 to-black/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/40"
      />

      {/* Top Hairline Metadata Strip */}
      <div className="relative z-10 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 pt-8 sm:pt-10">
        <div className="flex items-center justify-between pb-4 border-b border-white/15">
          <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55">
            05 / The TGD World
          </span>
          <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-[0.2em] text-white/60">
            Anime-Inspired Streetwear
          </span>
        </div>
      </div>

      {/* Bottom Editorial Headline + Dual Sharp CTAs */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 pb-12 sm:pb-16 pt-20 flex flex-col lg:flex-row lg:items-end justify-between gap-8"
      >
        <div className="max-w-2xl space-y-3">
          <h2 className="font-display font-bold text-2xl sm:text-4xl lg:text-5xl uppercase tracking-[0.03em] leading-[0.98] text-white">
            {settings.campaignHeading}
          </h2>
          <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-xl">
            {settings.campaignSubheading}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href="/collections/anime-collection"
            className="rounded-none bg-white text-black hover:bg-white/85 px-8 py-4 text-xs font-bold uppercase tracking-[0.15em] inline-flex items-center gap-2 transition-colors"
          >
            {settings.campaignCtaText}
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/shop"
            className="rounded-none border border-white/30 bg-black/40 backdrop-blur-sm text-white hover:border-white hover:bg-white/10 px-7 py-4 text-xs font-bold uppercase tracking-[0.15em] inline-flex items-center transition-colors"
          >
            Shop All
          </Link>
        </div>
      </motion.div>
    </section>
  );
}

export function FaqSection({ settings }: { settings: PublicSiteSettings }) {
  const prefersReducedMotion = useReducedMotion();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const faqs = [
    {
      q: "How do THE GOKU DRIP oversized tees fit?",
      a: "Our oversized tees feature a relaxed drop-shoulder cut. Check the exact chest, length, and shoulder chart on each product page before selecting your size.",
    },
    {
      q: "What are the shipping charges and free-shipping rules?",
      a:
        settings.shippingCharge <= 0 || settings.freeShippingThreshold <= 0
          ? "Standard shipping is completely FREE on all orders across serviceable Indian PIN codes—there are no shipping charges or minimum order requirements."
          : `Orders at or above ${formatINR(settings.freeShippingThreshold)} ship FREE across serviceable Indian PIN codes. Orders below ${formatINR(settings.freeShippingThreshold)} carry a flat shipping fee of ${formatINR(settings.shippingCharge)}.`,
    },
    {
      q: "Can I track my order without creating an account?",
      a: "Yes. Visit Track My Order and enter your TGD order number along with the email address used at checkout.",
    },
    {
      q: "How do returns and size exchanges work?",
      a: "Garments must be unworn, unwashed, and include all original brand tags and packaging. Full rules are documented on our Return Policy and Refund Policy pages.",
    },
    {
      q: "How do I wash graphic and puff-print tees?",
      a: "Machine wash cold inside-out with mild detergent, dry in shade, and never iron directly over screen or puff prints.",
    },
  ];

  return (
    <section
      aria-label="Frequently Asked Questions"
      className="sticky top-16 z-0 bg-white border-t border-[#E4EAF2]"
    >
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        <div className="lg:col-span-4 space-y-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1677FF]">
            04 / Frequently Asked
          </p>
          <h2 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl uppercase tracking-[0.04em] text-[#07111F]">
            Questions &amp; Care
          </h2>
          <p className="text-sm text-[#7D8795] leading-relaxed max-w-sm">
            Sizing, shipping, order tracking, and garment care essentials.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-5">
            <Link
              href="/faqs"
              className="text-xs font-bold uppercase tracking-[0.14em] text-[#07111F] hover:text-[#1677FF] inline-flex items-center gap-1.5 transition-colors"
            >
              All FAQs <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/contact-us"
              className="text-xs font-bold uppercase tracking-[0.14em] text-[#7D8795] hover:text-[#07111F] transition-colors"
            >
              Contact Support
            </Link>
          </div>
        </div>

        <div className="lg:col-span-8 border-y border-[#E4EAF2] divide-y divide-[#E4EAF2]">
          {faqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full py-5 flex items-center justify-between gap-6 text-left group"
                >
                  <span className="text-sm sm:text-[15px] font-semibold text-[#07111F] group-hover:text-[#1677FF] transition-colors">
                    {item.q}
                  </span>
                  <span className="flex-shrink-0 text-[#07111F]/60 group-hover:text-[#1677FF] transition-colors">
                    {isOpen ? (
                      <Minus className="w-4 h-4" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={prefersReducedMotion ? undefined : { height: 0, opacity: 0 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="pb-5 pr-10 text-sm text-[#7D8795] leading-relaxed">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
