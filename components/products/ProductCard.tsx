"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ShoppingBag } from "lucide-react";
import { useStore } from "@/store/store-context";
import { calculateDiscountPercentage, formatINR } from "@/lib/utils/format";
import type { ProductWithRelations } from "@/lib/services/storefront";

export function ProductCard({ product }: { product: ProductWithRelations }) {
  const { addToCart, notify } = useStore();
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");

  const primaryImage =
    product.images.find((i) => i.isPrimary)?.url ??
    product.images[0]?.url ??
    "/images/products/goku-ronin-tee.webp";

  const activeVariants = product.variants.filter((v) => v.isActive);
  const primaryColor = activeVariants[0]?.color;
  const primaryColorVariants = Array.from(
    new Map(
      (primaryColor
        ? activeVariants.filter((v) => v.color === primaryColor)
        : activeVariants
      ).map((v) => [v.size, v]),
    ).values(),
  );
  const inStockVariants = primaryColorVariants.filter((v) => v.stock > 0);
  const discount = calculateDiscountPercentage(product.price, product.compareAtPrice);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const chosen =
      activeVariants.find((v) => v.id === selectedVariantId) ??
      (inStockVariants.length === 1 ? inStockVariants[0] : null);

    if (!chosen) {
      notify("Select a size first to quick-add", "error");
      return;
    }
    if (chosen.stock <= 0) {
      notify("Selected size is out of stock", "error");
      return;
    }

    addToCart({
      productId: product.id,
      variantId: chosen.id,
      name: product.name,
      slug: product.slug,
      image: primaryImage,
      size: chosen.size,
      color: chosen.color,
      price: chosen.priceOverride ?? product.price,
      compareAtPrice: product.compareAtPrice,
      quantity: 1,
      maxStock: chosen.stock,
    });
  };

  return (
    <article className="group flex flex-col rounded-[16px] bg-[var(--theme-bg)] border border-[var(--theme-border)] hover:border-[var(--theme-primary)] transition-colors duration-200 overflow-hidden">
      <div className="relative aspect-[4/5] bg-[var(--theme-surface)] overflow-hidden">
        <Link href={`/product/${product.slug}`} className="block w-full h-full">
          <Image
            src={primaryImage}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </Link>

        {/* Single Clean Status Label */}
        {(product.isNewArrival || product.isBestseller) && (
          <div className="absolute top-3 left-3 pointer-events-none">
            <span className="inline-block rounded-[8px] bg-[#07111F]/88 text-white text-[11px] font-semibold px-2.5 py-1">
              {product.isNewArrival ? "New Drop" : "Bestseller"}
            </span>
          </div>
        )}

        {/* Clean Quick Add Bar on Desktop Hover / Focus */}
        <div className="hidden sm:block absolute inset-x-2.5 bottom-2.5 rounded-[12px] bg-white/96 border border-[#E4EAF2] p-2 translate-y-3 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-within:translate-y-0 focus-within:opacity-100 transition-all duration-200 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {primaryColorVariants.slice(0, 5).map((variant) => {
                const disabled = variant.stock <= 0;
                const active = selectedVariantId === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    disabled={disabled}
                    onClick={(e) => {
                      e.preventDefault();
                      setSelectedVariantId(variant.id);
                    }}
                    className={`min-w-[28px] h-7 px-1.5 rounded-[7px] text-[11px] font-semibold border transition-colors ${
                      disabled
                        ? "border-[#E4EAF2] text-[#7D8795] line-through opacity-50 cursor-not-allowed"
                        : active
                          ? "bg-[#07111F] text-white border-[#07111F]"
                          : "bg-white text-[#171B23] border-[#E4EAF2] hover:border-[#1677FF]"
                    }`}
                  >
                    {variant.size.split(" ")[0]}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleQuickAdd}
              className="rounded-[8px] bg-[#1677FF] hover:bg-[#318BFF] text-white px-2.5 h-7 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors flex-shrink-0"
            >
              <ShoppingBag className="w-3 h-3" />
              Add
            </button>
          </div>
        </div>
      </div>

      {/* Essential Info Only: Product Name & Price */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-2">
        <Link
          href={`/product/${product.slug}`}
          className="font-semibold text-sm sm:text-[15px] text-[var(--theme-text)] leading-snug hover:text-[var(--theme-primary)] transition-colors line-clamp-2"
        >
          {product.name}
        </Link>

        <div className="flex items-baseline justify-between gap-2 pt-0.5">
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-base text-[var(--theme-text)]">
              {formatINR(product.price)}
            </span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="text-xs text-[var(--theme-muted)] line-through">
                {formatINR(product.compareAtPrice)}
              </span>
            )}
          </div>
          {inStockVariants.length === 0 ? (
            <span className="text-[11px] font-semibold text-red-600">Sold out</span>
          ) : discount > 0 ? (
            <span className="text-[11px] font-semibold text-[var(--theme-primary)]">
              {discount}% off
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
