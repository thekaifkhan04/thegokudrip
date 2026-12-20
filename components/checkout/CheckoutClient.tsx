"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock, ShieldCheck, Truck } from "lucide-react";
import { useStore } from "@/store/store-context";
import { checkoutAddressSchema } from "@/lib/validations/schemas";
import { formatINR } from "@/lib/utils/format";
import { isValidObjectId } from "@/lib/utils/object-id";
import type { PublicSiteSettings } from "@/lib/services/storefront";
import type { z } from "zod";

type AddressFormValues = z.infer<typeof checkoutAddressSchema>;

interface ServerQuote {
  subtotal: number;
  shippingCharge: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode: string | null;
  couponMessage?: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export default function CheckoutClient({ settings }: { settings: PublicSiteSettings }) {
  const router = useRouter();
  const { cart, couponCode, setCouponCode, clearCart, notify, isReconcilingCart } = useStore();
  const hasPreviewItems = cart.some(
    (i) => !isValidObjectId(i.productId) || !isValidObjectId(i.variantId),
  );

  const [paymentMethod, setPaymentMethod] = useState<"RAZORPAY" | "COD">(
    settings.razorpayEnabled ? "RAZORPAY" : settings.codEnabled ? "COD" : "RAZORPAY",
  );
  const [couponInput, setCouponInput] = useState(couponCode);
  const [notes, setNotes] = useState("");
  const [quote, setQuote] = useState<ServerQuote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(checkoutAddressSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      houseNumber: "",
      street: "",
      landmark: "",
      city: "",
      state: "",
      pinCode: "",
    },
  });

  useEffect(() => {
    fetch("/api/account/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user) {
          setValue("fullName", data.user.name || "");
          setValue("email", data.user.email || "");
          if (data.user.phone) setValue("phone", data.user.phone);
        }
        const def = data?.addresses?.[0];
        if (def) {
          setValue("houseNumber", def.houseNumber || "");
          setValue("street", def.street || "");
          setValue("landmark", def.landmark || "");
          setValue("city", def.city || "");
          setValue("state", def.state || "");
          setValue("pinCode", def.pinCode || "");
        }
      })
      .catch(() => {});
  }, [setValue]);

  const refreshQuote = async (code: string) => {
    if (cart.length === 0 || isReconcilingCart) return;
    if (hasPreviewItems) {
      setQuote(null);
      setQuoteError("Offline preview mode: live totals and coupons require an active database connection.");
      return;
    }
    setQuoteError("");
    try {
      const res = await fetch("/api/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponCode: code || null,
          items: cart.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuoteError(data.error || "Unable to verify order totals.");
        setQuote(null);
      } else {
        setQuote(data.quote);
      }
    } catch {
      setQuoteError("Could not connect to server to verify pricing.");
    }
  };

  useEffect(() => {
    let active = true;
    if (cart.length === 0 || isReconcilingCart)
      return () => {
        active = false;
      };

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
          setQuoteError(data.error || "Unable to verify order totals.");
          setQuote(null);
        } else {
          setQuoteError("");
          setQuote(data.quote);
        }
      })
      .catch(() => {
        if (active) setQuoteError("Could not connect to server to verify pricing.");
      });

    return () => {
      active = false;
    };
  }, [cart, couponCode, isReconcilingCart, hasPreviewItems]);

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const onSubmit = async (address: AddressFormValues) => {
    if (cart.length === 0) {
      notify("Your cart is empty.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address,
          paymentMethod,
          couponCode: couponCode || null,
          notes,
          items: cart.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not place order.", "error");
        setSubmitting(false);
        return;
      }

      if (paymentMethod === "COD") {
        clearCart();
        router.push(`/checkout/success?orderNumber=${encodeURIComponent(data.order.orderNumber)}`);
        return;
      }

      if (data.razorpay?.providerOrderId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          notify("Unable to load Razorpay Checkout script.", "error");
          setSubmitting(false);
          return;
        }

        const rzp = new window.Razorpay({
          key: data.razorpay.publicKeyId,
          amount: data.razorpay.amountInPaise,
          currency: data.razorpay.currency,
          name: settings.brandName,
          description: `Order ${data.order.orderNumber}`,
          order_id: data.razorpay.providerOrderId,
          prefill: {
            name: address.fullName,
            email: address.email,
            contact: address.phone,
          },
          theme: { color: "#1677FF" },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            const verifyRes = await fetch("/api/payments/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                orderId: data.order.id,
                ...response,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok) {
              notify(verifyData.error || "Payment verification failed.", "error");
              setSubmitting(false);
              return;
            }
            clearCart();
            router.push(
              `/checkout/success?orderNumber=${encodeURIComponent(data.order.orderNumber)}`,
            );
          },
          modal: {
            ondismiss: () => {
              setSubmitting(false);
              notify("Payment cancelled. Your order remains pending.", "default");
            },
          },
        });
        rzp.open();
      }
    } catch {
      notify("Unexpected network error during checkout.", "error");
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="tgd-display-page">Your Checkout Bag Is Empty</h1>
        <p className="text-sm text-[var(--theme-muted)]">
          Add items from the store before proceeding to checkout.
        </p>
        <Link href="/shop" className="inline-block tgd-btn-primary px-7 py-3.5 text-xs">
          Shop Streetwear
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-[var(--theme-surface)] min-h-screen py-10 px-4 sm:px-6 lg:px-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--theme-primary)]">
              Secure Checkout
            </p>
            <h1 className="tgd-display-page mt-1.5">
              Complete Your Order
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-[var(--theme-muted)]">
            <span className="rounded-[8px] bg-[var(--theme-bg)] border border-[var(--theme-border)] px-3 py-1.5 text-[var(--theme-text)]">
              1. Details
            </span>
            <span>→</span>
            <span className="rounded-[8px] bg-[var(--theme-bg)] border border-[var(--theme-border)] px-3 py-1.5 text-[var(--theme-text)]">
              2. Shipping
            </span>
            <span>→</span>
            <span className="rounded-[8px] bg-[var(--theme-bg)] border border-[var(--theme-border)] px-3 py-1.5 text-[var(--theme-text)]">
              3. Payment
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* LEFT */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-[18px] bg-[var(--theme-bg)] border border-[var(--theme-border)] p-6 space-y-4">
              <h2 className="font-bold text-base">1. Customer Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1.5">Full Name *</label>
                  <input
                    {...register("fullName")}
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                    placeholder="Your full name"
                  />
                  {errors.fullName && (
                    <p className="text-xs text-red-600 mt-1">{errors.fullName.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">Email Address *</label>
                  <input
                    type="email"
                    {...register("email")}
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                    placeholder="you@example.com"
                  />
                  {errors.email && (
                    <p className="text-xs text-red-600 mt-1">{errors.email.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">Mobile Number (India) *</label>
                  <input
                    type="tel"
                    {...register("phone")}
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                    placeholder="10-digit mobile number"
                  />
                  {errors.phone && (
                    <p className="text-xs text-red-600 mt-1">{errors.phone.message}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-[18px] bg-[var(--theme-bg)] border border-[var(--theme-border)] p-6 space-y-4">
              <h2 className="font-bold text-base">2. Shipping Address</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1.5">House / Flat No. *</label>
                  <input {...register("houseNumber")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.houseNumber && (
                    <p className="text-xs text-red-600 mt-1">{errors.houseNumber.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">PIN Code *</label>
                  <input
                    {...register("pinCode")}
                    maxLength={6}
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                    placeholder="6-digit PIN"
                  />
                  {errors.pinCode && (
                    <p className="text-xs text-red-600 mt-1">{errors.pinCode.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1.5">Street / Locality *</label>
                  <input {...register("street")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.street && (
                    <p className="text-xs text-red-600 mt-1">{errors.street.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1.5">Landmark (Optional)</label>
                  <input {...register("landmark")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">City *</label>
                  <input {...register("city")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.city && (
                    <p className="text-xs text-red-600 mt-1">{errors.city.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1.5">State *</label>
                  <input {...register("state")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.state && (
                    <p className="text-xs text-red-600 mt-1">{errors.state.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium mb-1.5">Delivery Note (Optional)</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Instructions for courier partner"
                    className="tgd-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-[18px] bg-[var(--theme-bg)] border border-[var(--theme-border)] p-6 space-y-4">
              <h2 className="font-bold text-base">3. Payment Method</h2>

              <div className="space-y-3">
                <label
                  className={`flex items-start gap-3 p-4 rounded-[12px] border cursor-pointer transition-colors ${
                    paymentMethod === "RAZORPAY"
                      ? "border-[var(--theme-primary)] bg-[var(--theme-surface)]"
                      : "border-[var(--theme-border)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "RAZORPAY"}
                    onChange={() => setPaymentMethod("RAZORPAY")}
                    className="mt-1 accent-[var(--theme-primary)]"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">
                        Online Payment (Razorpay — UPI, Cards, NetBanking)
                      </span>
                      <span
                        className={`rounded-[6px] text-[10px] font-semibold px-2 py-0.5 ${
                          settings.razorpayEnabled
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {settings.razorpayEnabled
                          ? `Active (${settings.razorpayMode})`
                          : "Pending Activation"}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--theme-muted)] mt-1">
                      {settings.razorpayEnabled
                        ? "Pay securely via Razorpay Checkout with server-side HMAC verification."
                        : "Razorpay gateway credentials have not been activated on the server yet."}
                    </p>
                  </div>
                </label>

                {settings.codEnabled && (
                  <label
                    className={`flex items-start gap-3 p-4 rounded-[12px] border cursor-pointer transition-colors ${
                      paymentMethod === "COD"
                        ? "border-[var(--theme-primary)] bg-[var(--theme-surface)]"
                        : "border-[var(--theme-border)]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === "COD"}
                      onChange={() => setPaymentMethod("COD")}
                      className="mt-1 accent-[var(--theme-primary)]"
                    />
                    <div>
                      <span className="font-semibold text-sm">Cash on Delivery (COD)</span>
                      <p className="text-xs text-[var(--theme-muted)] mt-1">
                        Pay in cash or UPI upon delivery at your doorstep.
                      </p>
                    </div>
                  </label>
                )}
              </div>

              {!settings.razorpayEnabled && !settings.codEnabled && (
                <div className="rounded-[12px] bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
                  Checkout is currently in pre-launch mode: neither Razorpay API keys nor Cash on Delivery are enabled yet.
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Sticky Order Summary */}
          <div className="lg:col-span-5">
            <div className="rounded-[18px] bg-[var(--theme-bg)] border border-[var(--theme-border)] p-6 space-y-5 sticky top-24">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-base">
                  Order Summary ({cart.reduce((a, b) => a + b.quantity, 0)} items)
                </h2>
                <Lock className="w-4 h-4 text-[var(--theme-primary)]" />
              </div>

              <div className="divide-y divide-[var(--theme-border)] max-h-72 overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div key={item.variantId} className="py-3 flex items-center gap-3">
                    <div className="relative w-14 h-16 rounded-[10px] bg-[var(--theme-surface)] overflow-hidden flex-shrink-0">
                      {item.image && (
                        <Image src={item.image} alt={item.name} fill sizes="56px" className="object-cover" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold line-clamp-1">{item.name}</p>
                      <p className="text-[11px] text-[var(--theme-muted)]">
                        {item.size} · Qty {item.quantity}
                      </p>
                    </div>
                    <p className="text-xs font-bold">{formatINR(item.price * item.quantity)}</p>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Promo / Coupon code"
                  className="tgd-input flex-1 px-3 py-2 text-xs uppercase font-semibold"
                />
                <button
                  type="button"
                  onClick={() => {
                    const cleaned = couponInput.trim().toUpperCase();
                    setCouponCode(cleaned);
                    refreshQuote(cleaned);
                  }}
                  className="tgd-btn-secondary px-4 text-xs"
                >
                  Apply
                </button>
              </div>
              {quote?.couponMessage && (
                <p className="text-xs text-emerald-700 font-semibold">{quote.couponMessage}</p>
              )}
              {quoteError && <p className="text-xs text-red-600">{quoteError}</p>}

              <div className="border-t border-[var(--theme-border)] pt-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[var(--theme-muted)]">Subtotal</span>
                  <span>
                    {formatINR(
                      quote?.subtotal ?? cart.reduce((acc, i) => acc + i.price * i.quantity, 0),
                    )}
                  </span>
                </div>
                {quote && quote.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-{formatINR(quote.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[var(--theme-muted)]">Shipping</span>
                  <span>
                    {quote
                      ? quote.shippingCharge === 0
                        ? "FREE"
                        : formatINR(quote.shippingCharge)
                      : settings.shippingCharge <= 0
                        ? "FREE"
                        : formatINR(settings.shippingCharge)}
                  </span>
                </div>
                {quote && quote.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[var(--theme-muted)]">Taxes</span>
                    <span>{formatINR(quote.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[var(--theme-border)] pt-3 font-bold text-lg">
                  <span>Final Total</span>
                  <span>
                    {formatINR(
                      quote?.totalAmount ??
                        cart.reduce((acc, i) => acc + i.price * i.quantity, 0),
                    )}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || (!settings.razorpayEnabled && !settings.codEnabled)}
                className="w-full tgd-btn-primary py-3.5 text-sm disabled:opacity-50"
              >
                {submitting
                  ? "Processing..."
                  : paymentMethod === "COD"
                    ? "Place Order (Cash on Delivery)"
                    : "Pay & Place Order"}
              </button>

              <div className="space-y-2 text-[11px] text-[var(--theme-muted)] pt-1">
                <p className="flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
                  {settings.estimatedDeliveryDays
                    ? `Estimated delivery: ${settings.estimatedDeliveryDays}`
                    : "Standard domestic courier delivery across India."}
                </p>
                <p className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[var(--theme-primary)]" />
                  By placing an order, you agree to our{" "}
                  <Link href="/terms-and-conditions" className="underline">
                    Terms
                  </Link>
                  ,{" "}
                  <Link href="/shipping-policy" className="underline">
                    Shipping
                  </Link>
                  ,{" "}
                  <Link href="/return-policy" className="underline">
                    Return
                  </Link>{" "}
                  &amp;{" "}
                  <Link href="/privacy-policy" className="underline">
                    Privacy
                  </Link>{" "}
                  policies.
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
