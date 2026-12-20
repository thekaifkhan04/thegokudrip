import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { getPublicSiteSettings } from "@/lib/services/storefront";
import { formatINR } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description: "Answers to common questions about sizing, shipping, returns, and orders at THE GOKU DRIP.",
};

export default async function FaqsPage() {
  const settings = await getPublicSiteSettings();
  const faqs = [
    {
      q: "How do THE GOKU DRIP oversized tees fit?",
      a: "Our oversized tees feature a relaxed drop-shoulder cut. Check the exact chest, length, and shoulder chart on each product page before selecting your size.",
    },
    {
      q: "What are the shipping charges and free-shipping rules?",
      a:
        settings.shippingCharge <= 0 || settings.freeShippingThreshold <= 0
          ? "Standard shipping is completely FREE on all orders across serviceable Indian PIN codes—there are no shipping charges or minimum order requirements."
          : `Orders at or above ${formatINR(settings.freeShippingThreshold)} ship FREE across serviceable Indian PIN codes. Orders below ${formatINR(settings.freeShippingThreshold)} carry a flat shipping fee of ${formatINR(settings.shippingCharge)}.`,
    },
    {
      q: "Can I track my order without creating an account?",
      a: "Yes. Visit Track My Order and enter your TGD order number along with the email address used at checkout.",
    },
    {
      q: "How do returns and size exchanges work?",
      a: "Garments must be unworn, unwashed, and include all original brand tags and packaging. Full rules are documented on our Return Policy and Refund Policy pages.",
    },
    {
      q: "How do I wash graphic and puff-print tees?",
      a: "Machine wash cold inside-out with mild detergent, dry in shade, and never iron directly over screen or puff prints.",
    },
  ];

  return (
    <div className="bg-[var(--theme-bg)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-10 py-12 space-y-4">
        {faqs.map((item) => (
          <div
            key={item.q}
            className="rounded-[16px] border border-[var(--theme-border)] bg-[var(--theme-surface)] p-6 space-y-2"
          >
            <h2 className="font-bold text-base sm:text-lg">{item.q}</h2>
            <p className="text-sm text-[var(--theme-muted)] leading-relaxed">{item.a}</p>
          </div>
        ))}

        <div className="pt-4">
          <Link href="/contact-us" className="inline-block tgd-btn-primary px-6 py-3 text-xs">
            Still Need Help? Contact Support
          </Link>
        </div>
      </div>
    </div>
  );
}
