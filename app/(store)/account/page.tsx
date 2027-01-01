"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Heart,
  LogOut,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingBag,
  User,
} from "lucide-react";
import { useStore } from "@/store/store-context";
import { formatDateIN, formatINR } from "@/lib/utils/format";

interface AccountProfileData {
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    avatarUrl?: string | null;
  };
  addresses: {
    id: string;
    fullName: string;
    phone: string;
    houseNumber: string;
    street: string;
    city: string;
    state: string;
    pinCode: string;
    isDefault?: boolean;
  }[];
  orders: {
    id: string;
    orderNumber: string;
    totalAmount: number;
    paymentStatus: string;
    fulfillmentStatus: string;
    trackingNumber: string | null;
    courierName: string | null;
    createdAt: string;
    items: {
      id: string;
      productName: string;
      size: string;
      quantity: number;
      totalPrice: number;
    }[];
  }[];
}

const OAUTH_ERRORS: Record<string, string> = {
  oauth_cancelled: "Sign-in was cancelled before completion.",
  invalid_oauth_state: "Your sign-in session expired. Please try again.",
  email_not_verified: "Your OAuth account email must be verified before signing in.",
  account_disabled: "This account has been deactivated. Contact customer support.",
  database_unavailable: "Database is temporarily unavailable. Please try again shortly.",
  oauth_exchange_failed: "Could not complete OAuth verification. Please try again.",
};

const DEMO_ACCOUNT_PROFILE: AccountProfileData = {
  user: {
    id: "demo-user-1",
    name: "Goku Demo",
    email: "demo@thegokudrip.com",
    phone: "+91 98765 43210",
  },
  addresses: [
    {
      id: "demo-addr-1",
      fullName: "Goku Demo",
      phone: "+91 98765 43210",
      houseNumber: "42B, Sector 18",
      street: "Cyber Hub Road",
      city: "Gurugram",
      state: "Haryana",
      pinCode: "122002",
      isDefault: true,
    },
    {
      id: "demo-addr-2",
      fullName: "Goku Demo (Studio)",
      phone: "+91 98765 43210",
      houseNumber: "19, Indiranagar 100ft Rd",
      street: "HAL 2nd Stage",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560038",
      isDefault: false,
    },
  ],
  orders: [
    {
      id: "demo-ord-1",
      orderNumber: "TGD-2026-8412",
      totalAmount: 2298,
      paymentStatus: "PAID",
      fulfillmentStatus: "DELIVERED",
      trackingNumber: "SR948201948IN",
      courierName: "Shiprocket Express",
      createdAt: "2026-12-12T10:30:00.000Z",
      items: [
        {
          id: "demo-item-1",
          productName: "Goku Ronin Streetwear Tee - Limited Edition",
          size: "L",
          quantity: 1,
          totalPrice: 899,
        },
        {
          id: "demo-item-2",
          productName: "Performance Wide-Leg Trouser",
          size: "M (30-32)",
          quantity: 1,
          totalPrice: 1399,
        },
      ],
    },
    {
      id: "demo-ord-2",
      orderNumber: "TGD-2026-8590",
      totalAmount: 1199,
      paymentStatus: "PAID",
      fulfillmentStatus: "PROCESSING",
      trackingNumber: null,
      courierName: null,
      createdAt: "2026-12-19T16:15:00.000Z",
      items: [
        {
          id: "demo-item-3",
          productName: "Apex Compression Long Sleeve",
          size: "M",
          quantity: 1,
          totalPrice: 1199,
        },
      ],
    },
  ],
};

