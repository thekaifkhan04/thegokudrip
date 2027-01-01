"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, ShieldCheck, UserCheck } from "lucide-react";

const noopSubscribe = () => () => {};

const ADMIN_OAUTH_ERRORS: Record<string, string> = {
  admin_not_authorized:
    "Your OAuth account is not on the active Admin allowlist. Ask a Super Admin to authorize your email.",
  oauth_cancelled: "OAuth sign-in was cancelled.",
  invalid_oauth_state: "Your OAuth sign-in state expired. Please try again.",
  email_not_verified: "Only verified OAuth emails are permitted for Admin access.",
  oauth_account_conflict: "This OAuth identity is already linked to a different admin record.",
  database_unavailable: "Database is temporarily unavailable.",
  oauth_exchange_failed: "Unable to verify OAuth credentials with the provider.",
};

export function AdminLoginView({ onSuccess }: { onSuccess: () => void }) {
  const [providers, setProviders] = useState<{ google: boolean; github: boolean }>({
    google: false,
    github: false,
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const isLocal = useSyncExternalStore(
    noopSubscribe,
    () => window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1",
    () => false,
  );
  const [demoLoading, setDemoLoading] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) {
      Promise.resolve().then(() => {
        setError(ADMIN_OAUTH_ERRORS[err] || "Admin OAuth authentication failed.");
      });
    }

    fetch("/api/auth/providers")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.providers) setProviders(data.providers);
      })
      .catch(() => {});
  }, []);

  const validate = () => {
    const next: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      next.email = "Enter a valid administrator email address.";
    }
    if (!password || password.length < 8) {
      next.password = "Password must be at least 8 characters.";
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Invalid admin email or password.");
        return;
      }
      onSuccess();
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError("");
    setDemoLoading(true);
    try {
      const res = await fetch("/api/admin/auth/demo", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Failed to start demo admin session.");
        return;
      }
      onSuccess();
    } catch {
      setError("Network error while starting demo admin session.");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07111F] text-white flex items-center justify-center px-4 py-12">
      {/* Subtle Blue Accent Ambient Lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[720px] h-[420px] rounded-full bg-[#1677FF]/20 blur-[130px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-44 right-1/4 w-[480px] h-[340px] rounded-full bg-[#318BFF]/12 blur-[120px]"
      />

      <div className="relative z-10 w-full max-w-[440px] space-y-6 tgd-admin-panel-enter">
        {/* Brand Identity Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative w-10 h-10 rounded-xl bg-[#1677FF]/15 border border-[#318BFF]/35 p-1.5 flex items-center justify-center shadow-sm">
              <Image
                src="/brand/tgd-hair-logo-white.png"
                alt="THE GOKU DRIP"
                width={28}
                height={28}
                priority
                className="object-contain"
              />
            </div>
            <div>
              <p className="font-display text-xs font-bold tracking-[0.18em] text-white">
                THE GOKU DRIP
              </p>
              <p className="text-[11px] text-[#A9D3FF]/80 font-medium">
                Admin Control Center
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#318BFF]/35 bg-[#1677FF]/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A9D3FF]">
            <Lock className="w-3 h-3" /> Secured
          </span>
        </div>

        {/* Clean SaaS Login Card */}
        <div className="rounded-2xl bg-[#0B172B]/90 backdrop-blur-xl border border-white/12 shadow-[0_24px_80px_rgba(0,0,0,0.55)] p-7 sm:p-9 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-[0.04em] text-white">
              WELCOME BACK.
            </h1>
            <p className="text-sm text-slate-300">
              Sign in to your administration workspace.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/12 border border-red-400/35 px-4 py-3 text-xs font-medium text-red-200 leading-relaxed"
            >
              {error}
            </div>
          )}

          <form onSubmit={handlePasswordLogin} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-xs font-semibold tracking-wide text-slate-200"
              >
                Email address
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                }}
                placeholder="name@thegokudrip.com"
                className={`w-full rounded-xl bg-[#07111F]/90 border px-3.5 py-3 text-sm text-white placeholder:text-slate-500 outline-none transition-all ${
                  fieldErrors.email
                    ? "border-red-400 focus:ring-2 focus:ring-red-400/25"
                    : "border-white/15 focus:border-[#318BFF] focus:ring-2 focus:ring-[#1677FF]/25"
                }`}
              />
              {fieldErrors.email && (
                <p className="text-[11px] font-medium text-red-300">{fieldErrors.email}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold tracking-wide text-slate-200"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                  }}
                  placeholder="Enter your password"
                  className={`w-full rounded-xl bg-[#07111F]/90 border px-3.5 py-3 pr-11 text-sm text-white placeholder:text-slate-500 outline-none transition-all ${
                    fieldErrors.password
                      ? "border-red-400 focus:ring-2 focus:ring-red-400/25"
                      : "border-white/15 focus:border-[#318BFF] focus:ring-2 focus:ring-[#1677FF]/25"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 px-3.5 flex items-center text-slate-400 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="text-[11px] font-medium text-red-300">{fieldErrors.password}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-xl bg-[#1677FF] hover:bg-[#318BFF] active:scale-[0.99] text-white py-3 px-4 text-sm font-semibold transition-all shadow-[0_10px_28px_rgba(22,119,255,0.35)] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing In...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Sign In
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {(providers.google || providers.github) && (
            <div className="pt-3 border-t border-white/10 space-y-2.5">
              <p className="text-[11px] text-center font-medium uppercase tracking-[0.14em] text-slate-400">
                Or continue with
              </p>
              <div className="grid grid-cols-1 gap-2">
                {providers.google && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a
                      href="/api/auth/oauth/google?scope=admin&next=/admin"
                      className="w-full rounded-xl border border-white/15 hover:border-[#318BFF] hover:bg-white/5 text-white py-2.5 px-4 text-xs font-semibold transition-colors flex items-center justify-center gap-2"
                    >
                      Continue with Google
                    </a>
                  </>
                )}
                {providers.github && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a
                      href="/api/auth/oauth/github?scope=admin&next=/admin"
                      className="w-full rounded-xl border border-white/15 hover:border-[#318BFF] hover:bg-white/5 text-white py-2.5 px-4 text-xs font-semibold transition-colors flex items-center justify-center gap-2"
                    >
                      Continue with GitHub
                    </a>
                  </>
                )}
              </div>
            </div>
          )}

          {isLocal && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={demoLoading}
                className="w-full rounded-xl border border-white/15 hover:border-[#318BFF] hover:bg-white/5 text-slate-200 py-2.5 px-4 text-xs font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {demoLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 text-[#318BFF]" />
                )}
                {demoLoading ? "Starting Local Session..." : "Demo Admin (Localhost Only)"}
              </button>
            </div>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-400">
          Protected administrator gateway · Encrypted JWT cookie session
        </p>
      </div>
    </div>
  );
}
