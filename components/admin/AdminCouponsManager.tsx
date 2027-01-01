"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Search,
  TicketPercent,
  Trash2,
  X,
} from "lucide-react";
import { formatDateIN, formatINR } from "@/lib/utils/format";

export interface AdminCouponItem {
  id: string;
  code: string;
  description?: string | null;
  discountType: "PERCENTAGE" | "FIXED" | string;
  discountValue: number;
  minCartValue: number;
  maxDiscountAmount?: number | null;
  usedCount: number;
  usageLimit: number | null;
  expiresAt?: string | null;
  isActive: boolean;
}

interface AdminCouponsManagerProps {
  coupons: AdminCouponItem[];
  onCouponsChange: React.Dispatch<React.SetStateAction<AdminCouponItem[]>>;
  onNotify: (type: "success" | "error", message: string) => void;
}

type CouponFilter = "all" | "active" | "paused" | "expired";

function isCouponExpired(cp: AdminCouponItem): boolean {
  return Boolean(cp.expiresAt && new Date(cp.expiresAt).getTime() < Date.now());
}

export function AdminCouponsManager({
  coupons,
  onCouponsChange,
  onNotify,
}: AdminCouponsManagerProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CouponFilter>("all");
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<AdminCouponItem | null>(null);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState("10");
  const [minCartValue, setMinCartValue] = useState("499");
  const [maxDiscountAmount, setMaxDiscountAmount] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<AdminCouponItem | null>(null);

  const stats = useMemo(() => {
    const active = coupons.filter((c) => c.isActive && !isCouponExpired(c)).length;
    const paused = coupons.filter((c) => !c.isActive).length;
    const totalRedemptions = coupons.reduce((sum, c) => sum + c.usedCount, 0);
    return { total: coupons.length, active, paused, totalRedemptions };
  }, [coupons]);

  const filteredCoupons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return coupons.filter((cp) => {
      const expired = isCouponExpired(cp);
      if (filter === "active" && (!cp.isActive || expired)) return false;
      if (filter === "paused" && cp.isActive) return false;
      if (filter === "expired" && !expired) return false;
      if (
        q &&
        !cp.code.toLowerCase().includes(q) &&
        !(cp.description || "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [coupons, filter, search]);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setCode("");
    setDescription("");
    setDiscountType("PERCENTAGE");
    setDiscountValue("10");
    setMinCartValue("499");
    setMaxDiscountAmount("");
    setUsageLimit("");
    setExpiresAt("");
    setIsActive(true);
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (cp: AdminCouponItem) => {
    setEditingCoupon(cp);
    setCode(cp.code);
    setDescription(cp.description || "");
    setDiscountType(cp.discountType === "FIXED" ? "FIXED" : "PERCENTAGE");
    setDiscountValue(String(cp.discountValue));
    setMinCartValue(String(cp.minCartValue));
    setMaxDiscountAmount(cp.maxDiscountAmount ? String(cp.maxDiscountAmount) : "");
    setUsageLimit(cp.usageLimit ? String(cp.usageLimit) : "");
    setExpiresAt(cp.expiresAt ? cp.expiresAt.slice(0, 10) : "");
    setIsActive(cp.isActive);
    setFormError("");
    setModalOpen(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    const cleanCode = code.trim().toUpperCase();
    const numericDiscount = Number(discountValue);
    const numericMinCart = Number(minCartValue || 0);
    const numericMaxDiscount = maxDiscountAmount.trim() ? Number(maxDiscountAmount) : null;
    const numericLimit = usageLimit.trim() ? Number(usageLimit) : null;

    if (cleanCode.length < 2) {
      setFormError("Coupon code must be at least 2 characters.");
      return;
    }
    if (!Number.isFinite(numericDiscount) || numericDiscount <= 0) {
      setFormError("Discount value must be greater than zero.");
      return;
    }
    if (discountType === "PERCENTAGE" && numericDiscount > 100) {
      setFormError("Percentage discount cannot exceed 100%.");
      return;
    }

    setFormSaving(true);
    try {
      const payload = {
        ...(editingCoupon ? { id: editingCoupon.id } : {}),
        code: cleanCode,
        description: description.trim(),
        discountType,
        discountValue: numericDiscount,
        minCartValue: Number.isFinite(numericMinCart) && numericMinCart >= 0 ? numericMinCart : 0,
        maxDiscountAmount: numericMaxDiscount,
        usageLimit: numericLimit,
        expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59.999Z`).toISOString() : null,
        isActive,
      };

      const res = await fetch("/api/admin/coupons", {
        method: editingCoupon ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.coupon) {
        setFormError(data?.error || "Could not save coupon.");
        onNotify("error", data?.error || "Could not save coupon.");
        return;
      }

      const saved: AdminCouponItem = data.coupon;
      if (editingCoupon) {
        onCouponsChange((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
        onNotify("success", `Updated coupon ${saved.code} & synced storefront checkout.`);
      } else {
        onCouponsChange((prev) => [saved, ...prev]);
        onNotify("success", `Created coupon ${saved.code} & synced storefront checkout.`);
      }
      setModalOpen(false);
    } catch {
      setFormError("Network error while saving coupon.");
      onNotify("error", "Network error while saving coupon.");
    } finally {
      setFormSaving(false);
    }
  };

  // Optimistic status toggle with automatic rollback on error
  const handleToggleActive = async (cp: AdminCouponItem) => {
    if (busyIds[cp.id]) return;
    const targetState = !cp.isActive;

    setBusyIds((prev) => ({ ...prev, [cp.id]: true }));
    onCouponsChange((prev) =>
      prev.map((row) => (row.id === cp.id ? { ...row, isActive: targetState } : row)),
    );

    try {
      const res = await fetch("/api/admin/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cp.id, isActive: targetState }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.coupon) {
        throw new Error(data?.error || "Failed to update coupon status.");
      }
      onCouponsChange((prev) => prev.map((row) => (row.id === cp.id ? data.coupon : row)));
      onNotify(
        "success",
        `${cp.code} ${targetState ? "activated" : "paused"} — live in checkout now.`,
      );
    } catch (err) {
      // Roll back optimistic state
      onCouponsChange((prev) =>
        prev.map((row) => (row.id === cp.id ? { ...row, isActive: cp.isActive } : row)),
      );
      onNotify("error", err instanceof Error ? err.message : "Could not update coupon status.");
    } finally {
      setBusyIds((prev) => {
        const next = { ...prev };
        delete next[cp.id];
        return next;
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || busyIds[deleteTarget.id]) return;
    const target = deleteTarget;
    setBusyIds((prev) => ({ ...prev, [target.id]: true }));

    try {
      const res = await fetch(`/api/admin/coupons?id=${encodeURIComponent(target.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Failed to delete coupon.");
      }
      onCouponsChange((prev) => prev.filter((c) => c.id !== target.id));
      setDeleteTarget(null);
      onNotify("success", `Deleted coupon ${target.code}.`);
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Failed to delete coupon.");
    } finally {
      setBusyIds((prev) => {
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl text-[#07111F] flex items-center gap-2">
            <TicketPercent className="w-5 h-5 text-[#1677FF]" /> Coupon Management
          </h2>
          <p className="text-xs text-[#7D8795] mt-0.5">
            Instant coupon updates sync directly to checkout pricing and storefront carts.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-4 py-2.5 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Create Coupon
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl bg-white border border-[#E4EAF2] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7D8795]">
            Total Coupons
          </p>
          <p className="font-bold text-xl text-[#07111F] mt-1 tabular-nums">{stats.total}</p>
        </div>
        <div className="rounded-xl bg-white border border-[#E4EAF2] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7D8795]">
            Active Now
          </p>
          <p className="font-bold text-xl text-emerald-700 mt-1 tabular-nums">{stats.active}</p>
        </div>
        <div className="rounded-xl bg-white border border-[#E4EAF2] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7D8795]">
            Paused
          </p>
          <p className="font-bold text-xl text-[#7D8795] mt-1 tabular-nums">{stats.paused}</p>
        </div>
        <div className="rounded-xl bg-white border border-[#E4EAF2] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7D8795]">
            Redemptions
          </p>
          <p className="font-bold text-xl text-[#1677FF] mt-1 tabular-nums">
            {stats.totalRedemptions}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-xl bg-white border border-[#E4EAF2] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#7D8795] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search coupon code or description..."
            className="tgd-input w-full pl-9 pr-3 py-2"
          />
        </div>

        <div className="inline-flex rounded-lg bg-[#F5F8FC] border border-[#E4EAF2] p-1 text-xs font-semibold">
          {(["all", "active", "paused", "expired"] as CouponFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-md capitalize transition-colors cursor-pointer ${
                filter === key
                  ? "bg-[#07111F] text-white"
                  : "text-[#7D8795] hover:text-[#07111F]"
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {/* Coupons Table */}
      <div className="rounded-xl bg-white border border-[#E4EAF2] overflow-x-auto shadow-[0_1px_2px_rgba(7,17,31,0.03)]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F5F8FC] uppercase font-semibold border-b border-[#E4EAF2] text-[#7D8795]">
            <tr>
              <th className="p-3.5">Code</th>
              <th className="p-3.5">Discount</th>
              <th className="p-3.5">Min Cart</th>
              <th className="p-3.5">Usage</th>
              <th className="p-3.5">Expiry</th>
              <th className="p-3.5">Status</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E4EAF2]">
            {filteredCoupons.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-[#7D8795]">
                  {coupons.length === 0
                    ? "No promo coupons created yet."
                    : "No coupons match the current search or filter."}
                </td>
              </tr>
            ) : (
              filteredCoupons.map((cp) => {
                const expired = isCouponExpired(cp);
                const busy = Boolean(busyIds[cp.id]);
                return (
                  <tr key={cp.id} className="hover:bg-[#F5F8FC]/70 transition-colors">
                    <td className="p-3.5">
                      <p className="font-bold text-sm text-[#07111F]">{cp.code}</p>
                      {cp.description && (
                        <p className="text-[11px] text-[#7D8795] line-clamp-1">
                          {cp.description}
                        </p>
                      )}
                    </td>
                    <td className="p-3.5 font-semibold text-[#171B23]">
                      {cp.discountType === "PERCENTAGE"
                        ? `${cp.discountValue}%${
                            cp.maxDiscountAmount ? ` (max ${formatINR(cp.maxDiscountAmount)})` : ""
                          }`
                        : formatINR(cp.discountValue)}
                    </td>
                    <td className="p-3.5 tabular-nums">{formatINR(cp.minCartValue)}</td>
                    <td className="p-3.5 tabular-nums">
                      {cp.usedCount}
                      {cp.usageLimit ? ` / ${cp.usageLimit}` : " / ∞"}
                    </td>
                    <td className="p-3.5 text-[#7D8795] whitespace-nowrap">
                      {cp.expiresAt ? (
                        <span className={expired ? "text-red-600 font-semibold" : ""}>
                          {formatDateIN(cp.expiresAt)}
                          {expired ? " (Expired)" : ""}
                        </span>
                      ) : (
                        "No expiry"
                      )}
                    </td>
                    <td className="p-3.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleActive(cp)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                          cp.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                            : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
                        }`}
                      >
                        {busy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {cp.isActive ? "Active" : "Paused"}
                      </button>
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEditModal(cp)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E4EAF2] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#07111F] hover:border-[#1677FF] hover:text-[#1677FF] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setDeleteTarget(cp)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Coupon Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07111F]/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E4EAF2] shadow-2xl overflow-hidden tgd-admin-panel-enter">
            <div className="px-6 py-4 bg-[#07111F] text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm uppercase tracking-wider">
                  {editingCoupon ? `Edit Coupon · ${editingCoupon.code}` : "Create Promo Coupon"}
                </h3>
                <p className="text-[11px] text-[#A9D3FF] mt-0.5">
                  Configure discount rules, limits, and checkout eligibility.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCoupon} className="p-6 space-y-4 text-xs">
              {formError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-red-700 font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-[#07111F] mb-1">Coupon Code *</label>
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="GOKU10"
                    className="tgd-input w-full px-3 py-2 uppercase font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#07111F] mb-1">Discount Type</label>
                  <select
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as "PERCENTAGE" | "FIXED")}
                    className="tgd-input w-full px-3 py-2"
                  >
                    <option value="PERCENTAGE">Percentage (%)</option>
                    <option value="FIXED">Fixed Amount (INR)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#07111F] mb-1">
                  Description (Optional)
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="First-drop welcome offer"
                  className="tgd-input w-full px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-[#07111F] mb-1">
                    Discount Value * ({discountType === "PERCENTAGE" ? "%" : "₹"})
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={discountType === "PERCENTAGE" ? 100 : undefined}
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="tgd-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#07111F] mb-1">
                    Min Cart Value (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={minCartValue}
                    onChange={(e) => setMinCartValue(e.target.value)}
                    className="tgd-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#07111F] mb-1">
                    Max Discount Cap (₹, optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={maxDiscountAmount}
                    onChange={(e) => setMaxDiscountAmount(e.target.value)}
                    placeholder="Unlimited"
                    className="tgd-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#07111F] mb-1">
                    Usage Limit (optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                    placeholder="Unlimited"
                    className="tgd-input w-full px-3 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-center">
                <div>
                  <label className="block font-semibold text-[#07111F] mb-1">
                    Expiry Date (optional)
                  </label>
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="tgd-input w-full px-3 py-2"
                  />
                </div>
                <label className="inline-flex items-center gap-2 font-semibold text-[#07111F] pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="accent-[#1677FF] w-4 h-4 rounded"
                  />
                  Coupon Active in Checkout
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E4EAF2]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#E4EAF2] px-4 py-2 font-semibold text-[#7D8795] hover:text-[#07111F] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-5 py-2 font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {formSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {formSaving ? "Saving..." : editingCoupon ? "Save Changes" : "Create Coupon"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07111F]/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E4EAF2] shadow-2xl p-6 space-y-4 text-xs tgd-admin-panel-enter">
            <h3 className="font-bold text-base text-[#07111F]">
              Delete Coupon {deleteTarget.code}?
            </h3>
            <p className="text-[#7D8795] leading-relaxed">
              This removes <strong className="text-[#07111F]">{deleteTarget.code}</strong> immediately
              from checkout validation. Existing historical orders remain unchanged.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={Boolean(busyIds[deleteTarget.id])}
                className="rounded-lg border border-[#E4EAF2] px-4 py-2 font-semibold text-[#7D8795] hover:text-[#07111F] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={Boolean(busyIds[deleteTarget.id])}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white px-4 py-2 font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busyIds[deleteTarget.id] && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete Coupon
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
