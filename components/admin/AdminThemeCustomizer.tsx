"use client";

import React, { useState } from "react";
import { Loader2, Palette, RotateCcw } from "lucide-react";
import {
  DARK_THEME_PRESET,
  DEFAULT_THEME_CONFIG,
  resolveThemeConfig,
  type ThemeConfigData,
} from "@/lib/theme";

const COLOR_FIELDS: { key: keyof ThemeConfigData; label: string }[] = [
  { key: "primaryColor", label: "Primary Brand Colour" },
  { key: "secondaryColor", label: "Secondary Brand Colour" },
  { key: "accentColor", label: "Accent / Hover Colour" },
  { key: "backgroundColor", label: "Page Background" },
  { key: "surfaceColor", label: "Surface / Card Background" },
  { key: "headerBgColor", label: "Header Background" },
  { key: "textColor", label: "Primary Text Colour" },
  { key: "mutedTextColor", label: "Muted Text Colour" },
  { key: "buttonBgColor", label: "Button Background" },
  { key: "buttonTextColor", label: "Button Text Colour" },
  { key: "borderColor", label: "Border Colour" },
];

export function AdminThemeCustomizer({
  initialTheme,
  onReload,
  onSettingsSaved,
}: {
  initialTheme: Partial<ThemeConfigData> | null | undefined;
  onReload: () => Promise<void>;
  onSettingsSaved?: (settings: Record<string, unknown>) => void;
}) {
  const [theme, setTheme] = useState<ThemeConfigData>(() => resolveThemeConfig(initialTheme));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  const setColor = (key: keyof ThemeConfigData, value: string | boolean | null) => {
    setTheme((prev) => ({ ...prev, [key]: value }));
  };

  const applyPreset = (preset: ThemeConfigData) => {
    setTheme(preset);
    setFeedback("Preset loaded into preview. Click Publish Theme to apply to the storefront.");
  };

  const handlePublish = async () => {
    if (saving) return;
    setSaving(true);
    setFeedback("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ themeConfig: theme }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Failed to publish theme.");
      } else {
        setFeedback("Theme published and applied across the storefront.");
        if (onSettingsSaved && data.settings) {
          onSettingsSaved(data.settings);
        } else {
          await onReload();
        }
      }
    } catch {
      setFeedback("Network error while publishing theme.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl flex items-center gap-2">
            <Palette className="w-5 h-5 text-[#1677FF]" /> Theme Customization
          </h2>
          <p className="text-xs text-[#7D8795]">
            Customize storefront tokens, preview changes live below, and publish to MongoDB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => applyPreset(DEFAULT_THEME_CONFIG)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4EAF2] bg-white px-3.5 py-2 text-xs font-semibold hover:border-[#1677FF] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Thunder Blue (Light)
          </button>
          <button
            type="button"
            onClick={() => applyPreset(DARK_THEME_PRESET)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4EAF2] bg-white px-3.5 py-2 text-xs font-semibold hover:border-[#1677FF] transition-colors cursor-pointer"
          >
            Midnight Navy (Dark)
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-5 py-2 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {saving ? "Publishing..." : "Publish Theme"}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            /fail|error/i.test(feedback)
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-emerald-50/70 border-emerald-200 text-emerald-800"
          }`}
        >
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls */}
        <div className="lg:col-span-7 rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4EAF2] pb-4">
            <div>
              <p className="font-semibold text-sm">Appearance Mode</p>
              <p className="text-[#7D8795]">Switch between light and dark surface defaults.</p>
            </div>
            <div className="inline-flex rounded-none p-1 bg-[#F5F8FC] border border-[#E4EAF2]">
              <button
                type="button"
                onClick={() => applyPreset(DEFAULT_THEME_CONFIG)}
                className={`px-3.5 py-1.5 rounded-none font-semibold ${
                  theme.appearance === "light" ? "bg-[#1677FF] text-white" : "text-[#7D8795]"
                }`}
              >
                Light
              </button>
              <button
                type="button"
                onClick={() => applyPreset(DARK_THEME_PRESET)}
                className={`px-3.5 py-1.5 rounded-none font-semibold ${
                  theme.appearance === "dark" ? "bg-[#1677FF] text-white" : "text-[#7D8795]"
                }`}
              >
                Dark
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {COLOR_FIELDS.map(({ key, label }) => {
              const val = String(theme[key] ?? "#1677FF");
              return (
                <div key={key}>
                  <label className="block font-semibold mb-1.5">{label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={/^#[0-9a-fA-F]{6}$/.test(val) ? val : "#1677FF"}
                      onChange={(e) => setColor(key, e.target.value)}
                      className="w-10 h-9 rounded-none border border-[#E4EAF2] cursor-pointer p-0.5 bg-white"
                    />
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => setColor(key, e.target.value)}
                      className="tgd-input flex-1 px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="border-t border-[#E4EAF2] pt-4 space-y-3">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={theme.useAccentGradient}
                onChange={(e) => setColor("useAccentGradient", e.target.checked)}
                className="accent-[#1677FF] w-4 h-4"
              />
              Enable Accent Gradient on Featured Carousel
            </label>
            {theme.useAccentGradient && (
              <div>
                <label className="block font-semibold mb-1.5">Accent Gradient CSS</label>
                <input
                  type="text"
                  value={theme.accentGradient || ""}
                  onChange={(e) => setColor("accentGradient", e.target.value || null)}
                  className="tgd-input w-full px-3 py-2 text-xs"
                />
              </div>
            )}
          </div>
        </div>

        {/* Live Storefront Preview */}
        <div className="lg:col-span-5 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#7D8795]">
            Live Storefront Preview
          </p>
          <div
            className="rounded-none border overflow-hidden shadow-lg"
            style={{
              backgroundColor: theme.backgroundColor,
              color: theme.textColor,
              borderColor: theme.borderColor,
            }}
          >
            {/* Preview Header */}
            <div
              className="px-4 py-3 border-b flex items-center justify-between text-xs font-semibold"
              style={{
                backgroundColor: theme.headerBgColor,
                borderColor: theme.borderColor,
              }}
            >
              <span>THE GOKU DRIP</span>
              <div className="flex gap-3 opacity-80">
                <span style={{ color: theme.primaryColor }}>Home</span>
                <span>Shop</span>
                <span>Collections</span>
              </div>
            </div>

            {/* Preview Hero Card */}
            <div className="p-4 space-y-4">
              <div
                className="rounded-none p-5 text-white space-y-2.5"
                style={{
                  background:
                    theme.useAccentGradient && theme.accentGradient
                      ? theme.accentGradient
                      : theme.secondaryColor,
                }}
              >
                <span
                  className="inline-block rounded-none px-2 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: theme.primaryColor }}
                >
                  SIGNATURE DROP
                </span>
                <p className="font-display text-2xl tracking-[0.03em] leading-none">
                  Goku Ronin Heavyweight Tee
                </p>
                <p className="text-[11px] opacity-80">
                  Previewing your live button, accent, and typography contrast.
                </p>
                <button
                  type="button"
                  className="rounded-none px-3.5 py-2 text-[11px] font-semibold"
                  style={{
                    backgroundColor: theme.buttonBgColor,
                    color: theme.buttonTextColor,
                  }}
                >
                  Shop Now
                </button>
              </div>

              {/* Preview Product Card */}
              <div
                className="rounded-none border p-3.5 flex items-center justify-between gap-3"
                style={{
                  backgroundColor: theme.surfaceColor,
                  borderColor: theme.borderColor,
                }}
              >
                <div>
                  <p className="font-semibold text-xs">Apex Compression Tee</p>
                  <p className="text-[11px]" style={{ color: theme.mutedTextColor }}>
                    Athletic Fit · ₹599
                  </p>
                </div>
                <span
                  className="rounded-none px-3 py-1.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: theme.buttonBgColor,
                    color: theme.buttonTextColor,
                  }}
                >
                  Add
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
