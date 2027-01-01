"use client";

import React, { useState } from "react";
import { Loader2 } from "lucide-react";

interface RuntimeRazorpayDiagnostics {
  enabled: boolean;
  mode: "test" | "live";
  source: "env" | "none";
  environment: "production" | "preview" | "development";
  keyType: "live" | "test" | "missing" | "unknown";
  keyModeMatch: boolean;
  hasSecret: boolean;
  webhookConfigured: boolean;
  siteUrl?: string;
  siteUrlValid?: boolean;
  issues?: string[];
  envIssue?: string | null;
}

interface SettingsPayload {
  brandName: string;
  brandIdentity: string;
  tagline: string;
  legalBusinessName: string | null;
  officialEmail: string | null;
  supportEmail: string | null;
  contactPhone: string | null;
  registeredAddress: string | null;
  operatingAddress: string | null;
  supportHours: string | null;
  gstNumber: string | null;
  cinNumber: string | null;
  governingJurisdiction: string | null;
  instagramUrl: string | null;
  twitterUrl: string | null;
  youtubeUrl: string | null;
  shippingCharge: number;
  freeShippingThreshold: number;
  estimatedProcessingDays: string | null;
  estimatedDeliveryDays: string | null;
  taxPercentage: number;
  returnWindowDays: number | null;
  refundProcessingDays: string | null;
  codEnabled: boolean;
  runtimeRazorpay?: RuntimeRazorpayDiagnostics;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCtaText: string;
  heroProductIds: string[];
  wardrobeTitle: string;
  wardrobeSubtitle: string;
  wardrobeProductIds: string[];
  campaignHeading: string;
  campaignSubheading: string;
  campaignCtaText: string;
  brandStoryHeading: string;
  brandStoryBody: string;
  newsletterHeading: string;
  newsletterSubheading: string;
  newsletterCtaText: string;
}

export interface AdminPolicy {
  slug: string;
  title: string;
  effectiveDate: string | null;
  summary: string;
  isPublished: boolean;
  sections: { heading: string; body: string }[];
}

