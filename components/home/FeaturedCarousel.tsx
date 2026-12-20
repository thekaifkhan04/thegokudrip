"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { PublicSiteSettings, ResolvedCarouselSlide } from "@/lib/services/storefront";
import { SlideMedia } from "./SlideMedia";

export function FeaturedCarousel({
  slides,
}: {
  slides: ResolvedCarouselSlide[];
  settings?: PublicSiteSettings;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const safeSlides = slides.length > 0 ? slides : [];
  const total = safeSlides.length;
  const currentIdx = total > 0 ? activeIndex % total : 0;

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  const goNext = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  useEffect(() => {
    if (total <= 1 || isPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [total, isPaused, prefersReducedMotion]);

  if (total === 0) return null;

  return (
    <section
      aria-label="Featured Promotional Carousel"
      aria-roledescription="carousel"
      className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 sm:pt-6 pb-6"
    >
      <div
        tabIndex={0}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onFocusCapture={() => setIsPaused(true)}
        onBlurCapture={() => setIsPaused(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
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
        className="relative w-full h-[420px] sm:h-[500px] lg:h-[580px] overflow-hidden rounded-[22px] border border-[var(--theme-border)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--theme-primary)]"
        style={{ background: "var(--theme-gradient)" }}
      >
        {/* All Slides Kept Mounted & Eagerly Loaded for Instant Switching */}
        {safeSlides.map((slide, idx) => {
          const isActive = idx === currentIdx;
          const product = slide.product;
          const displayAlt =
            slide.heading || product?.name || `THE GOKU DRIP Featured Slide ${idx + 1}`;
          const displayMedia =
            slide.imageUrl ||
            product?.images.find((i) => i.isPrimary)?.url ||
            product?.images[0]?.url ||
            "/images/products/goku-ronin-tee.webp";

          return (
            <div
              key={slide.id}
              aria-hidden={!isActive}
              className={`absolute inset-0 w-full h-full ${
                prefersReducedMotion
                  ? ""
                  : "transition-opacity duration-200 ease-out"
              } ${
                isActive ? "opacity-100 z-[1]" : "opacity-0 z-0 pointer-events-none"
              }`}
            >
              <SlideMedia
                src={displayMedia}
                alt={displayAlt}
                isActive={isActive}
                preload={idx === 0}
                sizes="(max-width: 1440px) 100vw, 1360px"
                cutoutPaddingClass="p-4 sm:p-6 lg:p-8"
              />
            </div>
          );
        })}

        {/* Subtle Scrim for Button & Controls Contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[#07111F]/45 via-[#07111F]/12 to-transparent"
        />

        {/* Side Prev/Next Arrows */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous slide"
              className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-[10px] border border-white/20 bg-[#07111F]/55 backdrop-blur-sm text-white hover:bg-[#1677FF] hover:border-[#1677FF] flex items-center justify-center transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next slide"
              className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-[10px] border border-white/20 bg-[#07111F]/55 backdrop-blur-sm text-white hover:bg-[#1677FF] hover:border-[#1677FF] flex items-center justify-center transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Bottom Center Stack: SHOP NOW above the Centered Slide Dots Pill */}
        <div className="absolute inset-x-0 bottom-4 sm:bottom-6 z-20 flex flex-col items-center gap-3 pointer-events-none px-4">
          <Link
            href="/shop"
            className="pointer-events-auto rounded-[10px] bg-[#1677FF] hover:bg-[#318BFF] text-white font-bold text-sm sm:text-[15px] uppercase tracking-[0.12em] px-8 py-3.5 shadow-[0_14px_32px_-8px_rgba(7,17,31,0.75)] ring-1 ring-white/25 transition-all duration-200 hover:scale-[1.03] active:scale-[0.98]"
          >
            SHOP NOW
          </Link>

          {total > 1 && (
            <div
              className="pointer-events-auto inline-flex items-center gap-2 rounded-[10px] bg-[#07111F]/65 backdrop-blur-sm border border-white/15 px-3 py-2"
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
                    onClick={() => setActiveIndex(idx)}
                    className={`h-2 rounded-[6px] transition-all duration-200 ${
                      isSelected
                        ? "w-8 bg-[#318BFF]"
                        : "w-2.5 bg-white/45 hover:bg-white/75"
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
