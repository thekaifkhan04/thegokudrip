"use client";

import React from "react";
import Image from "next/image";
import { motion } from "motion/react";
import type { GarmentType } from "@prisma/client";
import { WardrobeHanger } from "./WardrobeHanger";
import type { RenderedHangerSprites } from "./wardrobe3d";
import type { ProductWithRelations } from "@/lib/services/storefront";

interface WardrobeGarmentProps {
  product: ProductWithRelations;
  sprites?: RenderedHangerSprites | null;
  isActive: boolean;
  isHovered: boolean;
  onSelect: () => void;
  onHoverChange: (hovered: boolean) => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}

function getGarmentLayoutMetrics(
  garmentType: GarmentType,
  customOffsetY: number,
  customScale: number,
) {
  switch (garmentType) {
    case "TROUSERS":
      return {
        topOffsetPx: 82 + customOffsetY,
        mobileTopOffsetPx: 70 + Math.round(customOffsetY * 0.85),
        boxClass: "w-[162px] sm:w-[192px] h-[270px] sm:h-[316px]",
        scale: customScale,
      };
    case "COMPRESSION":
      return {
        topOffsetPx: 76 + customOffsetY,
        mobileTopOffsetPx: 65 + Math.round(customOffsetY * 0.85),
        boxClass: "w-[198px] sm:w-[234px] h-[250px] sm:h-[294px]",
        scale: customScale,
      };
    case "HOODIE":
    case "SWEATSHIRT":
      return {
        topOffsetPx: 72 + customOffsetY,
        mobileTopOffsetPx: 62 + Math.round(customOffsetY * 0.85),
        boxClass: "w-[216px] sm:w-[254px] h-[265px] sm:h-[308px]",
        scale: customScale,
      };
    default:
      return {
        topOffsetPx: 76 + customOffsetY,
        mobileTopOffsetPx: 65 + Math.round(customOffsetY * 0.85),
        boxClass: "w-[210px] sm:w-[248px] h-[258px] sm:h-[302px]",
        scale: customScale,
      };
  }
}

export function WardrobeGarment({
  product,
  sprites,
  isActive,
  isHovered,
  onSelect,
  onHoverChange,
  buttonRef,
}: WardrobeGarmentProps) {
  const imageSrc =
    product.wardrobeImageUrl ||
    product.images.find((i) => i.isPrimary)?.url ||
    product.images[0]?.url ||
    "/images/wardrobe/goku-ronin-tee.png";

  const metrics = getGarmentLayoutMetrics(
    product.garmentType,
    product.wardrobeOffsetY ?? 0,
    product.wardrobeScale ?? 1,
  );

  const motionScale = isActive ? 1.08 : isHovered ? 1.035 : 0.94;
  const transition = {
    duration: isHovered && !isActive ? 0.24 : 0.48,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  // All layers scale around the horizontal rail centerline (31px mobile / 36px desktop)
  // so the hook NEVER detaches from the rod during hover or selection.
  const sharedOrigin = "origin-[50%_31px] sm:origin-[50%_36px]";

  return (
    <div
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      className="relative flex-shrink-0 snap-center flex flex-col items-center px-1 sm:px-2 select-none"
    >
      {/* Interactive Garment Slot Wrapper — NO z-index or transform here so children straddle the rail */}
      <div className="relative flex flex-col items-center w-[216px] sm:w-[256px]">
        {/* LAYER 3 (z-10): Back of hook + 3D hanger shoulders/bar BEHIND rail and BEHIND garment */}
        <div className="pointer-events-none absolute top-0 inset-x-0 flex justify-center z-[10]">
          <motion.div
            animate={{ scale: motionScale }}
            transition={transition}
            className={`w-[196px] h-[120px] sm:w-[230px] sm:h-[140px] ${sharedOrigin}`}
          >
            <WardrobeHanger
              layer="back"
              sprites={sprites}
              garmentType={product.garmentType}
              hangerStyle={product.hangerStyle}
              isActive={isActive}
            />
          </motion.div>
        </div>

        {/* LAYER 4 (z-20): Original transparent garment PNG covering hanger shoulders */}
        <motion.button
          ref={buttonRef}
          type="button"
          onClick={onSelect}
          aria-pressed={isActive}
          aria-label={`Select ${product.name}`}
          animate={{ scale: motionScale }}
          transition={transition}
          className={`relative z-[20] w-full flex flex-col items-center text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--theme-primary)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--theme-surface)] cursor-pointer ${sharedOrigin}`}
        >
          <div
            className={`relative ${metrics.boxClass} transition-[filter] duration-300 mt-[var(--m-top)] sm:mt-[var(--d-top)]`}
            style={
              {
                "--m-top": `${metrics.mobileTopOffsetPx}px`,
                "--d-top": `${metrics.topOffsetPx}px`,
                transform: `scale(${metrics.scale})`,
                transformOrigin: "top center",
                filter: isActive
                  ? "drop-shadow(0 10px 14px rgba(7, 17, 31, 0.14))"
                  : isHovered
                    ? "drop-shadow(0 8px 12px rgba(7, 17, 31, 0.10))"
                    : "drop-shadow(0 5px 8px rgba(7, 17, 31, 0.07))",
              } as React.CSSProperties
            }
          >
            <Image
              src={imageSrc}
              alt={product.name}
              fill
              sizes="(max-width: 640px) 220px, 260px"
              className="object-contain object-top pointer-events-none"
              draggable={false}
            />
          </div>
        </motion.button>

        {/* LAYER 5 (z-30): Visible 3D chrome hook wrapping OVER the rail + collar ferrule + trouser clips */}
        <div className="pointer-events-none absolute top-0 inset-x-0 flex justify-center z-[30]">
          <motion.div
            animate={{ scale: motionScale }}
            transition={transition}
            className={`w-[196px] h-[120px] sm:w-[230px] sm:h-[140px] ${sharedOrigin}`}
          >
            <WardrobeHanger
              layer="front"
              sprites={sprites}
              garmentType={product.garmentType}
              hangerStyle={product.hangerStyle}
              isActive={isActive}
            />
          </motion.div>
        </div>
      </div>
    </div>
  );
}
