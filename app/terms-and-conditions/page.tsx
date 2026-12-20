import type { Metadata } from "next";
import React from "react";
import { getPolicyBySlug } from "@/lib/services/storefront";
import { PolicyDocumentView } from "@/components/policies/PolicyDocumentView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Terms of website access, pricing, orders, intellectual property, and liability for THE GOKU DRIP.",
};

export default async function TermsPage() {
  const { policy, settings } = await getPolicyBySlug("terms-and-conditions");
  return <PolicyDocumentView policy={policy} settings={settings} />;
}
