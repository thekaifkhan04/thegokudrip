import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import Image from "next/image";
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
    <div className="bg-[var(--theme-bg)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-14 space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-6 space-y-4">
            <h1 className="tgd-display-page">OUR STORY</h1>
            <p className="text-sm font-semibold text-[var(--theme-text)] leading-relaxed">
              Our journey began with a simple yet powerful vision – to redefine the way men experience fashion.
            </p>
            <p className="text-sm text-[var(--theme-muted)] leading-relaxed">
              Fueled by THE GOKU DRIP isn’t just a brand — it’s a movement.
            </p>
            <p className="text-sm text-[var(--theme-muted)] leading-relaxed">
              Born at the crossroads of anime energy, grind culture, and fearless fashion, THE GOKU DRIP brings you gymwear that works as hard as you do, and streetwear that speaks louder than words. Inspired by the relentless power of Goku and the real-life hustle of modern warriors, we design pieces that help you train, transform, and turn heads.
            </p>
            <p className="text-sm text-[var(--theme-muted)] leading-relaxed">
              From clean cuts to oversized tees, performance fabrics to relaxed fits — everything we drop is made to fuel your journey, both in the gym and beyond.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link href="/shop" className="tgd-btn-primary px-6 py-3 text-xs">
                Explore Products
              </Link>
              <Link href="/contact-us" className="tgd-btn-secondary px-6 py-3 text-xs">
                Contact Support
              </Link>
            </div>
          </div>

          <div className="md:col-span-6 relative aspect-[16/11] rounded-[18px] bg-[#07111F] border border-[var(--theme-border)] overflow-hidden">
            <Image
              src={settings.campaignImageUrl || "/brand/tgd-world-banner.webp"}
              alt="THE GOKU DRIP Brand Banner"
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover"
            />
          </div>
        </div>

        {/* What We Stand For */}
        <div className="rounded-[18px] border border-[var(--theme-border)] bg-[var(--theme-surface)] p-6 sm:p-8 space-y-5">
          <h2 className="font-bold text-lg text-[var(--theme-text)]">
            🥇 What We Stand For:
          </h2>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {STAND_FOR_VALUES.map((value) => (
              <li
                key={value}
                className="flex items-center gap-2.5 rounded-[12px] border border-[var(--theme-border)] bg-[var(--theme-bg)] px-4 py-3 text-sm font-semibold text-[var(--theme-text)]"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--theme-primary)] flex-shrink-0" />
                <span>{value}</span>
              </li>
            ))}
          </ul>
          <div className="pt-1 space-y-0.5 text-sm leading-relaxed">
            <p className="text-[var(--theme-muted)]">
              Join the drip. Unlock your final form.
            </p>
            <p className="font-bold text-[var(--theme-text)]">
              This is THE GOKU DRIP.
            </p>
          </div>
        </div>

        {/* Core Product Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 border-t border-[var(--theme-border)] pt-10">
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
              className="rounded-[16px] border border-[var(--theme-border)] bg-[var(--theme-surface)] p-5 hover:border-[var(--theme-primary)] transition-colors"
            >
              <h3 className="font-bold text-base">{item.title}</h3>
              <p className="text-xs text-[var(--theme-muted)] mt-2 leading-relaxed">{item.desc}</p>
            </Link>
          ))}
        </div>

        {/* Authentic Business Info Block */}
        <div className="rounded-[18px] bg-[var(--theme-surface)] border border-[var(--theme-border)] p-6 sm:p-8 space-y-2 text-sm">
          <h2 className="font-bold text-lg">Brand &amp; Business Information</h2>
          <p>
            <span className="text-[var(--theme-muted)]">Brand Name:</span> {settings.brandName} ({settings.brandIdentity})
          </p>
          <p>
            <span className="text-[var(--theme-muted)]">Website:</span> https://www.thegokudrip.com
          </p>
          {settings.legalBusinessName && (
            <p>
              <span className="text-[var(--theme-muted)]">Legal Business Name:</span> {settings.legalBusinessName}
            </p>
          )}
          {settings.registeredAddress && (
            <p>
              <span className="text-[var(--theme-muted)]">Registered Address:</span> {settings.registeredAddress}
            </p>
          )}
          {settings.officialEmail && (
            <p>
              <span className="text-[var(--theme-muted)]">Official Email:</span> {settings.officialEmail}
            </p>
          )}
          {settings.contactPhone && (
            <p>
              <span className="text-[var(--theme-muted)]">Contact Phone:</span> {settings.contactPhone}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
