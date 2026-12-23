"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { Eye, EyeOff, Lock, ShieldCheck, UserCheck } from "lucide-react";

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

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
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
      setError("Network error while signing in.");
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
    <div className="min-h-screen bg-[#07111F] text-white flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full rounded-none bg-black border border-white/15 border-t-2 border-t-white p-8 sm:p-10 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-none bg-white text-black flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-white/55">
              THE GOKU DRIP
            </p>
            <h1 className="font-display text-lg font-bold uppercase tracking-[0.06em]">
              Admin Control
            </h1>
          </div>
        </div>

        <p className="text-xs text-white/65 leading-relaxed">
          Sign in with your authorized <code className="text-white font-semibold">AdminUser</code>{" "}
          credentials{providers.google || providers.github ? " or OAuth account" : ""}.
        </p>

        {error && (
          <div className="rounded-none bg-red-500/15 border border-red-400/35 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handlePasswordLogin} className="space-y-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-email"
              className="block text-[10px] font-bold uppercase tracking-[0.18em] text-white/65"
            >
              Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@thegokudrip.com"
              className="w-full rounded-none bg-[#07111F] border border-white/20 focus:border-white px-3.5 py-3 text-xs text-white placeholder:text-white/35 outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-password"
              className="block text-[10px] font-bold uppercase tracking-[0.18em] text-white/65"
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
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full rounded-none bg-[#07111F] border border-white/20 focus:border-white px-3.5 py-3 pr-10 text-xs text-white placeholder:text-white/35 outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 px-3 flex items-center text-white/50 hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-none bg-white hover:bg-white/90 text-black py-3.5 px-4 text-xs font-bold uppercase tracking-[0.16em] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <ShieldCheck className="w-4 h-4" />
            {submitting ? "Signing In..." : "Sign In to Admin"}
          </button>
        </form>

        {(providers.google || providers.github) && (
          <div className="pt-2 border-t border-white/10 space-y-2.5">
            <p className="text-[10px] text-center uppercase tracking-[0.18em] text-white/45">
              Or continue with OAuth
            </p>
            {providers.google && (
              <>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a
                  href="/api/auth/oauth/google?scope=admin&next=/admin"
                  className="w-full rounded-none border border-white/25 hover:border-white hover:bg-white/10 text-white py-3 px-4 text-xs font-bold uppercase tracking-[0.16em] transition-colors flex items-center justify-center gap-2"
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
                  className="w-full rounded-none border border-white/25 hover:border-white hover:bg-white/10 text-white py-3 px-4 text-xs font-bold uppercase tracking-[0.16em] transition-colors flex items-center justify-center gap-2"
                >
                  Continue with GitHub
                </a>
              </>
            )}
          </div>
        )}

        {isLocal && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={demoLoading}
              className="w-full rounded-none border border-white/25 hover:border-white hover:bg-white/10 text-white py-3.5 px-4 text-xs font-bold uppercase tracking-[0.16em] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <UserCheck className="w-4 h-4" />
              {demoLoading ? "Signing In..." : "Demo Admin (Localhost)"}
            </button>
            <p className="text-[10px] text-center uppercase tracking-[0.14em] text-white/45">
              Development preview · Super Admin access
            </p>
          </div>
        )}

        <p className="text-[11px] text-white/50 leading-relaxed">
          Protected route. Authorize or update an admin account via{" "}
          <code className="text-white/85">npm run admin:create</code> or inside{" "}
          <strong>Team &amp; Audit</strong> once signed in.
        </p>
      </div>
    </div>
  );
}
