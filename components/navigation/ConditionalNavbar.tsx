"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { PublicSiteSettings } from "@/lib/services/storefront";
import { Navbar } from "./Navbar";

interface NavLinkItem {
  name: string;
  slug: string;
}

/**
 * Rendered exclusively on the homepage ("/") route group.
 * Never renders inline at the top of the document; only slides in as a fixed bar
 * once the visitor actually scrolls past the full-screen Hero onto #tgd-post-hero.
 */
export function HomeScrollNavbar({
  settings,
  categories,
  collections,
}: {
  settings: PublicSiteSettings;
  categories: NavLinkItem[];
  collections: NavLinkItem[];
}) {
  const prefersReducedMotion = useReducedMotion();
  const [showOnHome, setShowOnHome] = useState(false);

  useEffect(() => {
    let rafId = 0;
    const checkPosition = () => {
      rafId = 0;
      const target = document.getElementById("tgd-post-hero");
      const campaign = document.getElementById("tgd-campaign-cta");
      if (!target) {
        setShowOnHome(false);
        return;
      }

      const rectTop = target.getBoundingClientRect().top;
      const targetDocTop = rectTop + window.scrollY;
      // Guarantee header never appears at scrollY === 0 or if hero hasn't laid out yet
      const scrolledPastHero = targetDocTop > 200 && window.scrollY >= targetDocTop - 8;
      const postHeroAtTop = rectTop <= 2;
      const campaignAtTop = campaign ? campaign.getBoundingClientRect().top <= 64 : false;
      setShowOnHome(scrolledPastHero && postHeroAtTop && !campaignAtTop);
    };

    const scheduleCheck = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(checkPosition);
      }
    };

    scheduleCheck();
    window.addEventListener("scroll", scheduleCheck, { passive: true });
    window.addEventListener("resize", scheduleCheck, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleCheck);
      window.removeEventListener("resize", scheduleCheck);
    };
  }, []);

  return (
    <AnimatePresence>
      {showOnHome && (
        <motion.div
          key="scrolled-home-navbar"
          initial={prefersReducedMotion ? { opacity: 0 } : { y: "-100%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { y: "-100%", opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="fixed top-0 inset-x-0 z-40"
        >
          <Navbar
            settings={settings}
            categories={categories}
            collections={collections}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const ConditionalNavbar = HomeScrollNavbar;
