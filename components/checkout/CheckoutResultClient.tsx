"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";
import { useStore } from "@/store/store-context";
import { formatDateIN, formatINR } from "@/lib/utils/format";

interface VerifiedOrderReceipt {
  id: string;
  orderNumber: string;
  createdAt: string;
  subtotal: number;
  shippingCharge: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode: string | null;
  paymentMethod: "RAZORPAY" | "COD";
  paymentStatus: string;
  fulfillmentStatus: string;
  paymentRef: string | null;
  providerOrderId: string | null;
  paymentMode: string | null;
  failureReason: string | null;
  canRetryPayment: boolean;
  shippingAddress: {
    fullName: string;
    email: string;
    phone: string;
    houseNumber: string;
    street: string;
    landmark?: string | null;
    city: string;
    state: string;
    pinCode: string;
  };
  items: {
    id: string;
    productId: string;
    variantId: string;
    productName: string;
    productSlug: string;
    productImage: string | null;
    size: string;
    color: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }[];
}

type ResultMode = "success" | "pending" | "failed";

const POLL_DELAYS_MS = [2000, 3000, 4500, 6500, 9000];

function readPendingToken(orderNumber: string): string | null {
  try {
    const raw = window.sessionStorage.getItem("tgd_pending_checkout");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { orderNumber?: string; token?: string };
    if (parsed.orderNumber === orderNumber && parsed.token) {
      return parsed.token;
    }
  } catch {
    // ignore invalid sessionStorage
  }
  return null;
}

function clearCheckoutSessionKeys() {
  try {
    window.sessionStorage.removeItem("tgd_pending_checkout");
    window.sessionStorage.removeItem("tgd_checkout_idempotency");
    window.sessionStorage.removeItem("tgd_checkout_draft");
  } catch {
    // ignore
  }
}

