"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Rack scroll-velocity pendulum physics (60fps MotionValues, zero re-renders)
  const { scrollX } = useScroll({ container: scrollContainerRef });
  const scrollVelocity = useVelocity(scrollX);
  const rawPendulumTilt = useTransform(scrollVelocity, [-1800, 0, 1800], [7.5, 0, -7.5]);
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

  const [selectedId, setSelectedId] = useState<string>(products[0]?.id ?? "");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [spritesMap, setSpritesMap] = useState<Map<string, RenderedHangerSprites> | null>(null);
  const [railUrl, setRailUrl] = useState<string | null>(null);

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
    let mounted = true;
    ensureWardrobe3DSprites(requiredVariants).then(({ sprites, railUrl: nextRailUrl }) => {
      if (!mounted) return;
      setSpritesMap(new Map(sprites));
      if (nextRailUrl) setRailUrl(nextRailUrl);
    });
    return () => {
      mounted = false;
    };
  }, [requiredVariants]);

  const activeIndex = Math.max(
    0,
    products.findIndex((p) => p.id === selectedId),
  );
  const activeProduct = products[activeIndex] ?? products[0] ?? null;

  if (!products.length || !activeProduct) return null;

  const activeVariants = activeProduct.variants.filter((v) => v.isActive);
  const selectedVariant =
    activeVariants.find((v) => v.id === selectedVariantId) ??
    activeVariants.find((v) => v.stock > 0) ??
    activeVariants[0];

  const scrollToProduct = (product: ProductWithRelations) => {
    setSelectedId(product.id);
    const firstInStock =
      product.variants.find((v) => v.isActive && v.stock > 0) ?? product.variants[0];
    setSelectedVariantId(firstInStock?.id ?? "");

    const el = itemRefs.current[product.id];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  };

  const handlePrev = () => {
    const nextIdx = (activeIndex - 1 + products.length) % products.length;
    scrollToProduct(products[nextIdx]);
  };

  const handleNext = () => {
    const nextIdx = (activeIndex + 1) % products.length;
    scrollToProduct(products[nextIdx]);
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
    dragState.current.isDown = false;
  };

  return (
    <section
      id="wardrobe"
      aria-label="Interactive Hanging Wardrobe"
      className="relative bg-white text-[#07111F] py-16 sm:py-24 border-b border-[#E4EAF2] overflow-hidden"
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
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            className="overflow-x-auto no-scrollbar snap-x snap-mandatory touch-pan-x cursor-grab active:cursor-grabbing"
          >
            <div className="relative inline-flex min-w-full items-start gap-4 sm:gap-8 lg:gap-10 px-8 sm:px-14 lg:px-20 pt-1 pb-12">
              {/* LAYER 2: Continuous 3D Cylindrical Metallic Rail */}
              <WardrobeRail railUrl={railUrl} />

              {products.map((product) => {
                const isActive = product.id === activeProduct.id;
                const spriteKey = `${product.garmentType}:${product.hangerStyle}:${isActive}`;
                const sprites = spritesMap?.get(spriteKey) ?? null;

                return (
                  <WardrobeGarment
                    key={product.id}
                    product={product}
                    sprites={sprites}
                    isActive={isActive}
                    isHovered={product.id === hoveredId}
                    pendulumAngle={prefersReducedMotion ? undefined : pendulumAngle}
                    pendulumRotateY={prefersReducedMotion ? undefined : pendulumRotateY}
                    buttonRef={(el) => {
                      itemRefs.current[product.id] = el;
                    }}
                    onSelect={() => {
                      if (dragState.current.moved) return;
                      scrollToProduct(product);
                    }}
                    onHoverChange={(hovered) =>
                      setHoveredId(hovered ? product.id : null)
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
