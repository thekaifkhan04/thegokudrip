import type { Metadata } from "next";
import React from "react";
import { getPublicSiteSettings } from "@/lib/services/storefront";
import { ContactClient } from "@/components/forms/ContactClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Contact THE GOKU DRIP customer support for order help, shipping updates, returns, or sizing questions.",
};

export default async function ContactPage() {
  const settings = await getPublicSiteSettings();
  return <ContactClient settings={settings} />;
}
