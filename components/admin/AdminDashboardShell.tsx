"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  LogOut,
  Package,
  RefreshCw,
} from "lucide-react";
import { AdminLoginView } from "@/components/admin/AdminLoginView";
import { AdminProductsManager, type AdminProduct } from "@/components/admin/AdminProductsManager";
import { AdminOrdersManager, type AdminOrder } from "@/components/admin/AdminOrdersManager";
import {
  AdminPoliciesManager,
  AdminSettingsManager,
  type AdminPolicy,
} from "@/components/admin/AdminSettingsAndPolicies";
import { AdminCarouselManager } from "@/components/admin/AdminCarouselManager";
import { AdminMarqueeManager } from "@/components/admin/AdminMarqueeManager";
import { AdminWardrobeManager } from "@/components/admin/AdminWardrobeManager";
import { AdminThemeCustomizer } from "@/components/admin/AdminThemeCustomizer";
import {
  AdminCategoriesCollectionsManager,
  type AdminCategoryItem,
  type AdminCollectionItem,
} from "@/components/admin/AdminCategoriesCollectionsManager";
import type { CarouselSlideData, ThemeConfigData } from "@/lib/theme";
import { formatDateIN, formatINR } from "@/lib/utils/format";

type TabId =
  | "overview"
  | "carousel"
  | "marquee"
  | "products"
  | "wardrobe"
  | "categories"
  | "orders"
  | "customers"
  | "coupons"
  | "theme"
  | "settings"
  | "policies"
  | "inbox"
  | "team";

interface LaunchItem {
  key: string;
  label: string;
  category: string;
  completed: boolean;
  currentValue: string | null;
  actionHint: string;
}

