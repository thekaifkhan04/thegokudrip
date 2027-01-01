"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  Headphones,
  Lock,
  Mail,
  Package,
  Phone,
  RefreshCw,
  ShoppingBag,
  Truck,
} from "lucide-react";
import { useStore } from "@/store/store-context";
import { formatDateIN, formatINR } from "@/lib/utils/format";
import type { VerifiedOrderReceipt } from "@/lib/services/orders";

type ResultMode = "success" | "pending" | "failed";

export interface ConfirmationSupportContext {
  email?: string | null;
  phone?: string | null;
  hours?: string | null;
  estimatedDeliveryDays?: string | null;
}

const POLL_DELAYS_MS = [1800, 2800, 4200, 6000, 8500];

const TRACKING_STAGES = [
  { key: "CONFIRMED", label: "Order Confirmed" },
  { key: "PROCESSING", label: "Processing" },
  { key: "PACKED", label: "Packed" },
  { key: "SHIPPED", label: "Shipped" },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { key: "DELIVERED", label: "Delivered" },
] as const;

function resolveCompletedStageIndex(order: VerifiedOrderReceipt): number {
  const status = order.fulfillmentStatus;
  if (status === "DELIVERED" || status === "RETURN_REQUESTED" || status === "RETURNED") return 5;
  if (status === "OUT_FOR_DELIVERY") return 4;
  if (status === "SHIPPED") return 3;
  const hasPackedEvent = Array.isArray(order.statusHistory)
    ? order.statusHistory.some((ev) => /PACKED/i.test(ev.status))
    : false;
  if (hasPackedEvent) return 2;
  if (status === "PROCESSING") return 1;
  if (status === "CONFIRMED") return 0;
  return -1;
}

