"use client";

import React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { calculateDiscountPercentage, formatINR } from "@/lib/utils/format";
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
  const discount = calculateDiscountPercentage(displayPrice, product.compareAtPrice);

  return (
    <div className="mt-7 rounded-[18px] bg-[var(--theme-bg)] border border-[var(--theme-border)] p-5 sm:p-6">
      <AnimatePresence mode="wait">
        <motion.div
          key={product.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          {/* Name & Pricing */}
          <div className="lg:col-span-5 space-y-1">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--theme-primary)]">
              {product.category.name}
            </span>
            <h3 className="font-bold text-xl sm:text-2xl text-[var(--theme-text)] leading-tight">
              {product.name}
            </h3>
            <div className="flex items-baseline gap-3 pt-1">
              <span className="font-bold text-xl text-[var(--theme-text)]">
                {formatINR(displayPrice)}
              </span>
              {product.compareAtPrice && product.compareAtPrice > displayPrice && (
                <span className="text-sm text-[var(--theme-muted)] line-through">
                  {formatINR(product.compareAtPrice)}
                </span>
              )}
              {discount > 0 && (
                <span className="rounded-[6px] bg-[var(--theme-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--theme-primary)]">
                  Save {discount}%
                </span>
              )}
            </div>
          </div>

          {/* Available Sizes */}
          <div className="lg:col-span-4 space-y-2">
            <p className="text-xs font-semibold text-[var(--theme-muted)]">Select Size</p>
            <div className="flex flex-wrap gap-2">
              {sizeVariants.map((variant) => {
                const outOfStock = variant.stock <= 0;
                const active = selectedVariant?.id === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => onSelectVariant(variant.id)}
                    className={`min-w-[40px] h-9 px-3 rounded-[8px] text-xs font-semibold border transition-colors ${
                      outOfStock
                        ? "border-[var(--theme-border)] text-[var(--theme-muted)] line-through opacity-50 cursor-not-allowed"
                        : active
                          ? "bg-[#07111F] text-white border-[#07111F]"
                          : "bg-[var(--theme-surface)] text-[var(--theme-text)] border-[var(--theme-border)] hover:border-[var(--theme-primary)]"
                    }`}
                  >
                    {variant.size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="lg:col-span-3 flex flex-col sm:flex-row lg:justify-end gap-2.5">
            <button
              type="button"
              onClick={onQuickAdd}
              className="tgd-btn-secondary px-4 py-3 text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4" />
              Add to Bag
            </button>
            <Link
              href={`/product/${product.slug}`}
              className="tgd-btn-primary px-5 py-3 text-xs inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              View Product
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
