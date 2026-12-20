"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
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

  const totalCount = cart.reduce((a, b) => a + b.quantity, 0);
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
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-end"
          onClick={() => setIsCartOpen(false)}
        >
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 32, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white text-[#07111F] h-full flex flex-col border-l border-[#E4EAF2] rounded-none overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-[#E4EAF2] flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795]">
                  Bag · {totalCount} {totalCount === 1 ? "Piece" : "Pieces"}
                </p>
                <h2 className="font-display font-bold text-base uppercase tracking-[0.04em] mt-0.5">
                  Your Bag
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Close bag"
                className="w-9 h-9 rounded-none border border-[#E4EAF2] flex items-center justify-center hover:border-[#07111F] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Free Shipping Progress */}
            <div className="px-6 py-3.5 bg-[#F5F8FC] border-b border-[#E4EAF2]">
              <p className="text-[11px] font-medium text-[#07111F]/80">
                {isAlwaysFree
                  ? "FREE standard shipping across India."
                  : remainingForFree === 0
                    ? "Unlocked FREE standard shipping across India."
                    : `Add ${formatINR(remainingForFree)} more for FREE shipping.`}
              </p>
              <div className="mt-2 h-[2px] w-full bg-[#E4EAF2] overflow-hidden">
                <div
                  className="h-full bg-[#07111F] transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>

            {/* Cart Items */}
            <div className="flex-1 overflow-y-auto px-6 py-2 divide-y divide-[#E4EAF2]">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <ShoppingBag className="w-8 h-8 text-[#7D8795] mb-4" />
                  <p className="font-display font-bold text-sm uppercase tracking-[0.04em]">
                    Your Bag Is Empty
                  </p>
                  <p className="text-xs text-[#7D8795] mt-2 max-w-xs leading-relaxed">
                    Explore oversized anime tees, athletic compression wear, and utility trousers.
                  </p>
                  <Link
                    href="/shop"
                    onClick={() => setIsCartOpen(false)}
                    className="mt-6 rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.14em] transition-colors"
                  >
                    Shop Collection
                  </Link>
                </div>
              ) : (
                <AnimatePresence initial={false}>
                  {cart.map((item) => (
                    <motion.div
                      key={item.variantId}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: 24 }}
                      transition={{ duration: 0.2 }}
                      className="py-5 flex gap-4"
                    >
                      <Link
                        href={`/product/${item.slug}`}
                        onClick={() => setIsCartOpen(false)}
                        className="relative w-20 h-24 rounded-none bg-[#F4F4F5] flex-shrink-0 overflow-hidden"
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
                              className="font-medium text-xs sm:text-[13px] text-[#07111F] leading-snug line-clamp-2 hover:opacity-65 transition-opacity"
                            >
                              {item.name}
                            </Link>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.variantId)}
                              aria-label={`Remove ${item.name}`}
                              className="text-[#7D8795] hover:text-red-600 p-1 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-[11px] uppercase tracking-[0.08em] text-[#7D8795] mt-1">
                            {item.size} · {item.color}
                          </p>
                        </div>

                        <div className="flex items-center justify-between mt-3">
                          <div className="inline-flex items-center rounded-none border border-[#E4EAF2]">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                              aria-label="Decrease quantity"
                              className="w-7 h-7 flex items-center justify-center hover:bg-[#F5F8FC] transition-colors cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-8 text-center text-xs font-bold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                              aria-label="Increase quantity"
                              className="w-7 h-7 flex items-center justify-center hover:bg-[#F5F8FC] transition-colors cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <p className="font-semibold text-sm tabular-nums">
                            {formatINR(item.price * item.quantity)}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              )}
            </div>

            {/* Footer */}
            {cart.length > 0 && (
              <div className="border-t border-[#E4EAF2] p-6 bg-white space-y-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7D8795]">
                    Subtotal
                  </span>
                  <span className="font-bold text-lg tabular-nums">
                    {formatINR(cartSubtotal)}
                  </span>
                </div>
                <p className="text-[11px] text-[#7D8795]">
                  Shipping, coupon discounts, and taxes are verified at checkout.
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    href="/cart"
                    onClick={() => setIsCartOpen(false)}
                    className="h-11 rounded-none border border-[#E4EAF2] text-[#07111F] hover:border-[#07111F] flex items-center justify-center text-[11px] font-bold uppercase tracking-[0.12em] transition-colors"
                  >
                    View Bag
                  </Link>
                  <Link
                    href="/checkout"
                    onClick={() => setIsCartOpen(false)}
                    className="h-11 rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors"
                  >
                    Checkout <ArrowRight className="w-3.5 h-3.5" />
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