export function CheckoutResultClient({
  mode,
  orderNumber,
  initialToken,
  initialReason,
}: {
  mode: ResultMode;
  orderNumber?: string;
  initialToken?: string;
  initialReason?: string;
}) {
  const router = useRouter();
  const { removePurchasedItems } = useStore();
  const [loading, setLoading] = useState(Boolean(orderNumber));
  const [order, setOrder] = useState<VerifiedOrderReceipt | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [pollAttempt, setPollAttempt] = useState(0);
  const [exhaustedPolling, setExhaustedPolling] = useState(false);
  const clearedOrderRef = useRef<string>("");

  const fetchOrderStatus = useCallback(
    async (reconcile: boolean): Promise<VerifiedOrderReceipt | null> => {
      if (!orderNumber) return null;
      const storedToken = initialToken || readPendingToken(orderNumber);
      const qs = new URLSearchParams({
        orderNumber,
        reconcile: reconcile ? "1" : "0",
        ...(storedToken ? { token: storedToken } : {}),
      });
      const res = await fetch(`/api/checkout/orders/status?${qs.toString()}`);
      if (res.status === 401 || res.status === 403 || res.status === 404) {
        setAccessDenied(true);
        return null;
      }
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.ok && data.order) {
        setOrder(data.order as VerifiedOrderReceipt);
        return data.order as VerifiedOrderReceipt;
      }
      return null;
    },
    [orderNumber, initialToken],
  );

  // Sync cart removal ONLY once payment is confirmed CAPTURED (or COD CONFIRMED)
  useEffect(() => {
    if (!order) return;
    const isPaidOrCodConfirmed =
      order.paymentStatus === "CAPTURED" ||
      (order.paymentMethod === "COD" && order.fulfillmentStatus !== "CANCELLED");

    if (isPaidOrCodConfirmed && clearedOrderRef.current !== order.orderNumber) {
      clearedOrderRef.current = order.orderNumber;
      removePurchasedItems(order.items.map((it) => it.variantId));
      clearCheckoutSessionKeys();
    }
  }, [order, removePurchasedItems]);

  // Initial load + automatic transition between pending / success / failed
  useEffect(() => {
    if (!orderNumber) {
      Promise.resolve().then(() => setLoading(false));
      return;
    }

    let active = true;
    Promise.resolve()
      .then(() => fetchOrderStatus(true))
      .then((loaded) => {
        if (!active || !loaded) return;
        const isPaid =
          loaded.paymentStatus === "CAPTURED" ||
          (loaded.paymentMethod === "COD" && loaded.fulfillmentStatus !== "CANCELLED");
        const isFailed =
          loaded.paymentStatus === "FAILED" || loaded.fulfillmentStatus === "CANCELLED";

        if (mode === "success" && !isPaid) {
          if (isFailed) {
            const reason = loaded.failureReason || "Payment was not completed.";
            router.replace(
              `/checkout/failed?orderNumber=${encodeURIComponent(loaded.orderNumber)}&reason=${encodeURIComponent(reason)}`,
            );
          } else {
            router.replace(
              `/checkout/pending?orderNumber=${encodeURIComponent(loaded.orderNumber)}`,
            );
          }
        } else if (mode === "pending") {
          if (isPaid) {
            router.replace(
              `/checkout/success?orderNumber=${encodeURIComponent(loaded.orderNumber)}`,
            );
          } else if (isFailed) {
            const reason = loaded.failureReason || "Payment was declined or cancelled.";
            router.replace(
              `/checkout/failed?orderNumber=${encodeURIComponent(loaded.orderNumber)}&reason=${encodeURIComponent(reason)}`,
            );
          }
        } else if (mode === "failed" && isPaid) {
          router.replace(
            `/checkout/success?orderNumber=${encodeURIComponent(loaded.orderNumber)}`,
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [orderNumber, mode, fetchOrderStatus, router]);

  // Controlled polling with backoff ONLY on /checkout/pending while status is still open
  useEffect(() => {
    if (mode !== "pending" || !orderNumber || loading || accessDenied) return;
    if (
      order &&
      (order.paymentStatus === "CAPTURED" ||
        order.paymentStatus === "FAILED" ||
        order.fulfillmentStatus === "CANCELLED")
    ) {
      return;
    }
    if (pollAttempt >= POLL_DELAYS_MS.length) {
      Promise.resolve().then(() => setExhaustedPolling(true));
      return;
    }

    const delay = POLL_DELAYS_MS[pollAttempt];
    const timer = window.setTimeout(async () => {
      const updated = await fetchOrderStatus(true);
      if (updated) {
        const isPaid =
          updated.paymentStatus === "CAPTURED" ||
          (updated.paymentMethod === "COD" && updated.fulfillmentStatus !== "CANCELLED");
        const isFailed =
          updated.paymentStatus === "FAILED" || updated.fulfillmentStatus === "CANCELLED";

        if (isPaid) {
          router.replace(
            `/checkout/success?orderNumber=${encodeURIComponent(updated.orderNumber)}`,
          );
          return;
        }
        if (isFailed) {
          const reason = updated.failureReason || "Payment could not be completed.";
          router.replace(
            `/checkout/failed?orderNumber=${encodeURIComponent(updated.orderNumber)}&reason=${encodeURIComponent(reason)}`,
          );
          return;
        }
      }
      setPollAttempt((prev) => prev + 1);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [mode, orderNumber, loading, accessDenied, order, pollAttempt, fetchOrderStatus, router]);

  if (loading) {
    return (
      <div className="bg-[#F5F8FC] min-h-[75vh] flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-none border border-[#E4EAF2] border-t-2 border-t-[#07111F] bg-white p-8 sm:p-12 text-center space-y-5">
          <div className="w-12 h-12 mx-auto border border-[#E4EAF2] bg-[#F5F8FC] flex items-center justify-center">
            <RefreshCw className="w-5 h-5 text-[#07111F] animate-spin" />
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            Verifying Order
          </p>
          <h1 className="tgd-display-page">Confirming Payment Status</h1>
          <p className="text-sm text-[#7D8795]">
            Checking server verification and Razorpay confirmation for your order...
          </p>
        </div>
      </div>
    );
  }

  // PENDING VIEW
  if (mode === "pending") {
    return (
      <div className="bg-[#F5F8FC] min-h-[75vh] flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-none border border-[#E4EAF2] border-t-2 border-t-[#07111F] bg-white p-8 sm:p-12 text-center space-y-5">
          <div className="w-12 h-12 mx-auto border border-[#E4EAF2] bg-[#F5F8FC] flex items-center justify-center">
            {exhaustedPolling ? (
              <Clock className="w-6 h-6 text-[#07111F]" />
            ) : (
              <RefreshCw className="w-5 h-5 text-[#07111F] animate-spin" />
            )}
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            {exhaustedPolling ? "Awaiting Gateway Settlement" : "Payment Confirmation In Progress"}
          </p>
          <h1 className="tgd-display-page">
            {exhaustedPolling ? "Confirmation Pending" : "Verifying With Razorpay"}
          </h1>
          {orderNumber && (
            <p className="text-xs font-bold uppercase tracking-[0.14em] rounded-none bg-[#F5F8FC] border border-[#E4EAF2] py-3.5 px-4 text-[#7D8795]">
              Order Reference: <span className="text-[#07111F] ml-1">{orderNumber}</span>
            </p>
          )}
          <p className="text-sm text-[#7D8795] leading-relaxed">
            {exhaustedPolling
              ? "Your payment may still be settling with your bank or UPI provider. Do not place a duplicate payment if money was already debited—check status again or track your order."
              : "Do not close or refresh yet. We are checking your payment confirmation with Razorpay so you are never double-charged."}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
            <button
              type="button"
              onClick={async () => {
                setExhaustedPolling(false);
                setPollAttempt(0);
                const updated = await fetchOrderStatus(true);
                if (updated?.paymentStatus === "CAPTURED") {
                  router.replace(
                    `/checkout/success?orderNumber=${encodeURIComponent(updated.orderNumber)}`,
                  );
                } else if (
                  updated?.paymentStatus === "FAILED" ||
                  updated?.fulfillmentStatus === "CANCELLED"
                ) {
                  router.replace(
                    `/checkout/failed?orderNumber=${encodeURIComponent(updated.orderNumber)}&reason=${encodeURIComponent(updated.failureReason || "Payment failed.")}`,
                  );
                }
              }}
              className="tgd-btn-primary px-6 py-3.5 text-xs uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Check Status Again
            </button>
            <Link
              href={
                orderNumber
                  ? `/track-order?orderNumber=${encodeURIComponent(orderNumber)}`
                  : "/track-order"
              }
              className="tgd-btn-secondary px-6 py-3.5 text-xs uppercase tracking-[0.16em]"
            >
              Track Order
            </Link>
          </div>
          <p className="text-[11px] text-[#7D8795]">
            Need help?{" "}
            <Link href="/contact-us" className="underline text-[#07111F]">
              Contact Support
            </Link>
          </p>
        </div>
      </div>
    );
  }

  // FAILURE VIEW
  if (mode === "failed") {
    const failureText =
      initialReason ||
      order?.failureReason ||
      "Your payment was cancelled, declined, or could not be verified.";

    return (
      <div className="bg-[#F5F8FC] min-h-[75vh] flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-none border border-[#E4EAF2] border-t-2 border-t-red-600 bg-white p-8 sm:p-12 text-center space-y-5">
          <div className="w-12 h-12 mx-auto border border-red-200 bg-red-50 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-red-600" />
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-red-600">
            Payment Unsuccessful
          </p>
          <h1 className="tgd-display-page">Payment Not Completed</h1>
          {orderNumber && (
            <p className="text-xs font-bold uppercase tracking-[0.14em] rounded-none bg-[#F5F8FC] border border-[#E4EAF2] py-3 px-4 text-[#7D8795]">
              Order Reference: <span className="text-[#07111F] ml-1">{orderNumber}</span>
            </p>
          )}
          <p className="text-sm text-[#7D8795] leading-relaxed">{failureText}</p>
          <div className="rounded-none bg-[#F5F8FC] border border-[#E4EAF2] px-4 py-3 text-xs text-[#07111F]">
            Your bag items and entered delivery details have been preserved—no confirmed order or charge was finalized.
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
            <Link
              href="/checkout"
              className="tgd-btn-primary px-6 py-3.5 text-xs uppercase tracking-[0.16em]"
            >
              Retry Payment
            </Link>
            <Link
              href="/cart"
              className="tgd-btn-secondary px-6 py-3.5 text-xs uppercase tracking-[0.16em]"
            >
              Return to Bag
            </Link>
          </div>
          <div className="pt-2 flex items-center justify-center gap-5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7D8795]">
            <Link href="/contact-us" className="hover:text-[#07111F] transition-colors">
              Contact Support
            </Link>
            {orderNumber && (
              <Link
                href={`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`}
                className="hover:text-[#07111F] transition-colors"
              >
                Check Order Status
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  // SUCCESS VIEW: Unauthorized or Missing Order Reference (safe email lookup gate)
  if (!order || accessDenied) {
    return (
      <div className="bg-[#F5F8FC] min-h-[75vh] flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-none border border-[#E4EAF2] border-t-2 border-t-[#07111F] bg-white p-8 sm:p-12 text-center space-y-5">
          <div className="w-12 h-12 mx-auto border border-[#E4EAF2] bg-[#F5F8FC] flex items-center justify-center">
            <Lock className="w-5 h-5 text-[#07111F]" />
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            Order Verification
          </p>
          <h1 className="tgd-display-page">Verify Your Order</h1>
          {orderNumber && (
            <p className="text-xs font-bold uppercase tracking-[0.14em] rounded-none bg-[#F5F8FC] border border-[#E4EAF2] py-3.5 px-4 text-[#7D8795]">
              Order Reference: <span className="text-[#07111F] ml-1">{orderNumber}</span>
            </p>
          )}
          <p className="text-sm text-[#7D8795] leading-relaxed">
            For customer privacy, enter your order number and checkout email on Track Order to view full payment and delivery details.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
            <Link
              href={
                orderNumber
                  ? `/track-order?orderNumber=${encodeURIComponent(orderNumber)}`
                  : "/track-order"
              }
              className="tgd-btn-primary px-6 py-3.5 text-xs uppercase tracking-[0.16em]"
            >
              Track &amp; Verify Order
            </Link>
            <Link
              href="/shop"
              className="tgd-btn-secondary px-6 py-3.5 text-xs uppercase tracking-[0.16em]"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // SUCCESS VIEW: Verified Receipt
  return (
    <div className="bg-[#F5F8FC] min-h-[75vh] py-12 sm:py-16 px-4 sm:px-6 lg:px-10">
      <div className="max-w-3xl mx-auto rounded-none border border-[#E4EAF2] border-t-2 border-t-[#07111F] bg-white p-6 sm:p-10 space-y-8">
        <div className="text-center space-y-3 pb-6 border-b border-[#E4EAF2]">
          <div className="w-12 h-12 mx-auto border border-[#E4EAF2] bg-[#F5F8FC] flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6 text-[#07111F]" />
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            {order.paymentStatus === "CAPTURED"
              ? "Payment Verified & Confirmed"
              : "Order Confirmed (Cash on Delivery)"}
          </p>
          <h1 className="tgd-display-page">Thank You For Your Order</h1>
          <p className="text-xs text-[#7D8795]">
            Placed on {formatDateIN(order.createdAt)} · Status:{" "}
            <strong className="text-[#07111F]">{order.fulfillmentStatus}</strong>
          </p>
        </div>

        {/* Order & Payment Metadata Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4">
            <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
              Order Number
            </span>
            <span className="font-display font-bold text-sm text-[#07111F]">
              {order.orderNumber}
            </span>
          </div>
          <div className="border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4">
            <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
              Payment Reference
            </span>
            <span className="font-semibold text-[#07111F] break-all">
              {order.paymentRef ||
                (order.paymentMethod === "COD" ? "Cash on Delivery" : "Verified")}
            </span>
          </div>
          <div className="border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4">
            <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
              Total Paid
            </span>
            <span className="font-bold text-base text-[#07111F] tabular-nums">
              {formatINR(order.totalAmount)}
            </span>
          </div>
        </div>

        {/* Purchased Products */}
        <div className="space-y-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7D8795]">
            Items Ordered ({order.items.reduce((acc, it) => acc + it.quantity, 0)})
          </h2>
          <div className="border-y border-[#E4EAF2] divide-y divide-[#E4EAF2]">
            {order.items.map((item) => (
              <div key={item.id} className="py-4 flex items-center gap-4">
                <div className="relative w-14 h-[72px] bg-[#F4F4F5] border border-[#E4EAF2] flex-shrink-0 overflow-hidden">
                  {item.productImage ? (
                    <Image
                      src={item.productImage}
                      alt={item.productName}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#7D8795]">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <Link
                    href={`/product/${item.productSlug}`}
                    className="font-semibold text-sm text-[#07111F] hover:opacity-70 transition-opacity"
                  >
                    {item.productName}
                  </Link>
                  <p className="text-[11px] uppercase tracking-[0.1em] text-[#7D8795] mt-1">
                    Size {item.size} · {item.color} · Qty {item.quantity}
                  </p>
                </div>
                <p className="font-bold text-sm text-[#07111F] tabular-nums">
                  {formatINR(item.totalPrice)}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Totals + Shipping Snapshot */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
          <div className="border border-[#E4EAF2] p-5 space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D8795] mb-2">
              Delivery Information
            </p>
            <p className="font-bold text-sm text-[#07111F]">
              {order.shippingAddress.fullName}
            </p>
            <p className="text-[#7D8795] leading-relaxed">
              {order.shippingAddress.houseNumber}, {order.shippingAddress.street}
              {order.shippingAddress.landmark ? `, ${order.shippingAddress.landmark}` : ""}
              <br />
              {order.shippingAddress.city}, {order.shippingAddress.state} —{" "}
              {order.shippingAddress.pinCode}
            </p>
            <p className="text-[#07111F] font-medium pt-1">
              {order.shippingAddress.email} · {order.shippingAddress.phone}
            </p>
          </div>

          <div className="border border-[#E4EAF2] bg-[#F5F8FC]/60 p-5 space-y-2.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#7D8795] mb-2">
              Payment Breakdown
            </p>
            <div className="flex justify-between">
              <span className="text-[#7D8795]">Subtotal</span>
              <span className="font-semibold tabular-nums">{formatINR(order.subtotal)}</span>
            </div>
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount {order.couponCode ? `(${order.couponCode})` : ""}</span>
                <span className="tabular-nums">-{formatINR(order.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#7D8795]">Shipping</span>
              <span className="font-semibold">
                {order.shippingCharge === 0 ? "FREE" : formatINR(order.shippingCharge)}
              </span>
            </div>
            {order.taxAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-[#7D8795]">Tax</span>
                <span className="font-semibold tabular-nums">{formatINR(order.taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#E4EAF2] pt-2.5 text-sm font-bold text-[#07111F]">
              <span>Final Total</span>
              <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
          <Link
            href={`/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}`}
            className="tgd-btn-primary px-7 py-3.5 text-xs uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2"
          >
            View Order <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <Link
            href="/shop"
            className="tgd-btn-secondary px-7 py-3.5 text-xs uppercase tracking-[0.16em] inline-flex items-center justify-center"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
