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
    <div className="bg-[var(--theme-bg)] min-h-[60vh]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-12">
        {loading ? (
          <p className="text-sm text-[var(--theme-muted)]">Loading your saved products...</p>
        ) : saved.length === 0 ? (
          <div className="rounded-[18px] border border-[var(--theme-border)] bg-[var(--theme-surface)] p-12 text-center space-y-4">
            <ShoppingBag className="w-10 h-10 text-[var(--theme-muted)] mx-auto" />
            <h2 className="font-bold text-xl">Your saved list is empty</h2>
            <p className="text-sm text-[var(--theme-muted)] max-w-md mx-auto">
              Explore our catalog of oversized tees, athletic compression gear, and utility trousers.
            </p>
            <Link href="/shop" className="inline-block tgd-btn-primary px-7 py-3.5 text-xs">
              Explore Drops
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {saved.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
