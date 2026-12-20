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
    <div className="bg-[var(--theme-bg)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-10 py-12 space-y-8">
        <h1 className="tgd-display-page text-[var(--theme-text)]">
          {policy.title}
        </h1>
        {policy.sections.map((section, idx) => (
          <section
            key={idx}
            className="space-y-2 border-b border-[var(--theme-border)] pb-6 last:border-b-0"
          >
            <h2 className="font-bold text-xl">{section.heading}</h2>
            <p className="text-sm sm:text-base text-[var(--theme-muted)] leading-relaxed whitespace-pre-line">
              {interpolatePolicyText(section.body, settings)}
            </p>
          </section>
        ))}

        <div className="rounded-[16px] bg-[var(--theme-surface)] border border-[var(--theme-border)] p-6 text-xs text-[var(--theme-muted)] space-y-2">
          <p className="font-semibold text-[var(--theme-text)]">Merchant &amp; Support Details</p>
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
                className="underline text-[var(--theme-primary)]"
              >
                {settings.officialEmail}
              </a>
            ) : (
              <Link href="/contact-us" className="underline text-[var(--theme-primary)]">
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
