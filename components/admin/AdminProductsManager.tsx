"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Plus, Trash2, UploadCloud } from "lucide-react";
import { formatINR } from "@/lib/utils/format";

interface AdminVariant {
  id?: string;
  size: string;
  color: string;
  colorHex: string;
  sku: string;
  stock: number;
  priceOverride?: number | null;
  isActive: boolean;
}

interface AdminImage {
  url: string;
  publicId?: string | null;
  alt?: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

export type GarmentTypeOption =
  | "TSHIRT"
  | "COMPRESSION"
  | "HOODIE"
  | "SWEATSHIRT"
  | "TROUSERS"
  | "OTHER";

export type HangerStyleOption = "DEFAULT" | "BLACK" | "WOODEN";

export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  description: string;
  price: number;
  compareAtPrice: number | null;
  sku: string;
  fabric: string | null;
  fit: string | null;
  washCare: string | null;
  tags: string[];
  collectionSlugs: string[];
  categoryId: string;
  isFeatured: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  isWardrobeItem: boolean;
  wardrobeImageUrl?: string | null;
  wardrobeImagePid?: string | null;
  wardrobeOrder?: number;
  garmentType?: GarmentTypeOption;
  wardrobeScale?: number;
  wardrobeOffsetY?: number;
  hangerStyle?: HangerStyleOption;
  isActive: boolean;
  images: AdminImage[];
  variants: AdminVariant[];
}

