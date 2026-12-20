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
    <div className="bg-white text-[#07111F]">
      <div className="max-w-4xl mx-auto px-5 sm:px-8 lg:px-10 py-12 sm:py-16 space-y-10">
        <div className="pb-6 border-b border-[#E4EAF2]">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
            Support / Questions &amp; Care
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em]">
            Frequently Asked
          </h1>
        </div>

        <div className="divide-y divide-[#E4EAF2] border-b border-[#E4EAF2]">
          {faqs.map((item, idx) => (
            <div key={item.q} className="py-6 space-y-2">
              <span className="block font-mono text-[10px] text-[#7D8795]">
                0{idx + 1}
              </span>
              <h2 className="font-semibold text-base sm:text-lg text-[#07111F]">
                {item.q}
              </h2>
              <p className="text-sm text-[#7D8795] leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>

        <div className="pt-2">
          <Link
            href="/contact-us"
            className="inline-block rounded-none bg-[#07111F] text-white hover:bg-[#07111F]/85 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.14em] transition-colors"
          >
            Still Need Help? Contact Support
          </Link>
        </div>
      </div>
    </div>
  );
}
