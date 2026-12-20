"use client";

import React, { useRef } from "react";
import Image from "next/image";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import type { GarmentType } from "@prisma/client";
import { WardrobeHanger } from "./WardrobeHanger";
import type { RenderedHangerSprites } from "./wardrobe3d";
import type { ProductWithRelations } from "@/lib/services/storefront";

interface WardrobeGarmentProps {
  product: ProductWithRelations;
  sprites?: RenderedHangerSprites | null;
  isActive: boolean;
  isHovered: boolean;
  distanceFromCenter?: number;
  pendulumAngle?: MotionValue<number>;
  pendulumRotateY?: MotionValue<number>;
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
  distanceFromCenter = 0,
  pendulumAngle,
  pendulumRotateY,
  onSelect,
  onHoverChange,
  buttonRef,
}: WardrobeGarmentProps) {
  const prefersReducedMotion = useReducedMotion();
  const nudgeTimerRef = useRef<number | null>(null);
  const nudgeTarget = useMotionValue(0);
  const nudgeSpring = useSpring(nudgeTarget, {
    stiffness: 185,
    damping: 11,
    mass: 1.15,
  });

  const combinedRotate = useTransform(() => {
    if (prefersReducedMotion) return 0;
    return (pendulumAngle?.get() ?? 0) + nudgeSpring.get();
  });

  const triggerNudge = (angle: number, settleMs = 150) => {
    if (prefersReducedMotion) return;
    if (nudgeTimerRef.current) {
      window.clearTimeout(nudgeTimerRef.current);
    }
    nudgeTarget.set(angle);
    nudgeTimerRef.current = window.setTimeout(() => {
      nudgeTarget.set(0);
    }, settleMs);
  };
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
  const motionOpacity = isActive
    ? 1
    : isHovered
      ? 0.95
      : distanceFromCenter <= 1
        ? 0.82
        : 0.5;
  const transition = prefersReducedMotion
    ? { duration: 0 }
    : ({
        type: "spring",
        stiffness: 240,
        damping: 19,
        mass: 1.1,
      } as const);

  // All layers scale & swing around the horizontal rail centerline (26px mobile / 30px desktop)
  // so the hook sits snug on the rod and NEVER detaches during hover, drag, or selection.
  const sharedOrigin = "origin-[50%_26px] sm:origin-[50%_30px]";
  const sharedPhysicsStyle = prefersReducedMotion
    ? undefined
    : {
        rotate: combinedRotate,
        rotateY: pendulumRotateY ?? 0,
        transformPerspective: 900,
      };

  return (
    <div
      onMouseEnter={(e) => {
        onHoverChange(true);
        const rect = e.currentTarget.getBoundingClientRect();
        const fromLeft = e.clientX < rect.left + rect.width / 2;
        triggerNudge(fromLeft ? 3.2 : -3.2, 160);
      }}
      onMouseLeave={() => onHoverChange(false)}
      className="relative flex-shrink-0 snap-center flex flex-col items-center px-1 sm:px-2 select-none"
    >
      {/* Interactive Garment Slot Wrapper — NO z-index or transform here so children straddle the rail */}
      <div className="relative flex flex-col items-center w-[216px] sm:w-[256px]">
        {/* LAYER 3 (z-10): Back of hook + 3D hanger shoulders/bar BEHIND rail and BEHIND garment */}
        <div className="pointer-events-none absolute top-0 inset-x-0 flex justify-center z-[10]">
          <motion.div
            style={sharedPhysicsStyle}
            animate={{ scale: motionScale, opacity: motionOpacity }}
            transition={transition}
            className={`w-[196px] h-[120px] sm:w-[230px] sm:h-[140px] will-change-transform ${sharedOrigin}`}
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
          onClick={() => {
            triggerNudge(isActive ? -1.8 : 2.2, 140);
            onSelect();
          }}
          aria-pressed={isActive}
          aria-label={`Select ${product.name}`}
          style={sharedPhysicsStyle}
          animate={{ scale: motionScale, opacity: motionOpacity }}
          transition={transition}
          className={`relative z-[20] w-full flex flex-col items-center text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--theme-primary)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--theme-surface)] cursor-pointer will-change-transform ${sharedOrigin}`}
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
            style={sharedPhysicsStyle}
            animate={{ scale: motionScale, opacity: motionOpacity }}
            transition={transition}
            className={`w-[196px] h-[120px] sm:w-[230px] sm:h-[140px] will-change-transform ${sharedOrigin}`}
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
