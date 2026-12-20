import type { Metadata } from "next";
import React from "react";
import { getPolicyBySlug } from "@/lib/services/storefront";
import { PolicyDocumentView } from "@/components/policies/PolicyDocumentView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How THE GOKU DRIP collects, uses, and protects customer and order information.",
};

export default async function PrivacyPolicyPage() {
  const { policy, settings } = await getPolicyBySlug("privacy-policy");
  return <PolicyDocumentView policy={policy} settings={settings} />;
}
