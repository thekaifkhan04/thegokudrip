"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export interface MenuTransitionPayload {
  label: string;
}

const EVENT_NAME = "tgd:menu-transition";

export function triggerMenuPageTransition(payload: MenuTransitionPayload) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<MenuTransitionPayload>(EVENT_NAME, { detail: payload }));
}

/**
 * Persists across Next.js route changes in RootLayout so the centered menu label
 * can zoom out while the blurred backdrop fades away, revealing the target page behind it.
 */
export function RouteTransitionOverlay() {
  const prefersReducedMotion = useReducedMotion();
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const [transitionKey, setTransitionKey] = useState(0);

  useEffect(() => {
    const onTrigger = (e: Event) => {
      const custom = e as CustomEvent<MenuTransitionPayload>;
      if (!custom.detail?.label) return;
      setActiveLabel(custom.detail.label);
      setTransitionKey((k) => k + 1);
    };
    window.addEventListener(EVENT_NAME, onTrigger);
    return () => window.removeEventListener(EVENT_NAME, onTrigger);
  }, []);

  if (prefersReducedMotion) return null;

  return (
    <AnimatePresence>
      {activeLabel && (
        <motion.div
          key={transitionKey}
          aria-hidden="true"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.45, delay: 0.14, ease: "easeInOut" }}
          onAnimationComplete={() => setActiveLabel(null)}
          className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center bg-[#07111F]/72 backdrop-blur-xl px-6"
        >
          <motion.span
            initial={{ scale: 1, opacity: 1 }}
            animate={{ scale: 2.6, opacity: 0 }}
            transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
            className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-[0.06em] text-white text-center will-change-transform"
          >
            {activeLabel}
          </motion.span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
