"use client";

import React from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";

interface WardrobeControlsProps {
  currentIndex: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}

export function WardrobeControls({
  currentIndex,
  total,
  onPrev,
  onNext,
}: WardrobeControlsProps) {
  return (
    <div className="flex items-center gap-4">
      <span className="font-mono text-xs font-semibold tracking-[0.16em] text-[#7D8795] tabular-nums">
        {String(currentIndex + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
      </span>
      <div className="flex items-center">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous garment"
          className="w-10 h-10 rounded-none border border-[#E4EAF2] bg-white text-[#07111F] flex items-center justify-center hover:bg-[#07111F] hover:text-white hover:border-[#07111F] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next garment"
          className="w-10 h-10 -ml-px rounded-none border border-[#E4EAF2] bg-white text-[#07111F] flex items-center justify-center hover:bg-[#07111F] hover:text-white hover:border-[#07111F] transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
