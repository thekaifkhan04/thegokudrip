import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { getPublicSiteSettings } from "@/lib/services/storefront";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Our Story — Born at the crossroads of anime energy, grind culture, and fearless fashion, THE GOKU DRIP brings you gymwear and streetwear made to fuel your journey.",
};

const STAND_FOR_VALUES = [
  "Relentless Work Ethic",
  "Bold Self-Expression",
  "Functional Fashion",
  "Authentic Community",
];

export default async function AboutUsPage() {
  const settings = await getPublicSiteSettings();

  return (
    <div className="bg-white text-[#07111F]">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-10 sm:py-16 space-y-16 sm:space-y-24">
        {/* Story Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
                01 / Our Story
              </p>
              <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em] text-[#07111F]">
                Built Different. Worn Different.
              </h1>
            </div>

            <p className="text-sm sm:text-base font-medium text-[#07111F] leading-relaxed">
              Our journey began with a simple yet powerful vision — to redefine the way modern streetwear and training apparel coexist.
            </p>
            <p className="text-sm text-[#7D8795] leading-relaxed">
              Born at the crossroads of anime energy, grind culture, and fearless fashion, {settings.brandName} brings you gymwear that works as hard as you do, and streetwear that speaks louder than words. Inspired by the relentless power of Goku and the real-life hustle of modern warriors, we design pieces that help you train, transform, and turn heads.
            </p>
            <p className="text-sm text-[#7D8795] leading-relaxed">
              From clean cuts to heavyweight oversized tees, performance compression fabrics to wide-leg utility trousers — everything we drop is made to fuel your journey, both in the gym and beyond.
            </p>

            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                href="/shop"
                className="rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center gap-2 transition-colors"
              >
                Explore Products <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/contact-us"
                className="rounded-none border border-[#E4EAF2] bg-white text-[#07111F] hover:border-[#07111F] px-7 py-3.5 text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center transition-colors"
              >
                Contact Support
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 relative aspect-[16/11] rounded-none bg-[#07111F] overflow-hidden">
            <Image
              src={settings.campaignImageUrl || "/images/campaign/tgd-world-v2.jpg"}
              alt="THE GOKU DRIP Brand Banner"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover object-top"
            />
          </div>
        </div>

        {/* What We Stand For */}
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-1.5">
                02 / Principles
              </p>
              <h2 className="font-display font-bold text-lg sm:text-xl uppercase tracking-[0.04em] text-[#07111F]">
                What We Stand For
              </h2>
            </div>
            <p className="text-xs uppercase tracking-[0.12em] text-[#7D8795]">
              Join the drip. Unlock your final form.
            </p>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-y border-[#E4EAF2] divide-y sm:divide-y-0 sm:divide-x divide-[#E4EAF2]">
            {STAND_FOR_VALUES.map((value, idx) => (
              <li
                key={value}
                className="py-6 sm:px-6 first:sm:pl-0 last:sm:pr-0 space-y-2"
              >
                <span className="block font-mono text-[10px] text-[#7D8795]">
                  0{idx + 1}
                </span>
                <span className="block font-display text-sm font-bold uppercase tracking-[0.04em] text-[#07111F]">
                  {value}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Core Product Pillars */}
        <div className="space-y-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-1.5">
              03 / Silhouettes
            </p>
            <h2 className="font-display font-bold text-lg sm:text-xl uppercase tracking-[0.04em] text-[#07111F]">
              Core Pillars
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                title: "Oversized T-shirts",
                desc: "Drop-shoulder heavyweight fits paired with bold anime artwork and raised 3D puff-print graphics.",
                href: "/shop?category=oversized-t-shirts",
              },
              {
                title: "Compression T-shirts",
                desc: "Four-way stretch athletic silhouettes tailored for workouts and muscle definition.",
                href: "/shop?category=compression-t-shirts",
              },
              {
                title: "Oversized Trousers",
                desc: "Wide-leg street-ready trousers built with clean drape and functional comfort.",
                href: "/shop?category=oversized-trousers",
              },
            ].map((item) => (
              <Link
                key={item.title}
                href={item.href}
                className="group rounded-none border border-[#E4EAF2] bg-[#F5F8FC]/60 p-6 hover:border-[#07111F] transition-colors flex flex-col justify-between gap-5"
              >
                <div>
                  <h3 className="font-display font-bold text-sm sm:text-base uppercase tracking-[0.04em] text-[#07111F]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-[13px] text-[#7D8795] mt-2.5 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  Shop <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Authentic Business Info Block */}
        <div className="border-t border-[#E4EAF2] pt-10 grid grid-cols-1 md:grid-cols-12 gap-6 text-xs sm:text-sm">
          <div className="md:col-span-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-1.5">
              04 / Registry
            </p>
            <h2 className="font-display font-bold text-base uppercase tracking-[0.04em] text-[#07111F]">
              Brand Information
            </h2>
          </div>

          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="border border-[#E4EAF2] p-4">
              <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
                Brand Name
              </span>
              <span className="font-semibold text-[#07111F]">
                {settings.brandName} ({settings.brandIdentity})
              </span>
            </div>
            <div className="border border-[#E4EAF2] p-4">
              <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
                Official Website
              </span>
              <span className="font-semibold text-[#07111F]">
                {process.env.NEXT_PUBLIC_SITE_URL || "https://thegokudrip.com"}
              </span>
            </div>
            {settings.legalBusinessName && (
              <div className="border border-[#E4EAF2] p-4">
                <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
                  Legal Business Name
                </span>
                <span className="font-semibold text-[#07111F]">{settings.legalBusinessName}</span>
              </div>
            )}
            {settings.officialEmail && (
              <div className="border border-[#E4EAF2] p-4">
                <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
                  Official Email
                </span>
                <span className="font-semibold text-[#07111F]">{settings.officialEmail}</span>
              </div>
            )}
            {settings.contactPhone && (
              <div className="border border-[#E4EAF2] p-4">
                <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
                  Contact Phone
                </span>
                <span className="font-semibold text-[#07111F]">{settings.contactPhone}</span>
              </div>
            )}
            {settings.registeredAddress && (
              <div className="border border-[#E4EAF2] p-4 sm:col-span-2">
                <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
                  Registered Address
                </span>
                <span className="font-semibold text-[#07111F]">{settings.registeredAddress}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
