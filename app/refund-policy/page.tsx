import type { Metadata } from "next";
import React from "react";
import { getPolicyBySlug } from "@/lib/services/storefront";
import { PolicyDocumentView } from "@/components/policies/PolicyDocumentView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Refund Policy",
  description: "Refund eligibility, payment gateway settlement, and processing timelines at THE GOKU DRIP.",
};

export default async function RefundPolicyPage() {
  const { policy, settings } = await getPolicyBySlug("refund-policy");
  return <PolicyDocumentView policy={policy} settings={settings} />;
}
