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
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useStore } from "@/store/store-context";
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileShopOpen, setMobileShopOpen] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [scrolled, setScrolled] = useState(false);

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

  const navLinkClass = (href: string) => {
    const active = href === "/" ? pathname === "/" : pathname?.startsWith(href);
    return `px-3.5 py-2 rounded-[10px] text-sm font-semibold tracking-[-0.01em] transition-colors ${
      active
        ? "text-[var(--theme-primary)] bg-[var(--theme-surface)]"
        : "text-[var(--theme-text)] hover:text-[var(--theme-primary)] hover:bg-[var(--theme-surface)]"
    }`;
  };

  const hasCategories = categories.length > 0;
  const hasCollections = collections.length > 0;

  return (
    <>
      <header
        className={`sticky top-0 z-40 w-full border-b border-[var(--theme-border)] transition-shadow duration-200 ${
          scrolled ? "shadow-[0_8px_24px_-16px_rgba(7,17,31,0.2)]" : ""
        }`}
        style={{ backgroundColor: "var(--theme-header-bg)", color: "var(--theme-text)" }}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 sm:h-[70px] flex items-center justify-between gap-4">
          {/* Left: Mobile Menu Button + TGD Logo */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-[10px] border border-[var(--theme-border)] hover:border-[var(--theme-primary)] transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="relative w-9 h-9 rounded-[10px] bg-white border border-[var(--theme-border)] p-1 flex-shrink-0 overflow-hidden">
                <Image
                  src={settings.logoUrl || "/brand/tgd-hair-logo.png"}
                  alt={`${settings.brandName} Logo`}
                  fill
                  sizes="36px"
                  className="object-contain p-0.5 transition-transform duration-300 group-hover:scale-105"
                  preload
                />
              </div>
              <span className="font-bold text-sm sm:text-base tracking-tight">
                {settings.brandName}
              </span>
            </Link>
          </div>

          {/* Center: Clean 5-Item Desktop Navigation */}
          <nav aria-label="Primary" className="hidden lg:flex items-center gap-2">
            <Link href="/" className={navLinkClass("/")}>
              Home
            </Link>

            <div
              className="relative"
              onMouseEnter={() => setMegaOpen(true)}
              onMouseLeave={() => setMegaOpen(false)}
              onFocusCapture={() => setMegaOpen(true)}
              onBlurCapture={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setMegaOpen(false);
                }
              }}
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
                className={`${navLinkClass("/shop")} inline-flex items-center gap-1.5`}
              >
                <span>Shop</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    megaOpen ? "rotate-180" : ""
                  }`}
                />
              </Link>

              <AnimatePresence>
                {megaOpen && (hasCategories || hasCollections) && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="absolute left-1/2 -translate-x-1/2 top-full pt-2.5 z-50"
                  >
                    <div
                      className={`rounded-[18px] border border-[var(--theme-border)] bg-[var(--theme-bg)] text-[var(--theme-text)] shadow-[0_24px_48px_-16px_rgba(7,17,31,0.2)] overflow-hidden ${
                        hasCategories && hasCollections ? "w-[580px]" : "w-[320px]"
                      }`}
                    >
                      <div
                        className={`grid ${
                          hasCategories && hasCollections ? "grid-cols-2" : "grid-cols-1"
                        }`}
                      >
                        {hasCategories && (
                          <div className="p-6">
                            <p className="px-3 mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--theme-muted)]">
                              Shop by Category
                            </p>
                            <ul className="space-y-1">
                              {categories.map((cat) => (
                                <li key={cat.slug}>
                                  <Link
                                    href={`/shop?category=${cat.slug}`}
                                    onClick={() => setMegaOpen(false)}
                                    className="group flex items-center justify-between px-3 py-2.5 rounded-[10px] text-sm font-semibold text-[var(--theme-text)] hover:bg-[var(--theme-surface)] hover:text-[var(--theme-primary)] transition-colors"
                                  >
                                    <span>{cat.name}</span>
                                    <ArrowRight className="w-3.5 h-3.5 opacity-35 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {hasCollections && (
                          <div
                            className={`p-6 ${
                              hasCategories ? "border-l border-[var(--theme-border)]" : ""
                            }`}
                          >
                            <p className="px-3 mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--theme-muted)]">
                              Shop by Collection
                            </p>
                            <ul className="space-y-1">
                              {collections.map((col) => (
                                <li key={col.slug}>
                                  <Link
                                    href={`/collections/${col.slug}`}
                                    onClick={() => setMegaOpen(false)}
                                    className="group flex items-center justify-between px-3 py-2.5 rounded-[10px] text-sm font-semibold text-[var(--theme-text)] hover:bg-[var(--theme-surface)] hover:text-[var(--theme-primary)] transition-colors"
                                  >
                                    <span>{col.name}</span>
                                    <ArrowRight className="w-3.5 h-3.5 opacity-35 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <div className="border-t border-[var(--theme-border)] bg-[var(--theme-surface)]/75 px-6 py-3.5 flex items-center justify-between gap-4">
                        <span className="text-xs font-medium text-[var(--theme-muted)]">
                          Explore all TGD silhouettes &amp; drops
                        </span>
                        <Link
                          href="/shop"
                          onClick={() => setMegaOpen(false)}
                          className="tgd-btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          View All Products <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link href="/collections/latest-drops" className={navLinkClass("/collections/latest-drops")}>
              New Arrivals
            </Link>
            <Link
              href="/collections"
              className={
                pathname === "/collections"
                  ? navLinkClass("/collections")
                  : "px-3.5 py-2 rounded-[10px] text-sm font-semibold tracking-[-0.01em] text-[var(--theme-text)] hover:text-[var(--theme-primary)] hover:bg-[var(--theme-surface)] transition-colors"
              }
            >
              Collections
            </Link>
            <Link href="/about-us" className={navLinkClass("/about-us")}>
              About Us
            </Link>
          </nav>

          {/* Right: Search, Account, Shopping Bag */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              aria-label="Search products"
              className="p-2.5 rounded-[10px] hover:bg-[var(--theme-surface)] hover:text-[var(--theme-primary)] transition-colors"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <Link
              href="/account"
              aria-label="My Account"
              className="p-2.5 rounded-[10px] hover:bg-[var(--theme-surface)] hover:text-[var(--theme-primary)] transition-colors"
            >
              <User className="w-[18px] h-[18px]" />
            </Link>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              aria-label="Shopping Bag"
              className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] bg-[var(--theme-surface)] border border-[var(--theme-border)] hover:border-[var(--theme-primary)] transition-colors"
            >
              <ShoppingBag className="w-[18px] h-[18px]" />
              <span className="text-xs font-bold tabular-nums">{cartCount}</span>
            </button>
          </div>
        </div>
      </header>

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
              className="w-full max-w-2xl rounded-[20px] bg-[var(--theme-bg)] text-[var(--theme-text)] p-6 sm:p-7 shadow-2xl border border-[var(--theme-border)]"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--theme-muted)]">
                  Search {settings.brandName}
                </span>
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  aria-label="Close search"
                  className="p-1.5 rounded-[8px] hover:bg-[var(--theme-surface)]"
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
                    className="text-xs font-medium px-3.5 py-2 rounded-[10px] bg-[var(--theme-surface)] border border-[var(--theme-border)] hover:border-[var(--theme-primary)] hover:text-[var(--theme-primary)] transition-colors"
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
                  <div className="relative w-8 h-8 rounded-[9px] bg-white p-1 flex-shrink-0 overflow-hidden">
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
                  className="p-2 rounded-[10px] bg-white/10 text-white hover:bg-white/20"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="py-5 space-y-1.5 text-sm font-semibold">
                <Link
                  href="/"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3.5 py-2.5 rounded-[10px] hover:bg-white/10 transition-colors"
                >
                  Home
                </Link>

                {/* Expandable Shop Accordion */}
                <div className="rounded-[12px] bg-white/[0.04] border border-white/10 overflow-hidden">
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
                                  className="block px-2 py-2 rounded-[8px] text-sm font-semibold text-white/90 hover:bg-white/10 hover:text-white transition-colors"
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
                                  className="block px-2 py-2 rounded-[8px] text-sm font-semibold text-white/90 hover:bg-white/10 hover:text-white transition-colors"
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
                          className="flex items-center justify-center gap-1.5 rounded-[10px] bg-[#1677FF] hover:bg-[#318BFF] text-white py-2.5 px-3 text-xs font-semibold transition-colors"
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
                  className="block px-3.5 py-2.5 rounded-[10px] hover:bg-white/10 transition-colors"
                >
                  New Arrivals
                </Link>
                <Link
                  href="/collections"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3.5 py-2.5 rounded-[10px] hover:bg-white/10 transition-colors"
                >
                  Collections
                </Link>
                <Link
                  href="/about-us"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3.5 py-2.5 rounded-[10px] hover:bg-white/10 transition-colors"
                >
                  About Us
                </Link>
              </div>

              <div className="mt-auto pt-6 border-t border-white/10 flex flex-col gap-1.5 text-xs font-semibold text-white/85">
                <Link
                  href="/account"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2.5 rounded-[10px] hover:bg-white/10 transition-colors"
                >
                  Account &amp; Orders
                </Link>
                <Link
                  href="/track-order"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2.5 rounded-[10px] hover:bg-white/10 transition-colors"
                >
                  Track My Order
                </Link>
                <Link
                  href="/contact-us"
                  onClick={() => setMobileOpen(false)}
                  className="px-3.5 py-2.5 rounded-[10px] hover:bg-white/10 transition-colors"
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
