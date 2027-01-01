"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderTree,
  Images,
  Inbox,
  LayoutDashboard,
  Loader2,
  LogOut,
  Megaphone,
  Package,
  Palette,
  Search,
  Settings,
  Shield,
  Shirt,
  ShoppingCart,
  TicketPercent,
  Users,
  X,
  AlertCircle,
} from "lucide-react";
import { AdminLoginView } from "@/components/admin/AdminLoginView";
import { AdminOverviewView, type OverviewData } from "@/components/admin/AdminOverviewView";
import type { AdminProduct } from "@/components/admin/AdminProductsManager";
import type { AdminOrder } from "@/components/admin/AdminOrdersManager";
import type {
  AdminCategoryItem,
  AdminCollectionItem,
} from "@/components/admin/AdminCategoriesCollectionsManager";
import type { AdminCouponItem } from "@/components/admin/AdminCouponsManager";
import type { AdminPolicy } from "@/components/admin/AdminSettingsAndPolicies";
import type { CarouselSlideData, ThemeConfigData } from "@/lib/theme";
import { formatDateIN } from "@/lib/utils/format";

function AdminSectionSkeleton({ label = "Loading section..." }: { label?: string }) {
  return (
    <div className="rounded-xl bg-white border border-[#E4EAF2] p-8 space-y-5 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-5 w-48 rounded-lg bg-[#EEF3FA]" />
        <div className="h-8 w-32 rounded-lg bg-[#EEF3FA]" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="h-24 rounded-xl bg-[#F5F8FC]" />
        <div className="h-24 rounded-xl bg-[#F5F8FC]" />
        <div className="h-24 rounded-xl bg-[#F5F8FC]" />
      </div>
      <p className="text-xs font-medium text-[#7D8795]">{label}</p>
    </div>
  );
}

const AdminCarouselManager = dynamic(
  () => import("@/components/admin/AdminCarouselManager").then((m) => m.AdminCarouselManager),
  { loading: () => <AdminSectionSkeleton label="Loading Featured Carousel editor..." /> },
);
const AdminMarqueeManager = dynamic(
  () => import("@/components/admin/AdminMarqueeManager").then((m) => m.AdminMarqueeManager),
  { loading: () => <AdminSectionSkeleton label="Loading Marquee controls..." /> },
);
const AdminProductsManager = dynamic(
  () => import("@/components/admin/AdminProductsManager").then((m) => m.AdminProductsManager),
  { loading: () => <AdminSectionSkeleton label="Loading Product catalog..." /> },
);
const AdminWardrobeManager = dynamic(
  () => import("@/components/admin/AdminWardrobeManager").then((m) => m.AdminWardrobeManager),
  { loading: () => <AdminSectionSkeleton label="Loading Digital Wardrobe..." /> },
);
const AdminCategoriesCollectionsManager = dynamic(
  () =>
    import("@/components/admin/AdminCategoriesCollectionsManager").then(
      (m) => m.AdminCategoriesCollectionsManager,
    ),
  { loading: () => <AdminSectionSkeleton label="Loading Categories & Collections..." /> },
);
const AdminOrdersManager = dynamic(
  () => import("@/components/admin/AdminOrdersManager").then((m) => m.AdminOrdersManager),
  { loading: () => <AdminSectionSkeleton label="Loading Orders & Returns..." /> },
);
const AdminCouponsManager = dynamic(
  () => import("@/components/admin/AdminCouponsManager").then((m) => m.AdminCouponsManager),
  { loading: () => <AdminSectionSkeleton label="Loading Coupon rules..." /> },
);
const AdminThemeCustomizer = dynamic(
  () => import("@/components/admin/AdminThemeCustomizer").then((m) => m.AdminThemeCustomizer),
  { loading: () => <AdminSectionSkeleton label="Loading Theme Customizer..." /> },
);
const AdminSettingsManager = dynamic(
  () => import("@/components/admin/AdminSettingsAndPolicies").then((m) => m.AdminSettingsManager),
  { loading: () => <AdminSectionSkeleton label="Loading Store Settings..." /> },
);
const AdminPoliciesManager = dynamic(
  () => import("@/components/admin/AdminSettingsAndPolicies").then((m) => m.AdminPoliciesManager),
  { loading: () => <AdminSectionSkeleton label="Loading Legal & Policy pages..." /> },
);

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

type DomainKey =
  | "overview"
  | "products"
  | "categories"
  | "collections"
  | "orders"
  | "customers"
  | "coupons"
  | "settings"
  | "policies"
  | "messages"
  | "reviews"
  | "admins"
  | "auditLogs";

const TAB_DOMAINS: Record<TabId, DomainKey[]> = {
  overview: ["overview"],
  carousel: ["settings", "products"],
  marquee: ["settings"],
  products: ["products", "categories", "collections"],
  wardrobe: ["products", "settings"],
  categories: ["categories", "collections"],
  orders: ["orders"],
  customers: ["customers"],
  coupons: ["coupons"],
  theme: ["settings"],
  settings: ["settings", "products"],
  policies: ["policies"],
  inbox: ["messages", "reviews"],
  team: ["admins", "auditLogs"],
};

interface AdminCustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  orders: { id: string; totalAmount: number }[];
}

