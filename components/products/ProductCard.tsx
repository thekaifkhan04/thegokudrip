"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ShoppingBag, Star } from "lucide-react";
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
    <article className="group flex flex-col rounded-none bg-white">
      <div className="relative aspect-[4/4.5] bg-[#F4F4F5] overflow-hidden">
        <Link href={`/product/${product.slug}`} className="relative block w-full h-full">
          <Image
            src={primaryImage}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </Link>

        {/* Top-Right Discount Pill */}
        {discount > 0 && (
          <div className="absolute top-3 right-3 pointer-events-none">
            <span className="inline-block rounded-none bg-[#07111F] text-white text-[10px] font-bold uppercase tracking-[0.08em] px-2.5 py-1">
              -{discount}%
            </span>
          </div>
        )}

        {/* Top-Left Status Label (when no discount, or subtle secondary label) */}
        {(product.isNewArrival || product.isBestseller) && (
          <div className="absolute top-3 left-3 pointer-events-none">
            <span className="inline-block rounded-none bg-white/90 text-[#07111F] text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-1">
              {product.isNewArrival ? "New" : "Bestseller"}
            </span>
          </div>
        )}

        {/* Clean Quick Add Bar on Desktop Hover / Focus */}
        <div className="hidden sm:block absolute inset-x-2.5 bottom-2.5 rounded-none bg-white/95 border border-[#E4EAF2] p-2 translate-y-3 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-within:translate-y-0 focus-within:opacity-100 transition-all duration-200 shadow-lg">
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
                    className={`min-w-[28px] h-7 px-1.5 rounded-none text-[11px] font-semibold border transition-colors ${
                      disabled
                        ? "border-[#E4EAF2] text-[#7D8795] line-through opacity-50 cursor-not-allowed"
                        : active
                          ? "bg-[#07111F] text-white border-[#07111F]"
                          : "bg-white text-[#07111F] border-[#E4EAF2] hover:border-[#07111F]"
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
              className="rounded-none bg-[#07111F] hover:bg-[#07111F]/85 text-white px-2.5 h-7 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors flex-shrink-0"
            >
              <ShoppingBag className="w-3 h-3" />
              Add
            </button>
          </div>
        </div>
      </div>

      {/* Centered Info Stack: Title, Rating Row, Price */}
      <div className="pt-3.5 pb-1 flex-1 flex flex-col items-center text-center gap-1">
        <Link
          href={`/product/${product.slug}`}
          className="font-medium text-xs sm:text-[14px] text-[#07111F] leading-snug hover:opacity-65 transition-opacity line-clamp-1"
        >
          {product.name}
        </Link>

        <div className="flex items-center justify-center gap-1 text-[#07111F]">
          {Array.from({ length: 5 }).map((_, i) => (
            <Star key={i} className="w-3 h-3 fill-[#07111F]" />
          ))}
          <span className="text-[11px] text-[#7D8795] ml-0.5">
            {inStockVariants.length === 0 ? "(Sold out)" : `(${product.category.name})`}
          </span>
        </div>

        <div className="flex items-baseline justify-center gap-2 pt-0.5">
          <span className="font-semibold text-sm text-[#07111F] tabular-nums">
            {formatINR(product.price)}
          </span>
          {product.compareAtPrice && product.compareAtPrice > product.price && (
            <span className="text-xs text-[#7D8795] line-through tabular-nums">
              {formatINR(product.compareAtPrice)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
