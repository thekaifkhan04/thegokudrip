import React from "react";
import { getHomepageData } from "@/lib/services/storefront";
import { FeaturedCarousel } from "@/components/home/FeaturedCarousel";
import { InteractiveWardrobe } from "@/components/wardrobe/InteractiveWardrobe";
import { LatestDropsSection } from "@/components/home/LatestDropsSection";
import {
  CampaignWorldSection,
  ShopByCategorySection,
} from "@/components/home/HomepageSections";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getHomepageData();

  return (
    <>
      {!data.dbConnected && (
        <div className="bg-[#07111F] text-white/85 text-xs px-4 py-2 text-center border-b border-white/10">
          Preview Mode: Connect MongoDB Atlas (`DATABASE_URL`) and run `npm run db:seed` to manage live catalog &amp; orders.
        </div>
      )}

      {/* SECTION 2: THREE-SLIDE FEATURED PRODUCT / PROMOTIONAL CAROUSEL */}
      <FeaturedCarousel slides={data.carouselSlides} settings={data.settings} />

      {/* Subsequent sections scroll up and override on top of the sticky hero */}
      <div
        id="tgd-post-hero"
        className="relative z-10 bg-[var(--theme-bg)] shadow-[0_-24px_60px_rgba(7,17,31,0.22)]"
      >
        {/* SECTION 3: THE TGD INTERACTIVE DIGITAL WARDROBE */}
        <InteractiveWardrobe products={data.wardrobeProducts} settings={data.settings} />

        {/* SECTION 4: NEW ARRIVALS AND BESTSELLERS */}
        <LatestDropsSection
          newArrivals={data.newArrivals}
          bestsellers={data.bestsellers}
        />

        {/* SECTION 5: SHOP BY CATEGORY */}
        <ShopByCategorySection categories={data.categories} />

        {/* SECTION 6: ONE PREMIUM TGD CAMPAIGN SECTION */}
        <CampaignWorldSection settings={data.settings} />
      </div>
    </>
  );
}
