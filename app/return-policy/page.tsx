import type { Metadata } from "next";
import React from "react";
import { getPolicyBySlug } from "@/lib/services/storefront";
import { PolicyDocumentView } from "@/components/policies/PolicyDocumentView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Return & Exchange Policy",
  description: "Return eligibility, condition rules, and size exchange procedures for THE GOKU DRIP.",
};

export default async function ReturnPolicyPage() {
  const { policy, settings } = await getPolicyBySlug("return-policy");
  return <PolicyDocumentView policy={policy} settings={settings} />;
}
