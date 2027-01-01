"use client";

import React from "react";

interface WardrobeRailProps {
  railUrl?: string | null;
}

export function WardrobeRail({ railUrl }: WardrobeRailProps) {
  return (
    <div
      aria-hidden="true"
      data-rail-ready={railUrl ? "true" : "false"}
      className="pointer-events-none absolute left-0 right-0 top-[21px] sm:top-[25px] z-[15] flex items-center"
    >
      {/* Left Wall Mounting Bracket */}
      <div className="w-3.5 h-6 -ml-1 rounded-none bg-gradient-to-b from-[#49494c] via-[#1f1f22] to-[#0f0f11] shadow-[2px_4px_10px_rgba(7,17,31,0.28)] flex-shrink-0" />

      {/* Continuous Cylindrical Metallic Rod (no transparent padding halo) */}
      <div className="relative flex-1 h-[10px] bg-gradient-to-b from-[#e8eaed] via-[#9ea3aa] to-[#3f4247] shadow-[0_5px_12px_rgba(7,17,31,0.22)]">
        <div className="absolute inset-x-0 top-[1.5px] h-[2px] bg-white/80" />
        <div className="absolute inset-x-0 bottom-[1px] h-[1.5px] bg-black/30" />
      </div>

      {/* Right Wall Mounting Bracket */}
      <div className="w-3.5 h-6 -mr-1 rounded-none bg-gradient-to-b from-[#49494c] via-[#1f1f22] to-[#0f0f11] shadow-[-2px_4px_10px_rgba(7,17,31,0.28)] flex-shrink-0" />
    </div>
  );
}
