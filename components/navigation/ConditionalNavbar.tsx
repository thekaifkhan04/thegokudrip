"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { PublicSiteSettings } from "@/lib/services/storefront";
import { Navbar } from "./Navbar";

interface NavLinkItem {
  name: string;
  slug: string;
}

/**
 * On the homepage ("/"), keeps the standard Navbar hidden while the full-screen hero
 * is in view and slides it in at the top as soon as the next section (#tgd-post-hero)
 * touches the top of the viewport. On all other routes, renders Navbar normally.
 */
export function ConditionalNavbar({
  settings,
  categories,
  collections,
}: {
  settings: PublicSiteSettings;
  categories: NavLinkItem[];
  collections: NavLinkItem[];
}) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const isHome = pathname === "/";
  const [showOnHome, setShowOnHome] = useState(false);

  useEffect(() => {
    if (!isHome) {
      Promise.resolve().then(() => setShowOnHome(false));
      return;
    }

    let rafId = 0;
    const checkPosition = () => {
      rafId = 0;
      const target = document.getElementById("tgd-post-hero");
      const campaign = document.getElementById("tgd-campaign-cta");
      if (!target) {
        setShowOnHome(window.scrollY > window.innerHeight - 10);
        return;
      }
      const postHeroAtTop = target.getBoundingClientRect().top <= 2;
      const campaignAtTop = campaign ? campaign.getBoundingClientRect().top <= 64 : false;
      setShowOnHome(postHeroAtTop && !campaignAtTop);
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
  }, [isHome]);

  if (!isHome) {
    return (
      <Navbar
        settings={settings}
        categories={categories}
        collections={collections}
      />
    );
  }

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
