"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { Mail, Phone } from "lucide-react";
import { SpinText } from "@/components/navigation/SpinText";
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
  if (pathname?.startsWith("/admin")) {
    return null;
  }
  return <FooterContent settings={settings} categories={categories} />;
}

function FooterContent({
  settings,
  categories,
}: {
  settings: PublicSiteSettings;
  categories: { name: string; slug: string }[];
}) {
  const prefersReducedMotion = useReducedMotion();
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const [spotlight, setSpotlight] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [feedback, setFeedback] = useState("");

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
      ],
    },
    {
      heading: "Categories",
      links: [
        ...categories.slice(0, 3).map((cat) => ({
          label: cat.name,
          href: `/shop?category=${cat.slug}`,
        })),
        { label: "Pricing", href: "/pricing" },
      ],
    },
    {
      heading: "Support",
      links: [
        { label: "Track Order", href: "/track-order" },
        { label: "Shipping Policy", href: "/shipping-policy" },
        { label: "Return Policy", href: "/return-policy" },
        { label: "FAQs", href: "/faqs" },
      ],
    },
    {
      heading: "Company",
      links: [
        { label: "About Us", href: "/about-us" },
        { label: "Contact Us", href: "/contact-us" },
        { label: "My Account", href: "/account" },
        { label: "Privacy Policy", href: "/privacy-policy" },
      ],
    },
  ];

  const legalLinks = [
    { label: "Terms", href: "/terms-and-conditions" },
    { label: "Refunds", href: "/refund-policy" },
    { label: "Cancellation", href: "/cancellation-policy" },
  ];

  const navHeadingClass =
    "text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40 mb-4";
  const navLinkClass =
    "group inline-block text-[13px] text-white/75 hover:text-white transition-colors";
  const connectIconClass = "text-white/45 hover:text-white transition-colors";

  return (
    <footer className="relative z-30 bg-black text-white overflow-hidden">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 pt-8 pb-6 sm:pt-12 sm:pb-8">
        <div className="bg-black">
          {/* Top Bar: Logo Left + Static Boundary-Safe Newsletter Right */}
          <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <Link
              href="/"
              aria-label={settings.brandName}
              className="inline-flex items-center gap-3 group"
            >
              <div className="relative w-7 h-7 flex-shrink-0 overflow-hidden">
                <Image
                  src={settings.logoUrl || "/brand/tgd-hair-logo-white.png"}
                  alt={settings.brandName}
                  fill
                  sizes="28px"
                  className="object-contain brightness-0 invert transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <span className="font-display font-bold text-xs uppercase tracking-[0.14em] text-white">
                {settings.brandName}
              </span>
            </Link>

            <div id="newsletter" className="w-full sm:w-auto max-w-full">
              <form
                onSubmit={handleSubscribe}
                className="flex w-full sm:w-auto items-stretch gap-2"
              >
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email for drop alerts"
                  aria-label="Email address for newsletter"
                  className="min-w-0 flex-1 sm:flex-none sm:w-60 bg-white/[0.06] px-3.5 py-2.5 text-xs text-white placeholder:text-white/40 focus:outline-none focus:bg-white/[0.1] rounded-none"
                />
                <button
                  type="submit"
                  disabled={status === "loading"}
                  className="rounded-none bg-white text-black hover:bg-white/85 px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {status === "loading" ? "..." : settings.newsletterCtaText || "Subscribe"}
                </button>
              </form>
              {feedback && (
                <p
                  className={`text-[11px] mt-1.5 ${
                    status === "error" ? "text-red-400" : "text-white/70"
                  }`}
                >
                  {feedback}
                </p>
              )}
            </div>
          </div>

          {/* Middle Row: 4 Menu Columns Left + Brand Crest Right */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-9 py-8 lg:py-10 pr-0 lg:pr-10 grid grid-cols-2 sm:grid-cols-4 gap-8">
              {navColumns.map((col) => (
                <div key={col.heading}>
                  <h3 className={navHeadingClass}>{col.heading}</h3>
                  <ul className="space-y-2.5">
                    {col.links.map((item) => (
                      <li key={`${col.heading}-${item.href}`}>
                        <Link href={item.href} className={navLinkClass}>
                          <SpinText text={item.label} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="hidden lg:flex lg:col-span-3 items-center justify-center p-8">
              <div className="relative w-44 h-44 xl:w-52 xl:h-52 opacity-90">
                <Image
                  src={settings.logoUrl || "/brand/tgd-hair-logo-white.png"}
                  alt={settings.brandName}
                  fill
                  sizes="208px"
                  className="object-contain brightness-0 invert"
                />
              </div>
            </div>
          </div>

          {/* Bottom Bar: Copyright & Legal Left + Socials Right */}
          <div className="py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] uppercase tracking-[0.12em] text-white/45">
              <span>
                © {new Date().getFullYear()} {settings.brandName}
              </span>
              {legalLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group inline-block hover:text-white transition-colors"
                >
                  <SpinText text={item.label} />
                </Link>
              ))}
            </div>

            {(hasContactInfo || socialLinks.length > 0) && (
              <div className="flex items-center gap-4">
                {settings.officialEmail && (
                  <a
                    href={`mailto:${settings.officialEmail}`}
                    aria-label="Email"
                    className={connectIconClass}
                  >
                    <Mail className="w-4 h-4" />
                  </a>
                )}
                {settings.contactPhone && (
                  <a
                    href={`tel:${settings.contactPhone.replace(/\s+/g, "")}`}
                    aria-label="Phone"
                    className={connectIconClass}
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                )}
                {socialLinks.map(({ key, ariaLabel, href, Icon }) => (
                  <a
                    key={key}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={ariaLabel}
                    className={connectIconClass}
                  >
                    <Icon className="w-4 h-4" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-Width Outlined Wordmark with Bottom 1/4 Clipped + Cursor Spotlight & Scroll Rise */}
      <div
        ref={wordmarkRef}
        aria-hidden="true"
        onMouseMove={(e) => {
          if (prefersReducedMotion || !wordmarkRef.current) return;
          const rect = wordmarkRef.current.getBoundingClientRect();
          setSpotlight({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            active: true,
          });
        }}
        onMouseLeave={() => setSpotlight((s) => ({ ...s, active: false }))}
        className="relative w-full select-none overflow-hidden text-center"
      >
        <motion.p
          initial={prefersReducedMotion ? false : { y: "48%", opacity: 0.35 }}
          whileInView={{ y: "25%", opacity: 1 }}
          viewport={{ once: false, amount: 0.2 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="font-display font-bold uppercase tracking-[0.02em] leading-[0.82] text-[8.8vw] whitespace-nowrap will-change-transform"
          style={{
            color: "rgba(255, 255, 255, 0.02)",
            WebkitTextStroke: "1px rgba(255, 255, 255, 0.14)",
          }}
        >
          {settings.brandName}
        </motion.p>

        {/* Ambient Diagonal Highlight Sweep */}
        {!prefersReducedMotion && (
          <motion.p
            initial={{ y: "48%" }}
            whileInView={{ y: "25%" }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-0 font-display font-bold uppercase tracking-[0.02em] leading-[0.82] text-[8.8vw] whitespace-nowrap"
          >
            <motion.span
              animate={{
                backgroundPosition: ["200% 0%", "-200% 0%"],
              }}
              transition={{
                duration: 3.4,
                repeat: Infinity,
                repeatDelay: 2.8,
                ease: "easeInOut",
              }}
              className="inline-block w-full bg-clip-text text-transparent"
              style={{
                backgroundImage:
                  "linear-gradient(105deg, transparent 35%, rgba(255,255,255,0.42) 50%, transparent 65%)",
                backgroundSize: "200% 100%",
              }}
            >
              {settings.brandName}
            </motion.span>
          </motion.p>
        )}

        {/* Cursor-Following Illuminated Layer */}
        {!prefersReducedMotion && (
          <motion.p
            initial={{ y: "48%" }}
            whileInView={{ y: "25%" }}
            viewport={{ once: false, amount: 0.2 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-0 font-display font-bold uppercase tracking-[0.02em] leading-[0.82] text-[8.8vw] whitespace-nowrap transition-opacity duration-300"
            style={{
              color: "rgba(255, 255, 255, 0.16)",
              WebkitTextStroke: "1px rgba(255, 255, 255, 0.78)",
              filter: "drop-shadow(0 0 18px rgba(255, 255, 255, 0.22))",
              opacity: spotlight.active ? 1 : 0,
              maskImage: `radial-gradient(300px circle at ${spotlight.x}px ${spotlight.y}px, black 0%, transparent 72%)`,
              WebkitMaskImage: `radial-gradient(300px circle at ${spotlight.x}px ${spotlight.y}px, black 0%, transparent 72%)`,
            }}
          >
            {settings.brandName}
          </motion.p>
        )}
      </div>
    </footer>
  );
}
