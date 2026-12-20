"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Pencil, Plus, Trash2, UploadCloud } from "lucide-react";

export interface AdminCategoryItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface AdminCollectionItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  bannerImageUrl?: string | null;
  isFeatured?: boolean;
  sortOrder: number;
  isActive: boolean;
}

export function AdminCategoriesCollectionsManager({
  categories,
  collections,
  onReload,
}: {
  categories: AdminCategoryItem[];
  collections: AdminCollectionItem[];
  onReload: () => Promise<void>;
}) {
  const [editingCat, setEditingCat] = useState<AdminCategoryItem | null>(null);
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catImg, setCatImg] = useState("");
  const [catOrder, setCatOrder] = useState("1");
  const [catActive, setCatActive] = useState(true);

  const [editingCol, setEditingCol] = useState<AdminCollectionItem | null>(null);
  const [colName, setColName] = useState("");
  const [colDesc, setColDesc] = useState("");
  const [colImg, setColImg] = useState("");
  const [colOrder, setColOrder] = useState("1");
  const [colActive, setColActive] = useState(true);

  const [feedback, setFeedback] = useState("");

  const uploadImg = async (files: FileList | null, target: "cat" | "col") => {
    const file = files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      setFeedback(data.error || "Upload failed");
      return;
    }
    if (target === "cat") setCatImg(data.url);
    else setColImg(data.url);
  };

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback("");
    const res = await fetch("/api/admin/categories", {
      method: editingCat ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(editingCat ? { id: editingCat.id } : {}),
        name: catName,
        description: catDesc || null,
        imageUrl: catImg || null,
        sortOrder: Number(catOrder) || categories.length + 1,
        isActive: catActive,
      }),
    });
    if (res.ok) {
      setEditingCat(null);
      setCatName("");
      setCatDesc("");
      setCatImg("");
      setCatOrder(String(categories.length + 1));
      setCatActive(true);
      setFeedback("Category saved.");
      await onReload();
    } else {
      const data = await res.json();
      setFeedback(data.error || "Failed to save category.");
    }
  };

  const saveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback("");
    const res = await fetch("/api/admin/collections", {
      method: editingCol ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(editingCol ? { id: editingCol.id } : {}),
        name: colName,
        description: colDesc || null,
        bannerImageUrl: colImg || null,
        sortOrder: Number(colOrder) || collections.length + 1,
        isActive: colActive,
      }),
    });
    if (res.ok) {
      setEditingCol(null);
      setColName("");
      setColDesc("");
      setColImg("");
      setColOrder(String(collections.length + 1));
      setColActive(true);
      setFeedback("Collection saved.");
      await onReload();
    } else {
      const data = await res.json();
      setFeedback(data.error || "Failed to save collection.");
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-[12px] bg-[#F5F8FC] border border-[#1677FF]/30 px-4 py-3 text-xs font-medium text-[#07111F]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Categories */}
        <div className="rounded-[18px] bg-white border border-[#E4EAF2] p-6 space-y-5 text-xs">
          <h2 className="font-bold text-lg">Categories</h2>

          <form onSubmit={saveCategory} className="rounded-[14px] bg-[#F5F8FC] border border-[#E4EAF2] p-4 space-y-3">
            <p className="font-semibold text-[#1677FF]">
              {editingCat ? `Editing: ${editingCat.name}` : "Add New Category"}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Category name"
                className="tgd-input sm:col-span-2 px-3 py-2"
              />
              <input
                type="number"
                value={catOrder}
                onChange={(e) => setCatOrder(e.target.value)}
                placeholder="Order"
                className="tgd-input px-3 py-2"
              />
            </div>
            <input
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="tgd-input w-full px-3 py-2"
            />
            <div className="flex gap-2 items-center">
              <input
                value={catImg}
                onChange={(e) => setCatImg(e.target.value)}
                placeholder="Category image URL"
                className="tgd-input flex-1 px-3 py-2"
              />
              <label className="cursor-pointer rounded-[10px] border border-[#E4EAF2] bg-white px-3 py-2 font-semibold inline-flex items-center gap-1 hover:border-[#1677FF]">
                <UploadCloud className="w-3.5 h-3.5 text-[#1677FF]" /> Upload
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => uploadImg(e.target.files, "cat")}
                />
              </label>
            </div>
            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                  className="accent-[#1677FF]"
                />
                Active on Storefront
              </label>
              <div className="flex gap-2">
                {editingCat && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCat(null);
                      setCatName("");
                      setCatDesc("");
                      setCatImg("");
                    }}
                    className="rounded-[10px] border border-[#E4EAF2] bg-white px-3 py-2 font-semibold"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  className="rounded-[10px] bg-[#1677FF] hover:bg-[#318BFF] text-white px-4 py-2 font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {editingCat ? "Update" : "Add Category"}
                </button>
              </div>
            </div>
          </form>

          <div className="divide-y divide-[#E4EAF2]">
            {categories.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {c.imageUrl && (
                    <div className="relative w-10 h-10 rounded-[8px] overflow-hidden bg-[#F5F8FC] flex-shrink-0">
                      <Image src={c.imageUrl} alt={c.name} fill sizes="40px" className="object-cover" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-bold truncate">
                      {c.name}{" "}
                      {!c.isActive && (
                        <span className="text-[10px] text-[#7D8795] font-normal">(Archived)</span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#7D8795]">
                      /{c.slug} · Order #{c.sortOrder}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCat(c);
                      setCatName(c.name);
                      setCatDesc(c.description || "");
                      setCatImg(c.imageUrl || "");
                      setCatOrder(String(c.sortOrder));
                      setCatActive(c.isActive);
                    }}
                    className="p-1.5 rounded-[8px] hover:bg-[#F5F8FC] text-[#1677FF]"
                    aria-label={`Edit ${c.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/admin/categories?id=${c.id}`, { method: "DELETE" });
                      await onReload();
                    }}
                    className="p-1.5 rounded-[8px] hover:bg-red-50 text-red-600"
                    aria-label={`Remove ${c.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Collections */}
        <div className="rounded-[18px] bg-white border border-[#E4EAF2] p-6 space-y-5 text-xs">
          <h2 className="font-bold text-lg">Collections</h2>

          <form onSubmit={saveCollection} className="rounded-[14px] bg-[#F5F8FC] border border-[#E4EAF2] p-4 space-y-3">
            <p className="font-semibold text-[#1677FF]">
              {editingCol ? `Editing: ${editingCol.name}` : "Add New Collection"}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                required
                value={colName}
                onChange={(e) => setColName(e.target.value)}
                placeholder="Collection name"
                className="tgd-input sm:col-span-2 px-3 py-2"
              />
              <input
                type="number"
                value={colOrder}
                onChange={(e) => setColOrder(e.target.value)}
                placeholder="Order"
                className="tgd-input px-3 py-2"
              />
            </div>
            <input
              value={colDesc}
              onChange={(e) => setColDesc(e.target.value)}
              placeholder="Collection description (optional)"
              className="tgd-input w-full px-3 py-2"
            />
            <div className="flex gap-2 items-center">
              <input
                value={colImg}
                onChange={(e) => setColImg(e.target.value)}
                placeholder="Banner image URL"
                className="tgd-input flex-1 px-3 py-2"
              />
              <label className="cursor-pointer rounded-[10px] border border-[#E4EAF2] bg-white px-3 py-2 font-semibold inline-flex items-center gap-1 hover:border-[#1677FF]">
                <UploadCloud className="w-3.5 h-3.5 text-[#1677FF]" /> Upload
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => uploadImg(e.target.files, "col")}
                />
              </label>
            </div>
            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={colActive}
                  onChange={(e) => setColActive(e.target.checked)}
                  className="accent-[#1677FF]"
                />
                Active on Storefront
              </label>
              <div className="flex gap-2">
                {editingCol && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCol(null);
                      setColName("");
                      setColDesc("");
                      setColImg("");
                    }}
                    className="rounded-[10px] border border-[#E4EAF2] bg-white px-3 py-2 font-semibold"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  className="rounded-[10px] bg-[#1677FF] hover:bg-[#318BFF] text-white px-4 py-2 font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {editingCol ? "Update" : "Add Collection"}
                </button>
              </div>
            </div>
          </form>

          <div className="divide-y divide-[#E4EAF2]">
            {collections.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {c.bannerImageUrl && (
                    <div className="relative w-12 h-9 rounded-[8px] overflow-hidden bg-[#F5F8FC] flex-shrink-0">
                      <Image src={c.bannerImageUrl} alt={c.name} fill sizes="48px" className="object-cover" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-bold truncate">
                      {c.name}{" "}
                      {!c.isActive && (
                        <span className="text-[10px] text-[#7D8795] font-normal">(Inactive)</span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#7D8795]">
                      /{c.slug} · Order #{c.sortOrder}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCol(c);
                      setColName(c.name);
                      setColDesc(c.description || "");
                      setColImg(c.bannerImageUrl || "");
                      setColOrder(String(c.sortOrder));
                      setColActive(c.isActive);
                    }}
                    className="p-1.5 rounded-[8px] hover:bg-[#F5F8FC] text-[#1677FF]"
                    aria-label={`Edit ${c.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/admin/collections?id=${c.id}`, { method: "DELETE" });
                      await onReload();
                    }}
                    className="p-1.5 rounded-[8px] hover:bg-red-50 text-red-600"
                    aria-label={`Remove ${c.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