interface AdminMessageRow {
  id: string;
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

interface AdminSubscriberRow {
  id: string;
  email: string;
  source: string;
  createdAt: string;
}

interface AdminReviewRow {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  isApproved: boolean;
  createdAt: string;
  product?: { name: string };
}

interface AdminTeamRow {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
}

interface AdminAuditLogRow {
  id: string;
  adminEmail: string;
  action: string;
  entityType: string;
  summary: string;
  ipAddress?: string | null;
  createdAt: string;
}

export function AdminDashboardShell() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [admin, setAdmin] = useState<{ name: string; email: string; role: string } | null>(null);
  const [tab, setTab] = useState<TabId>("overview");

  // Toast feedback
  const [toast, setToast] = useState<{ id: number; type: "success" | "error"; message: string } | null>(
    null,
  );
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((type: "success" | "error", message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    const id = Date.now();
    setToast({ id, type, message });
    toastTimerRef.current = setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, type === "error" ? 5000 : 3000);
  }, []);

  // Per-domain state
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [collections, setCollections] = useState<AdminCollectionItem[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [coupons, setCoupons] = useState<AdminCouponItem[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [policies, setPolicies] = useState<AdminPolicy[]>([]);
  const [messages, setMessages] = useState<AdminMessageRow[]>([]);
  const [subscribers, setSubscribers] = useState<AdminSubscriberRow[]>([]);
  const [reviews, setReviews] = useState<AdminReviewRow[]>([]);
  const [adminTeam, setAdminTeam] = useState<AdminTeamRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>([]);
  const [auditScope, setAuditScope] = useState<"critical" | "all">("critical");
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditTotal, setAuditTotal] = useState(0);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Customers / Inbox / Team interactive states
  const [customerSearch, setCustomerSearch] = useState("");
  const [busyRowIds, setBusyRowIds] = useState<Record<string, boolean>>({});
  const [newAdminName, setNewAdminName] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newAdminRole, setNewAdminRole] = useState<"ADMIN" | "CUSTOMER_SUPPORT" | "SUPER_ADMIN">(
    "ADMIN",
  );
  const [savingAdminTeam, setSavingAdminTeam] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Domain cache tracking (ref for synchronous deduping inside async callbacks, state for React render)
  const loadedDomainsRef = useRef<Set<DomainKey>>(new Set());
  const inFlightRef = useRef<Map<DomainKey, Promise<void>>>(new Map());
  const adminRoleRef = useRef<string | null>(null);
  const [loadedDomains, setLoadedDomains] = useState<Record<string, boolean>>({});
  const [loadingDomains, setLoadingDomains] = useState<Record<string, boolean>>({});
  const navScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const markDomainLoaded = useCallback((domain: DomainKey) => {
    loadedDomainsRef.current.add(domain);
    setLoadedDomains((prev) => (prev[domain] ? prev : { ...prev, [domain]: true }));
  }, []);

  const fetchAuditPage = useCallback(
    async (page: number, scope: "critical" | "all") => {
      if (adminRoleRef.current !== "SUPER_ADMIN") return;
      setLoadingAudit(true);
      try {
        const res = await fetch(
          `/api/admin/audit-logs?page=${page}&limit=20&scope=${scope}`,
          { cache: "no-store" },
        );
        const data = await res.json();
        if (res.ok && data?.ok) {
          setAuditLogs(data.logs || []);
          setAuditPage(data.pagination?.page || page);
          setAuditTotalPages(data.pagination?.totalPages || 1);
          setAuditTotal(data.pagination?.total || 0);
        }
      } catch {
        // Silently ignore background audit load failure
      } finally {
        setLoadingAudit(false);
      }
    },
    [],
  );

  const fetchDomain = useCallback(
    async (domain: DomainKey, force = false): Promise<void> => {
      if (!force && loadedDomainsRef.current.has(domain)) return;
      const existingFlight = inFlightRef.current.get(domain);
      if (existingFlight) return existingFlight;

      if ((domain === "admins" || domain === "auditLogs") && adminRoleRef.current !== "SUPER_ADMIN") {
        markDomainLoaded(domain);
        return;
      }

      const task = (async () => {
        setLoadingDomains((p) => ({ ...p, [domain]: true }));
        try {
          switch (domain) {
            case "overview": {
              const res = await fetch("/api/admin/overview", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setOverview(data);
                markDomainLoaded("overview");
              }
              break;
            }
            case "products": {
              const res = await fetch("/api/admin/products", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setProducts(data.products);
                markDomainLoaded("products");
              }
              break;
            }
            case "categories": {
              const res = await fetch("/api/admin/categories", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setCategories(data.categories);
                markDomainLoaded("categories");
              }
              break;
            }
            case "collections": {
              const res = await fetch("/api/admin/collections", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setCollections(data.collections);
                markDomainLoaded("collections");
              }
              break;
            }
            case "orders": {
              const res = await fetch("/api/admin/orders", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setOrders(data.orders);
                markDomainLoaded("orders");
              }
              break;
            }
            case "customers": {
              const res = await fetch("/api/admin/customers", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setCustomers(data.customers);
                markDomainLoaded("customers");
              }
              break;
            }
            case "coupons": {
              const res = await fetch("/api/admin/coupons", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setCoupons(data.coupons);
                markDomainLoaded("coupons");
              }
              break;
            }
            case "settings": {
              const res = await fetch("/api/admin/settings", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setSettings(data.settings);
                markDomainLoaded("settings");
              }
              break;
            }
            case "policies": {
              const res = await fetch("/api/admin/policies", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setPolicies(data.policies);
                markDomainLoaded("policies");
              }
              break;
            }
            case "messages": {
              const res = await fetch("/api/admin/messages", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setMessages(data.messages);
                setSubscribers(data.subscribers);
                markDomainLoaded("messages");
              }
              break;
            }
            case "reviews": {
              const res = await fetch("/api/admin/reviews", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setReviews(data.reviews);
                markDomainLoaded("reviews");
              }
              break;
            }
            case "admins": {
              const res = await fetch("/api/admin/admins", { cache: "no-store" });
              const data = await res.json();
              if (res.ok && data?.ok) {
                setAdminTeam(data.admins);
                markDomainLoaded("admins");
              }
              break;
            }
            case "auditLogs": {
              await fetchAuditPage(1, "critical");
              markDomainLoaded("auditLogs");
              break;
            }
          }
        } catch {
          notify("error", `Unable to load ${domain} data. Check your network connection.`);
        } finally {
          inFlightRef.current.delete(domain);
          setLoadingDomains((p) => {
            const next = { ...p };
            delete next[domain];
            return next;
          });
        }
      })();

      inFlightRef.current.set(domain, task);
      return task;
    },
    [fetchAuditPage, markDomainLoaded, notify],
  );

  const ensureTabData = useCallback(
    (targetTab: TabId) => {
      const needed = TAB_DOMAINS[targetTab] || [];
      return Promise.all(needed.map((d) => fetchDomain(d)));
    },
    [fetchDomain],
  );

  const reloadDomains = useCallback(
    async (...domains: DomainKey[]) => {
      await Promise.all(domains.map((d) => fetchDomain(d, true)));
    },
    [fetchDomain],
  );

  const updateNavScrollIndicators = useCallback(() => {
    const el = navScrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  const scrollNavBy = useCallback((delta: number) => {
    navScrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(updateNavScrollIndicators);
    window.addEventListener("resize", updateNavScrollIndicators);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateNavScrollIndicators);
    };
  }, [updateNavScrollIndicators, admin]);

  const bootstrapSession = useCallback(async () => {
    try {
      // Launch auth session check + overview fetch in parallel to shave an entire round-trip on open
      const overviewPreFetch = fetch("/api/admin/overview", { cache: "no-store" })
        .then(async (r) => (r.ok ? r.json() : null))
        .catch(() => null);
      const meRes = await fetch("/api/admin/auth/me", { cache: "no-store" });
      const meData = await meRes.json();

      if (!meData?.admin) {
        adminRoleRef.current = null;
        setAdmin(null);
        setCheckingAuth(false);
        return;
      }

      adminRoleRef.current = meData.admin.role;
      setAdmin(meData.admin);
      setCheckingAuth(false);

      const ovData = await overviewPreFetch;
      if (ovData?.ok) {
        setOverview(ovData);
        markDomainLoaded("overview");
      } else {
        await fetchDomain("overview", true);
      }

      setTimeout(() => {
        void fetchDomain("orders");
        void fetchDomain("products");
        void fetchDomain("coupons");
        void fetchDomain("settings");
      }, 200);
    } catch {
      setAdmin(null);
      setCheckingAuth(false);
    }
  }, [fetchDomain, markDomainLoaded]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void bootstrapSession();
    });
    return () => {
      active = false;
    };
  }, [bootstrapSession]);

  const switchTab = useCallback(
    (nextTab: TabId) => {
      setTab(nextTab);
      void ensureTabData(nextTab);
      const container = navScrollRef.current;
      const btn = container?.querySelector(`[data-admin-tab="${nextTab}"]`) as HTMLElement | null;
      if (container && btn) {
        const cLeft = container.scrollLeft;
        const cRight = cLeft + container.clientWidth;
        const bLeft = btn.offsetLeft;
        const bRight = bLeft + btn.offsetWidth;
        if (bLeft < cLeft + 24) {
          container.scrollTo({ left: Math.max(0, bLeft - 24), behavior: "smooth" });
        } else if (bRight > cRight - 24) {
          container.scrollTo({ left: bRight - container.clientWidth + 24, behavior: "smooth" });
        }
      }
    },
    [ensureTabData],
  );

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
      loadedDomainsRef.current.clear();
      setLoadedDomains({});
      inFlightRef.current.clear();
      adminRoleRef.current = null;
      setAdmin(null);
    } finally {
      setLoggingOut(false);
    }
  };

  // Filtered customers view
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q),
    );
  }, [customers, customerSearch]);

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#07111F] text-white flex flex-col items-center justify-center gap-3 text-xs tracking-wide">
        <Loader2 className="w-6 h-6 animate-spin text-[#1677FF]" />
        <p className="text-slate-300">Verifying administrator session...</p>
      </div>
    );
  }

  if (!admin) {
    return <AdminLoginView onSuccess={bootstrapSession} />;
  }

  const tabs: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "carousel", label: "Featured Carousel", icon: Images },
    { id: "marquee", label: "Marquee", icon: Megaphone },
    { id: "products", label: "Products", icon: Package },
    { id: "wardrobe", label: "Digital Wardrobe", icon: Shirt },
    { id: "categories", label: "Categories & Collections", icon: FolderTree },
    {
      id: "orders",
      label: "Orders & Returns",
      icon: ShoppingCart,
      badge: overview?.metrics.pendingOrders || undefined,
    },
    { id: "customers", label: "Customers", icon: Users },
    { id: "coupons", label: "Coupons", icon: TicketPercent },
    { id: "theme", label: "Theme Customizer", icon: Palette },
    { id: "settings", label: "Store Settings", icon: Settings },
    { id: "policies", label: "Policies", icon: FileText },
    {
      id: "inbox",
      label: "Inbox & Reviews",
      icon: Inbox,
      badge: overview?.metrics.unreadMessages || undefined,
    },
    ...(admin.role === "SUPER_ADMIN"
      ? [{ id: "team" as TabId, label: "Team & Audit", icon: Shield }]
      : []),
  ];

  const isTabLoading = (TAB_DOMAINS[tab] || []).some(
    (d) => loadingDomains[d] && !loadedDomains[d],
  );

  return (
    <div className="tgd-admin-scope min-h-screen bg-[#F5F8FC] text-[#171B23]">
      {/* Toast Notification Bar */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 shadow-xl flex items-center gap-2.5 text-xs font-semibold tgd-admin-panel-enter ${
            toast.type === "error"
              ? "bg-red-950 border-red-500/40 text-red-100"
              : "bg-[#07111F] border-[#318BFF]/45 text-white"
          }`}
        >
          {toast.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#318BFF] flex-shrink-0" />
          )}
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-auto p-0.5 text-white/60 hover:text-white cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Deep Navy Admin Header (No Refresh Button) */}
      <header className="bg-[#07111F] text-white border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#1677FF]/18 border border-[#318BFF]/35 p-1.5 flex items-center justify-center flex-shrink-0">
              <Image
                src="/brand/tgd-hair-logo-white.png"
                alt="THE GOKU DRIP"
                width={28}
                height={28}
                priority
                className="object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-display text-xs sm:text-sm font-bold tracking-[0.14em] text-white">
                  THE GOKU DRIP
                </p>
                <span className="rounded-full bg-[#1677FF]/20 border border-[#318BFF]/35 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#A9D3FF]">
                  {admin.role}
                </span>
              </div>
              <p className="text-xs text-slate-300 truncate mt-0.5">
                <span className="font-semibold text-white">{admin.name}</span> · {admin.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-white/20 bg-white/5 hover:bg-white/10 hover:border-[#318BFF] px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 text-white transition-colors"
            >
              Storefront <ExternalLink className="w-3.5 h-3.5 text-[#A9D3FF]" />
            </a>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-60 cursor-pointer"
            >
              {loggingOut ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LogOut className="w-3.5 h-3.5" />
              )}
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Single-Line Smooth Horizontal Navigation Rail (with Left/Right scroll buttons) */}
      <nav
        aria-label="Admin sections"
        className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E4EAF2]"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2 flex items-center gap-1.5">
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollNavBy(-280)}
              aria-label="Scroll sections left"
              className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E4EAF2] bg-white text-[#07111F] hover:border-[#1677FF] hover:text-[#1677FF] flex-shrink-0 shadow-xs transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          <div
            ref={navScrollRef}
            onScroll={updateNavScrollIndicators}
            className="flex-1 flex flex-nowrap items-center gap-1 overflow-x-auto no-scrollbar scroll-smooth"
          >
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  data-admin-tab={t.id}
                  type="button"
                  onClick={() => switchTab(t.id)}
                  onMouseEnter={() => {
                    void ensureTabData(t.id);
                  }}
                  onFocus={() => {
                    void ensureTabData(t.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap flex-shrink-0 transition-colors cursor-pointer ${
                    active
                      ? "bg-[#1677FF] text-white shadow-[0_2px_8px_rgba(22,119,255,0.28)]"
                      : "text-[#5C6675] hover:text-[#07111F] hover:bg-[#F5F8FC]"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? "text-white" : "text-[#7D8795]"}`} />
                  <span>{t.label}</span>
                  {typeof t.badge === "number" && t.badge > 0 && (
                    <span
                      className={`ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                        active ? "bg-white/20 text-white" : "bg-[#1677FF]/10 text-[#1677FF]"
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {canScrollRight && (
            <button
              type="button"
              onClick={() => scrollNavBy(280)}
              aria-label="Scroll sections right"
              className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E4EAF2] bg-white text-[#07111F] hover:border-[#1677FF] hover:text-[#1677FF] flex-shrink-0 shadow-xs transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </nav>

      {/* Main Content Workspace */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
        <div key={tab} className="tgd-admin-panel-enter">
          {tab === "overview" && (
            overview ? (
              <AdminOverviewView
                overview={overview}
                onNavigateTab={(target) => switchTab(target)}
              />
            ) : (
              <AdminSectionSkeleton label="Loading e-commerce overview metrics..." />
            )
          )}

          {tab === "carousel" && (
            isTabLoading && !settings ? (
              <AdminSectionSkeleton label="Loading Featured Carousel..." />
            ) : (
              <AdminCarouselManager
                initialSlides={settings?.carouselSlides as CarouselSlideData[] | undefined}
                products={products}
                onReload={() => reloadDomains("settings")}
                onSettingsSaved={(nextSettings) => {
                  setSettings(nextSettings);
                  notify("success", "Homepage carousel published & synced to storefront.");
                }}
              />
            )
          )}

          {tab === "marquee" && (
            isTabLoading && !settings ? (
              <AdminSectionSkeleton label="Loading Announcement Marquee..." />
            ) : (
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
                onReload={() => reloadDomains("settings")}
                onSettingsSaved={(nextSettings) => {
                  setSettings(nextSettings);
                  notify("success", "Announcement marquee saved & synced.");
                }}
              />
            )
          )}

          {tab === "products" && (
            isTabLoading && !loadedDomains.products ? (
              <AdminSectionSkeleton label="Loading product catalog..." />
            ) : (
              <AdminProductsManager
                products={products}
                categories={categories}
                collections={collections}
                onReload={() => reloadDomains("products", "overview")}
                onProductSaved={(saved, isEdit) => {
                  setProducts((prev) =>
                    isEdit ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev],
                  );
                  void reloadDomains("overview");
                  notify("success", `Saved product "${saved.name}".`);
                }}
                onProductRemoved={(id, archived) => {
                  setProducts((prev) =>
                    archived
                      ? prev.map((p) => (p.id === id ? { ...p, isActive: false } : p))
                      : prev.filter((p) => p.id !== id),
                  );
                  void reloadDomains("overview");
                  notify(
                    "success",
                    archived ? "Product archived safely." : "Product permanently removed.",
                  );
                }}
              />
            )
          )}

          {tab === "wardrobe" && (
            isTabLoading && !loadedDomains.products ? (
              <AdminSectionSkeleton label="Loading Digital Wardrobe..." />
            ) : (
              <AdminWardrobeManager
                products={products}
                wardrobeTitle={String(settings?.wardrobeTitle || "THE TGD DIGITAL WARDROBE")}
                wardrobeSubtitle={String(
                  settings?.wardrobeSubtitle ||
                    "Explore silhouettes on the rail. Hover, slide, or tap any piece to bring it forward.",
                )}
                onReload={() => reloadDomains("products", "settings")}
                onProductUpdated={(saved) => {
                  setProducts((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
                  notify("success", `Updated wardrobe settings for "${saved.name}".`);
                }}
                onWardrobeReordered={(items) => {
                  const patchMap = new Map(items.map((it) => [it.id, it]));
                  setProducts((prev) =>
                    prev.map((p) => {
                      const patch = patchMap.get(p.id);
                      return patch
                        ? {
                            ...p,
                            wardrobeOrder: patch.wardrobeOrder,
                            ...(typeof patch.isWardrobeItem === "boolean"
                              ? { isWardrobeItem: patch.isWardrobeItem }
                              : {}),
                          }
                        : p;
                    }),
                  );
                }}
                onSettingsSaved={(nextSettings) => {
                  setSettings(nextSettings);
                  notify("success", "Wardrobe copy synced to storefront.");
                }}
              />
            )
          )}

          {tab === "categories" && (
            isTabLoading && !loadedDomains.categories ? (
              <AdminSectionSkeleton label="Loading Categories & Collections..." />
            ) : (
              <AdminCategoriesCollectionsManager
                categories={categories}
                collections={collections}
                onReload={() => reloadDomains("categories", "collections")}
                onCategorySaved={(cat, isEdit) => {
                  setCategories((prev) =>
                    isEdit ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat],
                  );
                  notify("success", `Category "${cat.name}" saved.`);
                }}
                onCategoryDeleted={(id, archivedCat) => {
                  setCategories((prev) =>
                    archivedCat
                      ? prev.map((c) => (c.id === id ? archivedCat : c))
                      : prev.filter((c) => c.id !== id),
                  );
                  notify("success", archivedCat ? "Category archived." : "Category deleted.");
                }}
                onCollectionSaved={(col, isEdit) => {
                  setCollections((prev) =>
                    isEdit ? prev.map((c) => (c.id === col.id ? col : c)) : [...prev, col],
                  );
                  notify("success", `Collection "${col.name}" saved.`);
                }}
                onCollectionDeleted={(id) => {
                  setCollections((prev) => prev.filter((c) => c.id !== id));
                  notify("success", "Collection deleted.");
                }}
              />
            )
          )}

          {tab === "orders" && (
            isTabLoading && !loadedDomains.orders ? (
              <AdminSectionSkeleton label="Loading Orders & Returns..." />
            ) : (
              <AdminOrdersManager
                orders={orders}
                onReload={() => reloadDomains("orders", "overview")}
                onOrderUpdated={(updatedOrder) => {
                  setOrders((prev) =>
                    prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)),
                  );
                  void reloadDomains("overview");
                  notify("success", `Order ${updatedOrder.orderNumber} updated.`);
                }}
              />
            )
          )}

          {tab === "customers" && (
            isTabLoading && !loadedDomains.customers ? (
              <AdminSectionSkeleton label="Loading customer accounts..." />
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-bold text-xl text-[#07111F]">
                      Customers ({customers.length})
                    </h2>
                    <p className="text-xs text-[#7D8795]">
                      Registered storefront accounts and order participation.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-[#7D8795] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search name, email, or phone..."
                      className="tgd-input w-full pl-9 pr-3 py-2"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-white border border-[#E4EAF2] overflow-x-auto shadow-[0_1px_2px_rgba(7,17,31,0.03)]">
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
                      {filteredCustomers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="p-8 text-center text-[#7D8795]">
                            {customers.length === 0
                              ? "No registered customer accounts yet."
                              : "No customers match your search."}
                          </td>
                        </tr>
                      ) : (
                        filteredCustomers.map((c) => {
                          const busy = Boolean(busyRowIds[`cust:${c.id}`]);
                          return (
                            <tr key={c.id} className="hover:bg-[#F5F8FC]/70 transition-colors">
                              <td className="p-3.5">
                                <p className="font-semibold text-[#07111F]">{c.name}</p>
                                <p className="text-[#7D8795]">{c.email}</p>
                              </td>
                              <td className="p-3.5">{c.phone || "—"}</td>
                              <td className="p-3.5 font-semibold tabular-nums">{c.orders.length}</td>
                              <td className="p-3.5">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                    c.isActive
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      : "bg-red-50 text-red-700 border border-red-200"
                                  }`}
                                >
                                  {c.isActive ? "Active" : "Suspended"}
                                </span>
                              </td>
                              <td className="p-3.5 text-right">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={async () => {
                                    const nextState = !c.isActive;
                                    setBusyRowIds((p) => ({ ...p, [`cust:${c.id}`]: true }));
                                    setCustomers((prev) =>
                                      prev.map((row) =>
                                        row.id === c.id ? { ...row, isActive: nextState } : row,
                                      ),
                                    );
                                    try {
                                      const res = await fetch("/api/admin/customers", {
                                        method: "PATCH",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ id: c.id, isActive: nextState }),
                                      });
                                      const data = await res.json();
                                      if (!res.ok || !data?.ok) {
                                        throw new Error(data?.error || "Update failed.");
                                      }
                                      notify(
                                        "success",
                                        `${c.email} ${nextState ? "activated" : "suspended"}.`,
                                      );
                                    } catch (err) {
                                      setCustomers((prev) =>
                                        prev.map((row) =>
                                          row.id === c.id ? { ...row, isActive: c.isActive } : row,
                                        ),
                                      );
                                      notify(
                                        "error",
                                        err instanceof Error ? err.message : "Could not update customer.",
                                      );
                                    } finally {
                                      setBusyRowIds((p) => {
                                        const next = { ...p };
                                        delete next[`cust:${c.id}`];
                                        return next;
                                      });
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E4EAF2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1677FF] hover:border-[#1677FF] disabled:opacity-50 cursor-pointer"
                                >
                                  {busy && <Loader2 className="w-3 h-3 animate-spin" />}
                                  {c.isActive ? "Suspend" : "Activate"}
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}

          {tab === "coupons" && (
            isTabLoading && !loadedDomains.coupons ? (
              <AdminSectionSkeleton label="Loading coupons..." />
            ) : (
              <AdminCouponsManager
                coupons={coupons}
                onCouponsChange={setCoupons}
                onNotify={notify}
              />
            )
          )}

          {tab === "theme" && (
            isTabLoading && !settings ? (
              <AdminSectionSkeleton label="Loading Theme Customizer..." />
            ) : (
              <AdminThemeCustomizer
                initialTheme={settings?.themeConfig as Partial<ThemeConfigData> | null | undefined}
                onReload={() => reloadDomains("settings")}
                onSettingsSaved={(nextSettings) => {
                  setSettings(nextSettings);
                  notify("success", "Theme published across the storefront.");
                }}
              />
            )
          )}

          {tab === "settings" && (
            isTabLoading || !settings ? (
              <AdminSectionSkeleton label="Loading Store Settings..." />
            ) : (
              <AdminSettingsManager
                initialSettings={settings as never}
                products={products.map((p) => ({ id: p.id, name: p.name }))}
                onReload={() => reloadDomains("settings")}
                onSettingsSaved={(nextSettings) => {
                  setSettings(nextSettings);
                  notify("success", "Store settings saved & synchronized.");
                }}
              />
            )
          )}

          {tab === "policies" && (
            isTabLoading && !loadedDomains.policies ? (
              <AdminSectionSkeleton label="Loading Legal Policies..." />
            ) : (
              <AdminPoliciesManager
                policies={policies}
                onReload={() => reloadDomains("policies")}
                onPolicySaved={(saved) => {
                  setPolicies((prev) =>
                    prev.map((p) => (p.slug === saved.slug ? saved : p)),
                  );
                  notify("success", `Published "${saved.title}".`);
                }}
              />
            )
          )}

          {tab === "inbox" && (
            isTabLoading && !loadedDomains.messages ? (
              <AdminSectionSkeleton label="Loading Enquiries & Reviews..." />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-4">
                  <h2 className="font-bold text-lg text-[#07111F]">
                    Contact Enquiries ({messages.length})
                  </h2>
                  {messages.length === 0 ? (
                    <p className="text-xs text-[#7D8795]">No contact enquiries yet.</p>
                  ) : (
                    <div className="space-y-3 text-xs">
                      {messages.map((m) => {
                        const busy = Boolean(busyRowIds[`msg:${m.id}`]);
                        return (
                          <div
                            key={m.id}
                            className="rounded-xl border border-[#E4EAF2] bg-[#F5F8FC]/60 p-4 space-y-1.5"
                          >
                            <div className="flex justify-between gap-2">
                              <span className="font-bold text-[#07111F]">
                                {m.subject} ({m.category})
                              </span>
                              <span className="rounded-full bg-[#1677FF]/10 text-[#1677FF] px-2.5 py-0.5 text-[10px] font-semibold uppercase">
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
                                disabled={busy}
                                onClick={async () => {
                                  setBusyRowIds((p) => ({ ...p, [`msg:${m.id}`]: true }));
                                  setMessages((prev) =>
                                    prev.map((row) =>
                                      row.id === m.id ? { ...row, status: "RESOLVED" } : row,
                                    ),
                                  );
                                  try {
                                    const res = await fetch("/api/admin/messages", {
                                      method: "PATCH",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ id: m.id, status: "RESOLVED" }),
                                    });
                                    if (!res.ok) throw new Error("Failed to mark resolved.");
                                    void reloadDomains("overview");
                                    notify("success", "Enquiry marked resolved.");
                                  } catch {
                                    setMessages((prev) =>
                                      prev.map((row) =>
                                        row.id === m.id ? { ...row, status: m.status } : row,
                                      ),
                                    );
                                    notify("error", "Could not update enquiry status.");
                                  } finally {
                                    setBusyRowIds((p) => {
                                      const next = { ...p };
                                      delete next[`msg:${m.id}`];
                                      return next;
                                    });
                                  }
                                }}
                                className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline pt-1 disabled:opacity-50 cursor-pointer"
                              >
                                {busy && <Loader2 className="w-3 h-3 animate-spin" />}
                                Mark Resolved
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-4">
                  <h2 className="font-bold text-lg text-[#07111F]">
                    Newsletter List ({subscribers.length})
                  </h2>
                  <div className="divide-y divide-[#E4EAF2] text-xs max-h-96 overflow-y-auto">
                    {subscribers.map((s) => (
                      <div key={s.id} className="py-2.5 flex justify-between gap-2">
                        <span className="truncate">{s.email}</span>
                        <span className="text-[#7D8795] whitespace-nowrap">
                          {formatDateIN(s.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-12 rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-4">
                  <h2 className="font-bold text-lg text-[#07111F]">
                    Product Reviews ({reviews.length})
                  </h2>
                  {reviews.length === 0 ? (
                    <p className="text-xs text-[#7D8795]">No customer reviews submitted yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {reviews.map((rv) => {
                        const busy = Boolean(busyRowIds[`rev:${rv.id}`]);
                        return (
                          <div
                            key={rv.id}
                            className="rounded-xl border border-[#E4EAF2] p-4 space-y-1.5"
                          >
                            <div className="flex justify-between gap-2">
                              <span className="font-bold text-[#07111F]">
                                {rv.customerName} · {rv.rating}/5{" "}
                                {rv.product?.name ? `— ${rv.product.name}` : ""}
                              </span>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  const nextApproved = !rv.isApproved;
                                  setBusyRowIds((p) => ({ ...p, [`rev:${rv.id}`]: true }));
                                  setReviews((prev) =>
                                    prev.map((row) =>
                                      row.id === rv.id
                                        ? { ...row, isApproved: nextApproved }
                                        : row,
                                    ),
                                  );
                                  try {
                                    const res = await fetch("/api/admin/reviews", {
                                      method: "PATCH",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ id: rv.id, isApproved: nextApproved }),
                                    });
                                    if (!res.ok) throw new Error("Update failed.");
                                    notify(
                                      "success",
                                      `Review ${nextApproved ? "approved" : "hidden"} & storefront synced.`,
                                    );
                                  } catch {
                                    setReviews((prev) =>
                                      prev.map((row) =>
                                        row.id === rv.id
                                          ? { ...row, isApproved: rv.isApproved }
                                          : row,
                                      ),
                                    );
                                    notify("error", "Could not update review visibility.");
                                  } finally {
                                    setBusyRowIds((p) => {
                                      const next = { ...p };
                                      delete next[`rev:${rv.id}`];
                                      return next;
                                    });
                                  }
                                }}
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase cursor-pointer disabled:opacity-50 ${
                                  rv.isApproved
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-amber-50 text-amber-800 border border-amber-200"
                                }`}
                              >
                                {rv.isApproved ? "Approved" : "Hidden"}
                              </button>
                            </div>
                            <p className="text-[#171B23]">{rv.comment}</p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )
          )}

          {tab === "team" && admin.role === "SUPER_ADMIN" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-5">
                <div>
                  <h2 className="font-bold text-lg text-[#07111F]">Admin Team &amp; Allowlist</h2>
                  <p className="text-xs text-[#7D8795]">
                    Authorize admins with password or OAuth access for Control Center login.
                  </p>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (savingAdminTeam) return;
                    setSavingAdminTeam(true);
                    try {
                      const res = await fetch("/api/admin/admins", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          name: newAdminName,
                          email: newAdminEmail,
                          password: newAdminPassword,
                          role: newAdminRole,
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok || !data?.ok || !data.admin) {
                        notify("error", data?.error || "Could not save admin access.");
                        return;
                      }
                      setAdminTeam((prev) => {
                        const idx = prev.findIndex((m) => m.id === data.admin.id);
                        return idx >= 0
                          ? prev.map((m) => (m.id === data.admin.id ? data.admin : m))
                          : [...prev, data.admin];
                      });
                      setNewAdminName("");
                      setNewAdminEmail("");
                      setNewAdminPassword("");
                      notify("success", `Saved admin access for ${data.admin.email}.`);
                    } catch {
                      notify("error", "Network error saving admin user.");
                    } finally {
                      setSavingAdminTeam(false);
                    }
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
                    onChange={(e) =>
                      setNewAdminRole(e.target.value as "ADMIN" | "CUSTOMER_SUPPORT" | "SUPER_ADMIN")
                    }
                    className="tgd-input w-full px-3 py-2"
                  >
                    <option value="ADMIN">ADMIN</option>
                    <option value="CUSTOMER_SUPPORT">CUSTOMER_SUPPORT</option>
                    <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                  </select>
                  <button
                    type="submit"
                    disabled={savingAdminTeam}
                    className="w-full rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white py-2.5 font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {savingAdminTeam && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {savingAdminTeam ? "Saving Access..." : "Save Admin Access"}
                  </button>
                </form>

                <div className="divide-y divide-[#E4EAF2] text-xs pt-2">
                  {adminTeam.map((member) => {
                    const busy = Boolean(busyRowIds[`adm:${member.id}`]);
                    return (
                      <div
                        key={member.id}
                        className="py-3 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold text-[#07111F]">{member.name}</p>
                          <p className="text-[#7D8795]">
                            {member.email} · {member.role}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            const nextActive = !member.isActive;
                            setBusyRowIds((p) => ({ ...p, [`adm:${member.id}`]: true }));
                            setAdminTeam((prev) =>
                              prev.map((m) =>
                                m.id === member.id ? { ...m, isActive: nextActive } : m,
                              ),
                            );
                            try {
                              const res = await fetch("/api/admin/admins", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ id: member.id, isActive: nextActive }),
                              });
                              const data = await res.json();
                              if (!res.ok || !data?.ok) {
                                throw new Error(data?.error || "Update failed.");
                              }
                              notify(
                                "success",
                                `${member.email} ${nextActive ? "activated" : "suspended"}.`,
                              );
                            } catch (err) {
                              setAdminTeam((prev) =>
                                prev.map((m) =>
                                  m.id === member.id ? { ...m, isActive: member.isActive } : m,
                                ),
                              );
                              notify(
                                "error",
                                err instanceof Error ? err.message : "Could not update admin status.",
                              );
                            } finally {
                              setBusyRowIds((p) => {
                                const next = { ...p };
                                delete next[`adm:${member.id}`];
                                return next;
                              });
                            }
                          }}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                            member.isActive
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-red-50 text-red-700 border border-red-200"
                          }`}
                        >
                          {member.isActive ? "Active" : "Suspended"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-bold text-lg text-[#07111F]">
                      Security &amp; Critical Audit Trail ({auditTotal})
                    </h2>
                    <p className="text-xs text-[#7D8795]">
                      Paginated compact trail preserving authentication, order, refund, and critical settings changes.
                    </p>
                  </div>

                  <div className="inline-flex rounded-lg bg-[#F5F8FC] border border-[#E4EAF2] p-1 text-xs font-semibold">
                    {(["critical", "all"] as const).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => {
                          setAuditScope(sc);
                          void fetchAuditPage(1, sc);
                        }}
                        className={`px-3 py-1 rounded-md capitalize cursor-pointer ${
                          auditScope === sc
                            ? "bg-[#07111F] text-white"
                            : "text-[#7D8795] hover:text-[#07111F]"
                        }`}
                      >
                        {sc === "critical" ? "Critical Events" : "All Events"}
                      </button>
                    ))}
                  </div>
                </div>

                {loadingAudit ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#7D8795]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#1677FF]" /> Loading audit records...
                  </div>
                ) : auditLogs.length === 0 ? (
                  <p className="text-xs text-[#7D8795] py-4">
                    No matching audit entries recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E4EAF2] text-xs">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="py-3 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#07111F]">{log.summary}</p>
                          <p className="text-[#7D8795] mt-0.5">
                            <span className="font-medium text-[#1677FF]">{log.action}</span> ·{" "}
                            {log.entityType} · {log.adminEmail}
                          </p>
                        </div>
                        <span className="text-[11px] text-[#7D8795] whitespace-nowrap">
                          {formatDateIN(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {auditTotalPages > 1 && (
                  <div className="pt-3 border-t border-[#E4EAF2] flex items-center justify-between text-xs">
                    <span className="text-[#7D8795]">
                      Page {auditPage} of {auditTotalPages}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={auditPage <= 1 || loadingAudit}
                        onClick={() => void fetchAuditPage(auditPage - 1, auditScope)}
                        className="rounded-lg border border-[#E4EAF2] px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={auditPage >= auditTotalPages || loadingAudit}
                        onClick={() => void fetchAuditPage(auditPage + 1, auditScope)}
                        className="rounded-lg border border-[#E4EAF2] px-3 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
