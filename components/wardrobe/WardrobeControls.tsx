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
    <div className="flex items-center gap-3">
      <span className="text-xs font-semibold tracking-[0.16em] text-[var(--theme-muted)] tabular-nums">
        {String(currentIndex + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Previous garment"
          className="w-10 h-10 rounded-[10px] border border-[var(--theme-border)] bg-[var(--theme-bg)] text-[var(--theme-text)] flex items-center justify-center hover:bg-[var(--theme-primary)] hover:text-white hover:border-[var(--theme-primary)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onNext}
          aria-label="Next garment"
          className="w-10 h-10 rounded-[10px] border border-[var(--theme-border)] bg-[var(--theme-bg)] text-[var(--theme-text)] flex items-center justify-center hover:bg-[var(--theme-primary)] hover:text-white hover:border-[var(--theme-primary)] transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
