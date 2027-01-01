"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Loader2, Pencil, Plus, Trash2, UploadCloud } from "lucide-react";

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
  onCategorySaved,
  onCategoryDeleted,
  onCollectionSaved,
  onCollectionDeleted,
}: {
  categories: AdminCategoryItem[];
  collections: AdminCollectionItem[];
  onReload: () => Promise<void>;
  onCategorySaved?: (cat: AdminCategoryItem, isEdit: boolean) => void;
  onCategoryDeleted?: (id: string, archivedCat?: AdminCategoryItem) => void;
  onCollectionSaved?: (col: AdminCollectionItem, isEdit: boolean) => void;
  onCollectionDeleted?: (id: string) => void;
}) {
  const [editingCat, setEditingCat] = useState<AdminCategoryItem | null>(null);
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [catImg, setCatImg] = useState("");
  const [catOrder, setCatOrder] = useState("1");
  const [catActive, setCatActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);

  const [editingCol, setEditingCol] = useState<AdminCollectionItem | null>(null);
  const [colName, setColName] = useState("");
  const [colDesc, setColDesc] = useState("");
  const [colImg, setColImg] = useState("");
  const [colOrder, setColOrder] = useState("1");
  const [colActive, setColActive] = useState(true);
  const [savingCol, setSavingCol] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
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
    if (savingCat) return;
    setSavingCat(true);
    setFeedback("");
    const isEdit = Boolean(editingCat);
    try {
      const res = await fetch("/api/admin/categories", {
        method: isEdit ? "PATCH" : "POST",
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
      const data = await res.json();
      if (res.ok && data?.category) {
        setEditingCat(null);
        setCatName("");
        setCatDesc("");
        setCatImg("");
        setCatOrder(String(categories.length + (isEdit ? 1 : 2)));
        setCatActive(true);
        setFeedback("Category saved & synced.");
        if (onCategorySaved) onCategorySaved(data.category, isEdit);
        else await onReload();
      } else {
        setFeedback(data.error || "Failed to save category.");
      }
    } catch {
      setFeedback("Network error saving category.");
    } finally {
      setSavingCat(false);
    }
  };

  const saveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCol) return;
    setSavingCol(true);
    setFeedback("");
    const isEdit = Boolean(editingCol);
    try {
      const res = await fetch("/api/admin/collections", {
        method: isEdit ? "PATCH" : "POST",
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
      const data = await res.json();
      if (res.ok && data?.collection) {
        setEditingCol(null);
        setColName("");
        setColDesc("");
        setColImg("");
        setColOrder(String(collections.length + (isEdit ? 1 : 2)));
        setColActive(true);
        setFeedback("Collection saved & synced.");
        if (onCollectionSaved) onCollectionSaved(data.collection, isEdit);
        else await onReload();
      } else {
        setFeedback(data.error || "Failed to save collection.");
      }
    } catch {
      setFeedback("Network error saving collection.");
    } finally {
      setSavingCol(false);
    }
  };

  const deleteCategory = async (cat: AdminCategoryItem) => {
    if (busyId) return;
    setBusyId(cat.id);
    setFeedback("");
    try {
      const res = await fetch(`/api/admin/categories?id=${cat.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data?.error || "Failed to remove category.");
        return;
      }
      setFeedback(data.archived ? `Archived category "${cat.name}".` : `Deleted category "${cat.name}".`);
      if (onCategoryDeleted) onCategoryDeleted(cat.id, data.archived ? data.category : undefined);
      else await onReload();
    } catch {
      setFeedback("Network error removing category.");
    } finally {
      setBusyId(null);
    }
  };

  const deleteCollection = async (col: AdminCollectionItem) => {
    if (busyId) return;
    setBusyId(col.id);
    setFeedback("");
    try {
      const res = await fetch(`/api/admin/collections?id=${col.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data?.error || "Failed to remove collection.");
        return;
      }
      setFeedback(`Deleted collection "${col.name}".`);
      if (onCollectionDeleted) onCollectionDeleted(col.id);
      else await onReload();
    } catch {
      setFeedback("Network error removing collection.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Categories */}
        <div className="rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-5 text-xs">
          <h2 className="font-bold text-lg text-[#07111F]">Categories ({categories.length})</h2>

          <form onSubmit={saveCategory} className="rounded-xl bg-[#F5F8FC] border border-[#E4EAF2] p-4 space-y-3">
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
              <label className="cursor-pointer rounded-none border border-[#E4EAF2] bg-white px-3 py-2 font-semibold inline-flex items-center gap-1 hover:border-[#1677FF]">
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
                    className="rounded-none border border-[#E4EAF2] bg-white px-3 py-2 font-semibold"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingCat}
                  className="rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-4 py-2 font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {savingCat ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  {savingCat ? "Saving..." : editingCat ? "Update Category" : "Add Category"}
                </button>
              </div>
            </div>
          </form>

          <div className="divide-y divide-[#E4EAF2]">
            {categories.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {c.imageUrl && (
                    <div className="relative w-10 h-10 rounded-none overflow-hidden bg-[#F5F8FC] flex-shrink-0">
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
                    className="p-1.5 rounded-none hover:bg-[#F5F8FC] text-[#1677FF]"
                    aria-label={`Edit ${c.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => deleteCategory(c)}
                    className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 disabled:opacity-50 cursor-pointer"
                    aria-label={`Remove ${c.name}`}
                  >
                    {busyId === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Collections */}
        <div className="rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-5 text-xs">
          <h2 className="font-bold text-lg text-[#07111F]">Collections ({collections.length})</h2>

          <form onSubmit={saveCollection} className="rounded-xl bg-[#F5F8FC] border border-[#E4EAF2] p-4 space-y-3">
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
              <label className="cursor-pointer rounded-none border border-[#E4EAF2] bg-white px-3 py-2 font-semibold inline-flex items-center gap-1 hover:border-[#1677FF]">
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
                    className="rounded-none border border-[#E4EAF2] bg-white px-3 py-2 font-semibold"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingCol}
                  className="rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-4 py-2 font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {savingCol ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  {savingCol ? "Saving..." : editingCol ? "Update Collection" : "Add Collection"}
                </button>
              </div>
            </div>
          </form>

          <div className="divide-y divide-[#E4EAF2]">
            {collections.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {c.bannerImageUrl && (
                    <div className="relative w-12 h-9 rounded-none overflow-hidden bg-[#F5F8FC] flex-shrink-0">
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
                    className="p-1.5 rounded-none hover:bg-[#F5F8FC] text-[#1677FF]"
                    aria-label={`Edit ${c.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => deleteCollection(c)}
                    className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 disabled:opacity-50 cursor-pointer"
                    aria-label={`Remove ${c.name}`}
                  >
                    {busyId === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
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