function formatPaymentStatusLabel(order: VerifiedOrderReceipt): string {
  if (order.paymentMethod === "COD") return "Cash on Delivery";
  if (order.paymentStatus === "CAPTURED") return "Paid · Verified";
  if (order.paymentStatus === "AUTHORIZED") return "Authorized";
  if (order.paymentStatus === "FAILED") return "Failed";
  return order.paymentStatus;
}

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
  initialOrder = null,
  supportContact,
}: {
  mode: ResultMode;
  orderNumber?: string;
  initialToken?: string;
  initialReason?: string;
  initialOrder?: VerifiedOrderReceipt | null;
  supportContact?: ConfirmationSupportContext;
}) {
  const router = useRouter();
  const { removePurchasedItems } = useStore();
  const hasSsrVerifiedOrder = Boolean(mode === "success" && initialOrder);
  const [loading, setLoading] = useState(Boolean(orderNumber) && !hasSsrVerifiedOrder);
  const [order, setOrder] = useState<VerifiedOrderReceipt | null>(initialOrder);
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

  // Client fetch only when SSR did not already supply a verified paid order
  useEffect(() => {
    if (hasSsrVerifiedOrder) return;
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
  }, [hasSsrVerifiedOrder, orderNumber, mode, fetchOrderStatus, router]);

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
        <div className="max-w-lg w-full border border-[#E4EAF2] bg-white p-8 sm:p-12 text-center space-y-5 shadow-[0_14px_40px_-28px_rgba(7,17,31,0.16)]">
          <div className="w-12 h-12 mx-auto border border-[#E4EAF2] bg-[#F5F8FC] flex items-center justify-center">
            <RefreshCw className="w-5 h-5 text-[#1677FF] animate-spin" />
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
        <div className="max-w-lg w-full border border-[#E4EAF2] bg-white p-8 sm:p-12 text-center space-y-5 shadow-[0_14px_40px_-28px_rgba(7,17,31,0.16)]">
          <div className="w-12 h-12 mx-auto border border-[#E4EAF2] bg-[#F5F8FC] flex items-center justify-center">
            {exhaustedPolling ? (
              <Clock className="w-6 h-6 text-[#07111F]" />
            ) : (
              <RefreshCw className="w-5 h-5 text-[#1677FF] animate-spin" />
            )}
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            {exhaustedPolling ? "Awaiting Gateway Settlement" : "Payment Confirmation In Progress"}
          </p>
          <h1 className="tgd-display-page">
            {exhaustedPolling ? "Confirmation Pending" : "Verifying With Razorpay"}
          </h1>
          {orderNumber && (
            <p className="text-xs font-bold uppercase tracking-[0.14em] bg-[#F5F8FC] border border-[#E4EAF2] py-3.5 px-4 text-[#7D8795]">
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
        <div className="max-w-lg w-full border border-[#E4EAF2] bg-white p-8 sm:p-12 text-center space-y-5 shadow-[0_14px_40px_-28px_rgba(7,17,31,0.16)]">
          <div className="w-12 h-12 mx-auto border border-red-200 bg-red-50 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-red-600" />
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-red-600">
            Payment Unsuccessful
          </p>
          <h1 className="tgd-display-page">Payment Not Completed</h1>
          {orderNumber && (
            <p className="text-xs font-bold uppercase tracking-[0.14em] bg-[#F5F8FC] border border-[#E4EAF2] py-3 px-4 text-[#7D8795]">
              Order Reference: <span className="text-[#07111F] ml-1">{orderNumber}</span>
            </p>
          )}
          <p className="text-sm text-[#7D8795] leading-relaxed">{failureText}</p>
          <div className="bg-[#F5F8FC] border border-[#E4EAF2] px-4 py-3 text-xs text-[#07111F]">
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

  // SUCCESS VIEW: Unauthorized or Missing Order Reference
  if (!order || accessDenied) {
    return (
      <div className="bg-[#F5F8FC] min-h-[75vh] flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full border border-[#E4EAF2] bg-white p-8 sm:p-12 text-center space-y-5 shadow-[0_14px_40px_-28px_rgba(7,17,31,0.16)]">
          <div className="w-12 h-12 mx-auto border border-[#E4EAF2] bg-[#F5F8FC] flex items-center justify-center">
            <Lock className="w-5 h-5 text-[#07111F]" />
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
            Order Verification
          </p>
          <h1 className="tgd-display-page">Verify Your Order</h1>
          {orderNumber && (
            <p className="text-xs font-bold uppercase tracking-[0.14em] bg-[#F5F8FC] border border-[#E4EAF2] py-3.5 px-4 text-[#7D8795]">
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

  // SUCCESS VIEW: Premium Redesigned Editorial Confirmation Experience
  const totalItemCount = order.items.reduce((acc, it) => acc + it.quantity, 0);
  const completedStageIdx = resolveCompletedStageIndex(order);
  const formattedOrderDate = formatDateIN(order.createdAt);
  const deliveryWindow =
    supportContact?.estimatedDeliveryDays?.trim() || "4–7 business days";
  const supportEmail = supportContact?.email?.trim() || null;
  const supportPhone = supportContact?.phone?.trim() || null;
  const supportHours = supportContact?.hours?.trim() || null;

  return (
    <div className="bg-[#F5F8FC] min-h-[75vh] py-8 sm:py-14 px-4 sm:px-6 lg:px-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-4xl mx-auto space-y-6"
      >
        {/* A. PREMIUM SUCCESS HERO CARD (No harsh black top border) */}
        <section className="bg-white border border-[#E4EAF2] shadow-[0_18px_48px_-32px_rgba(7,17,31,0.14)] px-6 py-9 sm:px-10 sm:py-12 text-center">
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.35, delay: 0.05 }}
            className="w-14 h-14 mx-auto rounded-full bg-[#1677FF]/10 border border-[#1677FF]/25 flex items-center justify-center mb-5"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="w-7 h-7 text-[#1677FF]"
            >
              <motion.path
                d="M5 13l4 4L19 7"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.45, delay: 0.15, ease: "easeOut" }}
              />
            </svg>
          </motion.div>

          <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#F5F8FC] border border-[#E4EAF2] text-[10px] font-bold uppercase tracking-[0.2em] text-[#1677FF] mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1677FF]" />
            {order.paymentStatus === "CAPTURED"
              ? "Payment Verified & Confirmed"
              : "Order Confirmed · Cash on Delivery"}
          </div>

          <h1 className="tgd-display-page text-[#07111F]">Order Confirmed</h1>
          <p className="text-sm sm:text-base text-[#7D8795] mt-2 max-w-md mx-auto">
            Your next favourite fit is getting ready.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[#7D8795]">
            <span>
              Ordered <strong className="text-[#07111F] font-semibold">{formattedOrderDate}</strong>
            </span>
            <span className="hidden sm:inline text-[#E4EAF2]">|</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#07111F] text-white text-[10px] font-bold uppercase tracking-[0.14em]">
              {order.fulfillmentStatus}
            </span>
          </div>
        </section>

        {/* B. ORDER SUMMARY CARD */}
        <section className="bg-white border border-[#E4EAF2] p-5 sm:p-7">
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-3.5 sm:gap-4">
            <div className="col-span-2 sm:col-span-1 lg:col-span-3 border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4">
              <span className="block text-[10px] font-bold uppercase tracking-[0.15em] text-[#7D8795] mb-1.5">
                Order Number
              </span>
              <span className="font-display font-bold text-xs text-[#07111F] whitespace-nowrap">
                {order.orderNumber}
              </span>
            </div>

            <div className="col-span-2 sm:col-span-1 lg:col-span-3 border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4">
              <span className="block text-[10px] font-bold uppercase tracking-[0.15em] text-[#7D8795] mb-1.5">
                Payment Reference
              </span>
              <span className="font-semibold text-xs text-[#07111F] break-all">
                {order.paymentRef ||
                  (order.paymentMethod === "COD" ? "Pay on Delivery" : "Verified")}
              </span>
            </div>

            <div className="lg:col-span-2 border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4">
              <span className="block text-[10px] font-bold uppercase tracking-[0.15em] text-[#7D8795] mb-1.5">
                Payment Status
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                {formatPaymentStatusLabel(order)}
              </span>
            </div>

            <div className="lg:col-span-2 border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4">
              <span className="block text-[10px] font-bold uppercase tracking-[0.15em] text-[#7D8795] mb-1.5">
                Order Date
              </span>
              <span className="font-semibold text-xs text-[#07111F] whitespace-nowrap">
                {formattedOrderDate}
              </span>
            </div>

            <div className="col-span-2 lg:col-span-2 border border-[#1677FF]/25 bg-[#1677FF]/[0.04] p-4">
              <span className="block text-[10px] font-bold uppercase tracking-[0.15em] text-[#1677FF] mb-1.5">
                Total Amount Paid
              </span>
              <span className="font-bold text-base sm:text-lg text-[#07111F] tabular-nums whitespace-nowrap">
                {formatINR(order.totalAmount)}
              </span>
            </div>
          </div>
        </section>

        {/* F. ORDER TRACKING TIMELINE */}
        <section className="bg-white border border-[#E4EAF2] p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4EAF2] pb-3.5">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-[#1677FF]" />
              <h2 className="font-display text-xs font-bold uppercase tracking-[0.15em] text-[#07111F]">
                Order Progress
              </h2>
            </div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7D8795]">
              {completedStageIdx >= 0
                ? `${completedStageIdx + 1} of ${TRACKING_STAGES.length} Stages Complete`
                : "Pending Verification"}
            </span>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-6 gap-3.5 md:gap-2">
            {TRACKING_STAGES.map((stage, idx) => {
              const isCompleted = idx <= completedStageIdx;
              const isCurrent = idx === completedStageIdx;
              return (
                <li
                  key={stage.key}
                  className="flex md:flex-col items-center md:items-start gap-3 md:gap-2.5 relative"
                >
                  <div className="flex items-center w-auto md:w-full">
                    <span
                      className={`w-7 h-7 flex items-center justify-center border text-[11px] font-bold flex-shrink-0 transition-colors ${
                        isCompleted
                          ? isCurrent
                            ? "bg-[#1677FF] border-[#1677FF] text-white"
                            : "bg-[#07111F] border-[#07111F] text-white"
                          : "bg-white border-[#E4EAF2] text-[#7D8795]"
                      }`}
                    >
                      {isCompleted ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                    </span>
                    {idx < TRACKING_STAGES.length - 1 && (
                      <div
                        className={`hidden md:block h-[2px] flex-1 ml-2 ${
                          idx < completedStageIdx ? "bg-[#07111F]" : "bg-[#E4EAF2]"
                        }`}
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-semibold leading-snug ${
                        isCompleted ? "text-[#07111F]" : "text-[#7D8795]"
                      }`}
                    >
                      {stage.label}
                    </p>
                    <p className="text-[10px] uppercase tracking-[0.12em] text-[#7D8795] mt-0.5">
                      {isCurrent
                        ? "Completed"
                        : isCompleted
                          ? "Done"
                          : "Upcoming"}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* C & D & E. PRODUCT DETAILS + PAYMENT BREAKDOWN + DELIVERY INFO */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* C. PRODUCT DETAILS (7 cols on desktop) */}
          <section className="lg:col-span-7 bg-white border border-[#E4EAF2] p-5 sm:p-7 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3.5">
              <h2 className="font-display text-xs font-bold uppercase tracking-[0.15em] text-[#07111F]">
                Items Purchased ({totalItemCount})
              </h2>
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7D8795]">
                Verified Order Snapshot
              </span>
            </div>

            <div className="divide-y divide-[#E4EAF2]">
              {order.items.map((item) => {
                const listSubtotal = Math.round(item.unitPrice * item.quantity * 100) / 100;
                const lineDiscount = Math.max(0, listSubtotal - item.totalPrice);
                return (
                  <div key={item.id} className="py-4 first:pt-1 last:pb-1 flex items-start gap-4">
                    <div className="relative w-16 h-20 sm:w-20 sm:h-24 bg-[#F4F4F5] border border-[#E4EAF2] flex-shrink-0 overflow-hidden">
                      {item.productImage ? (
                        <Image
                          src={item.productImage}
                          alt={item.productName}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#7D8795]">
                          <ShoppingBag className="w-4 h-4" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <Link
                        href={`/product/${item.productSlug}`}
                        className="font-semibold text-sm text-[#07111F] hover:text-[#1677FF] transition-colors block leading-snug"
                      >
                        {item.productName}
                      </Link>
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#7D8795]">
                        <span className="px-2 py-0.5 bg-[#F5F8FC] border border-[#E4EAF2]">
                          Size {item.size}
                        </span>
                        <span className="px-2 py-0.5 bg-[#F5F8FC] border border-[#E4EAF2]">
                          {item.color}
                        </span>
                        <span className="px-2 py-0.5 bg-[#F5F8FC] border border-[#E4EAF2]">
                          Qty {item.quantity}
                        </span>
                      </div>
                      <p className="text-xs text-[#7D8795] tabular-nums">
                        Unit Price: {formatINR(item.unitPrice)}
                        {lineDiscount > 0 ? ` · Saved ${formatINR(lineDiscount)}` : ""}
                      </p>
                    </div>

                    <div className="text-right flex-shrink-0 space-y-0.5">
                      <p className="font-bold text-sm text-[#07111F] tabular-nums">
                        {formatINR(item.totalPrice)}
                      </p>
                      {lineDiscount > 0 && (
                        <p className="text-[11px] text-[#7D8795] line-through tabular-nums">
                          {formatINR(listSubtotal)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {order.discountAmount > 0 && (
              <div className="bg-[#F5F8FC] border border-[#E4EAF2] px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="text-[#7D8795]">
                  Coupon Savings{order.couponCode ? ` (${order.couponCode})` : ""}
                </span>
                <span className="font-bold text-emerald-700 tabular-nums">
                  -{formatINR(order.discountAmount)} · Final Paid {formatINR(order.totalAmount)}
                </span>
              </div>
            )}
          </section>

          {/* D & E. PAYMENT BREAKDOWN + DELIVERY INFO (5 cols on desktop) */}
          <div className="lg:col-span-5 space-y-6">
            {/* D. PAYMENT BREAKDOWN */}
            <section className="bg-white border border-[#E4EAF2] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3">
                <h2 className="font-display text-xs font-bold uppercase tracking-[0.15em] text-[#07111F]">
                  Payment Breakdown
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1677FF]">
                  INR
                </span>
              </div>
              <div className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex justify-between">
                  <span className="text-[#7D8795]">Subtotal</span>
                  <span className="font-semibold text-[#07111F] tabular-nums">
                    {formatINR(order.subtotal)}
                  </span>
                </div>
                {order.couponCode && (
                  <div className="flex justify-between items-center">
                    <span className="text-[#7D8795]">Coupon Applied</span>
                    <span className="px-2 py-0.5 bg-[#07111F] text-white text-[10px] font-bold uppercase tracking-[0.12em]">
                      {order.couponCode}
                    </span>
                  </div>
                )}
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-medium">
                    <span>Discount</span>
                    <span className="tabular-nums">-{formatINR(order.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#7D8795]">Shipping</span>
                  <span className="font-semibold text-[#07111F]">
                    {order.shippingCharge === 0 ? "FREE" : formatINR(order.shippingCharge)}
                  </span>
                </div>
                {order.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#7D8795]">Taxes</span>
                    <span className="font-semibold text-[#07111F] tabular-nums">
                      {formatINR(order.taxAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E4EAF2] pt-3 text-base font-bold text-[#07111F]">
                  <span>Final Amount Paid</span>
                  <span className="tabular-nums">{formatINR(order.totalAmount)}</span>
                </div>
              </div>
            </section>

            {/* E. DELIVERY INFORMATION */}
            <section className="bg-white border border-[#E4EAF2] p-5 sm:p-6 space-y-3.5 text-xs">
              <div className="flex items-center justify-between border-b border-[#E4EAF2] pb-3">
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#1677FF]" />
                  <h2 className="font-display text-xs font-bold uppercase tracking-[0.15em] text-[#07111F]">
                    Delivery Information
                  </h2>
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="font-bold text-sm text-[#07111F]">
                  {order.shippingAddress.fullName}
                </p>
                <p className="text-[#7D8795] leading-relaxed">
                  {order.shippingAddress.houseNumber}, {order.shippingAddress.street}
                  {order.shippingAddress.landmark ? `, ${order.shippingAddress.landmark}` : ""}
                  <br />
                  {order.shippingAddress.city}, {order.shippingAddress.state} —{" "}
                  <strong className="text-[#07111F]">{order.shippingAddress.pinCode}</strong>
                </p>
                <p className="text-[#07111F] font-medium pt-1 break-all">
                  {order.shippingAddress.phone} · {order.shippingAddress.email}
                </p>
              </div>
              <div className="bg-[#F5F8FC] border border-[#E4EAF2] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#7D8795] font-medium">Estimated Delivery</span>
                <span className="font-bold text-[#07111F]">{deliveryWindow}</span>
              </div>
            </section>
          </div>
        </div>

        {/* G. ACTION BUTTONS */}
        <section className="bg-white border border-[#E4EAF2] p-5 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="space-y-0.5 text-center sm:text-left">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#07111F]">
              Ready for Dispatch
            </p>
            <p className="text-xs text-[#7D8795]">
              Follow live shipment updates or continue exploring the latest drop.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href={`/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}`}
              className="tgd-btn-primary px-7 py-3.5 text-xs uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 min-h-[46px]"
            >
              View Order <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/shop"
              className="tgd-btn-secondary px-7 py-3.5 text-xs uppercase tracking-[0.16em] inline-flex items-center justify-center min-h-[46px]"
            >
              Continue Shopping
            </Link>
          </div>
        </section>

        {/* H. CUSTOMER SUPPORT */}
        <section className="bg-white border border-[#E4EAF2] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 bg-[#F5F8FC] border border-[#E4EAF2] flex items-center justify-center flex-shrink-0">
              <Headphones className="w-4 h-4 text-[#1677FF]" />
            </div>
            <div className="space-y-1">
              <p className="font-bold text-sm text-[#07111F]">Need help with your order?</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#7D8795]">
                {supportEmail && (
                  <a
                    href={`mailto:${supportEmail}`}
                    className="inline-flex items-center gap-1.5 hover:text-[#07111F] transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" /> {supportEmail}
                  </a>
                )}
                {supportPhone && (
                  <a
                    href={`tel:${supportPhone}`}
                    className="inline-flex items-center gap-1.5 hover:text-[#07111F] transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" /> {supportPhone}
                  </a>
                )}
                {supportHours && <span>Hours: {supportHours}</span>}
                {!supportEmail && !supportPhone && (
                  <span>Our support team is available via our contact desk.</span>
                )}
              </div>
            </div>
          </div>
          <Link
            href="/contact-us"
            className="text-[11px] font-bold uppercase tracking-[0.15em] text-[#1677FF] hover:text-[#07111F] transition-colors whitespace-nowrap"
          >
            Contact Support →
          </Link>
        </section>
      </motion.div>
    </div>
  );
}
