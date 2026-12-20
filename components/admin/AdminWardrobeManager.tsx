"use client";

import React, { useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, GripVertical, UploadCloud } from "lucide-react";
import type {
  AdminProduct,
  GarmentTypeOption,
  HangerStyleOption,
} from "@/components/admin/AdminProductsManager";

export function AdminWardrobeManager({
  products,
  wardrobeTitle,
  wardrobeSubtitle,
  onReload,
}: {
  products: AdminProduct[];
  wardrobeTitle: string;
  wardrobeSubtitle: string;
  onReload: () => Promise<void>;
}) {
  const [title, setTitle] = useState(wardrobeTitle);
  const [subtitle, setSubtitle] = useState(wardrobeSubtitle);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);

  const sortedWardrobe = [...products]
    .filter((p) => p.isWardrobeItem)
    .sort((a, b) => (a.wardrobeOrder ?? 0) - (b.wardrobeOrder ?? 0));
  const otherProducts = products.filter((p) => !p.isWardrobeItem);

  const persistWardrobeOrder = async (
    items: { id: string; wardrobeOrder: number; isWardrobeItem?: boolean }[],
  ) => {
    setFeedback("");
    const res = await fetch("/api/admin/wardrobe/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Failed to update wardrobe order.");
      return;
    }
    setFeedback("Wardrobe configuration synced to storefront.");
    await onReload();
  };

  const moveIndex = async (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= sortedWardrobe.length || fromIdx === toIdx) return;
    const next = [...sortedWardrobe];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    await persistWardrobeOrder(
      next.map((item, idx) => ({ id: item.id, wardrobeOrder: idx + 1 })),
    );
  };

  const updateGarmentConfig = async (
    p: AdminProduct,
    patch: Partial<{
      garmentType: GarmentTypeOption;
      hangerStyle: HangerStyleOption;
      wardrobeScale: number;
      wardrobeOffsetY: number;
      wardrobeImageUrl: string | null;
      isWardrobeItem: boolean;
      wardrobeOrder: number;
    }>,
  ) => {
    setFeedback("");
    const payload = {
      name: p.name,
      slug: p.slug,
      shortDescription: p.shortDescription || "",
      description: p.description,
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      sku: p.sku,
      fabric: p.fabric || "",
      fit: p.fit || "",
      washCare: p.washCare || "",
      tags: p.tags,
      collectionSlugs: p.collectionSlugs,
      categoryId: p.categoryId,
      isFeatured: p.isFeatured,
      isBestseller: p.isBestseller,
      isNewArrival: p.isNewArrival,
      isWardrobeItem: patch.isWardrobeItem ?? p.isWardrobeItem,
      wardrobeImageUrl:
        patch.wardrobeImageUrl !== undefined ? patch.wardrobeImageUrl : p.wardrobeImageUrl ?? null,
      wardrobeImagePid: p.wardrobeImagePid ?? null,
      wardrobeOrder: patch.wardrobeOrder ?? p.wardrobeOrder ?? 0,
      garmentType: patch.garmentType ?? p.garmentType ?? "TSHIRT",
      wardrobeScale: patch.wardrobeScale ?? p.wardrobeScale ?? 1.0,
      wardrobeOffsetY: patch.wardrobeOffsetY ?? p.wardrobeOffsetY ?? 0,
      hangerStyle: patch.hangerStyle ?? p.hangerStyle ?? "BLACK",
      isActive: p.isActive,
      images: p.images,
      variants: p.variants,
    };

    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) setFeedback(data.error || "Failed to update garment configuration.");
    else {
      setFeedback(`Updated "${p.name}" wardrobe settings.`);
      await onReload();
    }
  };

  const handleUploadCutout = async (p: AdminProduct, files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("wardrobe", "true");
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Transparent PNG upload failed.");
      return;
    }
    await updateGarmentConfig(p, { wardrobeImageUrl: data.url });
  };

  const saveHeading = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMeta(true);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wardrobeTitle: title, wardrobeSubtitle: subtitle }),
    });
    setSavingMeta(false);
    if (res.ok) {
      setFeedback("Wardrobe section copy updated.");
      await onReload();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-bold text-xl">Interactive Wardrobe Management</h2>
        <p className="text-xs text-[#7D8795]">
          Control which products hang on the digital rail, their order, garment silhouettes, hangers, and positioning.
        </p>
      </div>

      {feedback && (
        <div className="rounded-[12px] bg-[#F5F8FC] border border-[#1677FF]/30 px-4 py-3 text-xs font-medium text-[#07111F]">
          {feedback}
        </div>
      )}

      {/* Wardrobe Section Heading */}
      <form
        onSubmit={saveHeading}
        className="rounded-[18px] bg-white border border-[#E4EAF2] p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-end text-xs"
      >
        <div className="md:col-span-4">
          <label className="block font-semibold mb-1.5">Wardrobe Section Title</label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="tgd-input w-full px-3 py-2"
          />
        </div>
        <div className="md:col-span-6">
          <label className="block font-semibold mb-1.5">Wardrobe Subtitle</label>
          <input
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            className="tgd-input w-full px-3 py-2"
          />
        </div>
        <button
          type="submit"
          disabled={savingMeta}
          className="md:col-span-2 rounded-[10px] bg-[#1677FF] hover:bg-[#318BFF] text-white py-2.5 px-4 font-semibold"
        >
          {savingMeta ? "Saving..." : "Save Copy"}
        </button>
      </form>

      {/* Active Wardrobe Rail Items */}
      <div className="rounded-[18px] bg-white border border-[#E4EAF2] p-6 space-y-4">
        <h3 className="font-bold text-base">
          Active Rail Garments ({sortedWardrobe.length})
        </h3>
        {sortedWardrobe.length === 0 ? (
          <p className="text-xs text-[#7D8795]">
            No garments on the wardrobe rail yet. Enable a product below.
          </p>
        ) : (
          <div className="space-y-3">
            {sortedWardrobe.map((item, idx) => {
              const previewImg =
                item.wardrobeImageUrl ||
                item.images[0]?.url ||
                "/images/wardrobe/goku-ronin-tee.png";
              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDraggedId(item.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={async () => {
                    if (!draggedId || draggedId === item.id) return;
                    const fromIdx = sortedWardrobe.findIndex((x) => x.id === draggedId);
                    setDraggedId(null);
                    if (fromIdx !== -1) await moveIndex(fromIdx, idx);
                  }}
                  className="rounded-[14px] bg-[#F5F8FC] border border-[#E4EAF2] p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center text-xs"
                >
                  <div className="lg:col-span-4 flex items-center gap-3">
                    <GripVertical className="w-4 h-4 text-[#7D8795] cursor-grab flex-shrink-0" />
                    <div className="relative w-12 h-14 rounded-[10px] bg-white border border-[#E4EAF2] flex-shrink-0">
                      <Image
                        src={previewImg}
                        alt={item.name}
                        fill
                        sizes="48px"
                        className="object-contain p-1"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold text-[#1677FF]">
                        Slot #{idx + 1}
                      </p>
                      <p className="font-bold truncate">{item.name}</p>
                    </div>
                  </div>

                  <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <select
                      value={item.garmentType || "TSHIRT"}
                      onChange={(e) =>
                        updateGarmentConfig(item, {
                          garmentType: e.target.value as GarmentTypeOption,
                        })
                      }
                      aria-label="Garment type"
                      className="tgd-input px-2 py-1.5 text-xs"
                    >
                      <option value="TSHIRT">T-shirt</option>
                      <option value="COMPRESSION">Compression</option>
                      <option value="HOODIE">Hoodie</option>
                      <option value="SWEATSHIRT">Sweatshirt</option>
                      <option value="TROUSERS">Trousers</option>
                      <option value="OTHER">Other</option>
                    </select>

                    <select
                      value={item.hangerStyle || "BLACK"}
                      onChange={(e) =>
                        updateGarmentConfig(item, {
                          hangerStyle: e.target.value as HangerStyleOption,
                        })
                      }
                      aria-label="Hanger style"
                      className="tgd-input px-2 py-1.5 text-xs"
                    >
                      <option value="BLACK">Black Matte</option>
                      <option value="WOODEN">Wooden</option>
                      <option value="DEFAULT">Brushed Dark</option>
                    </select>

                    <input
                      type="number"
                      step="0.05"
                      min="0.6"
                      max="1.5"
                      defaultValue={item.wardrobeScale ?? 1.0}
                      onBlur={(e) =>
                        updateGarmentConfig(item, { wardrobeScale: Number(e.target.value) || 1 })
                      }
                      title="Scale"
                      aria-label="Image scale"
                      className="tgd-input px-2 py-1.5 text-xs"
                    />

                    <input
                      type="number"
                      min="-80"
                      max="80"
                      defaultValue={item.wardrobeOffsetY ?? 0}
                      onBlur={(e) =>
                        updateGarmentConfig(item, { wardrobeOffsetY: Number(e.target.value) || 0 })
                      }
                      title="Vertical offset px"
                      aria-label="Vertical offset"
                      className="tgd-input px-2 py-1.5 text-xs"
                    />
                  </div>

                  <div className="lg:col-span-3 flex flex-wrap items-center justify-end gap-2">
                    <label className="cursor-pointer rounded-[8px] border border-[#E4EAF2] bg-white px-2.5 py-1.5 font-semibold inline-flex items-center gap-1 hover:border-[#1677FF]">
                      <UploadCloud className="w-3.5 h-3.5 text-[#1677FF]" />
                      PNG
                      <input
                        type="file"
                        accept="image/png,image/webp"
                        className="hidden"
                        onChange={(e) => handleUploadCutout(item, e.target.files)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => moveIndex(idx, idx - 1)}
                      disabled={idx === 0}
                      aria-label="Move earlier"
                      className="p-1.5 rounded-[8px] border border-[#E4EAF2] bg-white disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveIndex(idx, idx + 1)}
                      disabled={idx === sortedWardrobe.length - 1}
                      aria-label="Move later"
                      className="p-1.5 rounded-[8px] border border-[#E4EAF2] bg-white disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        persistWardrobeOrder([
                          {
                            id: item.id,
                            wardrobeOrder: item.wardrobeOrder ?? idx + 1,
                            isWardrobeItem: false,
                          },
                        ])
                      }
                      className="text-red-600 font-semibold hover:underline px-1.5"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Catalog Products to Wardrobe */}
      {otherProducts.length > 0 && (
        <div className="rounded-[18px] bg-white border border-[#E4EAF2] p-6 space-y-4">
          <h3 className="font-bold text-base">
            Add Products to Wardrobe ({otherProducts.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {otherProducts.map((p) => (
              <div
                key={p.id}
                className="rounded-[12px] border border-[#E4EAF2] bg-[#F5F8FC] p-3.5 flex items-center justify-between gap-3"
              >
                <span className="font-semibold truncate">{p.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    persistWardrobeOrder([
                      {
                        id: p.id,
                        wardrobeOrder: sortedWardrobe.length + 1,
                        isWardrobeItem: true,
                      },
                    ])
                  }
                  className="rounded-[8px] bg-[#1677FF] text-white px-3 py-1.5 font-semibold whitespace-nowrap hover:bg-[#318BFF]"
                >
                  Add to Rail
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