export function AdminDashboardShell() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [admin, setAdmin] = useState<{ name: string; email: string; role: string } | null>(null);
  const [tab, setTab] = useState<TabId>("overview");

  const [overview, setOverview] = useState<{
    metrics: {
      totalRevenue: number;
      totalOrders: number;
      totalProducts?: number;
      totalCustomers: number;
      pendingOrders: number;
      deliveredOrders: number;
      cancelledOrders: number;
      pendingReturns: number;
      unreadMessages: number;
    };
    lowStockVariants: { id: string; size: string; sku: string; stock: number; product: { name: string } }[];
    recentOrders: AdminOrder[];
    salesSeries: { date: string; revenue: number; orders: number }[];
    readiness: {
      items: LaunchItem[];
      completedCount: number;
      totalCount: number;
      readyForGatewayReview: boolean;
    };
  } | null>(null);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [collections, setCollections] = useState<AdminCollectionItem[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [customers, setCustomers] = useState<{ id: string; name: string; email: string; phone: string | null; isActive: boolean; orders: { id: string; totalAmount: number }[] }[]>([]);
  const [coupons, setCoupons] = useState<{ id: string; code: string; discountType: string; discountValue: number; minCartValue: number; usedCount: number; usageLimit: number | null; isActive: boolean }[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [policies, setPolicies] = useState<AdminPolicy[]>([]);
  const [messages, setMessages] = useState<{ id: string; name: string; email: string; category: string; subject: string; message: string; status: string; createdAt: string }[]>([]);
  const [subscribers, setSubscribers] = useState<{ id: string; email: string; source: string; createdAt: string }[]>([]);
  const [reviews, setReviews] = useState<{ id: string; customerName: string; rating: number; comment: string; isApproved: boolean; createdAt: string; product?: { name: string } }[]>([]);
  const [adminTeam, setAdminTeam] = useState<{ id: string; name: string; email: string; role: string; isActive: boolean; lastLoginAt: string | null }[]>([]);
  const [auditLogs, setAuditLogs] = useState<{ id: string; adminEmail: string; action: string; entityType: string; summary: string; createdAt: string }[]>([]);
  const [newAdminName, setNewAdminName] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newAdminRole, setNewAdminRole] = useState<"ADMIN" | "CUSTOMER_SUPPORT" | "SUPER_ADMIN">("ADMIN");

  // Inline creation state for Coupons
  const [couponCode, setCouponCode] = useState("");
  const [couponType, setCouponType] = useState<"PERCENTAGE" | "FIXED">("PERCENTAGE");
  const [couponValue, setCouponValue] = useState("10");
  const [couponMin, setCouponMin] = useState("499");

  const loadAll = useCallback(async () => {
    const meRes = await fetch("/api/admin/auth/me");
    const meData = await meRes.json();
    if (!meData?.admin) {
      setAdmin(null);
      setCheckingAuth(false);
      return;
    }
    setAdmin(meData.admin);
    setCheckingAuth(false);

    const [ov, pr, ca, co, or, cu, cp, se, po, ms] = await Promise.all([
      fetch("/api/admin/overview").then((r) => r.json()),
      fetch("/api/admin/products").then((r) => r.json()),
      fetch("/api/admin/categories").then((r) => r.json()),
      fetch("/api/admin/collections").then((r) => r.json()),
      fetch("/api/admin/orders").then((r) => r.json()),
      fetch("/api/admin/customers").then((r) => r.json()),
      fetch("/api/admin/coupons").then((r) => r.json()),
      fetch("/api/admin/settings").then((r) => r.json()),
      fetch("/api/admin/policies").then((r) => r.json()),
      fetch("/api/admin/messages").then((r) => r.json()),
    ]);

    if (ov?.ok) setOverview(ov);
    if (pr?.ok) setProducts(pr.products);
    if (ca?.ok) setCategories(ca.categories);
    if (co?.ok) setCollections(co.collections);
    if (or?.ok) setOrders(or.orders);
    if (cu?.ok) setCustomers(cu.customers);
    if (cp?.ok) setCoupons(cp.coupons);
    if (se?.ok) setSettings(se.settings);
    if (po?.ok) setPolicies(po.policies);
    if (ms?.ok) {
      setMessages(ms.messages);
      setSubscribers(ms.subscribers);
    }

    const revRes = await fetch("/api/admin/reviews").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (revRes?.ok) setReviews(revRes.reviews);

    if (meData.admin.role === "SUPER_ADMIN") {
      const [adRes, auRes] = await Promise.all([
        fetch("/api/admin/admins").then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch("/api/admin/audit-logs?limit=40").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (adRes?.ok) setAdminTeam(adRes.admins);
      if (auRes?.ok) setAuditLogs(auRes.logs);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void loadAll();
      }
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const handleLogout = async () => {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    setAdmin(null);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#07111F] text-white flex items-center justify-center text-sm">
        Verifying admin session...
      </div>
    );
  }

  if (!admin) {
    return <AdminLoginView onSuccess={loadAll} />;
  }

  const tabs: { id: TabId; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "carousel", label: "Featured Carousel" },
    { id: "marquee", label: "Marquee" },
    { id: "products", label: "Products" },
    { id: "wardrobe", label: "Digital Wardrobe" },
    { id: "categories", label: "Categories & Collections" },
    { id: "orders", label: "Orders & Returns" },
    { id: "customers", label: "Customers" },
    { id: "coupons", label: "Coupons" },
    { id: "theme", label: "Theme Customizer" },
    { id: "settings", label: "Store Settings" },
    { id: "policies", label: "Policies" },
    { id: "inbox", label: "Inbox & Reviews" },
    ...(admin.role === "SUPER_ADMIN" ? [{ id: "team" as TabId, label: "Team & Audit" }] : []),
  ];

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-[#171B23]">
      {/* Admin Top Header */}
      <header className="bg-[#07111F] text-white px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-white/10">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#A9D3FF]">
            THE GOKU DRIP · ADMIN CONTROL CENTER ({admin.role})
          </p>
          <p className="font-bold text-lg">
            {admin.name} — <span className="text-white/75 font-normal text-sm">{admin.email}</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadAll}
            className="rounded-none border border-white/20 px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#318BFF] hover:text-[#A9D3FF] transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-none border border-white/20 px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#318BFF] hover:text-[#A9D3FF] transition-colors"
          >
            Storefront <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-none bg-[#1677FF] hover:bg-[#318BFF] text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="bg-white border-b border-[#E4EAF2] px-4 sm:px-8 overflow-x-auto no-scrollbar">
        <div className="flex gap-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-3.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
                tab === t.id
                  ? "border-[#1677FF] text-[#1677FF]"
                  : "border-transparent text-[#7D8795] hover:text-[#171B23]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8">
        {tab === "overview" && overview && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
              {[
                { label: "Total Revenue", value: formatINR(overview.metrics.totalRevenue) },
                { label: "Total Orders", value: overview.metrics.totalOrders },
                { label: "Active Products", value: overview.metrics.totalProducts ?? products.length },
                { label: "Customers", value: overview.metrics.totalCustomers },
                { label: "Active / Pending", value: overview.metrics.pendingOrders },
                { label: "Delivered", value: overview.metrics.deliveredOrders },
              ].map((m) => (
                <div key={m.label} className="rounded-none bg-white border border-[#E4EAF2] p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7D8795]">
                    {m.label}
                  </p>
                  <p className="font-bold text-2xl mt-1.5 text-[#171B23] tabular-nums">{m.value}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Launch Readiness Checklist */}
              <div className="lg:col-span-7 rounded-none bg-white border border-[#E4EAF2] p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-bold text-lg">
                      Website & Razorpay Launch-Readiness Checklist
                    </h2>
                    <p className="text-xs text-[#7D8795]">
                      {overview.readiness.completedCount} of {overview.readiness.totalCount} items configured.
                    </p>
                  </div>
                  <span
                    className={`rounded-none px-3 py-1 text-[10px] font-semibold uppercase ${
                      overview.readiness.readyForGatewayReview
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {overview.readiness.readyForGatewayReview
                      ? "Business Info Ready"
                      : "Action Required"}
                  </span>
                </div>

                <div className="divide-y divide-[#E4EAF2] text-xs">
                  {overview.readiness.items.map((item) => (
                    <div key={item.key} className="py-3 flex items-start justify-between gap-4">
                      <div className="flex items-start gap-2.5">
                        {item.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
                        )}
                        <div>
                          <p className="font-semibold">{item.label}</p>
                          <p className="text-[#7D8795]">
                            {item.completed ? item.currentValue : item.actionHint}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8795]">
                        {item.category}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Low Stock & 7-day Sales */}
              <div className="lg:col-span-5 space-y-6">
                <div className="rounded-none bg-white border border-[#E4EAF2] p-6 space-y-3">
                  <h2 className="font-bold text-base">
                    7-Day Sales Overview
                  </h2>
                  <div className="space-y-2 text-xs">
                    {overview.salesSeries.map((day) => (
                      <div key={day.date} className="flex items-center justify-between">
                        <span className="text-[#7D8795]">{day.date}</span>
                        <span className="font-semibold">
                          {day.orders} orders · {formatINR(day.revenue)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-none bg-white border border-[#E4EAF2] p-6 space-y-3">
                  <h2 className="font-bold text-base flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#1677FF]" /> Low-Stock Alerts (≤ 5)
                  </h2>
                  {overview.lowStockVariants.length === 0 ? (
                    <p className="text-xs text-[#7D8795]">All active variants are healthy in stock.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {overview.lowStockVariants.map((v) => (
                        <div key={v.id} className="flex justify-between">
                          <span>
                            {v.product.name} ({v.size})
                          </span>
                          <span className="font-bold text-red-600">{v.stock} left</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "carousel" && (
          <AdminCarouselManager
            initialSlides={settings?.carouselSlides as CarouselSlideData[] | undefined}
            products={products}
            onReload={loadAll}
          />
        )}

        {tab === "marquee" && (
          <AdminMarqueeManager
            initialEnabled={Boolean(settings?.marqueeEnabled)}
            initialItems={
              Array.isArray(settings?.marqueeItems)
                ? (settings.marqueeItems as string[])
                : []
            }
            initialSpeed={Number(settings?.marqueeSpeed) || 28}
            initialBgColor={String(settings?.marqueeBgColor || "#07111F")}
            initialTextColor={String(settings?.marqueeTextColor || "#FFFFFF")}
            onReload={loadAll}
          />
        )}

        {tab === "products" && (
          <AdminProductsManager
            products={products}
            categories={categories}
            collections={collections}
            onReload={loadAll}
          />
        )}

        {tab === "wardrobe" && (
          <AdminWardrobeManager
            products={products}
            wardrobeTitle={String(settings?.wardrobeTitle || "THE TGD DIGITAL WARDROBE")}
            wardrobeSubtitle={String(
              settings?.wardrobeSubtitle ||
                "Explore silhouettes on the rail. Hover, slide, or tap any piece to bring it forward.",
            )}
            onReload={loadAll}
          />
        )}

        {tab === "categories" && (
          <AdminCategoriesCollectionsManager
            categories={categories}
            collections={collections}
            onReload={loadAll}
          />
        )}

        {tab === "orders" && <AdminOrdersManager orders={orders} onReload={loadAll} />}

        {tab === "customers" && (
          <div className="rounded-none bg-white border border-[#E4EAF2] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F8FC] uppercase font-semibold border-b border-[#E4EAF2] text-[#7D8795]">
                <tr>
                  <th className="p-3.5">Customer</th>
                  <th className="p-3.5">Phone</th>
                  <th className="p-3.5">Orders</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4EAF2]">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-[#7D8795]">
                      No registered customer accounts yet.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id} className="hover:bg-[#F5F8FC]/70">
                      <td className="p-3.5">
                        <p className="font-semibold">{c.name}</p>
                        <p className="text-[#7D8795]">{c.email}</p>
                      </td>
                      <td className="p-3.5">{c.phone || "—"}</td>
                      <td className="p-3.5">{c.orders.length}</td>
                      <td className="p-3.5">
                        <span
                          className={`rounded-none px-2 py-0.5 text-[10px] font-semibold ${
                            c.isActive
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {c.isActive ? "Active" : "Suspended"}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch("/api/admin/customers", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: c.id, isActive: !c.isActive }),
                            });
                            await loadAll();
                          }}
                          className="text-[#1677FF] font-semibold hover:underline"
                        >
                          {c.isActive ? "Suspend" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {tab === "coupons" && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await fetch("/api/admin/coupons", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    code: couponCode,
                    discountType: couponType,
                    discountValue: Number(couponValue),
                    minCartValue: Number(couponMin),
                    isActive: true,
                  }),
                });
                setCouponCode("");
                await loadAll();
              }}
              className="rounded-none bg-white border border-[#E4EAF2] p-6 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs"
            >
              <div>
                <label className="block font-semibold mb-1.5">Code</label>
                <input
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="TGD10"
                  className="tgd-input w-full px-3 py-2 uppercase"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1.5">Type</label>
                <select
                  value={couponType}
                  onChange={(e) => setCouponType(e.target.value as "PERCENTAGE" | "FIXED")}
                  className="tgd-input w-full px-3 py-2"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FIXED">Fixed (INR)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1.5">Value</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={couponValue}
                  onChange={(e) => setCouponValue(e.target.value)}
                  className="tgd-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1.5">Min Cart (INR)</label>
                <input
                  type="number"
                  min={0}
                  value={couponMin}
                  onChange={(e) => setCouponMin(e.target.value)}
                  className="tgd-input w-full px-3 py-2"
                />
              </div>
              <button className="rounded-none bg-[#1677FF] hover:bg-[#318BFF] text-white py-2.5 px-4 font-semibold transition-colors">
                Create Coupon
              </button>
            </form>

            <div className="rounded-none bg-white border border-[#E4EAF2] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F8FC] uppercase font-semibold border-b border-[#E4EAF2] text-[#7D8795]">
                  <tr>
                    <th className="p-3.5">Code</th>
                    <th className="p-3.5">Discount</th>
                    <th className="p-3.5">Min Cart</th>
                    <th className="p-3.5">Used</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4EAF2]">
                  {coupons.map((cp) => (
                    <tr key={cp.id} className="hover:bg-[#F5F8FC]/70">
                      <td className="p-3.5 font-bold">{cp.code}</td>
                      <td className="p-3.5">
                        {cp.discountType === "PERCENTAGE"
                          ? `${cp.discountValue}%`
                          : formatINR(cp.discountValue)}
                      </td>
                      <td className="p-3.5">{formatINR(cp.minCartValue)}</td>
                      <td className="p-3.5">
                        {cp.usedCount}
                        {cp.usageLimit ? ` / ${cp.usageLimit}` : ""}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`rounded-none px-2 py-0.5 text-[10px] font-semibold ${
                            cp.isActive
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-neutral-100 text-[#7D8795]"
                          }`}
                        >
                          {cp.isActive ? "Active" : "Paused"}
                        </span>
                      </td>
                      <td className="p-3.5 text-right space-x-3">
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch("/api/admin/coupons", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: cp.id, isActive: !cp.isActive }),
                            });
                            await loadAll();
                          }}
                          className="text-[#1677FF] font-semibold hover:underline"
                        >
                          {cp.isActive ? "Pause" : "Activate"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/admin/coupons?id=${cp.id}`, { method: "DELETE" });
                            await loadAll();
                          }}
                          className="text-red-600 font-semibold hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "theme" && (
          <AdminThemeCustomizer
            initialTheme={settings?.themeConfig as Partial<ThemeConfigData> | null | undefined}
            onReload={loadAll}
          />
        )}

        {tab === "settings" && settings && (
          <AdminSettingsManager
            initialSettings={settings as never}
            products={products.map((p) => ({ id: p.id, name: p.name }))}
            onReload={loadAll}
          />
        )}

        {tab === "policies" && <AdminPoliciesManager policies={policies} onReload={loadAll} />}

        {tab === "inbox" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 rounded-none bg-white border border-[#E4EAF2] p-6 space-y-4">
              <h2 className="font-bold text-lg">
                Contact Enquiries ({messages.length})
              </h2>
              {messages.length === 0 ? (
                <p className="text-xs text-[#7D8795]">No contact enquiries yet.</p>
              ) : (
                <div className="space-y-3 text-xs">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-none border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4 space-y-1.5"
                    >
                      <div className="flex justify-between gap-2">
                        <span className="font-bold">
                          {m.subject} ({m.category})
                        </span>
                        <span className="rounded-none bg-[#1677FF]/10 text-[#1677FF] px-2 py-0.5 text-[10px] font-semibold uppercase">
                          {m.status}
                        </span>
                      </div>
                      <p className="text-[#7D8795]">
                        {m.name} ({m.email}) · {formatDateIN(m.createdAt)}
                      </p>
                      <p className="text-[#171B23]">{m.message}</p>
                      {m.status !== "RESOLVED" && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch("/api/admin/messages", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: m.id, status: "RESOLVED" }),
                            });
                            await loadAll();
                          }}
                          className="text-emerald-700 font-semibold hover:underline pt-1"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 rounded-none bg-white border border-[#E4EAF2] p-6 space-y-4">
              <h2 className="font-bold text-lg">
                Newsletter List ({subscribers.length})
              </h2>
              <div className="divide-y divide-[#E4EAF2] text-xs max-h-96 overflow-y-auto">
                {subscribers.map((s) => (
                  <div key={s.id} className="py-2.5 flex justify-between">
                    <span>{s.email}</span>
                    <span className="text-[#7D8795]">{formatDateIN(s.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-12 rounded-none bg-white border border-[#E4EAF2] p-6 space-y-4">
              <h2 className="font-bold text-lg">Product Reviews ({reviews.length})</h2>
              {reviews.length === 0 ? (
                <p className="text-xs text-[#7D8795]">No customer reviews submitted yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {reviews.map((rv) => (
                    <div key={rv.id} className="rounded-none border border-[#E4EAF2] p-4 space-y-1.5">
                      <div className="flex justify-between gap-2">
                        <span className="font-bold">
                          {rv.customerName} · {rv.rating}/5 {rv.product?.name ? `— ${rv.product.name}` : ""}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch("/api/admin/reviews", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ id: rv.id, isApproved: !rv.isApproved }),
                            });
                            await loadAll();
                          }}
                          className={`rounded-none px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            rv.isApproved ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {rv.isApproved ? "Approved" : "Hidden"}
                        </button>
                      </div>
                      <p className="text-[#171B23]">{rv.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "team" && admin.role === "SUPER_ADMIN" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-none bg-white border border-[#E4EAF2] p-6 space-y-5">
              <div>
                <h2 className="font-bold text-lg">Admin Team &amp; Allowlist</h2>
                <p className="text-xs text-[#7D8795]">
                  Authorize admins with a password or Google/GitHub OAuth email for Control Center access.
                </p>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await fetch("/api/admin/admins", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      name: newAdminName,
                      email: newAdminEmail,
                      password: newAdminPassword,
                      role: newAdminRole,
                    }),
                  });
                  setNewAdminName("");
                  setNewAdminEmail("");
                  setNewAdminPassword("");
                  await loadAll();
                }}
                className="space-y-3 text-xs"
              >
                <input
                  required
                  value={newAdminName}
                  onChange={(e) => setNewAdminName(e.target.value)}
                  placeholder="Full Name"
                  className="tgd-input w-full px-3 py-2"
                />
                <input
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Admin Email Address"
                  className="tgd-input w-full px-3 py-2"
                />
                <input
                  type="password"
                  minLength={8}
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="Password (min 8 chars, optional for OAuth-only)"
                  className="tgd-input w-full px-3 py-2"
                />
                <select
                  value={newAdminRole}
                  onChange={(e) => setNewAdminRole(e.target.value as "ADMIN" | "CUSTOMER_SUPPORT" | "SUPER_ADMIN")}
                  className="tgd-input w-full px-3 py-2"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="CUSTOMER_SUPPORT">CUSTOMER_SUPPORT</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
                <button
                  type="submit"
                  className="w-full rounded-none bg-[#1677FF] text-white py-2.5 font-semibold"
                >
                  Save Admin Access
                </button>
              </form>

              <div className="divide-y divide-[#E4EAF2] text-xs pt-2">
                {adminTeam.map((member) => (
                  <div key={member.id} className="py-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">{member.name}</p>
                      <p className="text-[#7D8795]">{member.email} · {member.role}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/admin/admins", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: member.id, isActive: !member.isActive }),
                        });
                        await loadAll();
                      }}
                      className={`rounded-none px-2.5 py-1 font-semibold ${
                        member.isActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {member.isActive ? "Active" : "Suspended"}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-none bg-white border border-[#E4EAF2] p-6 space-y-4">
              <h2 className="font-bold text-lg">Admin Audit Logs ({auditLogs.length})</h2>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-[#7D8795]">No admin audit entries recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#E4EAF2] text-xs max-h-[520px] overflow-y-auto">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="py-3 flex items-start justify-between gap-4">
                      <div>
                        <p className="font-semibold text-[#171B23]">{log.summary}</p>
                        <p className="text-[#7D8795]">
                          {log.action} · {log.entityType} · by {log.adminEmail}
                        </p>
                      </div>
                      <span className="text-[11px] text-[#7D8795] whitespace-nowrap">
                        {formatDateIN(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
