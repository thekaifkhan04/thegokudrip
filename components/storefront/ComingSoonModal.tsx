"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Sparkles, X } from "lucide-react";

const SESSION_KEY = "tgd_coming_soon_seen";

export function ComingSoonModal({ enabled }: { enabled: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    if (pathname?.startsWith("/admin")) return;

    try {
      if (window.sessionStorage.getItem(SESSION_KEY) === "1") return;
    } catch {
      // Ignore storage access errors
    }

    const timer = window.setTimeout(() => setOpen(true), 350);
    return () => window.clearTimeout(timer);
  }, [enabled, pathname]);

  const dismiss = () => {
    setOpen(false);
    try {
      window.sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // Ignore storage access errors
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!enabled || !open || pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tgd-coming-soon-title"
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={dismiss}
    >
      <div
        className="relative w-full max-w-md bg-white text-[#07111F] border border-[#E4EAF2] border-t-4 border-t-[#07111F] p-7 sm:p-9 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close announcement"
          className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center text-[#7D8795] hover:text-[#07111F] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="inline-flex items-center gap-2 bg-[#07111F] text-white px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.2em]">
          <Sparkles className="w-3 h-3" />
          <span>Pre-Launch Preview</span>
        </div>

        <div className="space-y-2">
          <h2
            id="tgd-coming-soon-title"
            className="font-display text-xl sm:text-2xl font-bold uppercase tracking-[0.04em] text-[#07111F]"
          >
            Shopping Starts Soon
          </h2>
          <p className="text-xs sm:text-sm text-[#7D8795] leading-relaxed">
            We are putting the final touches on the first{" "}
            <strong className="text-[#07111F]">THE GOKU DRIP</strong> drop. Live
            ordering and member sign-in will open shortly — explore the
            lookbook and digital wardrobe in the meantime.
          </p>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={dismiss}
            className="flex-1 tgd-btn-primary py-3.5 px-5 text-[11px] font-bold uppercase tracking-[0.16em]"
          >
            Explore Preview
          </button>
          <Link
            href="/shop"
            onClick={dismiss}
            className="flex-1 tgd-btn-secondary py-3.5 px-5 text-[11px] font-bold uppercase tracking-[0.16em] inline-flex items-center justify-center gap-1.5"
          >
            <span>Browse Drop</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
