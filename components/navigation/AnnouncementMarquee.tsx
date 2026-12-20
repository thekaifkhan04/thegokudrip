"use client";

import React from "react";
import { usePathname } from "next/navigation";

export interface MarqueeBannerProps {
  enabled: boolean;
  items: string[];
  speedSeconds?: number;
  bgColor?: string;
  textColor?: string;
  previewMode?: boolean;
}

/**
 * Renders a continuously scrolling top announcement marquee bar when enabled.
 * Hidden automatically on /admin routes unless explicitly used in previewMode.
 */
export function AnnouncementMarquee({
  enabled,
  items,
  speedSeconds = 28,
  bgColor = "#07111F",
  textColor = "#FFFFFF",
  previewMode = false,
}: MarqueeBannerProps) {
  const pathname = usePathname();
  const cleanItems = items.map((s) => s.trim()).filter(Boolean);

  if (!enabled || cleanItems.length === 0) return null;
  if (!previewMode && pathname?.startsWith("/admin")) return null;

  // Repeat short lists so a single half-track easily exceeds wide viewports
  const minCopiesPerHalf = Math.max(1, Math.ceil(6 / cleanItems.length));
  const halfTrackItems: string[] = [];
  for (let i = 0; i < minCopiesPerHalf; i++) {
    halfTrackItems.push(...cleanItems);
  }

  const duration = Math.max(8, Math.min(90, speedSeconds || 28));

  return (
    <div
      role="region"
      aria-label="Store announcements"
      className="tgd-marquee-wrap w-full overflow-hidden border-b border-white/10 select-none"
      style={{ backgroundColor: bgColor, color: textColor }}
    >
      <div
        className="tgd-marquee-track py-2"
        style={{ "--marquee-duration": `${duration}s` } as React.CSSProperties}
      >
        {[0, 1].map((copyIdx) => (
          <div
            key={copyIdx}
            aria-hidden={copyIdx === 1}
            className="flex shrink-0 items-center"
          >
            {halfTrackItems.map((text, itemIdx) => (
              <span
                key={`${copyIdx}-${itemIdx}`}
                className="inline-flex items-center gap-6 px-6 text-[11px] sm:text-xs font-bold tracking-[0.06em] uppercase whitespace-nowrap"
              >
                <span>{text}</span>
                <span aria-hidden="true" className="opacity-40">
                  •
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
