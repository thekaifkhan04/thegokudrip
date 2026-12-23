import type { PolicyPage, SiteSettings } from "@prisma/client";

export interface LaunchChecklistItem {
  key: string;
  label: string;
  category: "Business Identity" | "Policies & Fulfilment" | "Payments & Environment";
  completed: boolean;
  currentValue: string | null;
  actionHint: string;
}

export function evaluateLaunchReadiness(
  settings: Partial<SiteSettings> | null,
  policies: PolicyPage[],
): {
  items: LaunchChecklistItem[];
  completedCount: number;
  totalCount: number;
  readyForGatewayReview: boolean;
} {
  const policyBySlug = new Map(policies.map((p) => [p.slug, p]));
  const allPoliciesHaveEffectiveDate = [
    "return-policy",
    "refund-policy",
    "cancellation-policy",
    "shipping-policy",
    "privacy-policy",
    "terms-and-conditions",
  ].every((slug) => {
    const p = policyBySlug.get(slug);
    return Boolean(p && p.isPublished && p.effectiveDate?.trim());
  });

  const envEnabled =
    process.env.RAZORPAY_ENABLED === "true" &&
    Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
  const dbEnabled = Boolean(
    settings?.razorpayEnabled && settings?.razorpayKeyId && settings?.razorpayKeySecret,
  );
  const razorpayConfigured = envEnabled || dbEnabled;
  const razorpayMode = envEnabled
    ? process.env.RAZORPAY_MODE || "test"
    : settings?.razorpayMode || "test";

  const items: LaunchChecklistItem[] = [
    {
      key: "legalBusinessName",
      label: "Legal Business Name",
      category: "Business Identity",
      completed: Boolean(settings?.legalBusinessName?.trim()),
      currentValue: settings?.legalBusinessName || null,
      actionHint: "Enter registered proprietorship / LLP / Pvt Ltd name in Settings.",
    },
    {
      key: "registeredAddress",
      label: "Registered Business Address",
      category: "Business Identity",
      completed: Boolean(settings?.registeredAddress?.trim()),
      currentValue: settings?.registeredAddress || null,
      actionHint: "Add complete street address, city, state, and PIN code.",
    },
    {
      key: "officialEmail",
      label: "Official Support Email",
      category: "Business Identity",
      completed: Boolean(settings?.officialEmail?.trim()),
      currentValue: settings?.officialEmail || null,
      actionHint: "Set an active domain email (e.g. support@thegokudrip.com).",
    },
    {
      key: "contactPhone",
      label: "Customer Support Phone",
      category: "Business Identity",
      completed: Boolean(settings?.contactPhone?.trim()),
      currentValue: settings?.contactPhone || null,
      actionHint: "Set verified business phone number and support hours.",
    },
    {
      key: "governingJurisdiction",
      label: "Governing Law & Jurisdiction",
      category: "Business Identity",
      completed: Boolean(settings?.governingJurisdiction?.trim()),
      currentValue: settings?.governingJurisdiction || null,
      actionHint: "Specify city/state courts jurisdiction for Terms & Conditions.",
    },
    {
      key: "returnWindowDays",
      label: "Return Window (Days)",
      category: "Policies & Fulfilment",
      completed: typeof settings?.returnWindowDays === "number" && settings.returnWindowDays > 0,
      currentValue: settings?.returnWindowDays ? `${settings.returnWindowDays} days` : null,
      actionHint: "Configure exact return eligibility window in Settings.",
    },
    {
      key: "refundProcessingDays",
      label: "Refund Processing Timeline",
      category: "Policies & Fulfilment",
      completed: Boolean(settings?.refundProcessingDays?.trim()),
      currentValue: settings?.refundProcessingDays || null,
      actionHint: "Define realistic refund initiation timeline (e.g. 5–7 business days).",
    },
    {
      key: "shippingEstimates",
      label: "Processing & Delivery Estimates",
      category: "Policies & Fulfilment",
      completed: Boolean(
        settings?.estimatedProcessingDays?.trim() && settings?.estimatedDeliveryDays?.trim(),
      ),
      currentValue:
        settings?.estimatedProcessingDays && settings?.estimatedDeliveryDays
          ? `Process: ${settings.estimatedProcessingDays}, Delivery: ${settings.estimatedDeliveryDays}`
          : null,
      actionHint: "Configure dispatch & delivery timelines in Settings.",
    },
    {
      key: "policyEffectiveDates",
      label: "Policy Effective Dates & Publishing",
      category: "Policies & Fulfilment",
      completed: allPoliciesHaveEffectiveDate,
      currentValue: allPoliciesHaveEffectiveDate ? "All 6 policies dated & published" : null,
      actionHint: "Set effective date on all 6 policy pages in Admin > Policies.",
    },
    {
      key: "razorpayCredentials",
      label: "Razorpay Keys Configured on Server",
      category: "Payments & Environment",
      completed: razorpayConfigured,
      currentValue: razorpayConfigured
        ? `Mode: ${razorpayMode}`
        : "Disabled (pre-verification)",
      actionHint:
        "Configure Razorpay Key ID, Key Secret & Webhook Secret in Store Settings or Vercel env.",
    },
  ];

  const completedCount = items.filter((i) => i.completed).length;
  return {
    items,
    completedCount,
    totalCount: items.length,
    readyForGatewayReview: items
      .filter((i) => i.category !== "Payments & Environment")
      .every((i) => i.completed),
  };
}