export function AdminProductsManager({
  products,
  categories,
  collections,
  onReload,
}: {
  products: AdminProduct[];
  categories: { id: string; name: string; slug: string }[];
  collections: { id: string; name: string; slug: string }[];
  onReload: () => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("899");
  const [compareAtPrice, setCompareAtPrice] = useState("");
  const [sku, setSku] = useState("");
  const [fabric, setFabric] = useState("");
  const [fit, setFit] = useState("");
  const [washCare, setWashCare] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [collectionSlugs, setCollectionSlugs] = useState<string[]>([]);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestseller, setIsBestseller] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [isActive, setIsActive] = useState(true);

  // Interactive Wardrobe fields
  const [isWardrobeItem, setIsWardrobeItem] = useState(true);
  const [wardrobeImageUrl, setWardrobeImageUrl] = useState("");
  const [wardrobeImagePid, setWardrobeImagePid] = useState<string | null>(null);
  const [wardrobeOrder, setWardrobeOrder] = useState("1");
  const [garmentType, setGarmentType] = useState<GarmentTypeOption>("TSHIRT");
  const [hangerStyle, setHangerStyle] = useState<HangerStyleOption>("BLACK");
  const [wardrobeScale, setWardrobeScale] = useState("1.0");
  const [wardrobeOffsetY, setWardrobeOffsetY] = useState("0");

  const [images, setImages] = useState<AdminImage[]>([
    { url: "", publicId: null, alt: "", sortOrder: 0, isPrimary: true },
  ]);
  const [variants, setVariants] = useState<AdminVariant[]>([
    { size: "S", color: "Default", colorHex: "#080808", sku: "", stock: 15, isActive: true },
    { size: "M", color: "Default", colorHex: "#080808", sku: "", stock: 15, isActive: true },
    { size: "L", color: "Default", colorHex: "#080808", sku: "", stock: 15, isActive: true },
    { size: "XL", color: "Default", colorHex: "#080808", sku: "", stock: 15, isActive: true },
  ]);

  const [uploading, setUploading] = useState(false);
  const [uploadingWardrobe, setUploadingWardrobe] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [quickColorName, setQuickColorName] = useState("Crimson Red");
  const [quickColorHex, setQuickColorHex] = useState("#C81E1E");
  const [quickColorSizes, setQuickColorSizes] = useState("S, M, L, XL");
  const [quickColorStock, setQuickColorStock] = useState("20");

  const wardrobeItemCount = products.filter((p) => p.isWardrobeItem).length;

  const openNew = () => {
    setEditingId(null);
    setName("");
    setSlug("");
    setShortDescription("");
    setDescription("");
    setPrice("899");
    setCompareAtPrice("");
    setSku("TGD-NEW-01");
    setFabric("240 GSM Combed Cotton");
    setFit("Oversized Drop-Shoulder");
    setWashCare("Cold wash inside-out.");
    setTagsText("");
    setCategoryId(categories[0]?.id ?? "");
    setCollectionSlugs([]);
    setIsFeatured(false);
    setIsBestseller(false);
    setIsNewArrival(true);
    setIsActive(true);
    setIsWardrobeItem(true);
    setWardrobeImageUrl("");
    setWardrobeImagePid(null);
    setWardrobeOrder(String(wardrobeItemCount + 1));
    setGarmentType("TSHIRT");
    setHangerStyle("BLACK");
    setWardrobeScale("1.0");
    setWardrobeOffsetY("0");
    setImages([{ url: "", publicId: null, alt: "", sortOrder: 0, isPrimary: true }]);
    setVariants([
      { size: "S", color: "Default", colorHex: "#080808", sku: "TGD-NEW-01-S", stock: 15, isActive: true },
      { size: "M", color: "Default", colorHex: "#080808", sku: "TGD-NEW-01-M", stock: 15, isActive: true },
      { size: "L", color: "Default", colorHex: "#080808", sku: "TGD-NEW-01-L", stock: 15, isActive: true },
      { size: "XL", color: "Default", colorHex: "#080808", sku: "TGD-NEW-01-XL", stock: 15, isActive: true },
    ]);
    setFeedback("");
    setShowForm(true);
  };

  const openEdit = (p: AdminProduct) => {
    setEditingId(p.id);
    setName(p.name);
    setSlug(p.slug);
    setShortDescription(p.shortDescription || "");
    setDescription(p.description);
    setPrice(String(p.price));
    setCompareAtPrice(p.compareAtPrice ? String(p.compareAtPrice) : "");
    setSku(p.sku);
    setFabric(p.fabric || "");
    setFit(p.fit || "");
    setWashCare(p.washCare || "");
    setTagsText(p.tags.join(", "));
    setCategoryId(p.categoryId);
    setCollectionSlugs(p.collectionSlugs);
    setIsFeatured(p.isFeatured);
    setIsBestseller(p.isBestseller);
    setIsNewArrival(p.isNewArrival);
    setIsActive(p.isActive);
    setIsWardrobeItem(p.isWardrobeItem);
    setWardrobeImageUrl(p.wardrobeImageUrl || "");
    setWardrobeImagePid(p.wardrobeImagePid ?? null);
    setWardrobeOrder(String(p.wardrobeOrder ?? 0));
    setGarmentType(p.garmentType ?? "TSHIRT");
    setHangerStyle(p.hangerStyle ?? "BLACK");
    setWardrobeScale(String(p.wardrobeScale ?? 1.0));
    setWardrobeOffsetY(String(p.wardrobeOffsetY ?? 0));
    setImages(
      p.images.length
        ? p.images
        : [{ url: "", publicId: null, alt: p.name, sortOrder: 0, isPrimary: true }],
    );
    setVariants(
      p.variants.map((v) => ({
        ...v,
        colorHex: v.colorHex || "#080808",
      })),
    );
    setFeedback("");
    setShowForm(true);
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setFeedback("");
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) {
          setFeedback(data.error || "Upload failed");
          break;
        }
        setImages((prev) => {
          const clean = prev.filter((i) => i.url.trim() !== "");
          return [
            ...clean,
            {
              url: data.url,
              publicId: data.publicId,
              alt: name || "TGD Product",
              sortOrder: clean.length,
              isPrimary: clean.length === 0,
            },
          ];
        });
      }
    } catch {
      setFeedback("Upload failed due to network error.");
    } finally {
      setUploading(false);
    }
  };

  const handleWardrobePngUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploadingWardrobe(true);
    setFeedback("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("wardrobe", "true");
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Wardrobe PNG upload failed.");
        return;
      }
      setWardrobeImageUrl(data.url);
      setWardrobeImagePid(data.publicId);
      setImages((prev) => {
        const clean = prev.filter((i) => i.url.trim() !== "");
        if (clean.length === 0) {
          return [{ url: data.url, publicId: data.publicId, alt: name || "TGD Product", sortOrder: 0, isPrimary: true }];
        }
        return prev;
      });
    } catch {
      setFeedback("Network error uploading transparent PNG.");
    } finally {
      setUploadingWardrobe(false);
    }
  };

  const addColorway = (colorLabel = quickColorName, hexValue = quickColorHex) => {
    const cleanColor = colorLabel.trim();
    if (!cleanColor) return;
    const sizeList = quickColorSizes
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!sizeList.length) return;

    const colorCode = cleanColor
      .replace(/[^A-Z0-9]/gi, "")
      .slice(0, 4)
      .toUpperCase() || "CLR";
    const baseSku = sku.trim().toUpperCase() || "TGD-ITEM";
    const stockVal = Math.max(0, Number(quickColorStock) || 0);

    setVariants((prev) => {
      const next = [...prev];
      for (const sz of sizeList) {
        const exists = next.some(
          (v) =>
            v.color.trim().toLowerCase() === cleanColor.toLowerCase() &&
            v.size.trim().toLowerCase() === sz.toLowerCase(),
        );
        if (!exists) {
          next.push({
            size: sz,
            color: cleanColor,
            colorHex: hexValue,
            sku: `${baseSku}-${colorCode}-${sz.replace(/[^A-Z0-9]/gi, "").toUpperCase()}`,
            stock: stockVal,
            isActive: true,
          });
        }
      }
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback("");

    const cleanImages = images.filter((i) => i.url.trim() !== "");
    if (!cleanImages.length && wardrobeImageUrl.trim()) {
      cleanImages.push({
        url: wardrobeImageUrl.trim(),
        publicId: wardrobeImagePid,
        alt: name,
        sortOrder: 0,
        isPrimary: true,
      });
    }

    if (!cleanImages.length) {
      setFeedback("Add at least one product image or transparent wardrobe PNG.");
      setSaving(false);
      return;
    }

    const payload = {
      name,
      slug: slug || undefined,
      shortDescription,
      description,
      price: Number(price),
      compareAtPrice: compareAtPrice ? Number(compareAtPrice) : null,
      sku,
      fabric,
      fit,
      washCare,
      tags: tagsText
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      collectionSlugs,
      categoryId,
      isFeatured,
      isBestseller,
      isNewArrival,
      isWardrobeItem,
      wardrobeImageUrl: wardrobeImageUrl.trim() || null,
      wardrobeImagePid,
      wardrobeOrder: Number(wardrobeOrder) || 0,
      garmentType,
      wardrobeScale: Number(wardrobeScale) || 1.0,
      wardrobeOffsetY: Number(wardrobeOffsetY) || 0,
      hangerStyle,
      isActive,
      images: cleanImages.map((img, idx) => ({
        url: img.url.trim(),
        publicId: img.publicId ?? null,
        alt: img.alt || name,
        sortOrder: idx,
        isPrimary: idx === 0,
      })),
      variants: variants.map((v) => {
        const colorCode = (v.color || "DEF")
          .replace(/[^A-Z0-9]/gi, "")
          .slice(0, 4)
          .toUpperCase();
        const sizeCode = v.size.replace(/[^A-Z0-9]/gi, "").toUpperCase();
        return {
          id: v.id,
          size: v.size,
          color: v.color || "Default",
          colorHex: v.colorHex || null,
          sku: v.sku || `${sku}-${colorCode}-${sizeCode}`,
          stock: Number(v.stock),
          priceOverride: v.priceOverride ? Number(v.priceOverride) : null,
          isActive: v.isActive,
        };
      }),
    };

    try {
      const url = editingId ? `/api/admin/products/${editingId}` : "/api/admin/products";
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Failed to save product.");
        setSaving(false);
        return;
      }
      await onReload();
      setShowForm(false);
    } catch {
      setFeedback("Network error saving product.");
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveOrDelete = async (id: string) => {
    if (!confirm("Archive or delete this product?")) return;
    await fetch(`/api/admin/products/${id}?permanent=true`, { method: "DELETE" });
    await onReload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl">Product Catalog ({products.length})</h2>
          <p className="text-xs text-[#7D8795]">
            Manage SKUs, INR prices, variants, and product images.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="rounded-[10px] bg-[#1677FF] hover:bg-[#318BFF] text-white px-5 py-2.5 text-xs font-semibold inline-flex items-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" /> Add Product
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-[18px] bg-white border border-[#1677FF]/35 p-6 space-y-6 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3">
            <h3 className="font-bold text-lg">
              {editingId ? "Edit Product" : "New Product"}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-semibold text-[#7D8795] hover:text-[#171B23]"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="tgd-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Slug (auto if blank)</label>
              <input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="tgd-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Base SKU *</label>
              <input
                required
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                className="tgd-input w-full px-3 py-2 text-sm uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Selling Price (INR) *</label>
              <input
                type="number"
                required
                min={1}
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="tgd-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Original / MRP (INR)</label>
              <input
                type="number"
                min={1}
                value={compareAtPrice}
                onChange={(e) => setCompareAtPrice(e.target.value)}
                className="tgd-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Category *</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="tgd-input w-full px-3 py-2 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5">Fabric</label>
              <input
                value={fabric}
                onChange={(e) => setFabric(e.target.value)}
                placeholder="e.g. 240 GSM 100% Cotton"
                className="tgd-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Fit</label>
              <input
                value={fit}
                onChange={(e) => setFit(e.target.value)}
                placeholder="e.g. Oversized Drop-Shoulder"
                className="tgd-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Wash &amp; Care</label>
              <input
                value={washCare}
                onChange={(e) => setWashCare(e.target.value)}
                placeholder="Cold wash inside-out. Air dry."
                className="tgd-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Tags (comma separated)</label>
              <input
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="anime, oversized, cotton"
                className="tgd-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Short Description</label>
            <input
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              className="tgd-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">Full Description *</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="tgd-input w-full px-3 py-2 text-sm"
            />
          </div>

          {/* Interactive Wardrobe Settings */}
          <div className="rounded-[14px] bg-[#F5F8FC] border border-[#E4EAF2] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#1677FF]">
                  Interactive Hanging Wardrobe Settings
                </p>
                <p className="text-[11px] text-[#7D8795]">
                  Configure transparent PNG cutout, garment hanger silhouette, and display order.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer rounded-[10px] bg-white px-3 py-2 border border-[#E4EAF2]">
                <input
                  type="checkbox"
                  checked={isWardrobeItem}
                  onChange={(e) => setIsWardrobeItem(e.target.checked)}
                  className="accent-[#1677FF] w-4 h-4"
                />
                Display in Interactive Wardrobe
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Garment Type</label>
                <select
                  value={garmentType}
                  onChange={(e) => setGarmentType(e.target.value as GarmentTypeOption)}
                  className="tgd-input w-full px-2.5 py-2"
                >
                  <option value="TSHIRT">T-shirt</option>
                  <option value="COMPRESSION">Compression Tee</option>
                  <option value="HOODIE">Hoodie</option>
                  <option value="SWEATSHIRT">Sweatshirt</option>
                  <option value="TROUSERS">Trousers</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Hanger Style</label>
                <select
                  value={hangerStyle}
                  onChange={(e) => setHangerStyle(e.target.value as HangerStyleOption)}
                  className="tgd-input w-full px-2.5 py-2"
                >
                  <option value="BLACK">Black Matte</option>
                  <option value="WOODEN">Wooden</option>
                  <option value="DEFAULT">Brushed Dark</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Display Order</label>
                <input
                  type="number"
                  min={0}
                  value={wardrobeOrder}
                  onChange={(e) => setWardrobeOrder(e.target.value)}
                  className="tgd-input w-full px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Image Scale ({wardrobeScale}x)</label>
                <input
                  type="number"
                  step="0.02"
                  min="0.6"
                  max="1.5"
                  value={wardrobeScale}
                  onChange={(e) => setWardrobeScale(e.target.value)}
                  className="tgd-input w-full px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Vertical Offset (px)</label>
                <input
                  type="number"
                  min="-80"
                  max="80"
                  value={wardrobeOffsetY}
                  onChange={(e) => setWardrobeOffsetY(e.target.value)}
                  className="tgd-input w-full px-2.5 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleWardrobePngUpload(e.dataTransfer.files);
                }}
                className="md:col-span-6 rounded-[12px] border-2 border-dashed border-[#E4EAF2] hover:border-[#1677FF] p-4 flex flex-col items-center justify-center text-center cursor-pointer bg-white transition-colors"
              >
                <UploadCloud className="w-5 h-5 text-[#1677FF] mb-1" />
                <span className="text-xs font-semibold">
                  {uploadingWardrobe
                    ? "Validating & uploading transparent PNG..."
                    : "Upload Transparent Wardrobe PNG"}
                </span>
                <span className="text-[11px] text-[#7D8795]">
                  Alpha transparency required (PNG / WebP, min 300×300)
                </span>
                <input
                  type="file"
                  accept="image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleWardrobePngUpload(e.target.files)}
                />
              </label>

              <div className="md:col-span-6 space-y-2">
                <input
                  value={wardrobeImageUrl}
                  onChange={(e) => setWardrobeImageUrl(e.target.value)}
                  placeholder="/images/wardrobe/...png or Cloudinary PNG URL"
                  className="tgd-input w-full px-3 py-2 text-xs"
                />
                {wardrobeImageUrl && (
                  <div className="flex items-center gap-3">
                    <div className="relative w-14 h-16 rounded-[10px] bg-white border border-[#E4EAF2]">
                      <Image
                        src={wardrobeImageUrl}
                        alt="Wardrobe cutout preview"
                        fill
                        sizes="56px"
                        className="object-contain p-1"
                      />
                    </div>
                    <span className="text-[11px] text-[#7D8795]">
                      Transparent garment cutout preview
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Collections & Placement Flags */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-[#E4EAF2] pt-4">
            <div>
              <p className="text-xs font-semibold mb-2">Assign Collections</p>
              <div className="flex flex-wrap gap-3 text-xs">
                {collections.map((col) => (
                  <label key={col.id} className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={collectionSlugs.includes(col.slug)}
                      onChange={(e) =>
                        setCollectionSlugs((prev) =>
                          e.target.checked
                            ? [...prev, col.slug]
                            : prev.filter((s) => s !== col.slug),
                        )
                      }
                      className="accent-[#1677FF]"
                    />
                    {col.name}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold mb-2">Storefront Placements</p>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} className="accent-[#1677FF]" />
                  Hero Featured
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={isNewArrival} onChange={(e) => setIsNewArrival(e.target.checked)} className="accent-[#1677FF]" />
                  New Arrival
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={isBestseller} onChange={(e) => setIsBestseller(e.target.checked)} className="accent-[#1677FF]" />
                  Bestseller
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-[#1677FF]" />
                  Active (Published)
                </label>
              </div>
            </div>
          </div>

          {/* Drag & Drop Cloudinary Image Uploader + URL list */}
          <div className="border-t border-[#E4EAF2] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold">Catalog Gallery Images (Cloudinary Upload or URL)</p>
              <button
                type="button"
                onClick={() =>
                  setImages((prev) => [
                    ...prev,
                    { url: "", publicId: null, alt: name, sortOrder: prev.length, isPrimary: false },
                  ])
                }
                className="text-xs font-semibold text-[#1677FF] hover:underline"
              >
                + Add Image URL Row
              </button>
            </div>

            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileUpload(e.dataTransfer.files);
              }}
              className="rounded-[12px] border-2 border-dashed border-[#E4EAF2] hover:border-[#1677FF] p-5 flex flex-col items-center justify-center text-center cursor-pointer bg-[#F5F8FC] transition-colors"
            >
              <UploadCloud className="w-6 h-6 text-[#1677FF] mb-1.5" />
              <span className="text-xs font-semibold">
                {uploading ? "Uploading to Cloudinary..." : "Drag & drop gallery images or click to browse"}
              </span>
              <span className="text-[11px] text-[#7D8795] mt-0.5">
                JPEG, PNG, WebP, AVIF up to 15MB. Tag images with a color name below to auto-switch on color select.
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                multiple
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files)}
              />
            </label>

            <div className="space-y-2">
              {images.map((img, idx) => (
                <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                  {img.url.trim() && (
                    <div className="relative w-10 h-10 rounded-[8px] border border-[#E4EAF2] bg-[#F5F8FC] overflow-hidden flex-shrink-0">
                      <Image
                        src={img.url}
                        alt={img.alt || name || "Preview"}
                        fill
                        sizes="40px"
                        className="object-contain p-0.5"
                      />
                    </div>
                  )}
                  <input
                    value={img.url}
                    onChange={(e) =>
                      setImages((prev) =>
                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, url: e.target.value } : row)),
                      )
                    }
                    placeholder="https://res.cloudinary.com/... or /images/products/..."
                    className="tgd-input flex-1 min-w-[200px] px-3 py-2 text-xs"
                  />
                  <input
                    value={img.alt || ""}
                    onChange={(e) =>
                      setImages((prev) =>
                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, alt: e.target.value } : row)),
                      )
                    }
                    placeholder="Color / Alt tag (e.g. Crimson Red)"
                    className="tgd-input w-full sm:w-48 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((_, rIdx) => rIdx !== idx))}
                    className="p-2 text-[#7D8795] hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Variants */}
          <div className="border-t border-[#E4EAF2] pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold">Size &amp; Color Variants</p>
                <p className="text-[11px] text-[#7D8795]">
                  Add multiple colors (with hex swatch) and sizes—shoppers can switch colors directly on the product page.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setVariants((prev) => [
                    ...prev,
                    { size: "XXL", color: "Default", colorHex: "#07111F", sku: "", stock: 10, isActive: true },
                  ])
                }
                className="text-xs font-semibold text-[#1677FF] hover:underline"
              >
                + Add Single Variant Row
              </button>
            </div>

            {/* Quick Add Colorway */}
            <div className="rounded-[12px] bg-[#F5F8FC] border border-[#E4EAF2] p-3 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#07111F]">Quick Add Colorway</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { name: "Obsidian Black", hex: "#151515" },
                    { name: "Crimson Red", hex: "#C81E1E" },
                    { name: "Pure White", hex: "#FFFFFF" },
                  ].map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => {
                        setQuickColorName(preset.name);
                        setQuickColorHex(preset.hex);
                        addColorway(preset.name, preset.hex);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#E4EAF2] bg-white px-2.5 py-1 text-[11px] font-medium hover:border-[#1677FF]"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/20"
                        style={{ backgroundColor: preset.hex }}
                      />
                      + {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
                <input
                  value={quickColorName}
                  onChange={(e) => setQuickColorName(e.target.value)}
                  placeholder="Color name"
                  className="tgd-input sm:col-span-3 px-2.5 py-1.5 text-xs bg-white"
                />
                <div className="sm:col-span-2 flex items-center gap-1.5">
                  <input
                    type="color"
                    value={quickColorHex}
                    onChange={(e) => setQuickColorHex(e.target.value)}
                    aria-label="Color swatch hex"
                    className="h-8 w-9 rounded-[6px] border border-[#E4EAF2] bg-white p-0.5 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-[#7D8795]">{quickColorHex}</span>
                </div>
                <input
                  value={quickColorSizes}
                  onChange={(e) => setQuickColorSizes(e.target.value)}
                  placeholder="S, M, L, XL"
                  className="tgd-input sm:col-span-3 px-2.5 py-1.5 text-xs bg-white"
                />
                <input
                  type="number"
                  min={0}
                  value={quickColorStock}
                  onChange={(e) => setQuickColorStock(e.target.value)}
                  placeholder="Stock"
                  className="tgd-input sm:col-span-2 px-2.5 py-1.5 text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={() => addColorway()}
                  className="sm:col-span-2 rounded-[8px] bg-[#07111F] hover:bg-[#1677FF] text-white h-8 px-3 text-[11px] font-semibold transition-colors"
                >
                  + Add Color
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {variants.map((v, idx) => (
                <div key={idx} className="grid grid-cols-2 sm:grid-cols-7 gap-2 items-center">
                  <input
                    value={v.size}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, size: e.target.value } : row)),
                      )
                    }
                    placeholder="Size (S/M/L)"
                    className="tgd-input px-2.5 py-1.5 text-xs"
                  />
                  <input
                    value={v.color}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, color: e.target.value } : row)),
                      )
                    }
                    placeholder="Color"
                    className="tgd-input px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={v.colorHex || "#080808"}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, rIdx) =>
                            rIdx === idx ? { ...row, colorHex: e.target.value } : row,
                          ),
                        )
                      }
                      aria-label="Variant color hex"
                      className="h-8 w-9 rounded-[6px] border border-[#E4EAF2] bg-white p-0.5 cursor-pointer flex-shrink-0"
                    />
                    <span className="text-[10px] font-mono text-[#7D8795] truncate">
                      {v.colorHex || "#080808"}
                    </span>
                  </div>
                  <input
                    value={v.sku}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((row, rIdx) => (rIdx === idx ? { ...row, sku: e.target.value } : row)),
                      )
                    }
                    placeholder="Variant SKU"
                    className="tgd-input px-2.5 py-1.5 text-xs uppercase"
                  />
                  <input
                    type="number"
                    min={0}
                    value={v.stock}
                    onChange={(e) =>
                      setVariants((prev) =>
                        prev.map((row, rIdx) =>
                          rIdx === idx ? { ...row, stock: Number(e.target.value) } : row,
                        ),
                      )
                    }
                    placeholder="Stock"
                    className="tgd-input px-2.5 py-1.5 text-xs"
                  />
                  <label className="text-xs inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={v.isActive}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, rIdx) =>
                            rIdx === idx ? { ...row, isActive: e.target.checked } : row,
                          ),
                        )
                      }
                      className="accent-[#1677FF]"
                    />
                    Active
                  </label>
                  <button
                    type="button"
                    onClick={() => setVariants((prev) => prev.filter((_, rIdx) => rIdx !== idx))}
                    className="text-xs text-red-600 hover:underline text-left"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          {feedback && <p className="text-xs text-red-600">{feedback}</p>}

          <button
            type="submit"
            disabled={saving}
            className="rounded-[10px] bg-[#1677FF] hover:bg-[#318BFF] text-white px-8 py-3 text-xs font-semibold transition-colors disabled:opacity-60"
          >
            {saving ? "Saving..." : editingId ? "Update Product" : "Create Product"}
          </button>
        </form>
      )}

      {/* Product Table */}
      <div className="rounded-[18px] bg-white border border-[#E4EAF2] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F5F8FC] uppercase font-semibold border-b border-[#E4EAF2] text-[#7D8795]">
            <tr>
              <th className="p-3.5">Product</th>
              <th className="p-3.5">SKU</th>
              <th className="p-3.5">Price</th>
              <th className="p-3.5">Stock</th>
              <th className="p-3.5">Flags</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4EAF2]">
            {products.map((p) => {
              const totalStock = p.variants.reduce((acc, v) => acc + v.stock, 0);
              const img = p.wardrobeImageUrl || p.images[0]?.url || "/images/products/goku-ronin-tee.webp";
              return (
                <tr key={p.id} className="hover:bg-[#F5F8FC]/70">
                  <td className="p-3.5">
                    <div className="flex items-center gap-3">
                      <div className="relative w-10 h-12 rounded-[8px] bg-[#F5F8FC] border border-[#E4EAF2] flex-shrink-0">
                        <Image src={img} alt={p.name} fill sizes="40px" className="object-contain p-0.5" />
                      </div>
                      <div>
                        <p className="font-bold text-sm">{p.name}</p>
                        <p className="text-[11px] text-[#7D8795]">/{p.slug}</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5 font-medium tabular-nums">{p.sku}</td>
                  <td className="p-3.5 font-bold">{formatINR(p.price)}</td>
                  <td className="p-3.5">
                    <span className={totalStock <= 5 ? "text-red-600 font-bold" : "font-semibold"}>
                      {totalStock} units
                    </span>
                  </td>
                  <td className="p-3.5 space-x-1">
                    {!p.isActive && <span className="rounded-[6px] bg-neutral-200 px-1.5 py-0.5">Archived</span>}
                    {p.isFeatured && <span className="rounded-[6px] bg-[#1677FF]/12 text-[#1677FF] px-1.5 py-0.5 font-semibold">Hero</span>}
                    {p.isWardrobeItem && (
                      <span className="rounded-[6px] bg-sky-100 text-sky-800 px-1.5 py-0.5 font-semibold">
                        Wardrobe #{p.wardrobeOrder ?? 0}
                      </span>
                    )}
                    {p.isBestseller && <span className="rounded-[6px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 font-semibold">Best</span>}
                  </td>
                  <td className="p-3.5 text-right space-x-3">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="font-semibold text-[#1677FF] hover:underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchiveOrDelete(p.id)}
                      className="text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
