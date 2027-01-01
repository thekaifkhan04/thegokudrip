import type { Metadata } from "next";
import React from "react";
import { preconnect } from "react-dom";
import { getPublicSiteSettings } from "@/lib/services/storefront";
import CheckoutClient from "@/components/checkout/CheckoutClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Checkout",
  description: "Secure guest and customer checkout for THE GOKU DRIP.",
};

export default async function CheckoutPage() {
  preconnect("https://checkout.razorpay.com");
  preconnect("https://api.razorpay.com");
  const settings = await getPublicSiteSettings();
  return <CheckoutClient settings={settings} />;
}