export default function AccountPage() {
  const { cartCount, wishlistIds, setIsCartOpen } = useStore();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<AccountProfileData | null>(null);
  const [isLocalhost, setIsLocalhost] = useState(false);
  const [activeTab, setActiveTab] = useState<"orders" | "addresses" | "profile">("orders");
  const [providers, setProviders] = useState<{ google: boolean; github: boolean }>({
    google: true,
    github: false,
  });
  const [oauthError, setOauthError] = useState("");

  useEffect(() => {
    let active = true;
    const host = window.location.hostname;
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    Promise.resolve().then(() => {
      if (!active) return;
      setIsLocalhost(host === "localhost" || host === "127.0.0.1");
      if (err) {
        setOauthError(OAUTH_ERRORS[err] || "Unable to sign in with OAuth.");
      }
    });

    Promise.all([
      fetch("/api/account/profile").then((res) => (res.ok ? res.json() : null)),
      fetch("/api/auth/providers").then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([profileData, providerData]) => {
        if (!active) return;
        const isLocal = host === "localhost" || host === "127.0.0.1";
        if (profileData) {
          setProfile(profileData);
        } else if (isLocal && window.localStorage.getItem("tgd_demo_user") === "true") {
          setProfile(DEMO_ACCOUNT_PROFILE);
        } else {
          setProfile(null);
        }
        if (providerData?.providers) {
          setProviders(providerData.providers);
        }
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    try {
      window.localStorage.removeItem("tgd_demo_user");
      window.dispatchEvent(new Event("tgd:auth-changed"));
    } catch {
      // ignore
    }
    setProfile(null);
  };

  if (loading) {
    return (
      <div className="bg-white min-h-[70vh] flex items-center justify-center px-5">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#7D8795]">
          Loading Account...
        </p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="bg-white text-[#07111F] min-h-[78vh]">
        <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-8 sm:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#E4EAF2] overflow-hidden">
            {/* Left: Dark Editorial Visual Panel */}
            <div className="lg:col-span-6 relative min-h-[320px] lg:min-h-[580px] bg-black text-white flex flex-col justify-between p-8 sm:p-12 overflow-hidden">
              <Image
                src="/images/collections/col-latest-drops.jpg"
                alt="THE GOKU DRIP Member Access"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-center opacity-70"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/45 to-black/35"
              />

              <div className="relative z-10 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/65">
                  TGD / Member Portal
                </span>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/50">
                  Archive Access
                </span>
              </div>

              <div className="relative z-10 space-y-4 max-w-md pt-16">
                <h2 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em] leading-[1.02]">
                  Built For The Grind.
                </h2>
                <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                  Track every drop, manage saved delivery addresses, and sync your wishlist across devices.
                </p>
                <div className="pt-2 flex flex-wrap gap-x-6 gap-y-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/65">
                  <span>01 · Order Tracking</span>
                  <span>02 · Saved Addresses</span>
                  <span>03 · Synced Wishlist</span>
                </div>
              </div>
            </div>

            {/* Right: Minimal Sign-In Card */}
            <div className="lg:col-span-6 bg-white p-8 sm:p-12 lg:p-16 flex flex-col justify-center">
              <div className="w-full max-w-sm mx-auto space-y-7">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
                    Account Access
                  </p>
                  <h1 className="font-display font-bold text-2xl sm:text-3xl uppercase tracking-[0.04em] text-[#07111F]">
                    Sign In
                  </h1>
                  <p className="text-xs sm:text-[13px] text-[#7D8795] mt-2 leading-relaxed">
                    Sign in securely with one click or preview the dashboard with Demo User.
                  </p>
                </div>

                {oauthError && (
                  <div className="rounded-none bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                    {oauthError}
                  </div>
                )}

                <div className="space-y-3">
                  {providers.google && (
                    // eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth init route performs an external 302 redirect and must bypass Next.js client routing
                    <a
                      href="/api/auth/oauth/google?scope=customer&next=/account"
                      className="w-full h-12 rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 px-5 text-xs font-bold uppercase tracking-[0.14em] flex items-center justify-center gap-2.5 transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" /> Continue with Google
                    </a>
                  )}
                  {providers.github && (
                    // eslint-disable-next-line @next/next/no-html-link-for-pages -- OAuth init route performs an external 302 redirect and must bypass Next.js client routing
                    <a
                      href="/api/auth/oauth/github?scope=customer&next=/account"
                      className="w-full h-12 rounded-none border border-[#E4EAF2] bg-white text-[#07111F] hover:border-[#07111F] px-5 text-xs font-bold uppercase tracking-[0.14em] flex items-center justify-center gap-2.5 transition-colors"
                    >
                      Continue with GitHub
                    </a>
                  )}
                  {!providers.google && !providers.github && (
                    <div className="rounded-none bg-[#F5F8FC] border border-[#E4EAF2] border-t-2 border-t-[#07111F] p-5 space-y-2">
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795]">
                        Coming Soon
                      </p>
                      <p className="font-display text-sm font-bold uppercase tracking-[0.06em] text-[#07111F]">
                        Account Sign-In Opening Soon
                      </p>
                      <p className="text-xs text-[#7D8795] leading-relaxed">
                        We&apos;re preparing our first official drop. Member sign-in, saved
                        addresses, and order history will unlock as soon as shopping begins.
                      </p>
                    </div>
                  )}
                  {isLocalhost && (
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          window.localStorage.setItem("tgd_demo_user", "true");
                          window.dispatchEvent(new Event("tgd:auth-changed"));
                        } catch {
                          // ignore
                        }
                        setProfile(DEMO_ACCOUNT_PROFILE);
                      }}
                      className="w-full h-12 rounded-none border border-[#07111F] bg-white text-[#07111F] hover:bg-[#07111F] hover:text-white px-5 text-xs font-bold uppercase tracking-[0.14em] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <User className="w-4 h-4" /> Demo User
                    </button>
                  )}
                </div>

                <div className="pt-5 border-t border-[#E4EAF2] flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.1em] text-[#7D8795]">
                  <Link href="/track-order" className="hover:text-[#07111F] transition-colors">
                    Track Order
                  </Link>
                  <Link href="/wishlist" className="hover:text-[#07111F] transition-colors">
                    Wishlist ({wishlistIds.length})
                  </Link>
                  <Link href="/shop" className="hover:text-[#07111F] transition-colors">
                    Shop All
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const userInitials = profile.user.name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="bg-white text-[#07111F] min-h-[75vh]">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 py-8 sm:py-12 space-y-8">
        {/* Dark Editorial Member Banner + Interactive 4-Column Stat Strip */}
        <div className="bg-[#07111F] text-white p-6 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-white text-[#07111F] font-display font-bold text-lg flex items-center justify-center flex-shrink-0">
                {userInitials || "TG"}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/55 mb-1">
                  Member Dashboard · {profile.user.email}
                </p>
                <h1 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl uppercase tracking-[0.04em]">
                  {profile.user.name}
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="self-start sm:self-auto h-10 px-5 rounded-none border border-white/25 text-white hover:bg-white hover:text-[#07111F] text-[11px] font-bold uppercase tracking-[0.12em] inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign Out
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-white/15 pt-6 gap-6">
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className="text-left group cursor-pointer"
            >
              <div className="flex items-center justify-between text-white/50 group-hover:text-white transition-colors mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em]">Orders</span>
                <Package className="w-4 h-4" />
              </div>
              <p className="font-display font-bold text-2xl sm:text-3xl text-white tabular-nums">
                {profile.orders.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("addresses")}
              className="text-left group cursor-pointer"
            >
              <div className="flex items-center justify-between text-white/50 group-hover:text-white transition-colors mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em]">Addresses</span>
                <MapPin className="w-4 h-4" />
              </div>
              <p className="font-display font-bold text-2xl sm:text-3xl text-white tabular-nums">
                {profile.addresses.length}
              </p>
            </button>

            <Link href="/wishlist" className="text-left group block">
              <div className="flex items-center justify-between text-white/50 group-hover:text-white transition-colors mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em]">Wishlist</span>
                <Heart className="w-4 h-4" />
              </div>
              <p className="font-display font-bold text-2xl sm:text-3xl text-white tabular-nums">
                {wishlistIds.length}
              </p>
            </Link>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="text-left group cursor-pointer"
            >
              <div className="flex items-center justify-between text-white/50 group-hover:text-white transition-colors mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em]">In Bag</span>
                <ShoppingBag className="w-4 h-4" />
              </div>
              <p className="font-display font-bold text-2xl sm:text-3xl text-white tabular-nums">
                {cartCount}
              </p>
            </button>
          </div>
        </div>

        {/* Minimal Section Tabs */}
        <div className="flex items-center gap-6 border-b border-[#E4EAF2]">
          {[
            { id: "orders", label: `Orders (${profile.orders.length})` },
            { id: "addresses", label: `Addresses (${profile.addresses.length})` },
            { id: "profile", label: "Profile & Links" },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`relative pb-3 text-xs font-bold uppercase tracking-[0.14em] transition-colors cursor-pointer ${
                  active
                    ? "text-[#07111F] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-[#07111F]"
                    : "text-[#7D8795] hover:text-[#07111F]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {/* Tab 1: Orders */}
          {activeTab === "orders" && (
            <motion.div
              key="tab-orders"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              {profile.orders.length === 0 ? (
                <div className="border border-[#E4EAF2] bg-[#F5F8FC]/60 p-12 text-center space-y-4">
                  <p className="font-display font-bold text-lg uppercase tracking-[0.04em]">
                    No Orders Yet
                  </p>
                  <p className="text-sm text-[#7D8795]">
                    Your upcoming drops and order tracking details will appear here.
                  </p>
                  <Link
                    href="/shop"
                    className="inline-flex items-center gap-2 rounded-none bg-[#07111F] text-white px-6 py-3 text-xs font-bold uppercase tracking-[0.14em]"
                  >
                    Shop Collection <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {profile.orders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-none border border-[#E4EAF2] border-l-2 border-l-[#07111F] bg-white p-5 sm:p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4EAF2]">
                        <div>
                          <p className="font-display font-bold text-sm uppercase tracking-[0.04em]">
                            {order.orderNumber}
                          </p>
                          <p className="text-xs text-[#7D8795] mt-0.5">
                            {formatDateIN(order.createdAt)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <span className="rounded-none px-2.5 py-1 bg-[#F5F8FC] border border-[#E4EAF2] text-[11px] font-bold uppercase tracking-[0.08em]">
                            {order.fulfillmentStatus}
                          </span>
                          <span className="rounded-none px-2.5 py-1 bg-[#07111F] text-white text-[11px] font-bold uppercase tracking-[0.08em]">
                            {order.paymentStatus}
                          </span>
                          <span className="font-bold text-base tabular-nums ml-1">
                            {formatINR(order.totalAmount)}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs text-[#07111F]/80 space-y-1.5">
                        {order.items.map((item) => (
                          <div key={item.id} className="flex items-center justify-between gap-4">
                            <span>
                              {item.productName} ({item.size}) × {item.quantity}
                            </span>
                            <span className="font-semibold tabular-nums">
                              {formatINR(item.totalPrice)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {order.trackingNumber && (
                        <p className="text-xs font-semibold text-[#07111F] pt-2 border-t border-[#E4EAF2]">
                          Tracking: {order.courierName ? `${order.courierName} · ` : ""}
                          {order.trackingNumber}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Tab 2: Saved Addresses */}
          {activeTab === "addresses" && (
            <motion.div
              key="tab-addresses"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              {profile.addresses.length === 0 ? (
                <div className="border border-[#E4EAF2] bg-[#F5F8FC]/60 p-12 text-center space-y-3">
                  <p className="font-display font-bold text-lg uppercase tracking-[0.04em]">
                    No Saved Addresses
                  </p>
                  <p className="text-sm text-[#7D8795]">
                    Addresses used at checkout will automatically be saved to your account.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {profile.addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className={`border p-6 space-y-3 text-xs ${
                        addr.isDefault
                          ? "border-[#07111F] bg-[#F5F8FC]/50"
                          : "border-[#E4EAF2] bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E4EAF2]">
                        <span className="font-display font-bold text-xs uppercase tracking-[0.04em] text-[#07111F]">
                          {addr.fullName}
                        </span>
                        {addr.isDefault && (
                          <span className="bg-[#07111F] text-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em]">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="text-[#7D8795] leading-relaxed">
                        {addr.houseNumber}, {addr.street}
                        <br />
                        {addr.city}, {addr.state} — {addr.pinCode}
                      </p>
                      <p className="font-semibold text-[#07111F] pt-1">
                        {addr.phone}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* Tab 3: Profile & Quick Links */}
          {activeTab === "profile" && (
            <motion.div
              key="tab-profile"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              <div className="lg:col-span-6 border border-[#E4EAF2] p-6 sm:p-7 space-y-5 text-xs">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#7D8795]">
                  <User className="w-3.5 h-3.5" /> Account Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
                      Full Name
                    </span>
                    <span className="font-semibold text-sm text-[#07111F]">
                      {profile.user.name}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
                      Email Address
                    </span>
                    <span className="font-semibold text-sm text-[#07111F]">
                      {profile.user.email}
                    </span>
                  </div>
                  {profile.user.phone && (
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#7D8795] mb-1">
                        Phone
                      </span>
                      <span className="font-semibold text-sm text-[#07111F]">
                        {profile.user.phone}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 border border-[#E4EAF2] bg-[#F5F8FC]/60 p-6 sm:p-7 space-y-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#7D8795]">
                  Quick Actions
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { label: "Track Order", href: "/track-order" },
                    { label: "Wishlist", href: "/wishlist" },
                    { label: "Shop All Drops", href: "/shop" },
                    { label: "Contact Support", href: "/contact-us" },
                  ].map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className="group flex items-center justify-between border border-[#E4EAF2] bg-white px-4 py-3.5 text-xs font-bold uppercase tracking-[0.1em] text-[#07111F] hover:border-[#07111F] transition-colors"
                    >
                      <span>{link.label}</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </Link>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
