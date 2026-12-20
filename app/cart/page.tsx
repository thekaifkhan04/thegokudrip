"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Minus, Plus, ShoppingBag, Tag, Trash2 } from "lucide-react";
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

  return (
    <div className="bg-[var(--theme-bg)] min-h-[65vh]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-12">
        {cart.length === 0 ? (
          <div className="rounded-[18px] border border-[var(--theme-border)] bg-[var(--theme-surface)] p-12 text-center space-y-4">
            <ShoppingBag className="w-10 h-10 text-[var(--theme-muted)] mx-auto" />
            <h2 className="font-bold text-2xl">Your cart is empty</h2>
            <p className="text-sm text-[var(--theme-muted)]">
              Add oversized tees, compression tops, or trousers from our catalog to get started.
            </p>
            <Link href="/shop" className="inline-block tgd-btn-primary px-7 py-3.5 text-xs">
              Continue Shopping
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Cart Items */}
            <div className="lg:col-span-8 rounded-[18px] border border-[var(--theme-border)] bg-[var(--theme-bg)] divide-y divide-[var(--theme-border)] px-5 sm:px-6">
              {cart.map((item) => (
                <div key={item.variantId} className="py-5 flex gap-4 sm:gap-6 items-center">
                  <Link
                    href={`/product/${item.slug}`}
                    className="relative w-20 h-24 sm:w-24 sm:h-28 rounded-[12px] bg-[var(--theme-surface)] border border-[var(--theme-border)] flex-shrink-0 overflow-hidden"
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
                      className="font-semibold text-sm sm:text-base hover:text-[var(--theme-primary)]"
                    >
                      {item.name}
                    </Link>
                    <p className="text-xs text-[var(--theme-muted)] mt-1">
                      Size: <span className="text-[var(--theme-text)] font-medium">{item.size}</span> ·{" "}
                      Color: <span className="text-[var(--theme-text)] font-medium">{item.color}</span>
                    </p>
                    <p className="font-bold text-sm mt-2">{formatINR(item.price)}</p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3 sm:gap-4">
                    <div className="inline-flex items-center rounded-[10px] border border-[var(--theme-border)]">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="w-8 h-8 flex items-center justify-center hover:bg-[var(--theme-surface)]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-9 text-center text-xs font-semibold tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                        aria-label="Increase quantity"
                        className="w-8 h-8 flex items-center justify-center hover:bg-[var(--theme-surface)]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="font-bold text-base w-24 text-right">
                      {formatINR(item.price * item.quantity)}
                    </p>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.variantId)}
                      aria-label={`Remove ${item.name}`}
                      className="text-[var(--theme-muted)] hover:text-red-600 p-1.5 rounded-[8px]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Order Summary */}
            <div className="lg:col-span-4">
              <div className="rounded-[18px] bg-[var(--theme-surface)] border border-[var(--theme-border)] p-6 space-y-5">
                <h2 className="font-bold text-lg">Order Summary</h2>

                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 text-[var(--theme-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Coupon code"
                      className="tgd-input w-full pl-9 pr-3 py-2.5 text-xs uppercase font-semibold"
                    />
                  </div>
                  <button type="submit" className="tgd-btn-secondary px-4 text-xs">
                    Apply
                  </button>
                </form>

                {quote?.couponMessage && (
                  <p className="text-xs font-semibold text-emerald-700">{quote.couponMessage}</p>
                )}
                {quoteError && <p className="text-xs text-[var(--theme-primary)]">{quoteError}</p>}

                <div className="space-y-2.5 text-sm border-t border-[var(--theme-border)] pt-4">
                  <div className="flex justify-between">
                    <span className="text-[var(--theme-muted)]">Subtotal</span>
                    <span className="font-semibold">
                      {formatINR(quote?.subtotal ?? cartSubtotal)}
                    </span>
                  </div>
                  {quote && quote.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount ({quote.couponCode})</span>
                      <span>-{formatINR(quote.discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[var(--theme-muted)]">Shipping</span>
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
                      <span className="text-[var(--theme-muted)]">Estimated Tax</span>
                      <span>{formatINR(quote.taxAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[var(--theme-border)] pt-3 text-base font-bold">
                    <span>Total</span>
                    <span>
                      {loadingQuote || isReconcilingCart
                        ? "Calculating..."
                        : formatINR(quote?.totalAmount ?? cartSubtotal)}
                    </span>
                  </div>
                </div>

                <Link
                  href="/checkout"
                  className="block w-full tgd-btn-primary py-3.5 text-center text-sm"
                >
                  Proceed to Checkout
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
