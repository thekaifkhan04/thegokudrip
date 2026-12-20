"use client";

import React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { formatINR } from "@/lib/utils/format";
import type { ProductWithRelations } from "@/lib/services/storefront";

interface WardrobeProductInfoProps {
  product: ProductWithRelations;
  selectedVariantId: string;
  onSelectVariant: (variantId: string) => void;
  onQuickAdd: () => void;
}

export function WardrobeProductInfo({
  product,
  selectedVariantId,
  onSelectVariant,
  onQuickAdd,
}: WardrobeProductInfoProps) {
  const activeVariants = product.variants.filter((v) => v.isActive);
  const primaryColor = activeVariants[0]?.color;
  const colorVariants = primaryColor
    ? activeVariants.filter((v) => v.color === primaryColor)
    : activeVariants;
  const sizeVariants = Array.from(
    new Map(colorVariants.map((v) => [v.size, v])).values(),
  );

  const selectedVariant =
    sizeVariants.find((v) => v.id === selectedVariantId) ??
    sizeVariants.find((v) => v.stock > 0) ??
    sizeVariants[0];

  const displayPrice = selectedVariant?.priceOverride ?? product.price;

  return (
    <div className="mt-6 pt-6 border-t border-[#E4EAF2]">
      <AnimatePresence mode="wait">
        <motion.div
          key={product.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-6"
        >
          {/* Left: Minimal Title & Price */}
          <div className="space-y-1 max-w-md">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#7D8795]">
              {product.category.name}
            </p>
            <h3 className="font-display font-bold text-sm sm:text-base uppercase tracking-[0.04em] text-[#07111F]">
              {product.name}
            </h3>
            <div className="flex items-baseline gap-2.5 pt-0.5">
              <span className="text-sm font-semibold text-[#07111F] tabular-nums">
                {formatINR(displayPrice)}
              </span>
              {product.compareAtPrice && product.compareAtPrice > displayPrice && (
                <span className="text-xs text-[#7D8795] line-through tabular-nums">
                  {formatINR(product.compareAtPrice)}
                </span>
              )}
            </div>
          </div>

          {/* Center: Minimal Inline Size Selector */}
          <div className="flex items-center gap-4">
            <span className="text-[11px] uppercase tracking-[0.14em] text-[#7D8795]">
              Size
            </span>
            <div className="flex items-center gap-1">
              {sizeVariants.map((variant) => {
                const outOfStock = variant.stock <= 0;
                const active = selectedVariant?.id === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => onSelectVariant(variant.id)}
                    className={`min-w-[34px] h-8 px-2 text-xs font-medium uppercase transition-colors ${
                      outOfStock
                        ? "text-[#7D8795]/40 line-through cursor-not-allowed"
                        : active
                          ? "bg-[#07111F] text-white"
                          : "text-[#07111F]/60 hover:text-[#07111F]"
                    }`}
                  >
                    {variant.size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Clean Minimal Actions */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onQuickAdd}
              className="h-10 px-5 border border-[#E4EAF2] text-[#07111F] hover:border-[#07111F] text-xs font-medium uppercase tracking-[0.1em] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Add to bag
            </button>
            <Link
              href={`/product/${product.slug}`}
              className="h-10 px-5 bg-[#07111F] text-white hover:bg-[#1677FF] text-xs font-medium uppercase tracking-[0.1em] inline-flex items-center justify-center gap-2 transition-colors"
            >
              View
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
