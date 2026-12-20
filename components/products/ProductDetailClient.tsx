"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  CheckCircle2,
  Info,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  Ruler,
  Shirt,
  ShoppingBag,
  Sparkles,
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
    addToCart,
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
    "size" | "care" | "reviews" | "about" | "shipping" | "returns"
  >("size");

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

  const infoTabs: {
    id: "size" | "care" | "reviews" | "about" | "shipping" | "returns";
    label: string;
    icon: React.ReactNode;
  }[] = [
    { id: "size", label: "Size & Fit", icon: <Shirt className="w-3.5 h-3.5 flex-shrink-0" /> },
    { id: "care", label: "Fabric & Care", icon: <Sparkles className="w-3.5 h-3.5 flex-shrink-0" /> },
    { id: "reviews", label: `Reviews (${reviews.length})`, icon: <Star className="w-3.5 h-3.5 flex-shrink-0" /> },
    { id: "about", label: "About", icon: <Info className="w-3.5 h-3.5 flex-shrink-0" /> },
    { id: "shipping", label: "Shipping", icon: <Truck className="w-3.5 h-3.5 flex-shrink-0" /> },
    { id: "returns", label: "Returns", icon: <RefreshCw className="w-3.5 h-3.5 flex-shrink-0" /> },
  ];

  return (
    <div className="bg-[var(--theme-bg)]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-10 lg:py-12">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs text-[var(--theme-muted)] mb-3.5 sm:mb-6 flex flex-wrap gap-2">
          <Link href="/" className="hover:text-[var(--theme-primary)]">
            Home
          </Link>
          <span>/</span>
          <Link href={`/shop?category=${product.category.slug}`} className="hover:text-[var(--theme-primary)]">
            {product.category.name}
          </Link>
          <span>/</span>
          <span className="text-[var(--theme-text)] font-medium">{product.name}</span>
        </nav>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 lg:gap-12">
          {/* LEFT: Gallery + Zoom + Lightbox */}
          <div className="lg:col-span-7 space-y-3">
            <div className="relative aspect-square sm:aspect-[4/5] rounded-[20px] bg-[var(--theme-surface)] border border-[var(--theme-border)] overflow-hidden group flex items-center justify-center">
              <Image
                src={images[activeImgIdx]?.url ?? images[0].url}
                alt={images[activeImgIdx]?.alt ?? product.name}
                fill
                preload
                sizes="(max-width: 1024px) 100vw, 55vw"
                className={`${
                  images[activeImgIdx]?.isCutout
                    ? "object-contain p-8 sm:p-12 drop-shadow-[0_28px_32px_rgba(7,17,31,0.16)]"
                    : "object-cover"
                } transition-transform duration-500 group-hover:scale-105 cursor-zoom-in`}
                onClick={() => setLightboxOpen(true)}
              />
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="Open full-screen viewer"
                className="absolute bottom-4 right-4 rounded-[10px] bg-white/95 border border-[#E4EAF2] p-2.5 text-[#171B23] hover:bg-[#1677FF] hover:text-white hover:border-[#1677FF] transition-colors"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            {images.length > 1 && (
              <div className="flex gap-3 overflow-x-auto no-scrollbar">
                {images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImgIdx(idx)}
                    className={`relative w-20 h-24 rounded-[12px] bg-[var(--theme-surface)] border flex-shrink-0 overflow-hidden transition-colors ${
                      idx === activeImgIdx
                        ? "border-[var(--theme-primary)] ring-2 ring-[var(--theme-primary)]/25"
                        : "border-[var(--theme-border)] hover:border-[var(--theme-primary)]"
                    }`}
                  >
                    <Image
                      src={img.url}
                      alt={img.alt || product.name}
                      fill
                      sizes="80px"
                      className={img.isCutout ? "object-contain p-1.5" : "object-cover"}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: Clean Purchase Area */}
          <div className="lg:col-span-5 space-y-4 sm:space-y-5">
            <div>
              <h1 className="tgd-display-page text-[var(--theme-text)]">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-baseline gap-2.5 mt-2">
                <span className="font-bold text-2xl sm:text-3xl text-[var(--theme-text)]">
                  {formatINR(displayPrice)}
                </span>
                {product.compareAtPrice && product.compareAtPrice > displayPrice && (
                  <span className="text-base text-[var(--theme-muted)] line-through">
                    {formatINR(product.compareAtPrice)}
                  </span>
                )}
                {discount > 0 && (
                  <span className="rounded-[8px] bg-[var(--theme-surface)] border border-[var(--theme-border)] text-[var(--theme-primary)] text-xs font-semibold px-2.5 py-0.5">
                    {discount}% Off
                  </span>
                )}
              </div>
            </div>

            {/* Color Selection */}
            {distinctColors.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--theme-text)] mr-1">
                  Color: <span className="font-normal text-[var(--theme-muted)]">{selectedColor}</span>
                </span>
                {distinctColors.map(([colorName, hex]) => (
                  <button
                    key={colorName}
                    type="button"
                    onClick={() => {
                      setSelectedColor(colorName);
                      setSelectedVariantId("");
                      const needle = colorName.toLowerCase();
                      const matchIdx = images.findIndex((img) => {
                        const alt = (img.alt || "").toLowerCase();
                        const url = img.url.toLowerCase();
                        if (alt.includes(needle)) return true;
                        const words = needle.split(/\s+/).filter((w) => w.length >= 3);
                        return words.some((w) => alt.includes(w) || url.includes(w));
                      });
                      if (matchIdx !== -1) {
                        setActiveImgIdx(matchIdx);
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[8px] border text-xs font-medium transition-colors cursor-pointer ${
                      selectedColor === colorName
                        ? "border-[var(--theme-primary)] bg-[var(--theme-surface)] font-semibold"
                        : "border-[var(--theme-border)] hover:border-[var(--theme-primary)]"
                    }`}
                  >
                    {hex && (
                      <span
                        className="w-3 h-3 rounded-full border border-black/20 flex-shrink-0"
                        style={{ backgroundColor: hex }}
                      />
                    )}
                    <span>{colorName}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Size Selection */}
            <div id="size-guide">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[var(--theme-text)]">
                  Select Size <span className="text-[var(--theme-primary)]">*</span>
                  {selectedVariant && (
                    <span className="ml-2 font-normal text-emerald-600">
                      ({selectedVariant.stock} in stock)
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--theme-primary)] hover:underline"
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
                      className={`min-w-[48px] sm:min-w-[52px] h-10 sm:h-11 px-3 sm:px-3.5 rounded-[10px] text-xs font-semibold border transition-colors ${
                        out
                          ? "border-[var(--theme-border)] text-[var(--theme-muted)] line-through opacity-50 cursor-not-allowed"
                          : active
                            ? "bg-[#07111F] text-white border-[#07111F]"
                            : "bg-[var(--theme-bg)] text-[var(--theme-text)] border-[var(--theme-border)] hover:border-[var(--theme-primary)]"
                      }`}
                    >
                      {variant.size}
                    </motion.button>
                  );
                })}
              </div>

              {sizeError && (
                <p className="text-xs font-medium text-red-600 mt-2">
                  Please choose a size before adding this garment to your bag.
                </p>
              )}
            </div>

            {/* Quantity + Primary CTAs */}
            <div className="space-y-2.5 pt-0.5">
              <div className="flex items-stretch gap-2.5">
                <div className="inline-flex items-center rounded-[10px] border border-[var(--theme-border)] bg-[var(--theme-bg)] h-11 sm:h-12 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="w-10 sm:w-11 h-full flex items-center justify-center rounded-l-[10px] hover:bg-[var(--theme-surface)]"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-9 sm:w-10 text-center text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) => Math.min(selectedVariant?.stock ?? 10, q + 1))
                    }
                    aria-label="Increase quantity"
                    className="w-10 sm:w-11 h-full flex items-center justify-center rounded-r-[10px] hover:bg-[var(--theme-surface)]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleAddAction(false)}
                  className="tgd-btn-secondary flex-1 h-11 sm:h-12 px-5 text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap border-[var(--theme-text)]/20"
                >
                  <ShoppingBag className="w-4 h-4 flex-shrink-0" /> Add to Bag
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleAddAction(true)}
                className="tgd-btn-primary w-full h-11 sm:h-12 px-6 text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Zap className="w-4 h-4 flex-shrink-0" /> Buy Now
              </button>
            </div>

            {/* Tabbed Product Information Box */}
            <div className="rounded-[16px] bg-[var(--theme-surface)] border border-[var(--theme-border)] p-4 sm:p-5 space-y-4 overflow-hidden">
              <div
                role="tablist"
                aria-label="Product details"
                className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-2.5 border-b border-[var(--theme-border)] pb-3"
              >
                {infoTabs.map((tab) => {
                  const isActive = activeInfoTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveInfoTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 min-w-0 max-w-full pb-1.5 text-[11px] uppercase tracking-[0.04em] whitespace-nowrap border-b-2 transition-colors cursor-pointer justify-self-start ${
                        isActive
                          ? "border-[var(--theme-text)] text-[var(--theme-text)] font-bold"
                          : "border-transparent text-[var(--theme-muted)] hover:text-[var(--theme-text)] font-semibold"
                      }`}
                    >
                      {tab.icon}
                      <span className="truncate">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeInfoTab === "size" && (
                <div className="space-y-4 text-xs sm:text-sm text-[var(--theme-text)]/85">
                  <div className="space-y-1.5">
                    <p>
                      <span className="font-semibold text-[var(--theme-text)]">Fit:</span>{" "}
                      {product.fit || "TGD Streetwear Fit"}
                    </p>
                    <p>
                      <span className="font-semibold text-[var(--theme-text)]">Category:</span>{" "}
                      {product.category.name}
                    </p>
                  </div>

                  {categorySizeChart.length > 0 && (
                    <div className="overflow-x-auto rounded-[10px] border border-[var(--theme-border)] bg-[var(--theme-bg)]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[var(--theme-surface)] font-semibold border-b border-[var(--theme-border)]">
                          <tr>
                            <th className="p-2.5">Size</th>
                            <th className="p-2.5">Chest / Waist</th>
                            <th className="p-2.5">Length</th>
                            <th className="p-2.5">Shoulder / Inseam</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--theme-border)]">
                          {categorySizeChart.map((row) => (
                            <tr
                              key={row.size}
                              className={
                                selectedVariant?.size === row.size
                                  ? "bg-[var(--theme-primary)]/8 font-semibold"
                                  : ""
                              }
                            >
                              <td className="p-2.5 font-semibold">{row.size}</td>
                              <td className="p-2.5">{row.waist || row.chest}</td>
                              <td className="p-2.5">{row.length}</td>
                              <td className="p-2.5">{row.inseam || row.shoulder}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {activeInfoTab === "care" && (
                <div className="space-y-3 text-xs sm:text-sm text-[var(--theme-muted)]">
                  <div>
                    <span className="block font-semibold text-[var(--theme-text)] mb-0.5">
                      Fabric Composition
                    </span>
                    <p>{product.fabric || "Heavyweight Cotton Blend"}</p>
                  </div>
                  <div>
                    <span className="block font-semibold text-[var(--theme-text)] mb-0.5">
                      Wash &amp; Care Instructions
                    </span>
                    <p className="leading-relaxed">
                      {product.washCare ||
                        "Cold gentle wash inside-out. Line dry in shade. Do not iron directly over print."}
                    </p>
                  </div>
                  <div>
                    <span className="block font-semibold text-[var(--theme-text)] mb-0.5">
                      SKU
                    </span>
                    <p>{product.sku}</p>
                  </div>
                </div>
              )}

              {activeInfoTab === "about" && (
                <div className="space-y-3 text-xs sm:text-sm text-[var(--theme-muted)]">
                  <p className="leading-relaxed text-[var(--theme-text)]/85">{product.description}</p>
                  <div className="grid grid-cols-2 gap-3 text-xs pt-1 border-t border-[var(--theme-border)]">
                    <div>
                      <span className="block font-semibold text-[var(--theme-text)]">Category</span>
                      <span>{product.category.name}</span>
                    </div>
                    <div>
                      <span className="block font-semibold text-[var(--theme-text)]">Fit</span>
                      <span>{product.fit || "TGD Streetwear Fit"}</span>
                    </div>
                  </div>
                </div>
              )}

              {activeInfoTab === "shipping" && (
                <div className="space-y-2.5 text-xs sm:text-sm text-[var(--theme-muted)]">
                  <p className="text-[var(--theme-text)]/85 leading-relaxed">
                    {settings.shippingCharge <= 0 || settings.freeShippingThreshold <= 0
                      ? "Free standard shipping on all orders across serviceable Indian PIN codes — no shipping charges."
                      : `Free shipping on orders above ${formatINR(settings.freeShippingThreshold)} (otherwise ${formatINR(settings.shippingCharge)}).`}
                  </p>
                  {settings.estimatedProcessingDays && (
                    <p>Dispatch within {settings.estimatedProcessingDays}.</p>
                  )}
                  {settings.estimatedDeliveryDays && (
                    <p>Estimated delivery: {settings.estimatedDeliveryDays}.</p>
                  )}
                  <Link
                    href="/shipping-policy"
                    className="inline-block text-xs font-semibold text-[var(--theme-primary)] underline"
                  >
                    Read full Shipping Policy
                  </Link>
                </div>
              )}

              {activeInfoTab === "returns" && (
                <div className="space-y-2.5 text-xs sm:text-sm text-[var(--theme-muted)]">
                  <p className="text-[var(--theme-text)]/85 leading-relaxed">
                    Returns and size exchanges are accepted for unworn, unwashed items with original tags intact.
                    {typeof settings.returnWindowDays === "number" && settings.returnWindowDays > 0
                      ? ` Return window: ${settings.returnWindowDays} days from delivery.`
                      : ""}
                  </p>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <Link
                      href="/return-policy"
                      className="font-semibold text-[var(--theme-primary)] underline"
                    >
                      Return Policy
                    </Link>
                    <Link
                      href="/refund-policy"
                      className="font-semibold text-[var(--theme-primary)] underline"
                    >
                      Refund Policy
                    </Link>
                  </div>
                </div>
              )}

              {activeInfoTab === "reviews" && (
                <div className="space-y-4">
                  {reviews.length === 0 ? (
                    <p className="text-xs text-[var(--theme-muted)]">
                      No reviews for this garment yet. Be the first to share your feedback.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {reviews.map((rev) => (
                        <div
                          key={rev.id}
                          className="rounded-[12px] bg-[var(--theme-bg)] border border-[var(--theme-border)] p-4 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="flex text-[var(--theme-primary)]">
                                {Array.from({ length: 5 }).map((_, i) => (
                                  <Star
                                    key={i}
                                    className={`w-3.5 h-3.5 ${i < rev.rating ? "fill-[#1677FF]" : "opacity-25"}`}
                                  />
                                ))}
                              </div>
                              <span className="font-semibold text-xs">{rev.customerName}</span>
                              {rev.isVerifiedPurchase && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                                  <CheckCircle2 className="w-3 h-3" /> Verified
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-[var(--theme-muted)]">
                              {formatDateIN(rev.createdAt)}
                            </span>
                          </div>
                          {rev.title && <p className="font-semibold text-xs">{rev.title}</p>}
                          <p className="text-xs text-[var(--theme-muted)]">{rev.comment}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={handleReviewSubmit}
                    className="rounded-[14px] bg-[var(--theme-bg)] border border-[var(--theme-border)] p-4 space-y-3"
                  >
                    <p className="text-xs font-semibold">Write a Review</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        placeholder="Your name"
                        value={revName}
                        onChange={(e) => setRevName(e.target.value)}
                        className="tgd-input px-3 py-2 text-xs"
                      />
                      <select
                        value={revRating}
                        onChange={(e) => setRevRating(Number(e.target.value))}
                        className="tgd-input px-3 py-2 text-xs"
                      >
                        <option value={5}>5 Stars — Outstanding</option>
                        <option value={4}>4 Stars — Great Fit</option>
                        <option value={3}>3 Stars — Good</option>
                        <option value={2}>2 Stars — Fair</option>
                        <option value={1}>1 Star — Needs Improvement</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      placeholder="Headline (optional)"
                      value={revTitle}
                      onChange={(e) => setRevTitle(e.target.value)}
                      className="tgd-input w-full px-3 py-2 text-xs"
                    />
                    <textarea
                      required
                      rows={2}
                      minLength={8}
                      value={revComment}
                      onChange={(e) => setRevComment(e.target.value)}
                      placeholder="Share fabric feel, print quality, and sizing fit..."
                      className="tgd-input w-full px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={revSubmitting}
                      className="tgd-btn-primary px-5 py-2.5 text-xs disabled:opacity-60"
                    >
                      {revSubmitting ? "Submitting..." : "Submit Review"}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <div className="mt-16 pt-12 border-t border-[var(--theme-border)]">
            <h2 className="tgd-display-section mb-6">
              You May Also Like
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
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
              className="absolute top-5 right-5 rounded-[10px] text-white p-2.5 bg-white/10 hover:bg-[#1677FF] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl aspect-[4/5] rounded-[20px] overflow-hidden"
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
              className="bg-[var(--theme-bg)] rounded-[18px] max-w-lg w-full p-6 border border-[var(--theme-border)] shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-lg">
                  {product.category.name} Size Guide
                </h3>
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(false)}
                  className="p-1.5 rounded-[8px] hover:bg-[var(--theme-surface)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="overflow-x-auto rounded-[12px] border border-[var(--theme-border)]">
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
