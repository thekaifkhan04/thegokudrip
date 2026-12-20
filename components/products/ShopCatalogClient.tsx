"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/products/ProductCard";
import type { ProductWithRelations } from "@/lib/services/storefront";

interface ShopCatalogProps {
  products: ProductWithRelations[];
  total: number;
  page: number;
  totalPages: number;
  categories: { id: string; name: string; slug: string }[];
  collections: { id: string; name: string; slug: string }[];
  initialFilters: {
    q: string;
    category: string;
    collection: string;
    size: string;
    minPrice: string;
    maxPrice: string;
    inStock: boolean;
    sort: string;
  };
  basePath?: string;
}

const SIZE_OPTIONS = ["S", "M", "L", "XL", "XXL", "S (28-30)", "M (30-32)", "L (32-34)", "XL (34-36)"];

interface SelectOption {
  value: string;
  label: string;
}

function CatalogSelect({
  id,
  value,
  options,
  onChange,
  align = "left",
  className = "w-full",
}: {
  id: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`h-9 w-full px-3 bg-white border border-[#E4EAF2] text-xs font-medium text-[#07111F] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
          open ? "border-[#07111F]" : "hover:border-[#07111F]/40"
        }`}
      >
        <span className="truncate text-left">{selected?.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#7D8795] flex-shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-labelledby={id}
          className={`absolute top-[calc(100%+4px)] ${
            align === "right" ? "right-0" : "left-0"
          } min-w-full w-max max-w-[260px] z-30 rounded-none border border-[#E4EAF2] bg-white shadow-[0_12px_30px_rgba(7,17,31,0.12)] p-1 space-y-0.5`}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (opt.value !== value) {
                      onChange(opt.value);
                    }
                  }}
                  className={`w-full px-3 py-2 rounded-none text-xs text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[#07111F] text-white font-semibold"
                      : "text-[#07111F]/80 hover:bg-[#F5F8FC] hover:text-[#07111F] font-medium"
                  }`}
                >
                  <span className="whitespace-nowrap">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function ShopCatalogClient({
  products,
  total,
  page,
  totalPages,
  categories,
  collections,
  initialFilters,
  basePath = "/shop",
}: ShopCatalogProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [q, setQ] = useState(initialFilters.q);
  const [category, setCategory] = useState(initialFilters.category);
  const [collection, setCollection] = useState(initialFilters.collection);
  const [size, setSize] = useState(initialFilters.size);
  const [minPrice, setMinPrice] = useState(initialFilters.minPrice);
  const [maxPrice, setMaxPrice] = useState(initialFilters.maxPrice);
  const [inStock, setInStock] = useState(initialFilters.inStock);
  const [sort, setSort] = useState(initialFilters.sort);

  const initKey = `${initialFilters.q}|${initialFilters.category}|${initialFilters.collection}|${initialFilters.size}|${initialFilters.minPrice}|${initialFilters.maxPrice}|${initialFilters.inStock}|${initialFilters.sort}`;
  const [prevInitKey, setPrevInitKey] = useState(initKey);
  if (initKey !== prevInitKey) {
    setPrevInitKey(initKey);
    setQ(initialFilters.q);
    setCategory(initialFilters.category);
    setCollection(initialFilters.collection);
    setSize(initialFilters.size);
    setMinPrice(initialFilters.minPrice);
    setMaxPrice(initialFilters.maxPrice);
    setInStock(initialFilters.inStock);
    setSort(initialFilters.sort);
  }

  const applyFilters = (overrides?: Partial<Record<string, string | boolean | number>>) => {
    const next = {
      q,
      category,
      collection,
      size,
      minPrice,
      maxPrice,
      inStock,
      sort,
      page: 1,
      ...overrides,
    };

    const params = new URLSearchParams();
    if (next.q) params.set("q", String(next.q));
    if (next.category) params.set("category", String(next.category));
    if (next.collection && basePath === "/shop") params.set("collection", String(next.collection));
    if (next.size) params.set("size", String(next.size));
    if (next.minPrice) params.set("minPrice", String(next.minPrice));
    if (next.maxPrice) params.set("maxPrice", String(next.maxPrice));
    if (next.inStock) params.set("inStock", "true");
    if (next.sort && next.sort !== "newest") params.set("sort", String(next.sort));
    if (Number(next.page) > 1) params.set("page", String(next.page));

    const qs = params.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath);
  };

  const resetFilters = () => {
    setQ("");
    setCategory("");
    setCollection("");
    setSize("");
    setMinPrice("");
    setMaxPrice("");
    setInStock(false);
    setSort("newest");
    router.push(basePath);
    setFiltersOpen(false);
  };

  const activeFilterCount = [
    q,
    category,
    basePath === "/shop" ? collection : "",
    size,
    minPrice,
    maxPrice,
    inStock ? "1" : "",
  ].filter(Boolean).length;

  const activeCategoryName =
    categories.find((c) => c.slug === category)?.name || "All Streetwear";

  return (
    <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-10 sm:py-14 space-y-7">
      {/* Minimal Editorial Header + Quick Category Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-[#E4EAF2]">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
            Catalog / {total} {total === 1 ? "Piece" : "Pieces"}
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em] text-[#07111F]">
            {q ? `Search: ${q}` : activeCategoryName}
          </h1>
        </div>

        {/* One-Click Category Switcher */}
        <div className="flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={() => {
              setCategory("");
              applyFilters({ category: "" });
            }}
            className={`relative pb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer ${
              !category
                ? "text-[#07111F] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#07111F]"
                : "text-[#7D8795] hover:text-[#07111F]"
            }`}
          >
            All
          </button>
          {categories.map((cat) => {
            const active = category === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  const nextCat = active ? "" : cat.slug;
                  setCategory(nextCat);
                  applyFilters({ category: nextCat });
                }}
                className={`relative pb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                  active
                    ? "text-[#07111F] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#07111F]"
                    : "text-[#7D8795] hover:text-[#07111F]"
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Monochrome Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className={`inline-flex items-center gap-2 h-9 px-4 text-[11px] font-bold uppercase tracking-[0.12em] border transition-colors cursor-pointer ${
              filtersOpen || activeFilterCount > 0
                ? "bg-[#07111F] text-white border-[#07111F]"
                : "bg-white text-[#07111F] border-[#E4EAF2] hover:border-[#07111F]"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="ml-0.5 text-[10px] opacity-80">({activeFilterCount})</span>
            )}
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilters();
            }}
            className="relative flex-1 sm:w-64"
          >
            <Search className="w-3.5 h-3.5 text-[#7D8795] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search drops..."
              className="h-9 w-full pl-9 pr-3 bg-white border border-[#E4EAF2] focus:border-[#07111F] focus:outline-none text-xs text-[#07111F] placeholder:text-[#7D8795] rounded-none transition-colors"
            />
          </form>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="h-9 px-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7D8795] hover:text-[#07111F] transition-colors cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <label htmlFor="shop-sort" className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#7D8795] whitespace-nowrap">
            Sort
          </label>
          <CatalogSelect
            id="shop-sort"
            value={sort}
            align="right"
            className="w-[184px]"
            options={[
              { value: "newest", label: "Newest Drops" },
              { value: "bestselling", label: "Bestselling" },
              { value: "price-asc", label: "Price: Low to High" },
              { value: "price-desc", label: "Price: High to Low" },
            ]}
            onChange={(val) => {
              setSort(val);
              applyFilters({ sort: val });
            }}
          />
        </div>
      </div>

      {/* Collapsible Compact Filter Panel */}
      <AnimatePresence initial={false}>
        {filtersOpen && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="rounded-none bg-[#F5F8FC]/60 border border-[#E4EAF2] p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#E4EAF2]">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#07111F]">
                  Filter Products
                </h2>
                <div className="flex items-center gap-3">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] hover:underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    aria-label="Close filters"
                    className="w-8 h-8 rounded-none inline-flex items-center justify-center text-[#7D8795] hover:text-[#07111F] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-4 items-end ${
              basePath === "/shop" ? "lg:grid-cols-4" : "lg:grid-cols-3"
            }`}
          >
            {/* Category */}
            <div>
              <label
                htmlFor="filter-category"
                className="block text-xs font-semibold text-[var(--theme-muted)] mb-2"
              >
                Category
              </label>
              <CatalogSelect
                id="filter-category"
                value={category}
                options={[
                  { value: "", label: "All Categories" },
                  ...categories.map((cat) => ({ value: cat.slug, label: cat.name })),
                ]}
                onChange={(val) => {
                  setCategory(val);
                  applyFilters({ category: val });
                }}
              />
            </div>

            {/* Collection */}
            {basePath === "/shop" && (
              <div>
                <label
                  htmlFor="filter-collection"
                  className="block text-xs font-semibold text-[var(--theme-muted)] mb-2"
                >
                  Collection
                </label>
                <CatalogSelect
                  id="filter-collection"
                  value={collection}
                  options={[
                    { value: "", label: "All Collections" },
                    ...collections.map((col) => ({ value: col.slug, label: col.name })),
                  ]}
                  onChange={(val) => {
                    setCollection(val);
                    applyFilters({ collection: val });
                  }}
                />
              </div>
            )}

            {/* Price Range */}
            <div>
              <label className="block text-xs font-semibold text-[var(--theme-muted)] mb-2">
                Price Range (INR)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      applyFilters();
                    }
                  }}
                  placeholder="Min ₹"
                  className="tgd-input h-10 w-full px-3 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      applyFilters();
                    }
                  }}
                  placeholder="Max ₹"
                  className="tgd-input h-10 w-full px-3 text-xs"
                />
                <button
                  type="button"
                  onClick={() => applyFilters()}
                  className="tgd-btn-primary h-10 px-4 text-xs whitespace-nowrap cursor-pointer"
                >
                  Go
                </button>
              </div>
            </div>

            {/* Availability */}
            <div>
              <span className="block text-xs font-semibold text-[var(--theme-muted)] mb-2">
                Availability
              </span>
              <label className="tgd-input h-10 w-full px-3 flex items-center justify-between gap-2 text-xs font-medium cursor-pointer select-none">
                <span>In stock only</span>
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => {
                    setInStock(e.target.checked);
                    applyFilters({ inStock: e.target.checked });
                  }}
                  className="accent-[var(--theme-primary)] w-4 h-4 rounded cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Sizes */}
          <div>
            <p className="text-xs font-semibold text-[var(--theme-muted)] mb-2">Size</p>
            <div className="flex flex-wrap gap-2">
              {SIZE_OPTIONS.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => {
                    const next = size === sz ? "" : sz;
                    setSize(next);
                    applyFilters({ size: next });
                  }}
                  className={`h-9 px-3.5 rounded-none text-xs font-semibold border transition-colors cursor-pointer ${
                    size === sz
                      ? "bg-[#07111F] text-white border-[#07111F]"
                      : "bg-white text-[#07111F] border-[#E4EAF2] hover:border-[#07111F]"
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Product Grid */}
      {products.length === 0 ? (
        <div className="rounded-none border border-[#E4EAF2] bg-[#F5F8FC]/60 p-12 text-center space-y-4">
          <p className="font-display font-bold text-lg uppercase tracking-[0.04em] text-[#07111F]">
            No matching pieces found
          </p>
          <p className="text-sm text-[#7D8795]">
            Try clearing one of your size, category, or price filters.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 px-6 py-3 text-xs font-bold uppercase tracking-[0.14em] transition-colors"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="pt-6 flex items-center justify-center gap-2">
          {Array.from({ length: totalPages }).map((_, idx) => {
            const pNum = idx + 1;
            return (
              <button
                key={pNum}
                type="button"
                onClick={() => applyFilters({ page: pNum })}
                className={`w-10 h-10 rounded-none text-xs font-semibold border transition-colors ${
                  pNum === page
                    ? "bg-[#07111F] text-white border-[#07111F]"
                    : "bg-white text-[#07111F] border-[#E4EAF2] hover:border-[#07111F]"
                }`}
              >
                {pNum}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
