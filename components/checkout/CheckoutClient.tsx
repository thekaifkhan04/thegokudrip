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
  const [redirectingOrder, setRedirectingOrder] = useState<string | null>(null);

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
    let active = true;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (!active || !me?.user) return null;
        return fetch("/api/account/profile").then((r) => (r.ok ? r.json() : null));
      })
      .then((data) => {
        if (!active || !data) return;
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

    return () => {
      active = false;
    };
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
    if (redirectingOrder) {
    return (
      <div className="bg-[#F5F8FC] min-h-[70vh] flex items-center justify-center px-4 py-20">
        <div className="max-w-lg w-full bg-white border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-10 sm:p-14 text-center space-y-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            Order Confirmed
          </p>
          <h1 className="tgd-display-page">Preparing Confirmation</h1>
          <p className="text-sm text-[#7D8795]">
            Order <strong className="text-[#07111F]">{redirectingOrder}</strong> has been placed. Redirecting you now...
          </p>
          <Link
            href={`/checkout/success?orderNumber=${encodeURIComponent(redirectingOrder)}`}
            className="inline-block tgd-btn-primary px-8 py-3.5 text-xs uppercase tracking-[0.16em]"
          >
            View Confirmation
          </Link>
        </div>
      </div>
    );
  }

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
          couponCode: couponCode || undefined,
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
        setRedirectingOrder(data.order.orderNumber);
        clearCart();
        router.replace(`/checkout/success?orderNumber=${encodeURIComponent(data.order.orderNumber)}`);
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
            try {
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
              setRedirectingOrder(data.order.orderNumber);
              clearCart();
              router.replace(
                `/checkout/success?orderNumber=${encodeURIComponent(data.order.orderNumber)}`,
              );
            } catch {
              notify("Could not verify payment with the server. Please check Track Order.", "error");
              setSubmitting(false);
            }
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

  if (redirectingOrder) {
    return (
      <div className="bg-[#F5F8FC] min-h-[70vh] flex items-center justify-center px-4 py-20">
        <div className="max-w-lg w-full bg-white border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-10 sm:p-14 text-center space-y-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            Order Confirmed
          </p>
          <h1 className="tgd-display-page">Preparing Confirmation</h1>
          <p className="text-sm text-[#7D8795]">
            Order <strong className="text-[#07111F]">{redirectingOrder}</strong> has been placed. Redirecting you now...
          </p>
          <Link
            href={`/checkout/success?orderNumber=${encodeURIComponent(redirectingOrder)}`}
            className="inline-block tgd-btn-primary px-8 py-3.5 text-xs uppercase tracking-[0.16em]"
          >
            View Confirmation
          </Link>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="bg-[#F5F8FC] min-h-[70vh] flex items-center justify-center px-4 py-20">
        <div className="max-w-lg w-full bg-white border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-10 sm:p-14 text-center space-y-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            Checkout
          </p>
          <h1 className="tgd-display-page">Your Checkout Bag Is Empty</h1>
          <p className="text-sm text-[#7D8795]">
            Add items from the store before proceeding to checkout.
          </p>
          <Link href="/shop" className="inline-block tgd-btn-primary px-8 py-3.5 text-xs uppercase tracking-[0.16em]">
            Shop Streetwear
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F5F8FC] min-h-screen py-10 sm:py-14 px-4 sm:px-6 lg:px-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E4EAF2] pb-6">
          <div>
            <Link
              href="/cart"
              className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#7D8795] hover:text-[#07111F] transition-colors mb-3"
            >
              ← Back to Bag
            </Link>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
              Secure Checkout
            </p>
            <h1 className="tgd-display-page mt-1.5">
              Complete Your Order
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795]">
            <span className="rounded-none bg-white border border-[#07111F] px-3 py-1.5 text-[#07111F]">
              01 Details
            </span>
            <span>→</span>
            <span className="rounded-none bg-white border border-[#E4EAF2] px-3 py-1.5 text-[#07111F]">
              02 Shipping
            </span>
            <span>→</span>
            <span className="rounded-none bg-white border border-[#E4EAF2] px-3 py-1.5 text-[#07111F]">
              03 Payment
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* LEFT */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-none bg-white border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  01 / Customer Details
                </h2>
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#7D8795]">
                  Required *
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Full Name *</label>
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
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Email Address *</label>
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
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Mobile Number (India) *</label>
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

            <div className="rounded-none bg-white border border-[#E4EAF2] p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  02 / Shipping Address
                </h2>
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#7D8795]">
                  Domestic Delivery
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">House / Flat No. *</label>
                  <input {...register("houseNumber")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.houseNumber && (
                    <p className="text-xs text-red-600 mt-1">{errors.houseNumber.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">PIN Code *</label>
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
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Street / Locality *</label>
                  <input {...register("street")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.street && (
                    <p className="text-xs text-red-600 mt-1">{errors.street.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Landmark (Optional)</label>
                  <input {...register("landmark")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">City *</label>
                  <input {...register("city")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.city && (
                    <p className="text-xs text-red-600 mt-1">{errors.city.message}</p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">State *</label>
                  <input {...register("state")} className="tgd-input w-full px-3.5 py-2.5 text-sm" />
                  {errors.state && (
                    <p className="text-xs text-red-600 mt-1">{errors.state.message}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-[0.12em] text-[#07111F] mb-2">Delivery Note (Optional)</label>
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

            <div className="rounded-none bg-white border border-[#E4EAF2] p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  03 / Payment Method
                </h2>
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#7D8795]">
                  256-Bit Encrypted
                </span>
              </div>

              <div className="space-y-3">
                <label
                  className={`flex items-start gap-3.5 p-4 rounded-none border cursor-pointer transition-colors ${
                    paymentMethod === "RAZORPAY"
                      ? "border-[#07111F] bg-[#F5F8FC]"
                      : "border-[#E4EAF2] bg-white hover:border-[#07111F]/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "RAZORPAY"}
                    onChange={() => setPaymentMethod("RAZORPAY")}
                    className="mt-1 accent-[#07111F]"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[#07111F]">
                        Online Payment (Razorpay — UPI, Cards, NetBanking)
                      </span>
                      <span
                        className={`rounded-none text-[10px] font-bold uppercase tracking-[0.12em] px-2.5 py-0.5 ${
                          settings.razorpayEnabled
                            ? "bg-[#07111F] text-white"
                            : "bg-[#F4F4F5] text-[#7D8795] border border-[#E4EAF2]"
                        }`}
                      >
                        {settings.razorpayEnabled
                          ? `Active (${settings.razorpayMode})`
                          : "Pending Activation"}
                      </span>
                    </div>
                    <p className="text-xs text-[#7D8795] mt-1">
                      {settings.razorpayEnabled
                        ? "Pay securely via Razorpay Checkout with server-side HMAC verification."
                        : "Razorpay gateway credentials have not been activated on the server yet."}
                    </p>
                  </div>
                </label>

                {settings.codEnabled && (
                  <label
                    className={`flex items-start gap-3.5 p-4 rounded-none border cursor-pointer transition-colors ${
                      paymentMethod === "COD"
                        ? "border-[#07111F] bg-[#F5F8FC]"
                        : "border-[#E4EAF2] bg-white hover:border-[#07111F]/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === "COD"}
                      onChange={() => setPaymentMethod("COD")}
                      className="mt-1 accent-[#07111F]"
                    />
                    <div>
                      <span className="font-semibold text-sm text-[#07111F]">Cash on Delivery (COD)</span>
                      <p className="text-xs text-[#7D8795] mt-1">
                        Pay in cash or UPI upon delivery at your doorstep.
                      </p>
                    </div>
                  </label>
                )}
              </div>

              {!settings.razorpayEnabled && !settings.codEnabled && (
                <div className="rounded-none bg-[#F5F8FC] border border-[#E4EAF2] p-4 text-xs text-[#07111F]">
                  Checkout is currently in pre-launch mode: neither Razorpay API keys nor Cash on Delivery are enabled yet.
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Sticky Order Summary */}
          <div className="lg:col-span-5">
            <div className="rounded-none bg-white border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-6 sm:p-8 space-y-5 sticky top-24">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3.5">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#07111F]">
                  Order Summary ({cart.reduce((a, b) => a + b.quantity, 0)})
                </h2>
                <Lock className="w-4 h-4 text-[#07111F]" />
              </div>

              <div className="divide-y divide-[#E4EAF2]">
                {cart.map((item) => (
                  <div key={item.variantId} className="py-4 first:pt-1 last:pb-1 flex items-start gap-3.5">
                    <div className="relative w-14 h-[72px] rounded-none bg-[#F4F4F5] border border-[#E4EAF2] overflow-hidden flex-shrink-0">
                      {item.image && (
                        <Image src={item.image} alt={item.name} fill sizes="56px" className="object-cover" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 pt-0.5">
                      <p className="text-xs font-semibold text-[#07111F] leading-snug line-clamp-2">
                        {item.name}
                      </p>
                      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#7D8795] mt-1">
                        Size {item.size} · {item.quantity} × {formatINR(item.price)}
                      </p>
                    </div>
                    <p className="text-xs font-bold text-[#07111F] tabular-nums pt-0.5">
                      {formatINR(item.price * item.quantity)}
                    </p>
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
                  className="tgd-btn-secondary px-5 text-[11px] font-bold uppercase tracking-[0.14em]"
                >
                  Apply
                </button>
              </div>
              {quote?.couponMessage && (
                <p className="text-xs text-[#07111F] font-semibold bg-[#F5F8FC] border border-[#E4EAF2] px-3 py-2">
                  {quote.couponMessage}
                </p>
              )}
              {quoteError && <p className="text-xs text-red-600">{quoteError}</p>}

              <div className="border-t border-[#E4EAF2] pt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#7D8795]">Subtotal</span>
                  <span className="font-medium text-[#07111F] tabular-nums">
                    {formatINR(
                      quote?.subtotal ?? cart.reduce((acc, i) => acc + i.price * i.quantity, 0),
                    )}
                  </span>
                </div>
                {quote && quote.discountAmount > 0 && (
                  <div className="flex justify-between text-[#07111F] font-medium">
                    <span>Discount</span>
                    <span className="tabular-nums">-{formatINR(quote.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#7D8795]">Shipping</span>
                  <span className="font-medium text-[#07111F]">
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
                    <span className="text-[#7D8795]">Taxes</span>
                    <span className="font-medium text-[#07111F] tabular-nums">{formatINR(quote.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E4EAF2] pt-3.5 font-bold text-lg text-[#07111F]">
                  <span className="font-display text-xs uppercase tracking-[0.14em] self-center">Final Total</span>
                  <span className="tabular-nums">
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
                className="w-full tgd-btn-primary py-4 text-xs font-bold uppercase tracking-[0.18em] disabled:opacity-50"
              >
                {submitting
                  ? "Processing..."
                  : paymentMethod === "COD"
                    ? "Place Order (Cash on Delivery)"
                    : "Pay & Place Order"}
              </button>

              <div className="space-y-2.5 text-[11px] text-[#7D8795] pt-2 border-t border-[#E4EAF2]">
                <p className="flex items-center gap-2">
                  <Truck className="w-3.5 h-3.5 text-[#07111F] flex-shrink-0" />
                  {settings.estimatedDeliveryDays
                    ? `Estimated delivery: ${settings.estimatedDeliveryDays}`
                    : "Standard domestic courier delivery across India."}
                </p>
                <p className="flex items-start gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#07111F] flex-shrink-0 mt-0.5" />
                  <span>
                    By placing an order, you agree to our{" "}
                    <Link href="/terms-and-conditions" className="underline hover:text-[#07111F]">
                      Terms
                    </Link>
                    ,{" "}
                    <Link href="/shipping-policy" className="underline hover:text-[#07111F]">
                      Shipping
                    </Link>
                    ,{" "}
                    <Link href="/return-policy" className="underline hover:text-[#07111F]">
                      Return
                    </Link>{" "}
                    &amp;{" "}
                    <Link href="/privacy-policy" className="underline hover:text-[#07111F]">
                      Privacy
                    </Link>{" "}
                    policies.
                  </span>
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
