"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import type { PublicSiteSettings } from "@/lib/services/storefront";

function InstagramIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function XIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 4l16 16" />
      <path d="M20 4L4 20" />
    </svg>
  );
}

function YouTubeIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect width="20" height="14" x="2" y="5" rx="4" />
      <polygon points="10 9 15 12 10 15 10 9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Footer({
  settings,
  categories,
}: {
  settings: PublicSiteSettings;
  categories: { name: string; slug: string }[];
}) {
  const pathname = usePathname();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("loading");
    setFeedback("");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source: "footer" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setFeedback(data.error || "Could not subscribe.");
        return;
      }
      setStatus("success");
      setFeedback(data.message || "Subscribed to TGD drop updates.");
      if (!data.alreadySubscribed) setEmail("");
    } catch {
      setStatus("error");
      setFeedback("Network error. Please try again.");
    }
  };

  const hasContactInfo = Boolean(
    settings.officialEmail || settings.contactPhone || settings.registeredAddress,
  );
  const socialLinks = [
    settings.instagramUrl
      ? {
          key: "instagram",
          label: "Instagram",
          ariaLabel: `Follow ${settings.brandName} on Instagram`,
          href: settings.instagramUrl,
          Icon: InstagramIcon,
        }
      : null,
    settings.twitterUrl
      ? {
          key: "twitter",
          label: "X",
          ariaLabel: `Follow ${settings.brandName} on X`,
          href: settings.twitterUrl,
          Icon: XIcon,
        }
      : null,
    settings.youtubeUrl
      ? {
          key: "youtube",
          label: "YouTube",
          ariaLabel: `Watch ${settings.brandName} on YouTube`,
          href: settings.youtubeUrl,
          Icon: YouTubeIcon,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  const navColumns = [
    {
      heading: "Shop",
      links: [
        { label: "All Products", href: "/shop" },
        { label: "New Arrivals", href: "/collections/latest-drops" },
        { label: "Bestsellers", href: "/collections/bestsellers" },
        { label: "Collections", href: "/collections" },
        ...categories.slice(0, 3).map((cat) => ({
          label: cat.name,
          href: `/shop?category=${cat.slug}`,
        })),
      ],
    },
    {
      heading: "Company",
      links: [
        { label: "About Us", href: "/about-us" },
        { label: "Contact Us", href: "/contact-us" },
        { label: "INR Pricing", href: "/pricing" },
        { label: "My Account", href: "/account" },
      ],
    },
    {
      heading: "Support",
      links: [
        { label: "Shipping Policy", href: "/shipping-policy" },
        { label: "Return Policy", href: "/return-policy" },
        { label: "Refund Policy", href: "/refund-policy" },
        { label: "FAQs", href: "/faqs" },
        { label: "Track Order", href: "/track-order" },
      ],
    },
    {
      heading: "Legal",
      links: [
        { label: "Privacy Policy", href: "/privacy-policy" },
        { label: "Terms and Conditions", href: "/terms-and-conditions" },
        { label: "Cancellation Policy", href: "/cancellation-policy" },
      ],
    },
  ];

  const navHeadingClass =
    "text-xs font-semibold uppercase tracking-[0.16em] text-[#A9D3FF] mb-4";
  const navLinkClass = "text-sm text-white/75 hover:text-white transition-colors";
  const connectPillClass =
    "group inline-flex items-center gap-2 rounded-[10px] bg-[#0B1F3A] border border-white/15 hover:border-[#318BFF] hover:bg-[#1677FF]/15 px-3 py-2 text-xs font-medium text-white/85 hover:text-white transition-colors";

  return (
    <footer className="bg-[#07111F] text-white border-t border-white/10">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand + Newsletter + Connect Column */}
          <div className="lg:col-span-4 space-y-5">
            <Link href="/" className="inline-flex items-center gap-3 group">
              <div className="relative w-10 h-10 rounded-[10px] bg-white p-1 flex-shrink-0 overflow-hidden">
                <Image
                  src={settings.logoUrl || "/brand/tgd-hair-logo.png"}
                  alt={settings.brandName}
                  fill
                  sizes="40px"
                  className="object-contain p-0.5 transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <p className="font-bold text-base tracking-tight">
                {settings.brandName}
              </p>
            </Link>

            <p className="text-sm text-white/70 leading-relaxed max-w-sm">
              {settings.brandStoryBody}
            </p>

            {/* Compact Newsletter Subscription */}
            <div id="newsletter" className="max-w-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A9D3FF] mb-2">
                Drop Alerts &amp; Updates
              </p>
              <form onSubmit={handleSubscribe} className="flex gap-2">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  aria-label="Email address for newsletter"
                  className="flex-1 rounded-[10px] bg-[#0B1F3A] border border-white/15 px-3.5 py-2.5 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[#318BFF]"
                />
                <button
                  type="submit"
                  disabled={status === "loading"}
                  className="rounded-[10px] bg-[#1677FF] hover:bg-[#318BFF] text-white px-4 py-2.5 text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {status === "loading" ? "..." : "Join"}
                </button>
              </form>
              {feedback && (
                <p
                  className={`text-[11px] mt-1.5 ${
                    status === "error" ? "text-red-400" : "text-[#A9D3FF]"
                  }`}
                >
                  {feedback}
                </p>
              )}
            </div>

            {/* Verified Contact & Social Channels */}
            {(hasContactInfo || socialLinks.length > 0) && (
              <div className="max-w-sm space-y-2.5 pt-1">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#A9D3FF]">
                  Connect
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  {settings.officialEmail && (
                    <a
                      href={`mailto:${settings.officialEmail}`}
                      className={connectPillClass}
                    >
                      <Mail className="w-3.5 h-3.5 text-[#A9D3FF] group-hover:text-white transition-colors" />
                      <span>{settings.officialEmail}</span>
                    </a>
                  )}
                  {settings.contactPhone && (
                    <a
                      href={`tel:${settings.contactPhone.replace(/\s+/g, "")}`}
                      className={connectPillClass}
                    >
                      <Phone className="w-3.5 h-3.5 text-[#A9D3FF] group-hover:text-white transition-colors" />
                      <span>{settings.contactPhone}</span>
                    </a>
                  )}
                  {socialLinks.map(({ key, label, ariaLabel, href, Icon }) => (
                    <a
                      key={key}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={ariaLabel}
                      className={connectPillClass}
                    >
                      <Icon className="w-3.5 h-3.5 text-[#A9D3FF] group-hover:text-white transition-colors" />
                      <span>{label}</span>
                      <ArrowUpRight className="w-3 h-3 text-white/45 group-hover:text-[#A9D3FF] transition-colors" />
                    </a>
                  ))}
                </div>

                {settings.registeredAddress && (
                  <p className="flex items-start gap-2 text-xs text-white/60 leading-relaxed pt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-[#A9D3FF]/80 flex-shrink-0 mt-0.5" />
                    <span>{settings.registeredAddress}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Consistent 4-Column Navigation */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-8">
            {navColumns.map((col) => (
              <div key={col.heading}>
                <h3 className={navHeadingClass}>{col.heading}</h3>
                <ul className="space-y-2.5">
                  {col.links.map((item) => (
                    <li key={`${col.heading}-${item.href}`}>
                      <Link href={item.href} className={navLinkClass}>
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/55">
          <p>
            © {new Date().getFullYear()} {settings.brandName}
            {settings.legalBusinessName ? ` (${settings.legalBusinessName})` : ""}. All rights reserved.
          </p>
          <p>
            <a href="https://www.thegokudrip.com" className="hover:text-[#A9D3FF] transition-colors">
              www.thegokudrip.com
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
