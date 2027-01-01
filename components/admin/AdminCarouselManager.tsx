"use client";

import React, { useState } from "react";
import { ArrowDown, ArrowUp, Eye, Loader2, Plus, Trash2, UploadCloud } from "lucide-react";
import { DEFAULT_CAROUSEL_SLIDES, type CarouselSlideData } from "@/lib/theme";
import { formatINR } from "@/lib/utils/format";
import { SlideMedia } from "@/components/home/SlideMedia";
import type { AdminProduct } from "@/components/admin/AdminProductsManager";

export function AdminCarouselManager({
  initialSlides,
  products,
  onReload,
  onSettingsSaved,
}: {
  initialSlides: CarouselSlideData[] | undefined;
  products: AdminProduct[];
  onReload: () => Promise<void>;
  onSettingsSaved?: (settings: Record<string, unknown>) => void;
}) {
  const [slides, setSlides] = useState<CarouselSlideData[]>(
    initialSlides?.length ? initialSlides : DEFAULT_CAROUSEL_SLIDES,
  );
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [showPreview, setShowPreview] = useState(true);

  const activeSlide = slides[selectedIndex] ?? slides[0];

  const updateSlide = (idx: number, patch: Partial<CarouselSlideData>) => {
    setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const addSlide = () => {
    const newSlide: CarouselSlideData = {
      id: `slide-${Date.now()}`,
      slideType: "PROMOTION",
      productId: null,
      badge: "NEW DROP",
      heading: "New Featured Slide",
      subtitle: "Highlight a product, drop, or seasonal promotion.",
      promoText: "",
      ctaLabel: "Shop Now",
      ctaHref: "/shop",
      secondaryCtaLabel: null,
      secondaryCtaHref: null,
      imageUrl: "/images/tgd-showcase-stage.webp",
      sortOrder: slides.length + 1,
      isActive: true,
      startsAt: null,
      endsAt: null,
    };
    setSlides((prev) => [...prev, newSlide]);
    setSelectedIndex(slides.length);
  };

  const removeSlide = (idx: number) => {
    if (slides.length <= 1) return;
    setSlides((prev) =>
      prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, sortOrder: i + 1 })),
    );
    setSelectedIndex(Math.max(0, idx - 1));
  };

  const moveSlide = (from: number, to: number) => {
    if (to < 0 || to >= slides.length) return;
    const next = [...slides];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setSlides(next.map((s, i) => ({ ...s, sortOrder: i + 1 })));
    setSelectedIndex(to);
  };

  const handleSelectProduct = (idx: number, productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) {
      updateSlide(idx, { productId: null });
      return;
    }
    const primaryImg =
      prod.images.find((i) => i.isPrimary)?.url ?? prod.images[0]?.url ?? null;
    updateSlide(idx, {
      productId: prod.id,
      heading: prod.name,
      subtitle: prod.shortDescription || prod.description.slice(0, 140),
      ctaLabel: "Shop Now",
      ctaHref: `/product/${prod.slug}`,
      imageUrl: primaryImg,
    });
  };

  const handleUploadMedia = async (idx: number, files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploading(true);
    setFeedback("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("scope", "carousel");
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Failed to upload slide media.");
      } else {
        updateSlide(idx, { imageUrl: data.url });
      }
    } catch {
      setFeedback("Network error uploading slide media.");
    } finally {
      setUploading(false);
    }
  };

  const handlePublish = async () => {
    if (saving) return;
    setSaving(true);
    setFeedback("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carouselSlides: slides.map((s, idx) => ({ ...s, sortOrder: idx + 1 })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Failed to save carousel slides.");
      } else {
        setFeedback("Homepage carousel slides published & synced.");
        if (onSettingsSaved && data.settings) {
          onSettingsSaved(data.settings);
        } else {
          await onReload();
        }
      }
    } catch {
      setFeedback("Network error saving carousel slides.");
    } finally {
      setSaving(false);
    }
  };

  const linkedProduct = activeSlide?.productId
    ? products.find((p) => p.id === activeSlide.productId) ?? null
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl">Homepage Featured Carousel</h2>
          <p className="text-xs text-[#7D8795]">
            Manage the 3 featured slides displayed immediately below the storefront header.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4EAF2] bg-white px-4 py-2 text-xs font-semibold hover:border-[#1677FF] transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4 text-[#1677FF]" />
            {showPreview ? "Hide Preview" : "Preview Slide"}
          </button>
          <button
            type="button"
            onClick={addSlide}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4EAF2] bg-white px-4 py-2 text-xs font-semibold hover:border-[#1677FF] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Slide
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-5 py-2 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {saving ? "Publishing..." : "Publish Carousel"}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            /fail|error/i.test(feedback)
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-emerald-50/70 border-emerald-200 text-emerald-800"
          }`}
        >
          {feedback}
        </div>
      )}

      {/* Slide Selector Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {slides.map((slide, idx) => (
          <div
            key={slide.id}
            onClick={() => setSelectedIndex(idx)}
            className={`cursor-pointer rounded-xl border p-4 transition-colors flex items-center justify-between gap-3 ${
              selectedIndex === idx
                ? "bg-[#07111F] text-white border-[#07111F] shadow-sm"
                : "bg-white text-[#171B23] border-[#E4EAF2] hover:border-[#1677FF]"
            }`}
          >
            <div className="min-w-0">
              <p
                className={`text-[10px] font-semibold uppercase tracking-wider ${
                  selectedIndex === idx ? "text-[#A9D3FF]" : "text-[#1677FF]"
                }`}
              >
                Slot {idx + 1} · {slide.slideType} · {slide.isActive ? "Active" : "Disabled"}
              </p>
              <p className="font-bold text-sm truncate mt-0.5">{slide.heading}</p>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  moveSlide(idx, idx - 1);
                }}
                disabled={idx === 0}
                aria-label="Move slide up"
                className="p-1 rounded-none border border-current/20 disabled:opacity-30"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  moveSlide(idx, idx + 1);
                }}
                disabled={idx === slides.length - 1}
                aria-label="Move slide down"
                className="p-1 rounded-none border border-current/20 disabled:opacity-30"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              {slides.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeSlide(idx);
                  }}
                  aria-label="Remove slide"
                  className="p-1 rounded-none text-red-400 hover:text-red-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Live Preview */}
      {showPreview && activeSlide && (
        <div className="space-y-2">
          <div
            className="relative w-full h-[280px] sm:h-[340px] rounded-none overflow-hidden border border-[#E4EAF2]"
            style={{ background: "linear-gradient(135deg, #07111F 0%, #0B1F3A 55%, #1677FF 100%)" }}
          >
            <SlideMedia
              src={
                activeSlide.imageUrl ||
                linkedProduct?.images[0]?.url ||
                "/images/products/goku-ronin-tee.webp"
              }
              alt={activeSlide.heading}
              isActive
              sizes="(max-width: 1024px) 100vw, 1200px"
              cutoutPaddingClass="p-4"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07111F]/45 via-[#07111F]/12 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-2.5">
              <span className="rounded-none bg-[#1677FF] text-white font-bold text-xs uppercase tracking-[0.12em] px-6 py-3 shadow-lg ring-1 ring-white/25">
                SHOP NOW
              </span>
              <div className="inline-flex items-center gap-1.5 rounded-none bg-[#07111F]/65 border border-white/15 px-2.5 py-1.5">
                <span className="h-1.5 w-6 rounded-none bg-[#318BFF]" />
                <span className="h-1.5 w-2 rounded-none bg-white/45" />
                <span className="h-1.5 w-2 rounded-none bg-white/45" />
              </div>
            </div>
          </div>
          <p className="text-[11px] text-[#7D8795]">
            Storefront displays the full-bleed slide media (image, GIF, or looping video) with a single centered SHOP NOW button linking to /shop.
          </p>
        </div>
      )}

      {/* Editor Form */}
      {activeSlide && (
        <div className="rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-5 text-xs shadow-[0_1px_2px_rgba(7,17,31,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4EAF2] pb-3">
            <h3 className="font-bold text-base">
              Editing Slot #{selectedIndex + 1}
            </h3>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={activeSlide.isActive}
                onChange={(e) => updateSlide(selectedIndex, { isActive: e.target.checked })}
                className="accent-[#1677FF] w-4 h-4"
              />
              Slide Enabled
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold mb-1.5">Slide Type</label>
              <select
                value={activeSlide.slideType}
                onChange={(e) =>
                  updateSlide(selectedIndex, {
                    slideType: e.target.value as CarouselSlideData["slideType"],
                  })
                }
                className="tgd-input w-full px-3 py-2"
              >
                <option value="PRODUCT">Featured Product</option>
                <option value="PROMOTION">Promotional Offer</option>
                <option value="COLLECTION">Featured Collection</option>
                <option value="DROP">Special Product Drop</option>
                <option value="OFFER">Ongoing Website Promotion</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1.5">
                Link Existing Product (Optional — pulls live price, sizes &amp; image)
              </label>
              <select
                value={activeSlide.productId || ""}
                onChange={(e) => handleSelectProduct(selectedIndex, e.target.value)}
                className="tgd-input w-full px-3 py-2"
              >
                <option value="">None (Custom Promotion / Collection)</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatINR(p.price)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1.5">Badge / Label</label>
              <input
                value={activeSlide.badge || ""}
                onChange={(e) => updateSlide(selectedIndex, { badge: e.target.value || null })}
                placeholder="e.g. SIGNATURE DROP"
                className="tgd-input w-full px-3 py-2"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1.5">Heading *</label>
              <input
                value={activeSlide.heading}
                onChange={(e) => updateSlide(selectedIndex, { heading: e.target.value })}
                className="tgd-input w-full px-3 py-2"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block font-semibold mb-1.5">Subtitle / Description</label>
              <textarea
                rows={2}
                value={activeSlide.subtitle || ""}
                onChange={(e) => updateSlide(selectedIndex, { subtitle: e.target.value || null })}
                className="tgd-input w-full px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1.5">Promotional Text (for non-product slides)</label>
              <input
                value={activeSlide.promoText || ""}
                onChange={(e) => updateSlide(selectedIndex, { promoText: e.target.value || null })}
                placeholder="e.g. Limited Run"
                className="tgd-input w-full px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1.5">Primary CTA Label *</label>
              <input
                value={activeSlide.ctaLabel}
                onChange={(e) => updateSlide(selectedIndex, { ctaLabel: e.target.value })}
                className="tgd-input w-full px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1.5">Primary CTA Destination *</label>
              <input
                value={activeSlide.ctaHref}
                onChange={(e) => updateSlide(selectedIndex, { ctaHref: e.target.value })}
                placeholder="/shop or /product/..."
                className="tgd-input w-full px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1.5">Secondary CTA Label (Optional)</label>
              <input
                value={activeSlide.secondaryCtaLabel || ""}
                onChange={(e) =>
                  updateSlide(selectedIndex, { secondaryCtaLabel: e.target.value || null })
                }
                className="tgd-input w-full px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1.5">Secondary CTA Destination</label>
              <input
                value={activeSlide.secondaryCtaHref || ""}
                onChange={(e) =>
                  updateSlide(selectedIndex, { secondaryCtaHref: e.target.value || null })
                }
                className="tgd-input w-full px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1.5">Activate At (Optional)</label>
                <input
                  type="datetime-local"
                  value={activeSlide.startsAt ? activeSlide.startsAt.slice(0, 16) : ""}
                  onChange={(e) =>
                    updateSlide(selectedIndex, {
                      startsAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                    })
                  }
                  className="tgd-input w-full px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1.5">Expire At (Optional)</label>
                <input
                  type="datetime-local"
                  value={activeSlide.endsAt ? activeSlide.endsAt.slice(0, 16) : ""}
                  onChange={(e) =>
                    updateSlide(selectedIndex, {
                      endsAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                    })
                  }
                  className="tgd-input w-full px-2.5 py-2"
                />
              </div>
            </div>
          </div>

          {/* Slide Media Upload or URL */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center border-t border-[#E4EAF2] pt-4">
            <label className="md:col-span-5 rounded-none border-2 border-dashed border-[#E4EAF2] hover:border-[#1677FF] p-4 flex flex-col items-center justify-center text-center cursor-pointer bg-[#F5F8FC]">
              <UploadCloud className="w-5 h-5 text-[#1677FF] mb-1" />
              <span className="font-semibold">
                {uploading ? "Uploading slide media..." : "Upload Image, GIF, or Video"}
              </span>
              <span className="text-[11px] text-[#7D8795] mt-0.5">
                JPG, PNG, WebP, AVIF, GIF (15 MB) · MP4, WebM, MOV (50 MB)
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif,image/gif,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => handleUploadMedia(selectedIndex, e.target.files)}
              />
            </label>

            <div className="md:col-span-7 space-y-2">
              <label className="block font-semibold">Media URL (Image, GIF, or Video)</label>
              <input
                value={activeSlide.imageUrl || ""}
                onChange={(e) => updateSlide(selectedIndex, { imageUrl: e.target.value || null })}
                placeholder="/images/products/..., .gif, .mp4/.webm, or any HTTPS media URL"
                className="tgd-input w-full px-3 py-2"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
