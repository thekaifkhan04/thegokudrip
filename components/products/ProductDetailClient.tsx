"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  CheckCircle2,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  Ruler,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
  Zap,
} from "lucide-react";
import { useStore } from "@/store/store-context";
import { calculateDiscountPercentage, formatDateIN, formatINR } from "@/lib/utils/format";
import { ProductCard } from "@/components/products/ProductCard";
import type { ProductWithRelations, PublicSiteSettings } from "@/lib/services/storefront";

interface ReviewItem {
  id: string;
  customerName: string;
  rating: number;
  title: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  createdAt: Date | string;
}

export function ProductDetailClient({
  product,
  reviews: initialReviews,
  relatedProducts,
  settings,
}: {
  product: ProductWithRelations;
  reviews: ReviewItem[];
  relatedProducts: ProductWithRelations[];
  settings: PublicSiteSettings;
}) {
  const router = useRouter();
  const {
    cart,
    setIsCartOpen,
    addToCart,
    updateQuantity,
    recordRecentlyViewed,
    recentlyViewed,
    notify,
  } = useStore();

  const rawGalleryImages = [
    ...(product.wardrobeImageUrl
      ? [
          {
            id: "wardrobe-cutout",
            productId: product.id,
            url: product.wardrobeImageUrl,
            publicId: null,
            alt: `${product.name} — Suspended Studio View`,
            sortOrder: -1,
            isPrimary: true,
            createdAt: new Date(),
            isCutout: true,
          },
        ]
      : []),
    ...product.images.map((img) => ({
      ...img,
      isCutout: img.url.endsWith(".png") && img.url.includes("/wardrobe/"),
    })),
  ];

  // Prefer product.images entries when URL matches wardrobe cutout so color alt tags are preserved without duplicates
  const seenUrls = new Set<string>();
  const galleryImages = [...product.images.map((img) => ({
    ...img,
    isCutout: img.url.endsWith(".png") && img.url.includes("/wardrobe/"),
  })), ...rawGalleryImages].filter((img) => {
    if (seenUrls.has(img.url)) return false;
    seenUrls.add(img.url);
    return true;
  });

  const images = galleryImages.length
    ? galleryImages
    : [
        {
          id: "fallback",
          productId: product.id,
          url: "/images/products/goku-ronin-tee.webp",
          publicId: null,
          alt: product.name,
          sortOrder: 0,
          isPrimary: true,
          createdAt: new Date(),
          isCutout: false,
        },
      ];

  const activeVariants = product.variants.filter((v) => v.isActive);
  const distinctColors = Array.from(
    new Map(activeVariants.map((v) => [v.color, v.colorHex])).entries(),
  );

  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string>(distinctColors[0]?.[0] ?? "Default");
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [sizeError, setSizeError] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [activeInfoTab, setActiveInfoTab] = useState<
    "details" | "care" | "size" | "shipping" | "reviews" | null
  >("details");

  const [reviews, setReviews] = useState<ReviewItem[]>(initialReviews);
  const [revName, setRevName] = useState("");
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState("");
  const [revComment, setRevComment] = useState("");
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [recentProducts, setRecentProducts] = useState<ProductWithRelations[]>([]);

  useEffect(() => {
    recordRecentlyViewed(product.slug);
  }, [product.slug, recordRecentlyViewed]);

  useEffect(() => {
    if (recentlyViewed.length <= 1) return;
    fetch("/api/products?limit=24")
      .then((r) => r.json())
      .then((data) => {
        if (data?.products) {
          const others = (data.products as ProductWithRelations[]).filter(
            (p) => p.slug !== product.slug && recentlyViewed.includes(p.slug),
          );
          setRecentProducts(others.slice(0, 4));
        }
      })
      .catch(() => {});
  }, [recentlyViewed, product.slug]);

  const variantsForColor = activeVariants.filter((v) => v.color === selectedColor);
  const selectedVariant = variantsForColor.find((v) => v.id === selectedVariantId) ?? null;

  const displayPrice = selectedVariant?.priceOverride ?? product.price;
  const discount = calculateDiscountPercentage(displayPrice, product.compareAtPrice);

  const categorySizeChart = settings.sizeChart.filter(
    (row) => row.categorySlug === product.category.slug,
  );

  const handleAddAction = (goToCheckout: boolean) => {
    if (!selectedVariant) {
      setSizeError(true);
      notify("Please select a size before adding to bag.", "error");
      return;
    }
    if (selectedVariant.stock <= 0) {
      notify("This size is currently out of stock.", "error");
      return;
    }

    setSizeError(false);
    addToCart(
      {
        productId: product.id,
        variantId: selectedVariant.id,
        name: product.name,
        slug: product.slug,
        image: images[activeImgIdx]?.url ?? images[0]?.url ?? null,
        size: selectedVariant.size,
        color: selectedVariant.color,
        price: displayPrice,
        compareAtPrice: product.compareAtPrice,
        quantity,
        maxStock: selectedVariant.stock,
      },
      !goToCheckout,
    );

    if (goToCheckout) {
      router.push("/checkout");
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          customerName: revName,
          rating: revRating,
          title: revTitle,
          comment: revComment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not post review.", "error");
        return;
      }
      setReviews((prev) => [data.review, ...prev]);
      setRevName("");
      setRevTitle("");
      setRevComment("");
      notify("Thank you! Your review has been published.", "success");
    } catch {
      notify("Network error submitting review.", "error");
    } finally {
      setRevSubmitting(false);
    }
  };

  const avgRating =
    reviews.length > 0
      ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length
      : 5;

  return (
    <div className="bg-white text-[#07111F]">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-6 sm:py-10 lg:py-12">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-[11px] uppercase tracking-[0.12em] text-[#7D8795] mb-5 sm:mb-8 flex flex-wrap gap-2">
          <Link href="/" className="hover:text-[#07111F] transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link href={`/shop?category=${product.category.slug}`} className="hover:text-[#07111F] transition-colors">
            {product.category.name}
          </Link>
          <span>/</span>
          <span className="text-[#07111F] font-semibold">{product.name}</span>
        </nav>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
          {/* LEFT: Editorial Stacked Gallery (Desktop) + Carousel (Mobile) */}
          <div className="lg:col-span-7 space-y-3">
            {/* Mobile Single Viewer */}
            <div className="lg:hidden space-y-3">
              <div className="relative aspect-[4/5] rounded-none bg-[#F5F8FC] overflow-hidden group flex items-center justify-center">
                <Image
                  src={images[activeImgIdx]?.url ?? images[0].url}
                  alt={images[activeImgIdx]?.alt ?? product.name}
                  fill
                  preload
                  sizes="100vw"
                  className={`${
                    images[activeImgIdx]?.isCutout
                      ? "object-contain p-8 drop-shadow-[0_28px_32px_rgba(7,17,31,0.16)]"
                      : "object-cover"
                  } cursor-zoom-in`}
                  onClick={() => setLightboxOpen(true)}
                />
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="Open full-screen viewer"
                  className="absolute bottom-3 right-3 rounded-none bg-white/95 p-2.5 text-[#07111F]"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
              {images.length > 1 && (
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar">
                  {images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImgIdx(idx)}
                      className={`relative w-16 h-20 rounded-none bg-[#F5F8FC] border flex-shrink-0 overflow-hidden ${
                        idx === activeImgIdx ? "border-[#07111F]" : "border-[#E4EAF2]"
                      }`}
                    >
                      <Image
                        src={img.url}
                        alt={img.alt || product.name}
                        fill
                        sizes="64px"
                        className={img.isCutout ? "object-contain p-1.5" : "object-cover"}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Desktop Stacked Editorial Gallery (activeImgIdx always leads as col-span-2 hero) */}
            <div className="hidden lg:grid grid-cols-2 gap-3">
              {[
                { img: images[activeImgIdx] ?? images[0], origIdx: activeImgIdx },
                ...images
                  .map((img, origIdx) => ({ img, origIdx }))
                  .filter(({ origIdx }) => origIdx !== activeImgIdx),
              ].map(({ img, origIdx }, displayIdx) => (
                <button
                  key={`${img.id}-${origIdx}`}
                  type="button"
                  onClick={() => {
                    setActiveImgIdx(origIdx);
                    setLightboxOpen(true);
                  }}
                  className={`relative rounded-none bg-[#F5F8FC] overflow-hidden group cursor-zoom-in ${
                    displayIdx === 0 ? "col-span-2 aspect-[4/4.2]" : "aspect-[4/5]"
                  }`}
                >
                  <Image
                    src={img.url}
                    alt={img.alt || product.name}
                    fill
                    preload={displayIdx === 0}
                    sizes={displayIdx === 0 ? "58vw" : "29vw"}
                    className={`${
                      img.isCutout
                        ? "object-contain p-10 drop-shadow-[0_28px_32px_rgba(7,17,31,0.14)]"
                        : "object-cover"
                    } transition-transform duration-500 group-hover:scale-[1.03]`}
                  />
                </button>
              ))}
            </div>
          </div>

          {/* RIGHT: Sticky Minimal Purchase Panel */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            {/* Rating + Title + Price */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5 text-[#07111F]">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`w-3.5 h-3.5 ${
                        i < Math.round(avgRating) ? "fill-[#07111F]" : "opacity-25"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs text-[#7D8795]">
                  ({reviews.length} {reviews.length === 1 ? "review" : "reviews"})
                </span>
              </div>

              <h1 className="font-display font-bold text-xl sm:text-2xl lg:text-[26px] uppercase tracking-[0.03em] leading-[1.1] text-[#07111F]">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-baseline gap-3">
                <span className="font-bold text-2xl text-[#07111F] tabular-nums">
                  {formatINR(displayPrice)}
                </span>
                {product.compareAtPrice && product.compareAtPrice > displayPrice && (
                  <span className="text-sm text-[#7D8795] line-through tabular-nums">
                    {formatINR(product.compareAtPrice)}
                  </span>
                )}
                {discount > 0 && (
                  <span className="rounded-none bg-[#07111F] text-white text-[10px] font-bold uppercase tracking-[0.12em] px-2 py-0.5">
                    -{discount}%
                  </span>
                )}
              </div>

              {(product.shortDescription || product.description) && (
                <p className="text-xs sm:text-[13px] text-[#7D8795] leading-relaxed line-clamp-3 pt-1">
                  {product.shortDescription || product.description}
                </p>
              )}
            </div>

            {/* Circular Color Swatches */}
            {distinctColors.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  Color: <span className="font-normal text-[#7D8795]">{selectedColor}</span>
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  {distinctColors.map(([colorName, hex]) => {
                    const active = selectedColor === colorName;
                    return (
                      <button
                        key={colorName}
                        type="button"
                        title={colorName}
                        aria-label={`Color ${colorName}`}
                        onClick={() => {
                          const prevSize = selectedVariant?.size;
                          setSelectedColor(colorName);
                          const nextColorVariants = activeVariants.filter(
                            (v) => v.color === colorName
                          );
                          const matchingSize = prevSize
                            ? nextColorVariants.find(
                                (v) => v.size === prevSize && v.stock > 0
                              )
                            : null;
                          setSelectedVariantId(matchingSize?.id ?? "");
                          const needle = colorName.toLowerCase();
                          const matchIdx = images.findIndex((img) => {
                            const alt = (img.alt || "").toLowerCase();
                            const url = img.url.toLowerCase();
                            if (alt.includes(needle) || url.includes(needle)) return true;
                            const words = needle.split(/\s+/).filter((w) => w.length >= 3);
                            return words.some((w) => alt.includes(w) || url.includes(w));
                          });
                          if (matchIdx !== -1) {
                            setActiveImgIdx(matchIdx);
                          }
                        }}
                        className={`w-7 h-7 rounded-full border transition-all cursor-pointer flex items-center justify-center ${
                          active
                            ? "ring-2 ring-[#07111F] ring-offset-2 border-black/20"
                            : "border-black/20 hover:scale-105"
                        }`}
                        style={{ backgroundColor: hex || "#07111F" }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Size Selection */}
            <div id="size-guide" className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  Size
                  {selectedVariant && (
                    <span className="ml-2 font-normal text-[#7D8795]">
                      · {selectedVariant.stock} in stock
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7D8795] hover:text-[#07111F] transition-colors cursor-pointer"
                >
                  <Ruler className="w-3.5 h-3.5" /> Size Guide
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {variantsForColor.map((variant) => {
                  const out = variant.stock <= 0;
                  const active = selectedVariantId === variant.id;
                  return (
                    <motion.button
                      key={variant.id}
                      type="button"
                      disabled={out}
                      whileTap={out ? undefined : { scale: 0.97 }}
                      onClick={() => {
                        setSelectedVariantId(variant.id);
                        setSizeError(false);
                        setQuantity(1);
                      }}
                      className={`min-w-[48px] h-10 px-3.5 rounded-none text-xs font-bold uppercase tracking-[0.08em] border transition-colors cursor-pointer ${
                        out
                          ? "border-[#E4EAF2] text-[#7D8795] line-through opacity-45 cursor-not-allowed"
                          : active
                            ? "bg-[#07111F] text-white border-[#07111F]"
                            : "bg-white text-[#07111F] border-[#E4EAF2] hover:border-[#07111F]"
                      }`}
                    >
                      {variant.size}
                    </motion.button>
                  );
                })}
              </div>

              {sizeError && (
                <p className="text-xs font-medium text-red-600">
                  Please choose a size before adding this garment to your bag.
                </p>
              )}
            </div>

            {/* Quantity + Primary CTAs */}
            {(() => {
              const productCartItems = cart.filter((c) => c.productId === product.id);
              const selectedInBag = selectedVariant
                ? cart.find((c) => c.variantId === selectedVariant.id)
                : undefined;

              return (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-stretch gap-2.5">
                    <div className="inline-flex items-center rounded-none border border-[#E4EAF2] bg-white h-12 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedInBag) {
                            updateQuantity(
                              selectedInBag.variantId,
                              selectedInBag.quantity - 1
                            );
                          } else {
                            setQuantity((q) => Math.max(1, q - 1));
                          }
                        }}
                        aria-label="Decrease quantity"
                        className="w-11 h-full flex items-center justify-center rounded-none hover:bg-[#F5F8FC] transition-colors cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-10 text-center text-xs font-bold tabular-nums">
                        {selectedInBag ? selectedInBag.quantity : quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedInBag) {
                            updateQuantity(
                              selectedInBag.variantId,
                              Math.min(
                                selectedVariant?.stock ?? selectedInBag.maxStock,
                                selectedInBag.quantity + 1
                              )
                            );
                          } else {
                            setQuantity((q) => Math.min(selectedVariant?.stock ?? 10, q + 1));
                          }
                        }}
                        aria-label="Increase quantity"
                        className="w-11 h-full flex items-center justify-center rounded-none hover:bg-[#F5F8FC] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (selectedInBag) {
                          setIsCartOpen(true);
                        } else {
                          handleAddAction(false);
                        }
                      }}
                      className="flex-1 h-12 px-5 rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                    >
                      {selectedInBag ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                          <span>In Bag ({selectedInBag.quantity}) · View Bag</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-4 h-4 flex-shrink-0" />
                          <span>Add to Bag</span>
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAddAction(true)}
                    className="w-full h-12 px-6 rounded-none border border-[#07111F] bg-white text-[#07111F] hover:bg-[#07111F] hover:text-white text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                  >
                    <Zap className="w-4 h-4 flex-shrink-0" /> Buy It Now
                  </button>

                  {productCartItems.length > 0 && (
                    <div className="flex items-center justify-between gap-3 border border-[#E4EAF2] bg-[#F5F8FC] px-3.5 py-2.5 text-xs">
                      <span className="text-[#07111F]/80 truncate">
                        <span className="font-semibold text-[#07111F]">In your bag:</span>{" "}
                        {productCartItems.map((i) => `${i.size} × ${i.quantity}`).join(", ")}
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsCartOpen(true)}
                        className="font-bold uppercase tracking-[0.12em] text-[11px] text-[#07111F] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        View Bag →
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 3-Column Minimal Trust Strip */}
            <div className="grid grid-cols-3 gap-2 bg-[#F5F8FC] p-3.5 text-center">
              <div className="space-y-1">
                <Truck className="w-4 h-4 mx-auto text-[#07111F]" />
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#07111F]">
                  Free Shipping
                </p>
              </div>
              <div className="space-y-1 border-x border-[#E4EAF2]">
                <RefreshCw className="w-4 h-4 mx-auto text-[#07111F]" />
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#07111F]">
                  Easy Returns
                </p>
              </div>
              <div className="space-y-1">
                <ShieldCheck className="w-4 h-4 mx-auto text-[#07111F]" />
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#07111F]">
                  Heavyweight
                </p>
              </div>
            </div>

            {/* Minimal Hairline Accordions */}
            <div className="border-y border-[#E4EAF2] divide-y divide-[#E4EAF2]">
              {/* DETAILS */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setActiveInfoTab(activeInfoTab === "details" ? null : "details")
                  }
                  className="w-full py-4 flex items-center justify-between text-left text-[11px] font-bold uppercase tracking-[0.16em] text-[#07111F] cursor-pointer"
                >
                  <span>Details</span>
                  {activeInfoTab === "details" ? (
                    <Minus className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                </button>
                {activeInfoTab === "details" && (
                  <div className="pb-4 space-y-2.5 text-xs text-[#7D8795] leading-relaxed">
                    <p>{product.description}</p>
                    <p>
                      <span className="font-semibold text-[#07111F]">Fit:</span>{" "}
                      {product.fit || "TGD Streetwear Fit"} ·{" "}
                      <span className="font-semibold text-[#07111F]">SKU:</span> {product.sku}
                    </p>
                  </div>
                )}
              </div>

              {/* FABRIC & CARE */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setActiveInfoTab(activeInfoTab === "care" ? null : "care")
                  }
                  className="w-full py-4 flex items-center justify-between text-left text-[11px] font-bold uppercase tracking-[0.16em] text-[#07111F] cursor-pointer"
                >
                  <span>Composition &amp; Care</span>
                  {activeInfoTab === "care" ? (
                    <Minus className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                </button>
                {activeInfoTab === "care" && (
                  <div className="pb-4 space-y-2 text-xs text-[#7D8795] leading-relaxed">
                    <p>
                      <span className="font-semibold text-[#07111F]">Fabric:</span>{" "}
                      {product.fabric || "Heavyweight Cotton Blend"}
                    </p>
                    <p>
                      {product.washCare ||
                        "Cold gentle wash inside-out. Line dry in shade. Do not iron directly over print."}
                    </p>
                  </div>
                )}
              </div>

              {/* SIZE & FIT */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setActiveInfoTab(activeInfoTab === "size" ? null : "size")
                  }
                  className="w-full py-4 flex items-center justify-between text-left text-[11px] font-bold uppercase tracking-[0.16em] text-[#07111F] cursor-pointer"
                >
                  <span>Size &amp; Fit Chart</span>
                  {activeInfoTab === "size" ? (
                    <Minus className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                </button>
                {activeInfoTab === "size" && categorySizeChart.length > 0 && (
                  <div className="pb-4 overflow-x-auto">
                    <table className="w-full text-left text-xs border border-[#E4EAF2]">
                      <thead className="bg-[#F5F8FC] font-semibold border-b border-[#E4EAF2]">
                        <tr>
                          <th className="p-2">Size</th>
                          <th className="p-2">Chest / Waist</th>
                          <th className="p-2">Length</th>
                          <th className="p-2">Shoulder / Inseam</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4EAF2]">
                        {categorySizeChart.map((row) => (
                          <tr
                            key={row.size}
                            className={
                              selectedVariant?.size === row.size
                                ? "bg-[#07111F]/5 font-semibold"
                                : ""
                            }
                          >
                            <td className="p-2 font-semibold">{row.size}</td>
                            <td className="p-2">{row.waist || row.chest}</td>
                            <td className="p-2">{row.length}</td>
                            <td className="p-2">{row.inseam || row.shoulder}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* SHIPPING & RETURNS */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setActiveInfoTab(activeInfoTab === "shipping" ? null : "shipping")
                  }
                  className="w-full py-4 flex items-center justify-between text-left text-[11px] font-bold uppercase tracking-[0.16em] text-[#07111F] cursor-pointer"
                >
                  <span>Shipping &amp; Returns</span>
                  {activeInfoTab === "shipping" ? (
                    <Minus className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                </button>
                {activeInfoTab === "shipping" && (
                  <div className="pb-4 space-y-2 text-xs text-[#7D8795] leading-relaxed">
                    <p>
                      {settings.shippingCharge <= 0 || settings.freeShippingThreshold <= 0
                        ? "Free standard shipping on all orders across serviceable Indian PIN codes."
                        : `Free shipping on orders above ${formatINR(settings.freeShippingThreshold)} (otherwise ${formatINR(settings.shippingCharge)}).`}
                    </p>
                    <div className="flex gap-4 pt-1">
                      <Link href="/shipping-policy" className="underline text-[#07111F]">
                        Shipping Policy
                      </Link>
                      <Link href="/return-policy" className="underline text-[#07111F]">
                        Return Policy
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* REVIEWS */}
              <div>
                <button
                  type="button"
                  onClick={() =>
                    setActiveInfoTab(activeInfoTab === "reviews" ? null : "reviews")
                  }
                  className="w-full py-4 flex items-center justify-between text-left text-[11px] font-bold uppercase tracking-[0.16em] text-[#07111F] cursor-pointer"
                >
                  <span>Reviews ({reviews.length})</span>
                  {activeInfoTab === "reviews" ? (
                    <Minus className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                </button>
                {activeInfoTab === "reviews" && (
                  <div className="pb-5 space-y-4">
                    {reviews.length === 0 ? (
                      <p className="text-xs text-[#7D8795]">
                        No reviews yet. Be the first to share your fit feedback.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {reviews.map((rev) => (
                          <div key={rev.id} className="border border-[#E4EAF2] p-3.5 space-y-1">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="flex text-[#07111F]">
                                  {Array.from({ length: 5 }).map((_, i) => (
                                    <Star
                                      key={i}
                                      className={`w-3 h-3 ${i < rev.rating ? "fill-[#07111F]" : "opacity-25"}`}
                                    />
                                  ))}
                                </div>
                                <span className="font-semibold text-xs">{rev.customerName}</span>
                                {rev.isVerifiedPurchase && (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                )}
                              </div>
                              <span className="text-[11px] text-[#7D8795]">
                                {formatDateIN(rev.createdAt)}
                              </span>
                            </div>
                            {rev.title && <p className="font-semibold text-xs">{rev.title}</p>}
                            <p className="text-xs text-[#7D8795]">{rev.comment}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={handleReviewSubmit} className="border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4 space-y-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em]">Write a Review</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          placeholder="Your name"
                          value={revName}
                          onChange={(e) => setRevName(e.target.value)}
                          className="h-9 px-3 bg-white border border-[#E4EAF2] text-xs focus:outline-none focus:border-[#07111F]"
                        />
                        <select
                          value={revRating}
                          onChange={(e) => setRevRating(Number(e.target.value))}
                          className="h-9 px-3 bg-white border border-[#E4EAF2] text-xs focus:outline-none focus:border-[#07111F]"
                        >
                          <option value={5}>5 Stars</option>
                          <option value={4}>4 Stars</option>
                          <option value={3}>3 Stars</option>
                          <option value={2}>2 Stars</option>
                          <option value={1}>1 Star</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        placeholder="Headline (optional)"
                        value={revTitle}
                        onChange={(e) => setRevTitle(e.target.value)}
                        className="h-9 w-full px-3 bg-white border border-[#E4EAF2] text-xs focus:outline-none focus:border-[#07111F]"
                      />
                      <textarea
                        required
                        rows={2}
                        minLength={8}
                        value={revComment}
                        onChange={(e) => setRevComment(e.target.value)}
                        placeholder="Share fabric feel, print quality, and sizing fit..."
                        className="w-full p-3 bg-white border border-[#E4EAF2] text-xs focus:outline-none focus:border-[#07111F]"
                      />
                      <button
                        type="submit"
                        disabled={revSubmitting}
                        className="bg-[#07111F] text-white px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] disabled:opacity-60 cursor-pointer"
                      >
                        {revSubmitting ? "Submitting..." : "Submit Review"}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Quality in Every Detail (Editorial Split inspired by Avenue PDP) */}
        <div className="mt-16 sm:mt-24 pt-14 border-t border-[#E4EAF2] grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
                Craftsmanship
              </p>
              <h2 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl uppercase tracking-[0.04em] text-[#07111F]">
                Quality in Every Detail
              </h2>
            </div>
            <p className="text-sm text-[#7D8795] leading-relaxed max-w-lg">
              Built with heavyweight combed cotton, reinforced collar ribbing, and high-density prints engineered to hold their structure wash after wash.
            </p>
            <div className="grid grid-cols-3 gap-6 pt-4 border-t border-[#E4EAF2]">
              <div>
                <p className="font-display font-bold text-2xl sm:text-3xl text-[#07111F]">240+</p>
                <p className="mt-1 text-[11px] uppercase tracking-[0.1em] text-[#7D8795]">
                  GSM Weight
                </p>
              </div>
              <div>
                <p className="font-display font-bold text-2xl sm:text-3xl text-[#07111F]">100%</p>
                <p className="mt-1 text-[11px] uppercase tracking-[0.1em] text-[#7D8795]">
                  Combed Cotton
                </p>
              </div>
              <div>
                <p className="font-display font-bold text-2xl sm:text-3xl text-[#07111F]">99%</p>
                <p className="mt-1 text-[11px] uppercase tracking-[0.1em] text-[#7D8795]">
                  Shape Retention
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] bg-[#F5F8FC] overflow-hidden">
              <Image
                src={settings.campaignImageUrl || "/images/campaign/tgd-world-v2.jpg"}
                alt="THE GOKU DRIP Craftsmanship"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-top"
              />
            </div>
          </div>
        </div>

        {/* Related Products ("You May Also Like") */}
        {relatedProducts.length > 0 && (
          <div className="mt-16 sm:mt-24 pt-12 border-t border-[#E4EAF2]">
            <div className="flex items-end justify-between gap-4 mb-8">
              <h2 className="font-display font-bold text-lg sm:text-2xl uppercase tracking-[0.04em] text-[#07111F]">
                You May Also Like
              </h2>
              <Link
                href="/shop"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#07111F] hover:opacity-65 transition-opacity"
              >
                View All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10">
              {relatedProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}

        {/* Recently Viewed */}
        {recentProducts.length > 0 && (
          <div className="mt-14 pt-12 border-t border-[var(--theme-border)]">
            <h2 className="tgd-display-section mb-6">
              Recently Viewed
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {recentProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Image Lightbox */}
      <AnimatePresence>
        {lightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-50 bg-[#07111F]/92 flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close image viewer"
              className="absolute top-5 right-5 rounded-none text-white p-2.5 bg-white/10 hover:bg-[#1677FF] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl aspect-[4/5] rounded-none overflow-hidden"
            >
              <Image
                src={images[activeImgIdx]?.url ?? images[0].url}
                alt={product.name}
                fill
                sizes="90vw"
                className="object-contain"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Size Guide Modal */}
      <AnimatePresence>
        {sizeGuideOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSizeGuideOpen(false)}
            className="fixed inset-0 z-50 bg-[#07111F]/65 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[var(--theme-bg)] rounded-none max-w-lg w-full p-6 border border-[var(--theme-border)] shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-lg">
                  {product.category.name} Size Guide
                </h3>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(false)}
                  className="p-1.5 rounded-none hover:bg-[var(--theme-surface)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="overflow-x-auto rounded-none border border-[var(--theme-border)]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--theme-surface)] font-semibold border-b border-[var(--theme-border)]">
                    <tr>
                      <th className="p-3">Size</th>
                      <th className="p-3">Chest / Waist</th>
                      <th className="p-3">Length</th>
                      <th className="p-3">Shoulder / Inseam</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--theme-border)]">
                    {categorySizeChart.map((r) => (
                      <tr key={r.size}>
                        <td className="p-3 font-semibold">{r.size}</td>
                        <td className="p-3">{r.waist || r.chest}</td>
                        <td className="p-3">{r.length}</td>
                        <td className="p-3">{r.inseam || r.shoulder}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
