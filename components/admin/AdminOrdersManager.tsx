"use client";

import React, { useMemo, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { formatDateIN, formatINR } from "@/lib/utils/format";

export interface AdminOrder {
  id: string;
  orderNumber: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  trackingNumber: string | null;
  courierName: string | null;
  awbCode?: string | null;
  labelUrl?: string | null;
  shippingProvider?: string | null;
  shippingAddress: {
    houseNumber: string;
    street: string;
    city: string;
    state: string;
    pinCode: string;
  };
  items: { id: string; productName: string; size: string; quantity: number; totalPrice: number }[];
  returnRequests: { id: string; reason: string; status: string }[];
  createdAt: string;
}

export function AdminOrdersManager({
  orders,
  initialSelectedOrderId,
  onReload,
  onOrderUpdated,
}: {
  orders: AdminOrder[];
  initialSelectedOrderId?: string | null;
  onReload: () => Promise<void>;
  onOrderUpdated?: (order: AdminOrder) => void;
}) {
  const initialOrder =
    (initialSelectedOrderId ? orders.find((o) => o.id === initialSelectedOrderId) : null) ??
    orders[0] ??
    null;

  const [selectedId, setSelectedId] = useState<string>(initialOrder?.id ?? "");
  const [status, setStatus] = useState(initialOrder?.fulfillmentStatus || "PROCESSING");
  const [courierName, setCourierName] = useState(initialOrder?.courierName || "");
  const [trackingNumber, setTrackingNumber] = useState(initialOrder?.trackingNumber || "");
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "ALL" && o.fulfillmentStatus !== statusFilter) return false;
      if (
        q &&
        !o.orderNumber.toLowerCase().includes(q) &&
        !o.guestName.toLowerCase().includes(q) &&
        !o.guestEmail.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  const activeOrder =
    filteredOrders.find((o) => o.id === selectedId) ??
    orders.find((o) => o.id === selectedId) ??
    filteredOrders[0] ??
    null;

  const selectOrder = (o: AdminOrder) => {
    setSelectedId(o.id);
    setStatus(o.fulfillmentStatus);
    setCourierName(o.courierName || "");
    setTrackingNumber(o.trackingNumber || "");
    setNote("");
    setFeedback("");
  };

  const runOrderAction = async (payload: Record<string, unknown>) => {
    if (!activeOrder || actionBusy) return;
    setActionBusy(true);
    setFeedback("");
    try {
      const res = await fetch(`/api/admin/orders/${activeOrder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Order update failed.");
        return;
      }
      setFeedback("Order updated & synced.");
      if (onOrderUpdated && data.order) {
        onOrderUpdated(data.order);
      } else {
        await onReload();
      }
    } catch {
      setFeedback("Network error while updating order.");
    } finally {
      setActionBusy(false);
    }
  };

  const runShipment = async () => {
    if (!activeOrder || actionBusy) return;
    setActionBusy(true);
    setFeedback("");
    try {
      const res = await fetch(`/api/admin/orders/${activeOrder.id}/ship`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courierName: courierName || undefined,
          trackingNumber: trackingNumber || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Shipment creation failed.");
        return;
      }
      setFeedback("Shipment created and tracking saved.");
      if (onOrderUpdated && data.order) {
        onOrderUpdated(data.order);
      } else {
        await onReload();
      }
    } catch {
      setFeedback("Network error creating shipment.");
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Search & Status Filter */}
      <div className="rounded-xl bg-white border border-[#E4EAF2] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#7D8795] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order number, customer name, or email..."
            className="tgd-input w-full pl-9 pr-3 py-2"
          />
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
          {["ALL", "PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                statusFilter === st
                  ? "bg-[#07111F] text-white border-[#07111F]"
                  : "bg-[#F5F8FC] text-[#7D8795] border-[#E4EAF2] hover:text-[#07111F]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-white border border-[#E4EAF2] overflow-x-auto shadow-[0_1px_2px_rgba(7,17,31,0.03)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F8FC] uppercase font-semibold border-b border-[#E4EAF2] text-[#7D8795]">
              <tr>
                <th className="p-3.5">Order</th>
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Total</th>
                <th className="p-3.5">Payment</th>
                <th className="p-3.5">Fulfilment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4EAF2]">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[#7D8795]">
                    {orders.length === 0
                      ? "No orders have been placed yet."
                      : "No orders match the current filter."}
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => selectOrder(o)}
                    className={`cursor-pointer transition-colors ${
                      activeOrder?.id === o.id ? "bg-[#1677FF]/8" : "hover:bg-[#F5F8FC]"
                    }`}
                  >
                    <td className="p-3.5">
                      <p className="font-bold text-[#07111F]">{o.orderNumber}</p>
                      <p className="text-[10px] text-[#7D8795]">{formatDateIN(o.createdAt)}</p>
                    </td>
                    <td className="p-3.5">
                      <p className="font-medium text-[#171B23]">{o.guestName}</p>
                      <p className="text-[10px] text-[#7D8795]">{o.guestEmail}</p>
                    </td>
                    <td className="p-3.5 font-bold tabular-nums">{formatINR(o.totalAmount)}</td>
                    <td className="p-3.5">
                      <span className="rounded-full px-2.5 py-0.5 bg-[#F5F8FC] border border-[#E4EAF2] font-semibold uppercase text-[10px]">
                        {o.paymentMethod} · {o.paymentStatus}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="rounded-full px-2.5 py-0.5 bg-[#07111F] text-white font-semibold uppercase text-[10px]">
                        {o.fulfillmentStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5">
          {activeOrder ? (
            <div className="rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-5 shadow-[0_1px_2px_rgba(7,17,31,0.03)]">
            <div className="border-b border-[#E4EAF2] pb-3.5">
              <h3 className="font-bold text-lg">{activeOrder.orderNumber}</h3>
              <p className="text-xs text-[#7D8795]">
                {activeOrder.guestName} · {activeOrder.guestPhone} · {activeOrder.guestEmail}
              </p>
              <p className="text-xs mt-1.5 text-[#171B23]">
                {activeOrder.shippingAddress.houseNumber}, {activeOrder.shippingAddress.street},{" "}
                {activeOrder.shippingAddress.city}, {activeOrder.shippingAddress.state} -{" "}
                {activeOrder.shippingAddress.pinCode}
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <p className="font-semibold uppercase text-[#7D8795]">Items</p>
              {activeOrder.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <span>
                    {it.productName} ({it.size}) × {it.quantity}
                  </span>
                  <span className="font-bold">{formatINR(it.totalPrice)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-3 border-t border-[#E4EAF2] pt-4 text-xs">
              <label className="block font-semibold">Fulfilment Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="tgd-input w-full px-3 py-2"
              >
                {[
                  "PENDING",
                  "CONFIRMED",
                  "PROCESSING",
                  "SHIPPED",
                  "OUT_FOR_DELIVERY",
                  "DELIVERED",
                ].map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  placeholder="Courier (e.g. Delhivery)"
                  className="tgd-input px-3 py-2"
                />
                <input
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="Tracking / AWB #"
                  className="tgd-input px-3 py-2"
                />
              </div>

              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Status note (optional)"
                className="tgd-input w-full px-3 py-2"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    runOrderAction({
                      action: "UPDATE_FULFILLMENT",
                      fulfillmentStatus: status,
                      courierName: courierName || null,
                      trackingNumber: trackingNumber || null,
                      note,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-4 py-2 font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {actionBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Fulfilment
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={runShipment}
                  className="rounded-lg bg-[#07111F] hover:bg-[#0B1F3A] text-white px-3.5 py-2 font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  Dispatch Shipment
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    runOrderAction({
                      action: "CANCEL_ORDER",
                      note: note || "Cancelled by admin",
                    })
                  }
                  className="rounded-lg border border-red-300 text-red-600 px-3 py-2 font-semibold hover:bg-red-50 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  Cancel &amp; Restock
                </button>
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    runOrderAction({
                      action: "RECORD_REFUND",
                      refundAmount: activeOrder.totalAmount,
                      refundReason: note || "Customer refund",
                    })
                  }
                  className="rounded-lg border border-[#E4EAF2] px-3 py-2 font-semibold hover:border-[#1677FF] hover:bg-[#F5F8FC] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  Record Refund
                </button>
              </div>
            </div>

            {activeOrder.returnRequests.length > 0 && (
              <div className="border-t border-[#E4EAF2] pt-4 space-y-2 text-xs">
                <p className="font-semibold uppercase text-[#1677FF]">Return Requests</p>
                {activeOrder.returnRequests.map((rr) => (
                  <div key={rr.id} className="rounded-none bg-[#F5F8FC] border border-[#E4EAF2] p-3 space-y-2">
                    <p>
                      <strong>{rr.status}</strong> — {rr.reason}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runOrderAction({
                            action: "HANDLE_RETURN",
                            returnRequestId: rr.id,
                            returnDecision: "APPROVED",
                          })
                        }
                        className="rounded-none bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runOrderAction({
                            action: "HANDLE_RETURN",
                            returnRequestId: rr.id,
                            returnDecision: "REJECTED",
                          })
                        }
                        className="rounded-none bg-red-600 text-white px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeOrder.labelUrl && (
              <p className="text-xs">
                <a
                  href={activeOrder.labelUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#1677FF] font-semibold underline"
                >
                  Download Shipping Label ({activeOrder.awbCode || activeOrder.trackingNumber})
                </a>
              </p>
            )}

            {feedback && (
              <div
                className={`rounded-lg border px-3.5 py-2.5 text-xs font-semibold ${
                  /fail|error/i.test(feedback)
                    ? "bg-red-50 border-red-200 text-red-700"
                    : "bg-emerald-50/70 border-emerald-200 text-emerald-800"
                }`}
              >
                {feedback}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-white border border-[#E4EAF2] p-6 text-xs text-[#7D8795]">
            Select an order to manage fulfilment, tracking, cancellations, or refunds.
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
