"use client";

import React from "react";

interface WardrobeRailProps {
  railUrl?: string | null;
}

export function WardrobeRail({ railUrl }: WardrobeRailProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-0 right-0 top-[25px] sm:top-[30px] z-[15] flex items-center"
    >
      {/* Left Wall Mounting Bracket */}
      <div className="w-4 h-7 -ml-1 rounded-r-sm bg-gradient-to-b from-[#49494c] via-[#1f1f22] to-[#0f0f11] shadow-[2px_4px_10px_rgba(0,0,0,0.28)] flex-shrink-0" />

      {/* Continuous 3D Cylindrical Metallic Rod */}
      {railUrl ? (
        <div
          className="relative flex-1 h-[12px] shadow-[0_6px_14px_rgba(0,0,0,0.22)]"
          style={{
            backgroundImage: `url(${railUrl})`,
            backgroundRepeat: "repeat-x",
            backgroundSize: "auto 100%",
          }}
        />
      ) : (
        <div className="relative flex-1 h-[12px] rounded-full bg-gradient-to-b from-[#e4e5e7] via-[#9ea0a4] to-[#4b4c4f] shadow-[0_6px_14px_rgba(0,0,0,0.22)]">
          <div className="absolute inset-x-2 top-[2px] h-[2px] rounded-full bg-white/80" />
          <div className="absolute inset-x-2 bottom-[1.5px] h-[2px] rounded-full bg-black/35" />
        </div>
      )}

      {/* Right Wall Mounting Bracket */}
      <div className="w-4 h-7 -mr-1 rounded-l-sm bg-gradient-to-b from-[#49494c] via-[#1f1f22] to-[#0f0f11] shadow-[-2px_4px_10px_rgba(0,0,0,0.28)] flex-shrink-0" />
    </div>
  );
}
