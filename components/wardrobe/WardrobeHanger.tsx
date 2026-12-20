"use client";

import React from "react";
import type { GarmentType, HangerStyle } from "@prisma/client";
import type { RenderedHangerSprites } from "./wardrobe3d";

interface WardrobeHangerLayerProps {
  layer: "back" | "front";
  sprites?: RenderedHangerSprites | null;
  garmentType: GarmentType;
  hangerStyle: HangerStyle;
  isActive: boolean;
}

/**
 * Renders either Layer 3 (back hook curve + sculpted 3D hanger shoulders/bar behind garment)
 * or Layer 5 (front chrome hook arc wrapping over rail + ferrule + trouser clips).
 * Falls back cleanly to shaded CSS/SVG geometry when WebGL sprites are unavailable.
 */
export function WardrobeHanger({
  layer,
  sprites,
  garmentType,
  hangerStyle,
  isActive,
}: WardrobeHangerLayerProps) {
  const spriteSrc = layer === "back" ? sprites?.backLayerUrl : sprites?.frontHookUrl;

  if (spriteSrc) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={spriteSrc}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="w-full h-full object-contain pointer-events-none select-none"
      />
    );
  }

  // Fallback shaded SVG if WebGL is unavailable
  const bodyColor =
    hangerStyle === "WOODEN" ? "#6e472b" : hangerStyle === "DEFAULT" ? "#35363a" : "#1b1b1e";
  const hookColor = isActive ? "#d8dade" : "#a8aaae";

  if (layer === "front") {
    return (
      <svg viewBox="0 0 460 280" className="w-full h-full overflow-visible" fill="none">
        <path
          d="M230 132 L230 74 C230 40, 250 38, 246 56"
          stroke={hookColor}
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <rect
          x="222"
          y="124"
          width="16"
          height="14"
          rx="3"
          fill={isActive ? "#1677FF" : "#8d8f94"}
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 460 280" className="w-full h-full overflow-visible" fill="none">
      <path
        d="M246 56 C244 72, 222 72, 214 60"
        stroke="#888a8e"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      {garmentType === "TROUSERS" ? (
        <rect x="145" y="138" width="170" height="14" rx="4" fill={bodyColor} />
      ) : (
        <path
          d="M230 138 C200 138, 175 152, 134 176 L138 190 C176 168, 200 156, 230 156 C260 156, 284 168, 322 190 L326 176 C285 152, 260 138, 230 138 Z"
          fill={bodyColor}
        />
      )}
    </svg>
  );
}
