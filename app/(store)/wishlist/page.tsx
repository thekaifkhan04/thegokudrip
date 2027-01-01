"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { useStore } from "@/store/store-context";
import { ProductCard } from "@/components/products/ProductCard";
import type { ProductWithRelations } from "@/lib/services/storefront";

export default function WishlistPage() {
  const { wishlistIds } = useStore();
  const [products, setProducts] = useState<ProductWithRelations[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/products?limit=48")
      .then((r) => r.json())
      .then((data) => {
        if (data?.products) {
          setProducts(data.products);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const saved = products.filter((p) => wishlistIds.includes(p.id));

  return (
    <div className="bg-white text-[#07111F] min-h-[65vh]">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-10 sm:py-14 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E4EAF2]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
              Saved / {saved.length} {saved.length === 1 ? "Piece" : "Pieces"}
            </p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em] text-[#07111F]">
              Wishlist
            </h1>
          </div>
          <Link
            href="/shop"
            className="text-xs font-bold uppercase tracking-[0.14em] text-[#07111F] hover:opacity-65 transition-opacity"
          >
            Shop All →
          </Link>
        </div>

        {loading ? (
          <p className="text-xs uppercase tracking-[0.16em] text-[#7D8795]">
            Loading your saved products...
          </p>
        ) : saved.length === 0 ? (
          <div className="rounded-none border border-[#E4EAF2] bg-[#F5F8FC]/60 p-12 text-center space-y-4">
            <ShoppingBag className="w-8 h-8 text-[#7D8795] mx-auto" />
            <h2 className="font-display font-bold text-lg uppercase tracking-[0.04em]">
              Your Saved List Is Empty
            </h2>
            <p className="text-sm text-[#7D8795] max-w-md mx-auto">
              Explore our catalog of oversized tees, athletic compression gear, and utility trousers.
            </p>
            <Link
              href="/shop"
              className="inline-block rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.14em] transition-colors"
            >
              Explore Drops
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10">
            {saved.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