export function AdminSettingsManager({
  initialSettings,
  products,
  onReload,
  onSettingsSaved,
}: {
  initialSettings: SettingsPayload;
  products: { id: string; name: string }[];
  onReload: () => Promise<void>;
  onSettingsSaved?: (settings: Record<string, unknown>) => void;
}) {
  const [form, setForm] = useState<SettingsPayload>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  const setField = <K extends keyof SettingsPayload>(k: K, v: SettingsPayload[K]) => {
    setForm((prev) => ({ ...prev, [k]: v }));
  };

  const toggleProductInList = (field: "heroProductIds" | "wardrobeProductIds", id: string) => {
    const current = form[field] || [];
    setField(
      field,
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback("");
    const payload = { ...form };
    delete payload.runtimeRazorpay;
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Failed to save settings.");
      } else {
        setFeedback("Storefront & business settings saved to MongoDB.");
        if (onSettingsSaved && data.settings) {
          onSettingsSaved(data.settings);
        } else {
          await onReload();
        }
      }
    } catch {
      setFeedback("Network error saving store settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Business & Razorpay Verification Identity */}
      <div className="rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-4">
        <h3 className="font-bold text-lg">
          Business Identity & Legal Details (Razorpay Readiness)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-semibold mb-1.5">Brand Name</label>
            <input
              value={form.brandName}
              onChange={(e) => setField("brandName", e.target.value)}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Legal Business Name</label>
            <input
              value={form.legalBusinessName || ""}
              onChange={(e) => setField("legalBusinessName", e.target.value || null)}
              placeholder="e.g. XYZ Apparels Pvt Ltd"
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Official Support Email</label>
            <input
              type="email"
              value={form.officialEmail || ""}
              onChange={(e) => setField("officialEmail", e.target.value || null)}
              placeholder="support@thegokudrip.com"
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Support Phone</label>
            <input
              value={form.contactPhone || ""}
              onChange={(e) => setField("contactPhone", e.target.value || null)}
              placeholder="+91 ..."
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Support Hours</label>
            <input
              value={form.supportHours || ""}
              onChange={(e) => setField("supportHours", e.target.value || null)}
              placeholder="Mon–Sat, 10 AM – 6 PM IST"
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Governing Jurisdiction</label>
            <input
              value={form.governingJurisdiction || ""}
              onChange={(e) => setField("governingJurisdiction", e.target.value || null)}
              placeholder="City, State, India"
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1.5">Registered Business Address</label>
            <input
              value={form.registeredAddress || ""}
              onChange={(e) => setField("registeredAddress", e.target.value || null)}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">GST / Registration # (Optional)</label>
            <input
              value={form.gstNumber || ""}
              onChange={(e) => setField("gstNumber", e.target.value || null)}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
        </div>
      </div>

      {/* Shipping, Taxes, Returns & Payment Settings */}
      <div className="rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-4">
        <h3 className="font-bold text-lg">
          Shipping, Returns & Payment Configuration
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-semibold mb-1.5">Shipping Fee (INR)</label>
            <input
              type="number"
              min={0}
              value={form.shippingCharge}
              onChange={(e) => setField("shippingCharge", Number(e.target.value))}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Free Shipping Above (INR)</label>
            <input
              type="number"
              min={0}
              value={form.freeShippingThreshold}
              onChange={(e) => setField("freeShippingThreshold", Number(e.target.value))}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Tax % (0 if inclusive)</label>
            <input
              type="number"
              min={0}
              step="0.5"
              value={form.taxPercentage}
              onChange={(e) => setField("taxPercentage", Number(e.target.value))}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Return Window (Days)</label>
            <input
              type="number"
              min={1}
              value={form.returnWindowDays ?? ""}
              onChange={(e) =>
                setField("returnWindowDays", e.target.value ? Number(e.target.value) : null)
              }
              placeholder="e.g. 7"
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Processing Time</label>
            <input
              value={form.estimatedProcessingDays || ""}
              onChange={(e) => setField("estimatedProcessingDays", e.target.value || null)}
              placeholder="1–2 business days"
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Delivery Estimate</label>
            <input
              value={form.estimatedDeliveryDays || ""}
              onChange={(e) => setField("estimatedDeliveryDays", e.target.value || null)}
              placeholder="4–7 business days"
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1.5">Refund Timeline</label>
            <input
              value={form.refundProcessingDays || ""}
              onChange={(e) => setField("refundProcessingDays", e.target.value || null)}
              placeholder="5–7 business days after approval"
              className="tgd-input w-full px-3 py-2"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold pt-2 cursor-pointer">
          <input
            type="checkbox"
            checked={form.codEnabled}
            onChange={(e) => setField("codEnabled", e.target.checked)}
            className="accent-[#1677FF] w-4 h-4"
          />
          Enable Cash on Delivery (COD) at Checkout
        </label>

        <div className="border-t border-[#E4EAF2] pt-5 mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-bold text-sm">
                Razorpay Payment Gateway (Authoritative Server Environment)
              </h4>
              <p className="text-[11px] text-[#7D8795]">
                Payment credentials, webhook secrets, and live/test mode are managed strictly via Vercel Server Environment Variables and are never stored in MongoDB.
              </p>
            </div>
            <span
              className={`inline-flex items-center px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
                initialSettings.runtimeRazorpay?.enabled
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-red-50 text-red-800 border border-red-200"
              }`}
            >
              {initialSettings.runtimeRazorpay?.enabled
                ? `Active · ${(initialSettings.runtimeRazorpay.mode || "test").toUpperCase()}`
                : "Disabled / Misconfigured"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs rounded-xl bg-[#F5F8FC] border border-[#E4EAF2] p-4">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#7D8795] font-semibold">
                Effective Mode
              </p>
              <p className="font-bold mt-0.5 text-[#07111F]">
                {(initialSettings.runtimeRazorpay?.mode || "unknown").toUpperCase()}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#7D8795] font-semibold">
                Config Source
              </p>
              <p className="font-bold mt-0.5 text-[#07111F]">
                {initialSettings.runtimeRazorpay?.source === "env"
                  ? `Server Env (${initialSettings.runtimeRazorpay.environment})`
                  : "Not Active"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#7D8795] font-semibold">
                Key Prefix Type
              </p>
              <p className="font-bold mt-0.5 text-[#07111F]">
                {initialSettings.runtimeRazorpay?.keyType || "missing"}
                {initialSettings.runtimeRazorpay?.keyModeMatch ? " (Matched)" : " (Mismatch)"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#7D8795] font-semibold">
                Webhook Secret
              </p>
              <p className="font-bold mt-0.5 text-[#07111F]">
                {initialSettings.runtimeRazorpay?.webhookConfigured ? "Configured" : "Missing"}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#7D8795] font-semibold">
                Site URL Check
              </p>
              <p className="font-bold mt-0.5 text-[#07111F]">
                {initialSettings.runtimeRazorpay?.siteUrlValid ? "Valid" : "Mismatch"}
              </p>
            </div>
          </div>

          {initialSettings.runtimeRazorpay?.issues &&
            initialSettings.runtimeRazorpay.issues.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-1">
                <p className="font-bold">Environment Configuration Issues:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {initialSettings.runtimeRazorpay.issues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}
        </div>
      </div>

      {/* Homepage CMS */}
      <div className="rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-5">
        <h3 className="font-bold text-lg">Homepage Content & Showcase Manager</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold mb-1.5">Hero Badge</label>
            <input
              value={form.heroBadge}
              onChange={(e) => setField("heroBadge", e.target.value)}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Hero CTA Text</label>
            <input
              value={form.heroCtaText}
              onChange={(e) => setField("heroCtaText", e.target.value)}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1.5">Wardrobe Heading</label>
            <input
              value={form.wardrobeTitle}
              onChange={(e) => setField("wardrobeTitle", e.target.value)}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1.5">Campaign Heading</label>
            <input
              value={form.campaignHeading}
              onChange={(e) => setField("campaignHeading", e.target.value)}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1.5">Brand Story Body</label>
            <textarea
              rows={2}
              value={form.brandStoryBody}
              onChange={(e) => setField("brandStoryBody", e.target.value)}
              className="tgd-input w-full px-3 py-2"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <div>
            <p className="text-xs font-semibold mb-2">Hero Carousel Products</p>
            <div className="max-h-44 overflow-y-auto rounded-none bg-[#F5F8FC] border border-[#E4EAF2] p-3 space-y-1.5 text-xs">
              {products.map((p) => (
                <label key={p.id} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={(form.heroProductIds || []).includes(p.id)}
                    onChange={() => toggleProductInList("heroProductIds", p.id)}
                    className="accent-[#1677FF]"
                  />
                  {p.name}
                </label>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold mb-2">Digital Wardrobe Rack Products</p>
            <div className="max-h-44 overflow-y-auto rounded-none bg-[#F5F8FC] border border-[#E4EAF2] p-3 space-y-1.5 text-xs">
              {products.map((p) => (
                <label key={p.id} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={(form.wardrobeProductIds || []).includes(p.id)}
                    onChange={() => toggleProductInList("wardrobeProductIds", p.id)}
                    className="accent-[#1677FF]"
                  />
                  {p.name}
                </label>
              ))}
            </div>
          </div>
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

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-7 py-3 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
      >
        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
        {saving ? "Saving Settings..." : "Save All Store Settings"}
      </button>
    </form>
  );
}

export function AdminPoliciesManager({
  policies,
  onReload,
  onPolicySaved,
}: {
  policies: AdminPolicy[];
  onReload: () => Promise<void>;
  onPolicySaved?: (policy: AdminPolicy) => void;
}) {
  const [selectedSlug, setSelectedSlug] = useState(policies[0]?.slug ?? "return-policy");
  const current = policies.find((p) => p.slug === selectedSlug) ?? policies[0];

  const [title, setTitle] = useState(current?.title ?? "");
  const [effectiveDate, setEffectiveDate] = useState(current?.effectiveDate ?? "");
  const [summary, setSummary] = useState(current?.summary ?? "");
  const [isPublished, setIsPublished] = useState(current?.isPublished ?? true);
  const [sections, setSections] = useState(current?.sections ?? []);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  const selectPolicy = (p: AdminPolicy) => {
    setSelectedSlug(p.slug);
    setTitle(p.title);
    setEffectiveDate(p.effectiveDate || "");
    setSummary(p.summary);
    setIsPublished(p.isPublished);
    setSections(p.sections);
    setFeedback("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setFeedback("");
    try {
      const res = await fetch("/api/admin/policies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: selectedSlug,
          title,
          effectiveDate: effectiveDate || null,
          summary,
          isPublished,
          sections,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error || "Failed to save policy.");
      } else {
        setFeedback("Policy saved & published.");
        if (onPolicySaved && data.policy) onPolicySaved(data.policy);
        else await onReload();
      }
    } catch {
      setFeedback("Network error saving policy page.");
    } finally {
      setSaving(false);
    }
  };

  if (!current) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-3 space-y-2">
        {policies.map((p) => (
          <button
            key={p.slug}
            type="button"
            onClick={() => selectPolicy(p)}
            className={`w-full text-left rounded-xl px-4 py-3 border text-xs font-semibold transition-colors cursor-pointer ${
              selectedSlug === p.slug
                ? "bg-[#07111F] text-white border-[#07111F]"
                : "bg-white border-[#E4EAF2] hover:border-[#1677FF]"
            }`}
          >
            {p.title}
          </button>
        ))}
      </div>

      <form
        onSubmit={handleSave}
        className="lg:col-span-9 rounded-xl bg-white border border-[#E4EAF2] p-6 space-y-4 text-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-semibold mb-1.5">Policy Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="tgd-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1.5">Effective Date</label>
            <input
              type="date"
              value={effectiveDate}
              onChange={(e) => setEffectiveDate(e.target.value)}
              className="tgd-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold mb-1.5">Summary</label>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="tgd-input w-full px-3 py-2 text-sm"
          />
        </div>

        <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            className="accent-[#1677FF]"
          />
          Published on Storefront
        </label>

        <div className="space-y-4 border-t border-[#E4EAF2] pt-4">
          {sections.map((sec, idx) => (
            <div key={idx} className="rounded-none bg-[#F5F8FC] p-4 space-y-2 border border-[#E4EAF2]">
              <input
                value={sec.heading}
                onChange={(e) =>
                  setSections((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, heading: e.target.value } : row)),
                  )
                }
                className="tgd-input w-full px-3 py-1.5 font-semibold"
              />
              <textarea
                rows={3}
                value={sec.body}
                onChange={(e) =>
                  setSections((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, body: e.target.value } : row)),
                  )
                }
                className="tgd-input w-full px-3 py-2"
              />
            </div>
          ))}
        </div>

        {feedback && (
          <div className="rounded-none bg-[#F5F8FC] border border-[#1677FF]/30 px-4 py-3 font-medium text-[#07111F]">
            {feedback}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1677FF] hover:bg-[#318BFF] text-white px-7 py-3 font-semibold transition-colors disabled:opacity-60 cursor-pointer"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {saving ? "Saving Policy..." : "Save Policy Page"}
        </button>
      </form>
    </div>
  );
}
