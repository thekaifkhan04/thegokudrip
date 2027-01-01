"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2 } from "lucide-react";
import { useStore } from "@/store/store-context";
import { formatINR } from "@/lib/utils/format";
import { isValidObjectId } from "@/lib/utils/object-id";

interface ServerQuote {
  subtotal: number;
  shippingCharge: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode: string | null;
  couponMessage?: string;
}

export default function CartPage() {
  const {
    cart,
    couponCode,
    setCouponCode,
    updateQuantity,
    removeFromCart,
    cartSubtotal,
    isReconcilingCart,
  } = useStore();

  const [couponInput, setCouponInput] = useState(couponCode);
  const [quote, setQuote] = useState<ServerQuote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [loadingQuote, setLoadingQuote] = useState(false);
  const hasPreviewItems = cart.some(
    (i) => !isValidObjectId(i.productId) || !isValidObjectId(i.variantId),
  );

  const fetchServerQuote = async (codeToApply: string) => {
    if (cart.length === 0) {
      setQuote(null);
      return;
    }
    if (isReconcilingCart) return;
    if (hasPreviewItems) {
      setQuote(null);
      setQuoteError("Offline preview mode: live totals and coupons require an active database connection.");
      return;
    }
    setLoadingQuote(true);
    setQuoteError("");
    try {
      const res = await fetch("/api/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponCode: codeToApply || null,
          items: cart.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuoteError(data.error || "Unable to verify pricing with server.");
        setQuote(null);
      } else {
        setQuote(data.quote);
      }
    } catch {
      setQuoteError("Offline preview mode: prices will be verified on checkout.");
    } finally {
      setLoadingQuote(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (cart.length === 0) {
      Promise.resolve().then(() => {
        if (active) {
          setQuote(null);
          setQuoteError("");
        }
      });
      return () => {
        active = false;
      };
    }

    if (isReconcilingCart) {
      return () => {
        active = false;
      };
    }

    if (hasPreviewItems) {
      Promise.resolve().then(() => {
        if (active) {
          setQuote(null);
          setQuoteError("Offline preview mode: live totals and coupons require an active database connection.");
        }
      });
      return () => {
        active = false;
      };
    }

    fetch("/api/checkout/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        couponCode: couponCode || null,
        items: cart.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
      }),
    })
      .then(async (res) => ({ ok: res.ok, data: await res.json() }))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) {
          setQuoteError(data.error || "Unable to verify pricing with server.");
          setQuote(null);
        } else {
          setQuoteError("");
          setQuote(data.quote);
        }
      })
      .catch(() => {
        if (active) setQuoteError("Offline preview mode: prices will be verified on checkout.");
      });

    return () => {
      active = false;
    };
  }, [cart, couponCode, isReconcilingCart, hasPreviewItems]);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = couponInput.trim().toUpperCase();
    setCouponCode(cleaned);
    fetchServerQuote(cleaned);
  };

  const totalItems = cart.reduce((a, b) => a + b.quantity, 0);

  return (
    <div className="bg-white text-[#07111F] min-h-[70vh]">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-10 sm:py-14 space-y-10">
        {/* Editorial Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E4EAF2]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
              Bag · {totalItems} {totalItems === 1 ? "Piece" : "Pieces"}
            </p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em]">
              Shopping Bag
            </h1>
          </div>
          <Link
            href="/shop"
            className="text-xs font-bold uppercase tracking-[0.14em] text-[#07111F] hover:opacity-65 transition-opacity"
          >
            Continue Shopping →
          </Link>
        </div>

        {cart.length === 0 ? (
          <div className="rounded-none border border-[#E4EAF2] bg-[#F5F8FC]/60 p-12 text-center space-y-4">
            <ShoppingBag className="w-8 h-8 text-[#7D8795] mx-auto" />
            <h2 className="font-display font-bold text-lg uppercase tracking-[0.04em]">
              Your Bag Is Empty
            </h2>
            <p className="text-sm text-[#7D8795] max-w-md mx-auto">
              Add oversized tees, compression tops, or utility trousers from our catalog to get started.
            </p>
            <Link
              href="/shop"
              className="inline-block rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.14em] transition-colors"
            >
              Explore Drops
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Cart Items */}
            <div className="lg:col-span-8 border-y border-[#E4EAF2] divide-y divide-[#E4EAF2]">
              {cart.map((item) => (
                <div key={item.variantId} className="py-6 flex gap-4 sm:gap-6 items-center">
                  <Link
                    href={`/product/${item.slug}`}
                    className="relative w-20 h-24 sm:w-24 sm:h-28 rounded-none bg-[#F4F4F5] flex-shrink-0 overflow-hidden"
                  >
                    {item.image && (
                      <Image
                        src={item.image}
                        alt={item.name}
                        fill
                        sizes="96px"
                        className="object-cover"
                      />
                    )}
                  </Link>

                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/product/${item.slug}`}
                      className="font-medium text-sm sm:text-base text-[#07111F] hover:opacity-65 transition-opacity"
                    >
                      {item.name}
                    </Link>
                    <p className="text-[11px] uppercase tracking-[0.1em] text-[#7D8795] mt-1.5">
                      {item.size} · {item.color}
                    </p>
                    <p className="font-semibold text-sm mt-2 tabular-nums">
                      {formatINR(item.price)}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3 sm:gap-5">
                    <div className="inline-flex items-center rounded-none border border-[#E4EAF2]">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="w-8 h-9 flex items-center justify-center hover:bg-[#F5F8FC] transition-colors cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-9 text-center text-xs font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                        aria-label="Increase quantity"
                        className="w-8 h-9 flex items-center justify-center hover:bg-[#F5F8FC] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="font-bold text-sm sm:text-base w-24 text-right tabular-nums">
                      {formatINR(item.price * item.quantity)}
                    </p>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.variantId)}
                      aria-label={`Remove ${item.name}`}
                      className="text-[#7D8795] hover:text-red-600 p-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Order Summary */}
            <div className="lg:col-span-4 lg:sticky lg:top-24">
              <div className="rounded-none bg-[#F5F8FC]/60 border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-6 sm:p-7 space-y-5">
                <h2 className="font-display font-bold text-sm uppercase tracking-[0.06em]">
                  Order Summary
                </h2>

                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-3.5 h-3.5 text-[#7D8795] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Coupon code"
                      className="h-10 w-full pl-9 pr-3 bg-white border border-[#E4EAF2] focus:border-[#07111F] focus:outline-none text-xs uppercase font-semibold rounded-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-10 px-4 border border-[#E4EAF2] bg-white hover:border-[#07111F] text-[11px] font-bold uppercase tracking-[0.12em] rounded-none transition-colors cursor-pointer"
                  >
                    Apply
                  </button>
                </form>

                {quote?.couponMessage && (
                  <p className="text-xs font-semibold text-emerald-700">{quote.couponMessage}</p>
                )}
                {quoteError && <p className="text-xs text-[#7D8795]">{quoteError}</p>}

                <div className="space-y-3 text-xs sm:text-sm border-t border-[#E4EAF2] pt-4">
                  <div className="flex justify-between">
                    <span className="text-[#7D8795]">Subtotal</span>
                    <span className="font-semibold tabular-nums">
                      {formatINR(quote?.subtotal ?? cartSubtotal)}
                    </span>
                  </div>
                  {quote && quote.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount ({quote.couponCode})</span>
                      <span className="tabular-nums">-{formatINR(quote.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#7D8795]">Shipping</span>
                    <span className="font-semibold">
                      {quote
                        ? quote.shippingCharge === 0
                          ? "FREE"
                          : formatINR(quote.shippingCharge)
                        : "Calculated at checkout"}
                    </span>
                  </div>
                  {quote && quote.taxAmount > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#7D8795]">Estimated Tax</span>
                      <span className="tabular-nums">{formatINR(quote.taxAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#E4EAF2] pt-3 text-base font-bold">
                    <span>Total</span>
                    <span className="tabular-nums">
                      {loadingQuote || isReconcilingCart
                        ? "Calculating..."
                        : formatINR(quote?.totalAmount ?? cartSubtotal)}
                    </span>
                  </div>
                </div>

                <Link
                  href="/checkout"
                  className="w-full h-12 rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-[0.14em] transition-colors"
                >
                  Proceed to Checkout <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
