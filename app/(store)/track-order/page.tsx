"use client";

import React, { useEffect, useState } from "react";
import { PackageSearch } from "lucide-react";
import { formatDateIN, formatINR } from "@/lib/utils/format";

interface TrackedOrder {
  orderNumber: string;
  createdAt: string;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  trackingNumber: string | null;
  courierName: string | null;
  statusHistory: { status: string; note?: string; createdAt: string }[];
  items: { id: string; productName: string; size: string; quantity: number; totalPrice: number }[];
}

export default function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const paramOrder = params.get("orderNumber")?.trim().toUpperCase() || "";
    const paramEmail = params.get("email")?.trim() || "";
    if (!paramOrder) return () => { active = false; };

    Promise.resolve().then(async () => {
      if (!active) return;
      setOrderNumber(paramOrder);
      if (paramEmail) setEmail(paramEmail);
      setLoading(true);
      try {
        const qs = new URLSearchParams({
          orderNumber: paramOrder,
          ...(paramEmail ? { email: paramEmail } : {}),
        });
        const res = await fetch(`/api/orders/track?${qs.toString()}`);
        const data = await res.json();
        if (active && res.ok && data?.ok && data.order) {
          setOrder(data.order);
        }
      } catch {
        // Fallback silently to manual email lookup form
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const [returnReason, setReturnReason] = useState("");
  const [returnDetails, setReturnDetails] = useState("");
  const [returnMsg, setReturnMsg] = useState("");

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setOrder(null);
    setReturnMsg("");
    try {
      const res = await fetch(
        `/api/orders/track?orderNumber=${encodeURIComponent(orderNumber)}&email=${encodeURIComponent(email)}`,
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Order not found.");
      } else {
        setOrder(data.order);
      }
    } catch {
      setError("Network error looking up order.");
    } finally {
      setLoading(false);
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setReturnMsg("");
    const res = await fetch("/api/returns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderNumber: order.orderNumber,
        email,
        reason: returnReason,
        details: returnDetails,
      }),
    });
    const data = await res.json();
    if (!res.ok) setReturnMsg(data.error || "Could not submit return request.");
    else setReturnMsg("Return request submitted. Our support team will review and respond.");
  };

  return (
    <div className="bg-white text-[#07111F] min-h-[70vh] py-12 sm:py-16 px-5 sm:px-8 lg:px-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="pb-6 border-b border-[#E4EAF2]">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
            Shipment &amp; Order Status
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em]">
            Track My Order
          </h1>
          <p className="text-sm text-[#7D8795] mt-2">
            Enter your TGD order number and the email address used at checkout.
          </p>
        </div>

        <form
          onSubmit={handleLookup}
          className="rounded-none bg-[var(--theme-surface)] border border-[var(--theme-border)] p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-medium mb-1.5">Order Number</label>
            <input
              type="text"
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="e.g. TGD-261211-ABC12"
              className="tgd-input w-full px-3 py-2.5 text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Checkout Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="tgd-input w-full px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="tgd-btn-primary py-2.5 px-5 text-xs inline-flex items-center justify-center gap-2 h-[42px]"
          >
            <PackageSearch className="w-4 h-4" />
            {loading ? "Checking..." : "Track Order"}
          </button>
        </form>

        {error && <p className="text-sm text-red-600">{error}</p>}

        {order && (
          <div className="rounded-none border border-[var(--theme-border)] bg-[var(--theme-bg)] p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--theme-border)]">
              <div>
                <p className="font-bold text-xl">{order.orderNumber}</p>
                <p className="text-xs text-[var(--theme-muted)]">Placed on {formatDateIN(order.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-none bg-[var(--theme-primary)] text-white px-3 py-1 font-semibold">
                  {order.fulfillmentStatus}
                </span>
                <span className="rounded-none bg-[#07111F] text-white px-3 py-1 font-semibold">
                  {order.paymentStatus}
                </span>
              </div>
            </div>

            {order.trackingNumber && (
              <div className="rounded-none bg-[var(--theme-surface)] p-4 text-sm">
                <p className="font-semibold">Courier &amp; Tracking</p>
                <p className="text-xs text-[var(--theme-muted)] mt-1">
                  {order.courierName || "Courier Partner"} — Tracking ID:{" "}
                  <span className="font-semibold text-[var(--theme-primary)]">{order.trackingNumber}</span>
                </p>
              </div>
            )}

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--theme-muted)] mb-2">
                Items
              </h2>
              <div className="divide-y divide-[var(--theme-border)] text-sm">
                {order.items.map((i) => (
                  <div key={i.id} className="py-2 flex justify-between">
                    <span>
                      {i.productName} ({i.size}) × {i.quantity}
                    </span>
                    <span className="font-semibold">{formatINR(i.totalPrice)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between pt-3 border-t border-[var(--theme-border)] font-bold">
                <span>Order Total</span>
                <span>{formatINR(order.totalAmount)}</span>
              </div>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--theme-muted)] mb-3">
                Status Timeline
              </h2>
              <ul className="space-y-2 text-xs">
                {order.statusHistory.map((ev, idx) => (
                  <li
                    key={idx}
                    className="flex items-start justify-between gap-4 border-l-2 border-[var(--theme-primary)] pl-3 py-1"
                  >
                    <div>
                      <span className="font-semibold">{ev.status}</span>
                      {ev.note && <p className="text-[var(--theme-muted)]">{ev.note}</p>}
                    </div>
                    <span className="text-[var(--theme-muted)] whitespace-nowrap">
                      {formatDateIN(ev.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {order.fulfillmentStatus === "DELIVERED" && (
              <form
                onSubmit={handleReturnSubmit}
                className="border-t border-[var(--theme-border)] pt-5 space-y-3"
              >
                <h3 className="font-bold text-sm">Request Return / Exchange</h3>
                <input
                  type="text"
                  required
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder="Reason (e.g. Size exchange, Wrong item, Defect)"
                  className="tgd-input w-full px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  value={returnDetails}
                  onChange={(e) => setReturnDetails(e.target.value)}
                  placeholder="Additional details..."
                  className="tgd-input w-full px-3 py-2 text-sm"
                />
                <button type="submit" className="tgd-btn-primary px-5 py-2.5 text-xs">
                  Submit Return Request
                </button>
                {returnMsg && <p className="text-xs text-[var(--theme-primary)]">{returnMsg}</p>}
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
