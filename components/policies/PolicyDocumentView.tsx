import React from "react";
import Link from "next/link";
import { interpolatePolicyText, type PublicSiteSettings } from "@/lib/services/storefront";

export function PolicyDocumentView({
  policy,
  settings,
}: {
  policy: {
    slug: string;
    title: string;
    effectiveDate: string | null;
    summary: string;
    sections: { heading: string; body: string }[];
    isPublished: boolean;
  } | null;
  settings: PublicSiteSettings;
}) {
  if (!policy || !policy.isPublished) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <h1 className="tgd-display-page">Policy Unavailable</h1>
        <p className="text-sm text-[var(--theme-muted)] mt-2">
          This policy page is currently being updated by THE GOKU DRIP.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white text-[#07111F]">
      <div className="max-w-4xl mx-auto px-5 sm:px-8 lg:px-10 py-12 sm:py-16 space-y-10">
        <div className="pb-6 border-b border-[#E4EAF2]">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7D8795] mb-2">
            Legal &amp; Policy
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl uppercase tracking-[0.04em] text-[#07111F]">
            {policy.title}
          </h1>
        </div>
        {policy.sections.map((section, idx) => (
          <section
            key={idx}
            className="space-y-2.5 border-b border-[#E4EAF2] pb-6 last:border-b-0"
          >
            <h2 className="font-bold text-lg text-[#07111F]">{section.heading}</h2>
            <p className="text-sm sm:text-[15px] text-[#7D8795] leading-relaxed whitespace-pre-line">
              {interpolatePolicyText(section.body, settings)}
            </p>
          </section>
        ))}

        <div className="rounded-none bg-[#F5F8FC] border border-[#E4EAF2] p-6 text-xs text-[#7D8795] space-y-2">
          <p className="font-bold uppercase tracking-[0.12em] text-[#07111F]">
            Merchant &amp; Support Details
          </p>
          <p>
            Brand: {settings.brandName} ({settings.brandIdentity})
            {settings.legalBusinessName ? ` · Legal Entity: ${settings.legalBusinessName}` : ""}
          </p>
          {settings.registeredAddress && <p>Registered Address: {settings.registeredAddress}</p>}
          <p>
            Support:{" "}
            {settings.officialEmail ? (
              <a
                href={`mailto:${settings.officialEmail}`}
                className="underline text-[#07111F]"
              >
                {settings.officialEmail}
              </a>
            ) : (
              <Link href="/contact-us" className="underline text-[#07111F]">
                Contact Us Form
              </Link>
            )}
            {settings.contactPhone ? ` · Phone: ${settings.contactPhone}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
