import type { Metadata } from "next";
import React from "react";
import { getPolicyBySlug } from "@/lib/services/storefront";
import { PolicyDocumentView } from "@/components/policies/PolicyDocumentView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cancellation Policy",
  description: "Order cancellation rules and prepaid refund handling for THE GOKU DRIP.",
};

export default async function CancellationPolicyPage() {
  const { policy, settings } = await getPolicyBySlug("cancellation-policy");
  return <PolicyDocumentView policy={policy} settings={settings} />;
}
