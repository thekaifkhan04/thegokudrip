"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { Menu, Search, ShoppingBag, X } from "lucide-react";
import type { PublicSiteSettings, ResolvedCarouselSlide } from "@/lib/services/storefront";
import { useStore } from "@/store/store-context";
import { triggerMenuPageTransition } from "@/components/navigation/RouteTransitionOverlay";
import { SpinText } from "@/components/navigation/SpinText";
import { SlideMedia } from "./SlideMedia";

const HERO_MENU_ITEMS = [
  { label: "Home", href: "/" },
  { label: "Shop All", href: "/shop" },
  { label: "Latest Drops", href: "/collections/latest-drops" },
  { label: "Collections", href: "/collections" },
  { label: "About Us", href: "/about-us" },
  { label: "Account", href: "/account" },
];

interface SearchResultItem {
  id: string;
  name: string;
  slug: string;
  price: number;
  images?: { url: string; isPrimary?: boolean }[];
}

interface LeavingSlideState {
  index: number;
  pivot: "left" | "right";
  transitionKey: number;
}

function HeroSlideContent({
  slide,
  idx,
  isActive,
  mediaScale,
}: {
  slide: ResolvedCarouselSlide;
  idx: number;
  isActive: boolean;
  mediaScale?: MotionValue<number>;
}) {
  const product = slide.product;
  const displayAlt =
    slide.heading || product?.name || `THE GOKU DRIP Featured Slide ${idx + 1}`;
  const displayMedia =
    slide.imageUrl ||
    product?.images.find((i) => i.isPrimary)?.url ||
    product?.images[0]?.url ||
    "/images/products/goku-ronin-tee.webp";

  const heading = slide.heading || product?.name || "THE NEW DROP";
  const subtitle =
    slide.subtitle ||
    slide.promoText ||
    "Authentic Anime-Inspired Streetwear.";
  const ctaLabel = slide.ctaLabel || "SHOP NOW";
  const ctaHref = slide.ctaHref || "/shop";

  return (
    <div
      className="relative w-full h-full select-none overflow-hidden"
      style={{ background: "var(--theme-gradient)" }}
    >
      <motion.div
        style={mediaScale ? { scale: mediaScale } : undefined}
        className="absolute inset-0 w-full h-full will-change-transform origin-center"
      >
        <SlideMedia
          src={displayMedia}
          alt={displayAlt}
          isActive={isActive}
          preload={idx === 0}
          sizes="100vw"
          cutoutPaddingClass="p-6 sm:p-10 lg:p-14"
        />
      </motion.div>

      {/* Subtle Editorial Scrims for Logo/Menu (top) and Headline/CTA (bottom) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#07111F]/45 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07111F]/80 via-[#07111F]/15 to-transparent"
      />

      {/* Bottom Editorial Overlay: Big Headline + Subtitle (Bottom-Left) & CTA (Bottom-Right) */}
      <div className="absolute inset-x-0 bottom-0 z-10 w-full px-5 sm:px-8 lg:px-10 pb-7 sm:pb-9 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
        <div className="max-w-4xl min-w-0">
          <h1 className="font-display font-bold text-white uppercase text-[2rem] sm:text-[3.25rem] lg:text-[4.25rem] leading-[0.98] tracking-[0.02em] drop-shadow-[0_4px_24px_rgba(7,17,31,0.5)]">
            {heading}
          </h1>
          {subtitle && (
            <p className="mt-2.5 sm:mt-3 text-sm sm:text-[15px] text-white/90 font-normal tracking-[0.02em] max-w-xl">
              {subtitle}
            </p>
          )}
        </div>

        <div className="shrink-0">
          <Link
            href={ctaHref}
            className="inline-flex items-center justify-center rounded-none bg-white text-[#07111F] hover:bg-black hover:text-white font-semibold text-xs sm:text-[13px] uppercase tracking-[0.1em] px-8 py-4 shadow-[0_12px_30px_-8px_rgba(7,17,31,0.55)] transition-colors duration-200"
          >
            {ctaLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function FeaturedCarousel({
  slides,
  settings,
  isComingSoon = false,
}: {
  slides: ResolvedCarouselSlide[];
  settings?: PublicSiteSettings;
  isComingSoon?: boolean;
}) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { setIsCartOpen, cartCount } = useStore();
  const [activeIndex, setActiveIndex] = useState(0);
  const [leavingSlide, setLeavingSlide] = useState<LeavingSlideState | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isHeroAtTop, setIsHeroAtTop] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    const checkAuth = () => {
      const isLocal =
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";
      if (isLocal && window.localStorage.getItem("tgd_demo_user") === "true") {
        if (active) setIsSignedIn(true);
        return;
      }
      fetch("/api/auth/me")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active) setIsSignedIn(Boolean(data?.user));
        })
        .catch(() => {
          if (active) setIsSignedIn(false);
        });
    };
    checkAuth();
    window.addEventListener("tgd:auth-changed", checkAuth);
    return () => {
      active = false;
      window.removeEventListener("tgd:auth-changed", checkAuth);
    };
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedNav, setSelectedNav] = useState<{
    href: string;
    label: string;
    deltaY: number;
  } | null>(null);
  const announcements = React.useMemo(() => {
    const base =
      settings?.marqueeEnabled && Array.isArray(settings.marqueeItems)
        ? settings.marqueeItems.map((item) => item.trim()).filter(Boolean)
        : [];
    if (isComingSoon) {
      return ["SHOPPING STARTS SOON — OFFICIAL DROP OPENING SHORTLY", ...base];
    }
    return base;
  }, [settings?.marqueeEnabled, settings?.marqueeItems, isComingSoon]);
  const touchStartX = useRef<number | null>(null);
  const transitionCounter = useRef(0);
  const heroContainerRef = useRef<HTMLDivElement | null>(null);
  const [heroHeight, setHeroHeight] = useState(800);

  const { scrollY } = useScroll();
  const heroScale = useTransform(scrollY, [0, heroHeight], [1.1, 1]);
  const heroShadowOpacity = useTransform(scrollY, [0, heroHeight], [0, 0.62]);

  useEffect(() => {
    const updateHeight = () => {
      if (heroContainerRef.current) {
        setHeroHeight(heroContainerRef.current.offsetHeight || window.innerHeight || 800);
      }
    };
    updateHeight();
    window.addEventListener("resize", updateHeight, { passive: true });
    return () => window.removeEventListener("resize", updateHeight);
  }, []);

  const safeSlides = slides.length > 0 ? slides : [];
  const total = safeSlides.length;
  const currentIdx = total > 0 ? activeIndex % total : 0;

  const triggerSlideChange = useCallback(
    (nextIndex: number, pivot: "left" | "right") => {
      if (total <= 1 || nextIndex === currentIdx) return;
      if (!prefersReducedMotion) {
        transitionCounter.current += 1;
        setLeavingSlide({
          index: currentIdx,
          pivot,
          transitionKey: transitionCounter.current,
        });
      }
      setActiveIndex(nextIndex);
    },
    [total, currentIdx, prefersReducedMotion]
  );

  const goPrev = useCallback(() => {
    if (total <= 1 || menuOpen || searchOpen) return;
    const prevIdx = (currentIdx - 1 + total) % total;
    triggerSlideChange(prevIdx, "right");
  }, [total, menuOpen, searchOpen, currentIdx, triggerSlideChange]);

  const goNext = useCallback(() => {
    if (total <= 1 || menuOpen || searchOpen) return;
    const nextIdx = (currentIdx + 1) % total;
    triggerSlideChange(nextIdx, "left");
  }, [total, menuOpen, searchOpen, currentIdx, triggerSlideChange]);

  const handleOpenMenu = useCallback(() => {
    if (!prefersReducedMotion && !searchOpen) {
      transitionCounter.current += 1;
      setLeavingSlide({
        index: currentIdx,
        pivot: "left",
        transitionKey: transitionCounter.current,
      });
    }
    setSearchOpen(false);
    setSelectedNav(null);
    setMenuOpen(true);
    HERO_MENU_ITEMS.forEach((item) => {
      router.prefetch(item.href);
    });
  }, [currentIdx, prefersReducedMotion, searchOpen, router]);

  const handleCloseMenu = useCallback(() => {
    setMenuOpen(false);
    setSelectedNav(null);
    setIsPaused(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const handleOpenSearch = useCallback(() => {
    if (!prefersReducedMotion && !menuOpen) {
      transitionCounter.current += 1;
      setLeavingSlide({
        index: currentIdx,
        pivot: "left",
        transitionKey: transitionCounter.current,
      });
    }
    setMenuOpen(false);
    setSelectedNav(null);
    setSearchOpen(true);
    router.prefetch("/shop");
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 80);
  }, [currentIdx, prefersReducedMotion, menuOpen, router]);

  const handleCloseSearch = useCallback(() => {
    setSearchOpen(false);
    setIsPaused(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  const navigateWithZoomIn = useCallback(
    (label: string, href: string) => {
      if (!prefersReducedMotion) {
        triggerMenuPageTransition({ label });
      }
      setMenuOpen(false);
      setSearchOpen(false);
      setSelectedNav(null);
      setIsPaused(false);
      router.push(href);
    },
    [prefersReducedMotion, router]
  );

  const handleMenuLinkClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, item: { label: string; href: string }) => {
      e.preventDefault();
      if (selectedNav) return;

      if (prefersReducedMotion) {
        handleCloseMenu();
        router.push(item.href);
        return;
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const itemCenterY = rect.top + rect.height / 2;
      const deltaY = window.innerHeight / 2 - itemCenterY;

      setSelectedNav({ href: item.href, label: item.label, deltaY });

      // After other items fade out & clicked item moves to center, hand off to
      // RouteTransitionOverlay (zoom-out + blur fade) while navigating behind it.
      window.setTimeout(() => {
        triggerMenuPageTransition({ label: item.label });
        setMenuOpen(false);
        setSelectedNav(null);
        setIsPaused(false);
        router.push(item.href);
      }, 300);
    },
    [selectedNav, prefersReducedMotion, handleCloseMenu, router]
  );

  // Live debounced product search while Search dialog is open
  useEffect(() => {
    if (!searchOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `/api/products?q=${encodeURIComponent(trimmed)}&limit=4`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (data?.ok && Array.isArray(data.items)) {
          setSearchResults(data.items);
        }
      } catch {
        // Ignore aborted requests
      } finally {
        setIsSearching(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, searchOpen]);

  // Pause hero transitions once the user starts scrolling and the next section overrides it
  useEffect(() => {
    const updateScrollState = () => {
      const atTop = window.scrollY <= 8;
      setIsHeroAtTop(atTop);
      if (!atTop) {
        setLeavingSlide(null);
      }
    };
    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    return () => window.removeEventListener("scroll", updateScrollState);
  }, []);

  // Auto-advance interval pauses when menu/search is open or when scrolled past top
  useEffect(() => {
    if (total <= 1 || isPaused || menuOpen || searchOpen || !isHeroAtTop || prefersReducedMotion) {
      return;
    }
    const timer = window.setInterval(() => {
      goNext();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [total, isPaused, menuOpen, searchOpen, isHeroAtTop, prefersReducedMotion, goNext]);

  if (total === 0) return null;

  const leavingData = leavingSlide ? safeSlides[leavingSlide.index] : null;
  const logoSrc = settings?.logoUrl || "/brand/tgd-hair-logo-white.png";

  return (
    <section
      aria-label="Featured Promotional Hero"
      aria-roledescription="carousel"
      className="sticky top-0 z-0 w-full overflow-hidden"
    >
      <div
        ref={heroContainerRef}
        tabIndex={0}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && (menuOpen || searchOpen)) {
            if (menuOpen) handleCloseMenu();
            if (searchOpen) handleCloseSearch();
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            goPrev();
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            goNext();
          }
        }}
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const diff = touchStartX.current - endX;
          if (Math.abs(diff) > 45) {
            if (diff > 0) goNext();
            else goPrev();
          }
          touchStartX.current = null;
        }}
        className="relative w-full h-[100svh] min-h-[560px] max-h-[960px] overflow-hidden rounded-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--theme-primary)]"
        style={{ background: "var(--theme-gradient)" }}
      >
        {/* Top Overlay Bar (Fixed over Hero): Menu + Search Top-Left, Box-Free Marquee Center, Logo Top-Right */}
        <div className="absolute inset-x-0 top-0 z-30 w-full px-5 sm:px-8 lg:px-10 pt-5 sm:pt-7 pointer-events-none">
          <div className="flex items-center justify-between gap-4">
            <div className="pointer-events-auto flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={menuOpen ? handleCloseMenu : handleOpenMenu}
                aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={menuOpen}
                className="inline-flex items-center gap-2 rounded-none bg-white text-[#07111F] hover:bg-black hover:text-white px-4 py-2.5 text-xs sm:text-[13px] font-semibold tracking-[0.04em] shadow-[0_8px_24px_-6px_rgba(7,17,31,0.45)] transition-colors duration-200"
              >
                {menuOpen ? (
                  <>
                    <X className="w-4 h-4 stroke-[2]" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Menu className="w-4 h-4 stroke-[2]" />
                    <span>Menu</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={searchOpen ? handleCloseSearch : handleOpenSearch}
                aria-label={searchOpen ? "Close search dialog" : "Open search dialog"}
                aria-expanded={searchOpen}
                className="inline-flex items-center gap-2 rounded-none bg-white text-[#07111F] hover:bg-black hover:text-white px-4 py-2.5 text-xs sm:text-[13px] font-semibold tracking-[0.04em] shadow-[0_8px_24px_-6px_rgba(7,17,31,0.45)] transition-colors duration-200"
              >
                {searchOpen ? (
                  <>
                    <X className="w-4 h-4 stroke-[2]" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4 stroke-[2]" />
                    <span>Search</span>
                  </>
                )}
              </button>
            </div>

            {/* Desktop Top-Center Box-Free Colored Marquee */}
            {announcements.length > 0 && !menuOpen && !searchOpen && (
              <div
                className="hidden lg:block flex-1 max-w-xl mx-4 overflow-hidden"
                style={{
                  maskImage:
                    "linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)",
                  WebkitMaskImage:
                    "linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)",
                }}
                aria-label="Store announcements"
              >
                <div className="tgd-marquee-wrap w-full overflow-hidden">
                  <div
                    className="tgd-marquee-track py-0.5"
                    style={
                      {
                        "--marquee-duration": `${Math.max(10, settings?.marqueeSpeed ?? 28)}s`,
                      } as React.CSSProperties
                    }
                  >
                    {[...announcements, ...announcements, ...announcements].map((item, i) => (
                      <span
                        key={`${i}-${item}`}
                        className="inline-flex items-center gap-3.5 pr-6 text-[11px] font-bold uppercase tracking-[0.2em] text-[#FF4D00] drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)] whitespace-nowrap"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF4D00] animate-pulse flex-shrink-0" />
                        <span>{item}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <Link
              href="/"
              aria-label="THE GOKU DRIP Home"
              className="pointer-events-auto inline-flex items-center flex-shrink-0"
            >
              <Image
                src={logoSrc}
                alt={settings?.brandName || "THE GOKU DRIP"}
                width={130}
                height={48}
                priority
                className="h-9 sm:h-11 w-auto object-contain brightness-0 invert drop-shadow-[0_2px_10px_rgba(7,17,31,0.5)]"
              />
            </Link>
          </div>

          {/* Mobile / Tablet Top Box-Free Colored Marquee */}
          {announcements.length > 0 && !menuOpen && !searchOpen && (
            <div
              className="mt-3 w-full overflow-hidden lg:hidden"
              style={{
                maskImage:
                  "linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)",
                WebkitMaskImage:
                  "linear-gradient(to right, transparent 0%, black 6%, black 94%, transparent 100%)",
              }}
              aria-label="Store announcements"
            >
              <div className="tgd-marquee-wrap w-full overflow-hidden">
                <div
                  className="tgd-marquee-track py-0.5"
                  style={
                    {
                      "--marquee-duration": `${Math.max(10, settings?.marqueeSpeed ?? 28)}s`,
                    } as React.CSSProperties
                  }
                >
                  {[...announcements, ...announcements, ...announcements].map((item, i) => (
                    <span
                      key={`m-${i}-${item}`}
                      className="inline-flex items-center gap-3 pr-5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF4D00] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] whitespace-nowrap"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#FF4D00] animate-pulse flex-shrink-0" />
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Base Layer: Keep all slides mounted & eagerly loaded; active slide sits at z-[1] */}
        {safeSlides.map((slide, idx) => {
          const isActive = idx === currentIdx;
          return (
            <div
              key={slide.id}
              aria-hidden={!isActive || menuOpen || searchOpen}
              className={`absolute inset-0 w-full h-full ${
                isActive ? "opacity-100 z-[1]" : "opacity-0 z-0 pointer-events-none"
              }`}
            >
              <HeroSlideContent
                slide={slide}
                idx={idx}
                isActive={isActive && !menuOpen && !searchOpen}
                mediaScale={prefersReducedMotion ? undefined : heroScale}
              />
            </div>
          );
        })}

        {/* Centered Blurred Menu Layer (sits at z-[12], behind the swinging/dropping hero slide) */}
        <AnimatePresence>
          {menuOpen && (
            <motion.div
              key="centered-hero-menu"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute inset-0 z-[12] flex items-center justify-center bg-[#07111F]/72 backdrop-blur-xl px-6"
              onClick={handleCloseMenu}
            >
              <nav
                aria-label="Hero Navigation Menu"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md text-center"
              >
                <ul className="space-y-3 sm:space-y-4">
                  {HERO_MENU_ITEMS.map((item) => {
                    const resolvedItem =
                      item.href === "/account" && !isSignedIn
                        ? { ...item, label: "Sign In" }
                        : item;
                    const isSelected = selectedNav?.href === resolvedItem.href;
                    const isOtherHidden = Boolean(selectedNav) && !isSelected;

                    return (
                      <motion.li
                        key={resolvedItem.href}
                        animate={{
                          opacity: isOtherHidden ? 0 : 1,
                          y: isSelected ? selectedNav.deltaY : 0,
                        }}
                        transition={{
                          opacity: { duration: 0.16, ease: "easeOut" },
                          y: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                        }}
                      >
                        <Link
                          href={resolvedItem.href}
                          onClick={(e) => handleMenuLinkClick(e, resolvedItem)}
                          className={`group inline-block py-1 font-display text-2xl sm:text-3xl font-bold uppercase tracking-[0.06em] transition-colors ${
                            isSelected
                              ? "text-white"
                              : "text-white/85 hover:text-white"
                          }`}
                        >
                          <SpinText text={resolvedItem.label} />
                        </Link>
                      </motion.li>
                    );
                  })}
                </ul>

                <motion.div
                  animate={{ opacity: selectedNav ? 0 : 1 }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  className="mt-9 flex items-center justify-center gap-3"
                >
                  <button
                    type="button"
                    disabled={Boolean(selectedNav)}
                    onClick={() => {
                      handleCloseMenu();
                      setIsCartOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-2.5 rounded-none bg-white text-[#07111F] hover:bg-white/85 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.14em] transition-colors"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>Bag ({cartCount})</span>
                  </button>

                  <Link
                    href="/track-order"
                    onClick={(e) =>
                      handleMenuLinkClick(e, {
                        label: "Track Order",
                        href: "/track-order",
                      })
                    }
                    className="inline-flex items-center justify-center rounded-none border border-white/25 text-white/85 hover:border-white hover:text-white px-6 py-3.5 text-xs font-bold uppercase tracking-[0.14em] transition-colors"
                  >
                    Track Order
                  </Link>
                </motion.div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Centered Blurred Search Dialog Layer (sits at z-[12], behind the swinging/dropping hero slide) */}
        <AnimatePresence>
          {searchOpen && (
            <motion.div
              key="centered-hero-search"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute inset-0 z-[12] flex items-center justify-center bg-[#07111F]/72 backdrop-blur-xl px-6"
              onClick={handleCloseSearch}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Search Products"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-xl"
              >
                <p className="font-display text-center text-white/80 text-xs uppercase tracking-[0.2em] mb-4">
                  Search The Goku Drip
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = searchQuery.trim();
                    const target = trimmed
                      ? `/shop?q=${encodeURIComponent(trimmed)}`
                      : "/shop";
                    navigateWithZoomIn(trimmed || "Shop All", target);
                  }}
                  className="flex items-stretch border border-white/25 bg-[#07111F]/70"
                >
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search tees, compression, trousers..."
                    className="flex-1 bg-transparent px-5 py-4 text-sm sm:text-base text-white placeholder:text-white/45 focus:outline-none rounded-none"
                  />
                  <button
                    type="submit"
                    className="px-6 sm:px-8 bg-white text-[#07111F] hover:bg-[#1677FF] hover:text-white font-bold text-xs uppercase tracking-[0.14em] rounded-none transition-colors"
                  >
                    Search
                  </button>
                </form>

                {/* Live Search Results or Quick Searches */}
                <div className="mt-5">
                  {searchQuery.trim() ? (
                    <div className="border border-white/15 bg-[#07111F]/65 divide-y divide-white/10">
                      {isSearching ? (
                        <p className="px-5 py-4 text-xs uppercase tracking-[0.12em] text-white/60 text-center">
                          Searching...
                        </p>
                      ) : searchResults.length > 0 ? (
                        searchResults.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              navigateWithZoomIn(item.name, `/product/${item.slug}`)
                            }
                            className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-white/10 transition-colors"
                          >
                            <span className="text-sm font-medium text-white">
                              {item.name}
                            </span>
                            <span className="text-xs font-semibold text-[#318BFF] uppercase tracking-[0.08em]">
                              ₹{item.price}
                            </span>
                          </button>
                        ))
                      ) : (
                        <p className="px-5 py-4 text-xs uppercase tracking-[0.12em] text-white/60 text-center">
                          No matching pieces found — press Enter to view all
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {["Goku Ronin", "Compression", "Trouser", "Oversized"].map(
                        (tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              navigateWithZoomIn(
                                tag,
                                `/shop?q=${encodeURIComponent(tag)}`
                              )
                            }
                            className="px-3.5 py-2 border border-white/20 text-white/80 hover:border-white hover:text-white hover:bg-white/10 text-[11px] font-semibold uppercase tracking-[0.12em] rounded-none transition-colors"
                          >
                            {tag}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Broken-Pin Pendulum Leaving Layer: sits at z-[15] above the menu, swings once and drops away */}
        {leavingSlide && leavingData && !prefersReducedMotion && (
          <motion.div
            key={leavingSlide.transitionKey}
            aria-hidden="true"
            className="absolute inset-0 w-full h-full z-[15] pointer-events-none will-change-transform shadow-[0_24px_60px_rgba(7,17,31,0.55)]"
            style={{
              transformOrigin: leavingSlide.pivot === "left" ? "0% 0%" : "100% 0%",
            }}
            initial={{ rotate: 0, x: "0%", y: "0%", opacity: 1 }}
            animate={
              leavingSlide.pivot === "left"
                ? {
                    rotate: [0, 14, 7, 26],
                    x: ["0%", "0%", "0%", "-6%"],
                    y: ["0%", "0%", "0%", "112%"],
                    opacity: [1, 1, 1, 0.92],
                  }
                : {
                    rotate: [0, -14, -7, -26],
                    x: ["0%", "0%", "0%", "6%"],
                    y: ["0%", "0%", "0%", "112%"],
                    opacity: [1, 1, 1, 0.92],
                  }
            }
            transition={{
              duration: 0.92,
              times: [0, 0.34, 0.58, 1],
              ease: ["easeOut", "easeInOut", "easeIn"],
            }}
            onAnimationComplete={() => {
              setLeavingSlide((curr) =>
                curr?.transitionKey === leavingSlide.transitionKey ? null : curr
              );
            }}
          >
            <HeroSlideContent
              slide={leavingData}
              idx={leavingSlide.index}
              isActive={false}
            />
          </motion.div>
        )}

        {/* Minimal Bottom-Center Progress Bars */}
        {total > 1 && !menuOpen && !searchOpen && (
          <div
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5"
            role="tablist"
            aria-label="Carousel slides"
          >
            {safeSlides.map((s, idx) => {
              const isSelected = idx === currentIdx;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={`Slide ${idx + 1}: ${s.heading}`}
                  onClick={() => {
                    if (idx === currentIdx) return;
                    triggerSlideChange(idx, idx > currentIdx ? "left" : "right");
                  }}
                  className={`h-[2px] rounded-none transition-all duration-200 ${
                    isSelected
                      ? "w-8 bg-white"
                      : "w-3 bg-white/35 hover:bg-white/75"
                  }`}
                />
              );
            })}
          </div>
        )}
        {/* Scroll-linked Shadow Overlay as the next section overrides the hero */}
        {!prefersReducedMotion && (
          <motion.div
            aria-hidden="true"
            style={{ opacity: heroShadowOpacity }}
            className="pointer-events-none absolute inset-0 z-[25] bg-[#07111F]"
          />
        )}
      </div>
    </section>
  );
}
