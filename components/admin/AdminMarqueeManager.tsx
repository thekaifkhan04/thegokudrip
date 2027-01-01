"use client";

import React, { useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import { AnnouncementMarquee } from "@/components/navigation/AnnouncementMarquee";

interface AdminMarqueeManagerProps {
  initialEnabled: boolean;
  initialItems: string[];
  initialSpeed: number;
  initialBgColor: string;
  initialTextColor: string;
  onReload: () => Promise<void>;
  onSettingsSaved?: (settings: Record<string, unknown>) => void;
}

export function AdminMarqueeManager({
  initialEnabled,
  initialItems,
  initialSpeed,
  initialBgColor,
  initialTextColor,
  onReload,
  onSettingsSaved,
}: AdminMarqueeManagerProps) {
  const [enabled, setEnabled] = useState(initialEnabled);
  const [items, setItems] = useState<string[]>(initialItems);
  const [newItem, setNewItem] = useState("");
  const [speed, setSpeed] = useState(initialSpeed || 28);
  const [bgColor, setBgColor] = useState(initialBgColor || "#07111F");
  const [textColor, setTextColor] = useState(initialTextColor || "#FFFFFF");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  const handleAddItem = () => {
    const trimmed = newItem.trim();
    if (!trimmed) return;
    setItems((prev) => [...prev, trimmed]);
    setNewItem("");
  };

  const updateItem = (idx: number, val: string) => {
    setItems((prev) => prev.map((item, i) => (i === idx ? val : item)));
  };

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setItems(next);
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback("");
    const cleanItems = items.map((s) => s.trim()).filter(Boolean);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marqueeEnabled: enabled,
          marqueeItems: cleanItems,
          marqueeSpeed: Number(speed) || 28,
          marqueeBgColor: bgColor,
          marqueeTextColor: textColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Failed to save marquee settings.");
      } else {
        setItems(cleanItems);
        setFeedback(
          enabled
            ? "Marquee enabled and published to storefront."
            : "Marquee settings saved (currently disabled).",
        );
        if (onSettingsSaved && data.settings) {
          onSettingsSaved(data.settings);
        } else {
          await onReload();
        }
      }
    } catch {
      setFeedback("Network error saving marquee settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl">Top Announcement Marquee</h2>
          <p className="text-xs text-[#7D8795]">
            Add promotional announcements, drop alerts, or coupon codes. When enabled, they scroll continuously across the top of the storefront.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-5 py-2.5 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {saving ? "Saving..." : "Save Marquee"}
        </button>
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

      {/* Live Preview */}
      <div className="rounded-xl bg-white border border-[#E4EAF2] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-[#7D8795]">
            Live Preview
          </span>

          <label className="inline-flex items-center gap-2.5 text-xs font-semibold cursor-pointer select-none">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="accent-[#1677FF] w-4 h-4 rounded cursor-pointer"
            />
            <span>{enabled ? "Marquee Enabled (In Motion)" : "Marquee Disabled"}</span>
          </label>
        </div>

        {enabled && items.some((s) => s.trim()) ? (
          <div className="rounded-none overflow-hidden border border-[#E4EAF2]">
            <AnnouncementMarquee
              enabled={enabled}
              items={items}
              speedSeconds={speed}
              bgColor={bgColor}
              textColor={textColor}
              previewMode
            />
          </div>
        ) : (
          <div className="rounded-none border border-dashed border-[#E4EAF2] bg-[#F5F8FC] px-4 py-3 text-xs text-[#7D8795] text-center">
            {enabled
              ? "Add at least one announcement below to preview the scrolling marquee."
              : "Enable the marquee toggle above to activate the scrolling top banner on your storefront."}
          </div>
        )}
      </div>

      {/* Add & Manage Announcements */}
      <div className="rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-5 text-xs">
        <div>
          <h3 className="font-bold text-base mb-1">Marquee Announcements ({items.length})</h3>
          <p className="text-[#7D8795]">
            Add anything you want—text, emojis, promo codes, or release alerts.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddItem();
              }
            }}
            placeholder="e.g. EXTRA 10% OFF | USE CODE GOKUDRIP10 ON ALL ORDERS"
            className="tgd-input flex-1 h-10 px-3.5 text-xs"
          />
          <button
            type="button"
            onClick={handleAddItem}
            className="rounded-lg bg-[#07111F] hover:bg-[#1677FF] text-white h-10 px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Announcement
          </button>
        </div>

        {items.length === 0 ? (
          <p className="text-xs text-[#7D8795] py-2">
            No announcements added yet. Use the field above to add your first message.
          </p>
        ) : (
          <div className="space-y-2.5">
            {items.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center gap-2.5 rounded-none bg-[#F5F8FC] border border-[#E4EAF2] p-2.5"
              >
                <span className="text-[11px] font-bold text-[#1677FF] w-6 text-center flex-shrink-0">
                  #{idx + 1}
                </span>
                <input
                  type="text"
                  value={item}
                  onChange={(e) => updateItem(idx, e.target.value)}
                  className="tgd-input flex-1 h-9 px-3 text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={() => moveItem(idx, idx - 1)}
                  disabled={idx === 0}
                  aria-label="Move announcement up"
                  className="h-9 w-9 rounded-none border border-[#E4EAF2] bg-white inline-flex items-center justify-center disabled:opacity-35 hover:border-[#1677FF]"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveItem(idx, idx + 1)}
                  disabled={idx === items.length - 1}
                  aria-label="Move announcement down"
                  className="h-9 w-9 rounded-none border border-[#E4EAF2] bg-white inline-flex items-center justify-center disabled:opacity-35 hover:border-[#1677FF]"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  aria-label="Remove announcement"
                  className="h-9 w-9 rounded-none border border-[#E4EAF2] bg-white text-red-600 inline-flex items-center justify-center hover:border-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Motion & Styling Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-[#E4EAF2] pt-5">
          <div>
            <label htmlFor="marquee-speed" className="block font-semibold mb-1.5">
              Scroll Speed
            </label>
            <select
              id="marquee-speed"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="tgd-input h-10 w-full px-3 text-xs"
            >
              <option value={16}>Fast (16s loop)</option>
              <option value={28}>Normal (28s loop)</option>
              <option value={42}>Slow (42s loop)</option>
            </select>
          </div>

          <div>
            <label htmlFor="marquee-bg" className="block font-semibold mb-1.5">
              Background Color
            </label>
            <div className="flex items-center gap-2">
              <input
                id="marquee-bg"
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="h-10 w-12 rounded-none border border-[#E4EAF2] bg-white p-1 cursor-pointer"
              />
              <input
                type="text"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="tgd-input h-10 flex-1 px-3 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="marquee-text" className="block font-semibold mb-1.5">
              Text Color
            </label>
            <div className="flex items-center gap-2">
              <input
                id="marquee-text"
                type="color"
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                className="h-10 w-12 rounded-none border border-[#E4EAF2] bg-white p-1 cursor-pointer"
              />
              <input
                type="text"
                value={textColor}
                onChange={(e) => setTextColor(e.target.value)}
                className="tgd-input h-10 flex-1 px-3 text-xs font-mono"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
