"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useReducedMotion, useScroll, useSpring, useTransform, useVelocity } from "motion/react";
import { useStore } from "@/store/store-context";
import type { ProductWithRelations, PublicSiteSettings } from "@/lib/services/storefront";
import { WardrobeRail } from "./WardrobeRail";
import { WardrobeGarment } from "./WardrobeGarment";
import { WardrobeControls } from "./WardrobeControls";
import { WardrobeProductInfo } from "./WardrobeProductInfo";
import {
  ensureWardrobe3DSprites,
  type RenderedHangerSprites,
} from "./wardrobe3d";

export function InteractiveWardrobe({
  products,
  settings,
}: {
  products: ProductWithRelations[];
  settings: PublicSiteSettings;
}) {
  const prefersReducedMotion = useReducedMotion();
  const { addToCart, notify } = useStore();
  const sectionRef = useRef<HTMLElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const isTeleportingRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const programmaticScrollRef = useRef(false);

  // Rack scroll-velocity pendulum physics (60fps MotionValues, zero re-renders)
  const { scrollX } = useScroll({ container: scrollContainerRef });
  const scrollVelocity = useVelocity(scrollX);
  const rawPendulumTilt = useTransform(scrollVelocity, (v) => {
    if (isTeleportingRef.current) return 0;
    const clamped = Math.max(-1800, Math.min(1800, v));
    return (-clamped / 1800) * 7.5;
  });
  const pendulumAngle = useSpring(rawPendulumTilt, {
    stiffness: 155,
    damping: 13,
    mass: 1.25,
  });
  const pendulumRotateY = useTransform(pendulumAngle, [-7.5, 0, 7.5], [-4, 0, 4]);

  const dragState = useRef<{
    isDown: boolean;
    startX: number;
    scrollLeft: number;
    moved: boolean;
  }>({ isDown: false, startX: 0, scrollLeft: 0, moved: false });

  const totalProducts = products.length;
  const isLooping = totalProducts > 1;
  const middleOffset = isLooping ? totalProducts : 0;

  const [activeSlot, setActiveSlot] = useState<number>(middleOffset);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [spritesMap, setSpritesMap] = useState<Map<string, RenderedHangerSprites> | null>(null);
  const [railUrl, setRailUrl] = useState<string | null>(null);

  const loopedProducts = useMemo(() => {
    if (totalProducts <= 1) return products;
    return [...products, ...products, ...products];
  }, [products, totalProducts]);

  // Lazy-load Three.js PBR studio hanger & rail textures for all active product variants
  const requiredVariants = useMemo(() => {
    const uniq = new Map<
      string,
      { garmentType: ProductWithRelations["garmentType"]; hangerStyle: ProductWithRelations["hangerStyle"]; isActive: boolean }
    >();
    for (const p of products) {
      for (const act of [false, true]) {
        const key = `${p.garmentType}:${p.hangerStyle}:${act}`;
        if (!uniq.has(key)) {
          uniq.set(key, {
            garmentType: p.garmentType,
            hangerStyle: p.hangerStyle,
            isActive: act,
          });
        }
      }
    }
    return Array.from(uniq.values());
  }, [products]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !requiredVariants.length) return;

    let mounted = true;
    let loaded = false;
    const loadSprites = () => {
      if (loaded) return;
      loaded = true;
      ensureWardrobe3DSprites(requiredVariants).then(({ sprites, railUrl: nextRailUrl }) => {
        if (!mounted) return;
        setSpritesMap(new Map(sprites));
        if (nextRailUrl) setRailUrl(nextRailUrl);
      });
    };

    if (typeof IntersectionObserver === "undefined") {
      loadSprites();
      return () => {
        mounted = false;
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadSprites();
          observer.disconnect();
        }
      },
      { rootMargin: "500px 0px" },
    );
    observer.observe(el);

    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, [requiredVariants]);

  const activeIndex = totalProducts > 0 ? activeSlot % totalProducts : 0;
  const activeProduct = products[activeIndex] ?? products[0] ?? null;

  const centerSlot = useCallback((slotIdx: number, behavior: ScrollBehavior) => {
    const container = scrollContainerRef.current;
    const el = slotRefs.current[slotIdx];
    if (!container || !el) return;

    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const targetLeft =
      container.scrollLeft + (eRect.left + eRect.width / 2) - (cRect.left + cRect.width / 2);

    if (behavior === "auto") {
      isTeleportingRef.current = true;
      container.scrollTo({ left: targetLeft, behavior: "auto" });
      window.setTimeout(() => {
        isTeleportingRef.current = false;
      }, 80);
    } else {
      programmaticScrollRef.current = true;
      container.scrollTo({ left: targetLeft, behavior: "smooth" });
      window.setTimeout(() => {
        programmaticScrollRef.current = false;
      }, 420);
    }
  }, []);

  // Center the initial active garment in the middle loop copy on mount & resize
  useEffect(() => {
    if (!totalProducts) return;
    const raf = window.requestAnimationFrame(() => {
      centerSlot(activeSlot, "auto");
    });
    const onResize = () => centerSlot(activeSlot, "auto");
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalProducts]);

  // Silently wrap back into the middle copy whenever we land in copy 0 or copy 2
  const normalizeLoopSlot = useCallback(
    (slotIdx: number) => {
      if (!isLooping) return;
      if (slotIdx < totalProducts || slotIdx >= totalProducts * 2) {
        const canonicalSlot = totalProducts + (slotIdx % totalProducts);
        setActiveSlot(canonicalSlot);
        centerSlot(canonicalSlot, "auto");
      }
    },
    [isLooping, totalProducts, centerSlot]
  );

  const selectSlot = useCallback(
    (nextSlot: number) => {
      if (!totalProducts) return;
      const product = products[nextSlot % totalProducts];
      if (!product) return;

      setActiveSlot(nextSlot);
      const firstInStock =
        product.variants.find((v) => v.isActive && v.stock > 0) ?? product.variants[0];
      setSelectedVariantId(firstInStock?.id ?? "");
      centerSlot(nextSlot, "smooth");

      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
      }
      settleTimerRef.current = window.setTimeout(() => {
        normalizeLoopSlot(nextSlot);
      }, 440);
    },
    [totalProducts, products, centerSlot, normalizeLoopSlot]
  );

  // Sync active garment to whichever item is centered after manual drag/scroll
  const handleRackScroll = useCallback(() => {
    if (isTeleportingRef.current || programmaticScrollRef.current || dragState.current.isDown) {
      return;
    }
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      const container = scrollContainerRef.current;
      if (!container) return;
      const cRect = container.getBoundingClientRect();
      const cCenter = cRect.left + cRect.width / 2;

      let closestSlot = activeSlot;
      let minDistance = Infinity;
      for (let i = 0; i < loopedProducts.length; i++) {
        const el = slotRefs.current[i];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const dist = Math.abs(r.left + r.width / 2 - cCenter);
        if (dist < minDistance) {
          minDistance = dist;
          closestSlot = i;
        }
      }

      if (closestSlot !== activeSlot) {
        const product = products[closestSlot % totalProducts];
        if (product) {
          setActiveSlot(closestSlot);
          const firstInStock =
            product.variants.find((v) => v.isActive && v.stock > 0) ?? product.variants[0];
          setSelectedVariantId(firstInStock?.id ?? "");
        }
      }

      if (minDistance > 4) {
        centerSlot(closestSlot, "smooth");
        window.setTimeout(() => normalizeLoopSlot(closestSlot), 340);
      } else {
        normalizeLoopSlot(closestSlot);
      }
    }, 150);
  }, [activeSlot, loopedProducts.length, products, totalProducts, centerSlot, normalizeLoopSlot]);

  if (!products.length || !activeProduct) return null;

  const activeVariants = activeProduct.variants.filter((v) => v.isActive);
  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) ??
    activeVariants.find((v) => v.stock > 0) ??
    activeVariants[0];

  const handlePrev = () => {
    if (totalProducts <= 1) return;
    selectSlot(activeSlot - 1);
  };

  const handleNext = () => {
    if (totalProducts <= 1) return;
    selectSlot(activeSlot + 1);
  };

  const handleQuickAdd = () => {
    if (!selectedVariant) {
      notify("Please select an available size.", "error");
      return;
    }
    if (selectedVariant.stock <= 0) {
      notify("This size is currently out of stock.", "error");
      return;
    }
    const img =
      activeProduct.images.find((i) => i.isPrimary)?.url ??
      activeProduct.images[0]?.url ??
      activeProduct.wardrobeImageUrl ??
      null;

    addToCart({
      productId: activeProduct.id,
      variantId: selectedVariant.id,
      name: activeProduct.name,
      slug: activeProduct.slug,
      image: img,
      size: selectedVariant.size,
      color: selectedVariant.color,
      price: selectedVariant.priceOverride ?? activeProduct.price,
      compareAtPrice: activeProduct.compareAtPrice,
      quantity: 1,
      maxStock: selectedVariant.stock,
    });
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    dragState.current = {
      isDown: true,
      startX: e.pageX - container.offsetLeft,
      scrollLeft: container.scrollLeft,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const container = scrollContainerRef.current;
    if (!container || !dragState.current.isDown) return;
    const x = e.pageX - container.offsetLeft;
    const walk = x - dragState.current.startX;
    if (Math.abs(walk) > 6) {
      dragState.current.moved = true;
    }
    container.scrollLeft = dragState.current.scrollLeft - walk;
  };

  const handleMouseUpOrLeave = () => {
    if (dragState.current.isDown) {
      dragState.current.isDown = false;
      handleRackScroll();
    }
  };

  return (
    <section
      ref={sectionRef}
      id="wardrobe"
      aria-label="Interactive Hanging Wardrobe"
      className="relative bg-[var(--theme-bg)] text-[var(--theme-text)] py-16 sm:py-24 border-b border-[var(--theme-border)] overflow-hidden"
    >
      <div className="relative z-10 max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-10 border-b border-[#E4EAF2]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1677FF] mb-2">
              01 / Interactive Archive
            </p>
            <h2 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl uppercase tracking-[0.04em] text-[#07111F]">
              {settings.wardrobeTitle}
            </h2>
          </div>

          <WardrobeControls
            currentIndex={activeIndex}
            total={products.length}
            onPrev={handlePrev}
            onNext={handleNext}
          />
        </div>

        {/* Continuous Horizontal Rack Area */}
        <div className="relative">
          {/* Soft Edge Fades */}
          <div
            aria-hidden="true"
            style={{ background: "linear-gradient(to right, var(--theme-bg), transparent)" }}
            className="pointer-events-none absolute inset-y-0 left-0 z-[35] w-6 sm:w-24 lg:w-40"
          />
          <div
            aria-hidden="true"
            style={{ background: "linear-gradient(to left, var(--theme-bg), transparent)" }}
            className="pointer-events-none absolute inset-y-0 right-0 z-[35] w-6 sm:w-24 lg:w-40"
          />

          {products.length > 1 && (
            <>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous garment"
                className="absolute left-1 sm:left-2 top-1/2 -translate-y-1/2 z-40 w-10 h-10 rounded-none border border-[#E4EAF2] bg-white/90 backdrop-blur-sm text-[#07111F] flex items-center justify-center hover:bg-[#07111F] hover:text-white hover:border-[#07111F] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next garment"
                className="absolute right-1 sm:right-2 top-1/2 -translate-y-1/2 z-40 w-10 h-10 rounded-none border border-[#E4EAF2] bg-white/90 backdrop-blur-sm text-[#07111F] flex items-center justify-center hover:bg-[#07111F] hover:text-white hover:border-[#07111F] transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </>
          )}

          <div
            ref={scrollContainerRef}
            onScroll={handleRackScroll}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            className="overflow-x-auto no-scrollbar snap-x snap-mandatory touch-pan-x cursor-grab active:cursor-grabbing"
          >
            <div className="relative inline-flex min-w-full items-start gap-4 sm:gap-8 lg:gap-10 px-8 sm:px-14 lg:px-20 pt-1 pb-12">
              {/* LAYER 2: Continuous 3D Cylindrical Metallic Rail */}
              <WardrobeRail railUrl={railUrl} />

              {loopedProducts.map((product, slotIdx) => {
                const isActive = slotIdx === activeSlot;
                const spriteKey = `${product.garmentType}:${product.hangerStyle}:${isActive}`;
                const sprites = spritesMap?.get(spriteKey) ?? null;

                return (
                  <WardrobeGarment
                    key={`${product.id}-slot-${slotIdx}`}
                    product={product}
                    sprites={sprites}
                    isActive={isActive}
                    isHovered={slotIdx === hoveredSlot}
                    distanceFromCenter={Math.abs(slotIdx - activeSlot)}
                    pendulumAngle={prefersReducedMotion ? undefined : pendulumAngle}
                    pendulumRotateY={prefersReducedMotion ? undefined : pendulumRotateY}
                    buttonRef={(el) => {
                      slotRefs.current[slotIdx] = el;
                    }}
                    onSelect={() => {
                      if (dragState.current.moved) return;
                      selectSlot(slotIdx);
                    }}
                    onHoverChange={(hovered) =>
                      setHoveredSlot(hovered ? slotIdx : null)
                    }
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Active Selected Garment Details & VIEW PRODUCT CTA */}
        <WardrobeProductInfo
          product={activeProduct}
          selectedVariantId={selectedVariant?.id ?? ""}
          onSelectVariant={(variantId) => setSelectedVariantId(variantId)}
          onQuickAdd={handleQuickAdd}
        />
      </div>
    </section>
  );
}
