"use client";

import React, { useEffect, useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";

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
    google: true,
    github: false,
  });
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) {
      setError(ADMIN_OAUTH_ERRORS[err] || "Admin OAuth authentication failed.");
    }

    fetch("/api/auth/providers")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.providers) setProviders(data.providers);
      })
      .catch(() => {});

    // Retain prop compatibility if parent re-checks session
    void onSuccess;
  }, [onSuccess]);

  return (
    <div className="min-h-screen bg-[#07111F] text-white flex items-center justify-center px-4">
      <div className="max-w-md w-full rounded-[20px] bg-[#0B1F3A] border border-white/15 p-8 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-[12px] bg-[#1677FF] flex items-center justify-center shadow-lg shadow-[#1677FF]/30">
            <Lock className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#A9D3FF]">
              THE GOKU DRIP
            </p>
            <h1 className="font-bold text-xl">Admin Control Center</h1>
          </div>
        </div>

        <p className="text-xs text-white/75 leading-relaxed">
          Sign in with an authorized OAuth account. Access is restricted to active{" "}
          <code className="text-[#A9D3FF]">AdminUser</code> allowlist emails.
        </p>

        {error && (
          <div className="rounded-[12px] bg-red-500/15 border border-red-400/35 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        <div className="space-y-3">
          {providers.google && (
            <a
              href="/api/auth/oauth/google?scope=admin&next=/admin"
              className="w-full rounded-[10px] bg-[#1677FF] hover:bg-[#318BFF] text-white py-3.5 px-4 text-xs font-semibold uppercase tracking-[0.16em] transition-colors flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" /> Continue with Google
            </a>
          )}
          {providers.github && (
            <a
              href="/api/auth/oauth/github?scope=admin&next=/admin"
              className="w-full rounded-[10px] border border-white/20 hover:border-[#318BFF] text-white py-3.5 px-4 text-xs font-semibold uppercase tracking-[0.16em] transition-colors flex items-center justify-center gap-2"
            >
              Continue with GitHub
            </a>
          )}
          {!providers.google && !providers.github && (
            <div className="rounded-[12px] bg-[#07111F] border border-white/15 p-4 text-xs text-white/70">
              Configure <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> in{" "}
              <code>.env</code> to enable Admin OAuth login.
            </div>
          )}
        </div>

        <p className="text-[11px] text-white/55 leading-relaxed">
          Protected route. Authorize an admin email from the server CLI via{" "}
          <code className="text-[#A9D3FF]">npm run admin:create</code> or inside{" "}
          <strong>Admin Team</strong> once signed in.
        </p>
      </div>
    </div>
  );
}
