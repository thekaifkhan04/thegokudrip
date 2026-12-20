"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { useStore } from "@/store/store-context";
import { formatINR } from "@/lib/utils/format";
import type { PublicSiteSettings } from "@/lib/services/storefront";

export function CartDrawer({ settings }: { settings: PublicSiteSettings }) {
  const {
    cart,
    isCartOpen,
    setIsCartOpen,
    updateQuantity,
    removeFromCart,
    cartSubtotal,
  } = useStore();

  const isAlwaysFree = settings.shippingCharge <= 0 || settings.freeShippingThreshold <= 0;
  const freeThreshold = settings.freeShippingThreshold || 1;
  const remainingForFree = isAlwaysFree ? 0 : Math.max(0, freeThreshold - cartSubtotal);
  const progress = isAlwaysFree ? 100 : Math.min(100, (cartSubtotal / freeThreshold) * 100);

  return (
    <AnimatePresence>
      {isCartOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-[#07111F]/55 backdrop-blur-[2px] flex justify-end"
          onClick={() => setIsCartOpen(false)}
        >
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[var(--theme-bg)] text-[var(--theme-text)] h-full flex flex-col shadow-2xl rounded-l-[20px] overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-[var(--theme-border)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-[var(--theme-primary)]" />
                <h2 className="font-bold text-base">
                  Your Bag ({cart.reduce((a, b) => a + b.quantity, 0)})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Close bag"
                className="p-1.5 rounded-[8px] hover:bg-[var(--theme-surface)] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Free Shipping Progress */}
            <div className="px-6 py-3.5 bg-[var(--theme-surface)] border-b border-[var(--theme-border)]">
              <p className="text-xs font-medium">
                {isAlwaysFree
                  ? "FREE standard shipping across India — no shipping charges."
                  : remainingForFree === 0
                    ? "Unlocked FREE standard shipping across India."
                    : `Add ${formatINR(remainingForFree)} more for FREE shipping.`}
              </p>
              <div className="mt-2 h-1.5 w-full rounded-[6px] bg-[var(--theme-border)] overflow-hidden">
                <div
                  className="h-full rounded-[6px] bg-[var(--theme-primary)] transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            {/* Cart Items */}
            <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[var(--theme-border)]">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <ShoppingBag className="w-10 h-10 text-[var(--theme-muted)] mb-4" />
                  <p className="font-bold text-lg">Your TGD bag is empty</p>
                  <p className="text-sm text-[var(--theme-muted)] mt-1 max-w-xs">
                    Explore oversized anime tees, athletic compression wear, and utility trousers.
                  </p>
                  <Link
                    href="/shop"
                    onClick={() => setIsCartOpen(false)}
                    className="mt-6 tgd-btn-primary px-6 py-3 text-xs"
                  >
                    Shop Collection
                  </Link>
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.variantId} className="py-4 flex gap-4">
                    <Link
                      href={`/product/${item.slug}`}
                      onClick={() => setIsCartOpen(false)}
                      className="relative w-20 h-24 rounded-[12px] bg-[var(--theme-surface)] border border-[var(--theme-border)] flex-shrink-0 overflow-hidden"
                    >
                      {item.image ? (
                        <Image
                          src={item.image}
                          alt={item.name}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      ) : null}
                    </Link>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/product/${item.slug}`}
                            onClick={() => setIsCartOpen(false)}
                            className="font-semibold text-sm leading-snug line-clamp-2 hover:text-[var(--theme-primary)]"
                          >
                            {item.name}
                          </Link>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.variantId)}
                            aria-label={`Remove ${item.name}`}
                            className="text-[var(--theme-muted)] hover:text-red-600 p-1 rounded-[6px]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-[var(--theme-muted)] mt-1">
                          Size: <span className="text-[var(--theme-text)] font-medium">{item.size}</span> ·{" "}
                          {item.color}
                        </p>
                      </div>

                      <div className="flex items-center justify-between mt-3">
                        <div className="inline-flex items-center rounded-[8px] border border-[var(--theme-border)]">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            className="w-7 h-7 flex items-center justify-center hover:bg-[var(--theme-surface)]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                            aria-label="Increase quantity"
                            className="w-7 h-7 flex items-center justify-center hover:bg-[var(--theme-surface)]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <p className="font-bold text-sm">
                          {formatINR(item.price * item.quantity)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            {cart.length > 0 && (
              <div className="border-t border-[var(--theme-border)] p-6 bg-[var(--theme-bg)] space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[var(--theme-muted)] text-xs font-semibold">Subtotal</span>
                  <span className="font-bold text-lg">
                    {formatINR(cartSubtotal)}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--theme-muted)]">
                  Shipping, coupon discounts, and taxes are verified at checkout.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <Link
                    href="/cart"
                    onClick={() => setIsCartOpen(false)}
                    className="tgd-btn-secondary py-3 text-center text-xs"
                  >
                    View Bag
                  </Link>
                  <Link
                    href="/checkout"
                    onClick={() => setIsCartOpen(false)}
                    className="tgd-btn-primary py-3 text-center text-xs"
                  >
                    Checkout
                  </Link>
                </div>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
