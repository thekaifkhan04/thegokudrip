"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut, Package, ShieldCheck, UserCheck } from "lucide-react";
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
    items: { id: string; productName: string; size: string; quantity: number; totalPrice: number }[];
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

export default function AccountPage() {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<AccountProfileData | null>(null);
  const [providers, setProviders] = useState<{ google: boolean; github: boolean }>({
    google: true,
    github: false,
  });
  const [oauthError, setOauthError] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) {
      setOauthError(OAUTH_ERRORS[err] || "Unable to sign in with OAuth.");
    }

    Promise.all([
      fetch("/api/account/profile").then((res) => (res.ok ? res.json() : null)),
      fetch("/api/auth/providers").then((res) => (res.ok ? res.json() : null)),
    ])
      .then(([profileData, providerData]) => {
        if (!active) return;
        setProfile(profileData);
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
    setProfile(null);
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-sm text-[var(--theme-muted)]">
        Loading account...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="bg-[var(--theme-surface)] min-h-[70vh] py-14 px-4">
        <div className="max-w-md mx-auto rounded-[20px] bg-[var(--theme-bg)] border border-[var(--theme-border)] p-8 space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--theme-primary)]">
              THE GOKU DRIP Account
            </p>
            <h1 className="tgd-display-page mt-1">Sign In with OAuth</h1>
            <p className="text-xs text-[var(--theme-muted)] mt-2 leading-relaxed">
              Access your saved addresses, wishlist sync, and order history securely without passwords.
            </p>
          </div>

          {oauthError && (
            <div className="rounded-[12px] bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
              {oauthError}
            </div>
          )}

          <div className="space-y-3">
            {providers.google && (
              <a
                href="/api/auth/oauth/google?scope=customer&next=/account"
                className="w-full tgd-btn-primary py-3.5 px-4 text-sm flex items-center justify-center gap-2.5"
              >
                <ShieldCheck className="w-4 h-4" /> Continue with Google
              </a>
            )}
            {providers.github && (
              <a
                href="/api/auth/oauth/github?scope=customer&next=/account"
                className="w-full tgd-btn-secondary py-3.5 px-4 text-sm flex items-center justify-center gap-2.5"
              >
                Continue with GitHub
              </a>
            )}
            {!providers.google && !providers.github && (
              <div className="rounded-[12px] bg-[var(--theme-surface)] border border-[var(--theme-border)] p-4 text-xs text-[var(--theme-muted)]">
                OAuth is not yet configured on this server. Add{" "}
                <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in{" "}
                <code>.env</code> to enable customer OAuth sign-in.
              </div>
            )}
          </div>

          <div className="text-xs text-[var(--theme-muted)] flex items-center justify-between pt-3 border-t border-[var(--theme-border)]">
            <span>Guest checkout remains available</span>
            <Link href="/track-order" className="underline hover:text-[var(--theme-primary)]">
              Track Guest Order
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[var(--theme-bg)] min-h-[70vh] py-12 px-4 sm:px-6 lg:px-10">
      <div className="max-w-5xl mx-auto space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--theme-border)]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-[var(--theme-surface)] border border-[var(--theme-border)] flex items-center justify-center">
              <UserCheck className="w-5 h-5 text-[var(--theme-primary)]" />
            </div>
            <div>
              <h1 className="tgd-display-page">{profile.user.name}</h1>
              <p className="text-xs text-[var(--theme-muted)]">{profile.user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="tgd-btn-secondary inline-flex items-center gap-2 px-4 py-2.5 text-xs"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>

        {/* Orders */}
        <div className="space-y-4">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Package className="w-5 h-5 text-[var(--theme-primary)]" /> Order History ({profile.orders.length})
          </h2>

          {profile.orders.length === 0 ? (
            <div className="rounded-[16px] border border-[var(--theme-border)] bg-[var(--theme-surface)] p-8 text-center space-y-3">
              <p className="text-sm text-[var(--theme-muted)]">You have not placed any orders yet.</p>
              <Link href="/shop" className="inline-block tgd-btn-primary px-5 py-2.5 text-xs">
                Shop Collection
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {profile.orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-[16px] border border-[var(--theme-border)] bg-[var(--theme-bg)] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--theme-border)]">
                    <div>
                      <p className="font-bold text-sm">{order.orderNumber}</p>
                      <p className="text-xs text-[var(--theme-muted)]">{formatDateIN(order.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-2.5 text-xs">
                      <span className="rounded-[8px] px-2.5 py-1 bg-[var(--theme-surface)] border border-[var(--theme-border)] font-semibold">
                        {order.fulfillmentStatus}
                      </span>
                      <span className="rounded-[8px] px-2.5 py-1 bg-[#07111F] text-white font-semibold">
                        {order.paymentStatus}
                      </span>
                      <span className="font-bold text-base">
                        {formatINR(order.totalAmount)}
                      </span>
                    </div>
                  </div>
                  <div className="text-xs space-y-1">
                    {order.items.map((item) => (
                      <p key={item.id}>
                        {item.productName} ({item.size}) × {item.quantity} — {formatINR(item.totalPrice)}
                      </p>
                    ))}
                  </div>
                  {order.trackingNumber && (
                    <p className="text-xs text-[var(--theme-primary)] font-semibold">
                      Tracking: {order.courierName ? `${order.courierName} · ` : ""}
                      {order.trackingNumber}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
