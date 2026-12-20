import type { Metadata } from "next";
import React from "react";
import { getPolicyBySlug } from "@/lib/services/storefront";
import { PolicyDocumentView } from "@/components/policies/PolicyDocumentView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Shipping & Delivery Policy",
  description: "Dispatch timelines, shipping rates, free-shipping thresholds, and courier delivery at THE GOKU DRIP.",
};

export default async function ShippingPolicyPage() {
  const { policy, settings } = await getPolicyBySlug("shipping-policy");
  return <PolicyDocumentView policy={policy} settings={settings} />;
}
