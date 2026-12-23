"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ChevronDown,
  Menu,
  Search,
  X,
} from "lucide-react";
import { useStore } from "@/store/store-context";
import { SpinText } from "@/components/navigation/SpinText";
import type { PublicSiteSettings } from "@/lib/services/storefront";

interface NavProps {
  settings: PublicSiteSettings;
  categories: { name: string; slug: string }[];
  collections: { name: string; slug: string }[];
}

export function Navbar({ settings, categories, collections }: NavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    cartCount,
    setIsCartOpen,
    isSearchOpen,
    setIsSearchOpen,
  } = useStore();

  const [megaOpen, setMegaOpen] = useState(false);
  const [hoveredPreview, setHoveredPreview] = useState<{
    title: string;
    subtitle: string;
    image: string;
    href: string;
  } | null>(null);
  const megaCloseTimer = React.useRef<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileShopOpen, setMobileShopOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    const checkAuth = () => {
      const isLocal =
        window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1";
      const hasDemo = isLocal && window.localStorage.getItem("tgd_demo_user") === "true";
      if (hasDemo) {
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
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setIsSearchOpen(false);
    router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
  };

  const openMegaMenu = () => {
    if (megaCloseTimer.current) {
      window.clearTimeout(megaCloseTimer.current);
      megaCloseTimer.current = null;
    }
    setMegaOpen(true);
  };

  const scheduleCloseMegaMenu = () => {
    if (megaCloseTimer.current) {
      window.clearTimeout(megaCloseTimer.current);
    }
    megaCloseTimer.current = window.setTimeout(() => {
      setMegaOpen(false);
      setHoveredPreview(null);
    }, 110);
  };

  const getPreviewMedia = (slug: string, name: string, href: string) => {
    const s = slug.toLowerCase();
    if (s.includes("compression") || s.includes("athletic") || s.includes("gym")) {
      return {
        title: name,
        subtitle: "Second-skin 4-way stretch compression silhouettes.",
        image: "/images/hero/hero-2.jpg",
        href,
      };
    }
    if (s.includes("trouser") || s.includes("pant") || s.includes("bottom") || s.includes("utility")) {
      return {
        title: name,
        subtitle: "320 GSM wide-leg utility drape with signature detailing.",
        image: "/images/hero/hero-3.jpg",
        href,
      };
    }
    return {
      title: name,
      subtitle: "240 GSM heavyweight cut & sew anime-inspired drops.",
      image: "/images/hero/hero-1.jpg",
      href,
    };
  };

  const activePreview = hoveredPreview ?? {
    title: "All TGD Silhouettes",
    subtitle: "Heavyweight oversized tees, athletic compression & utility trousers.",
    image: "/images/hero/hero-1.jpg",
    href: "/shop",
  };

  const navLinkClass = (href: string) => {
    const active = href === "/" ? pathname === "/" : pathname?.startsWith(href);
    return `group inline-flex items-center text-[13px] font-medium tracking-[-0.01em] transition-colors ${
      active ? "text-[#07111F]" : "text-[#07111F]/70 hover:text-[#07111F]"
    }`;
  };

  const hasCategories = categories.length > 0;
  const hasCollections = collections.length > 0;

  return (
    <>
      <header
        style={{ backgroundColor: "var(--theme-header-bg)" }}
        className={`sticky top-0 z-40 w-full text-[var(--theme-text)] backdrop-blur-md transition-shadow duration-200 ${
          scrolled ? "shadow-[0_4px_20px_-10px_rgba(7,17,31,0.1)]" : ""
        }`}
      >
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 h-16 flex items-center justify-between gap-6">
          {/* Left: Mobile Menu Button + Clean Brand Mark + Inline Search Input */}
          <div className="flex items-center gap-5 sm:gap-8 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-none text-[#07111F] hover:opacity-70 transition-opacity"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link href="/" aria-label={settings.brandName} className="flex-shrink-0 group">
              <motion.div
                layoutId="tgd-brand-mark"
                transition={{ type: "spring", stiffness: 210, damping: 24, mass: 0.9 }}
                className="relative h-8 w-8 overflow-hidden"
              >
                <Image
                  src={settings.logoUrl || "/brand/tgd-hair-logo.png"}
                  alt={`${settings.brandName} Logo`}
                  fill
                  sizes="32px"
                  className="object-contain transition-transform duration-300 group-hover:scale-105"
                  preload
                />
              </motion.div>
            </Link>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = searchQuery.trim();
                router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
              }}
              className="hidden sm:flex items-center gap-2.5 w-full max-w-[240px] md:max-w-[280px] h-9 px-3 rounded-none border border-[#E4EAF2] bg-white focus-within:border-[#07111F]/40 transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-[#07111F]/55 flex-shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type to search"
                aria-label="Type to search"
                className="w-full bg-transparent text-[13px] text-[#07111F] placeholder:text-[#07111F]/55 focus:outline-none"
              />
            </form>
          </div>

          {/* Right: Clean Minimal Links + Bag(0) */}
          <div className="flex items-center gap-6 sm:gap-8">
            <nav aria-label="Primary" className="hidden lg:flex items-center gap-7">
              <div
                className="relative flex items-center"
                onMouseEnter={openMegaMenu}
                onMouseLeave={scheduleCloseMegaMenu}
                onFocusCapture={openMegaMenu}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setMegaOpen(false);
                  }
                }}
              >
                <Link
                  href="/shop"
                  aria-expanded={megaOpen}
                  aria-haspopup="true"
                  onClick={() => setMegaOpen(false)}
                  className={navLinkClass("/shop")}
                >
                  <SpinText text="Shop all" />
                </Link>
              </div>

              <Link href="/collections" className={navLinkClass("/collections")}>
                <SpinText text="Collections" />
              </Link>
              <Link href="/about-us" className={navLinkClass("/about-us")}>
                <SpinText text="About us" />
              </Link>
              {isSignedIn && (
                <Link href="/account" className={navLinkClass("/account")}>
                  <SpinText text="Account" />
                </Link>
              )}
            </nav>

            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              aria-label="Search products"
              className="sm:hidden p-1.5 text-[#07111F] hover:opacity-70 transition-opacity"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label={`Shopping Bag (${cartCount})`}
              className="text-[13px] font-medium text-[#07111F] hover:opacity-65 transition-opacity tabular-nums"
            >
              Bag({cartCount})
            </button>

            {!isSignedIn && (
              <Link
                href="/account"
                className="group inline-flex items-center px-4 py-1.5 bg-[#07111F] text-white hover:bg-[#07111F]/85 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors"
              >
                <SpinText text="Sign in" />
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Full-Width Mega Menu Dropdown (slides down from behind z-40 header) */}
      <AnimatePresence>
        {megaOpen && (hasCategories || hasCollections) && (
          <motion.div
            key="fullwidth-mega-menu"
            initial={{ y: "-100%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            exit={{ y: "-100%", opacity: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onMouseEnter={openMegaMenu}
            onMouseLeave={scheduleCloseMegaMenu}
            className="hidden lg:block fixed inset-x-0 top-16 z-30 w-full bg-white text-[#07111F] border-b border-[#E4EAF2] shadow-[0_24px_60px_-16px_rgba(7,17,31,0.16)]"
          >
            <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-8 grid grid-cols-12 gap-8 items-start">
              {/* Left Columns: Categories + Collections */}
              <div className="col-span-7 grid grid-cols-2 gap-8">
                {hasCategories && (
                  <div>
                    <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#7D8795]">
                      Categories
                    </p>
                    <ul className="space-y-1">
                      {categories.map((cat) => {
                        const href = `/shop?category=${cat.slug}`;
                        return (
                          <li key={cat.slug}>
                            <Link
                              href={href}
                              onMouseEnter={() =>
                                setHoveredPreview(getPreviewMedia(cat.slug, cat.name, href))
                              }
                              onClick={() => setMegaOpen(false)}
                              className="group flex items-center justify-between py-2 text-sm font-medium text-[#07111F]/80 hover:text-[#07111F] border-b border-transparent hover:border-[#E4EAF2] transition-colors"
                            >
                              <SpinText text={cat.name} />
                              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {hasCollections && (
                  <div>
                    <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#7D8795]">
                      Collections
                    </p>
                    <ul className="space-y-1">
                      {collections.map((col) => {
                        const href = `/collections/${col.slug}`;
                        return (
                          <li key={col.slug}>
                            <Link
                              href={href}
                              onMouseEnter={() =>
                                setHoveredPreview(getPreviewMedia(col.slug, col.name, href))
                              }
                              onClick={() => setMegaOpen(false)}
                              className="group flex items-center justify-between py-2 text-sm font-medium text-[#07111F]/80 hover:text-[#07111F] border-b border-transparent hover:border-[#E4EAF2] transition-colors"
                            >
                              <SpinText text={col.name} />
                              <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              {/* Right Column: Live Editorial Preview Card */}
              <div className="col-span-5 pl-8 border-l border-[#E4EAF2]">
                <Link
                  href={activePreview.href}
                  onClick={() => setMegaOpen(false)}
                  className="group block"
                >
                  <div className="relative w-full aspect-[16/9] bg-[#F5F8FC] overflow-hidden">
                    <Image
                      src={activePreview.image}
                      alt={activePreview.title}
                      fill
                      sizes="480px"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="mt-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-display text-xs font-bold uppercase tracking-[0.08em] text-[#07111F]">
                        {activePreview.title}
                      </p>
                      <p className="mt-1 text-xs text-[#7D8795]">
                        {activePreview.subtitle}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] group-hover:text-[#1677FF] shrink-0 transition-colors">
                      Explore <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search Overlay */}
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#07111F]/65 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
            onClick={() => setIsSearchOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-none bg-[var(--theme-bg)] text-[var(--theme-text)] p-6 sm:p-7 shadow-2xl border border-[var(--theme-border)]"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--theme-muted)]">
                  Search {settings.brandName}
                </span>
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  aria-label="Close search"
                  className="p-1.5 rounded-none hover:bg-[var(--theme-surface)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search oversized tees, compression wear, trousers..."
                  className="flex-1 tgd-input px-4 py-3 text-sm"
                />
                <button type="submit" className="tgd-btn-primary px-6 py-3 text-sm">
                  Search
                </button>
              </form>
              <div className="mt-5 flex flex-wrap gap-2">
                {categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/shop?category=${cat.slug}`}
                    onClick={() => setIsSearchOpen(false)}
                    className="text-xs font-medium px-3.5 py-2 rounded-none bg-[var(--theme-surface)] border border-[var(--theme-border)] hover:border-[var(--theme-primary)] hover:text-[var(--theme-primary)] transition-colors"
                  >
                    {cat.name}
                  </Link>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#07111F]/60 lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="w-[86%] max-w-sm h-full bg-[#07111F] text-white p-6 flex flex-col overflow-y-auto rounded-r-[20px]"
            >
              <div className="flex items-center justify-between pb-5 border-b border-white/10">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <div className="relative w-8 h-8 rounded-none bg-white p-1 flex-shrink-0 overflow-hidden">
                    <Image
                      src={settings.logoUrl || "/brand/tgd-hair-logo.png"}
                      alt={`${settings.brandName} Logo`}
                      fill
                      sizes="32px"
                      className="object-contain p-0.5"
                    />
                  </div>
                  <span className="font-bold tracking-tight text-base">
                    {settings.brandName}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close mobile menu"
                  className="p-2 rounded-none bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="py-5 space-y-1.5 text-sm font-semibold">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3.5 py-2.5 rounded-none hover:bg-white/10 transition-colors"
                >
                  Home
                </Link>

                {/* Expandable Shop Accordion */}
                <div className="rounded-none bg-white/[0.04] border border-white/10 overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={mobileShopOpen}
                    onClick={() => setMobileShopOpen((prev) => !prev)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-white/10 transition-colors"
                  >
                    <span>Shop</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#A9D3FF] transition-transform duration-200 ${
                        mobileShopOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {mobileShopOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden border-t border-white/10 px-3 py-3 space-y-4"
                      >
                        {hasCategories && (
                          <div>
                            <p className="px-2 mb-1.5 text-[11px] font-bold tracking-[0.14em] text-[#A9D3FF] uppercase">
                              Shop by Category
                            </p>
                            <div className="space-y-0.5">
                              {categories.map((cat) => (
                                <Link
                                  key={cat.slug}
                                  href={`/shop?category=${cat.slug}`}
                                  onClick={() => setMobileOpen(false)}
                                  className="block px-2 py-2 rounded-none text-sm font-semibold text-white/90 hover:bg-white/10 hover:text-white transition-colors"
                                >
                                  {cat.name}
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}

                        {hasCollections && (
                          <div className="pt-2 border-t border-white/10">
                            <p className="px-2 mb-1.5 text-[11px] font-bold tracking-[0.14em] text-[#A9D3FF] uppercase">
                              Shop by Collection
                            </p>
                            <div className="space-y-0.5">
                              {collections.map((col) => (
                                <Link
                                  key={col.slug}
                                  href={`/collections/${col.slug}`}
                                  onClick={() => setMobileOpen(false)}
                                  className="block px-2 py-2 rounded-none text-sm font-semibold text-white/90 hover:bg-white/10 hover:text-white transition-colors"
                                >
                                  {col.name}
                                </Link>
                              ))}
                            </div>
                          </div>
                        )}

                        <Link
                          href="/shop"
                          onClick={() => setMobileOpen(false)}
                          className="flex items-center justify-center gap-1.5 rounded-none bg-[#1677FF] hover:bg-[#318BFF] text-white py-2.5 px-3 text-xs font-semibold transition-colors"
                        >
                          View All Products <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <Link
                  href="/collections/latest-drops"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3.5 py-2.5 rounded-none hover:bg-white/10 transition-colors"
                >
                  New Arrivals
                </Link>
                <Link
                  href="/collections"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3.5 py-2.5 rounded-none hover:bg-white/10 transition-colors"
                >
                  Collections
                </Link>
                <Link
                  href="/about-us"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3.5 py-2.5 rounded-none hover:bg-white/10 transition-colors"
                >
                  About Us
                </Link>
              </div>

              <div className="mt-auto pt-6 border-t border-white/10 flex flex-col gap-1.5 text-xs font-semibold text-white/85">
                <Link
                  href="/account"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2.5 rounded-none hover:bg-white/10 transition-colors"
                >
                  {isSignedIn ? "Account & Orders" : "Sign In"}
                </Link>
                <Link
                  href="/track-order"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2.5 rounded-none hover:bg-white/10 transition-colors"
                >
                  Track My Order
                </Link>
                <Link
                  href="/contact-us"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2.5 rounded-none hover:bg-white/10 transition-colors"
                >
                  Customer Support
                </Link>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
