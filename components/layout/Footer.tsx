"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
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

function FooterScatterItem({
  progress,
  from,
  endAt = 0.85,
  className = "",
  children,
}: {
  progress: MotionValue<number>;
  from: { x: number; y: number; scale: number; rotate: number };
  endAt?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const prefersReducedMotion = useReducedMotion();
  const x = useTransform(progress, [0, endAt], [from.x, 0]);
  const y = useTransform(progress, [0, endAt], [from.y, 0]);
  const scale = useTransform(progress, [0, endAt], [from.scale, 1]);
  const rotate = useTransform(progress, [0, endAt], [from.rotate, 0]);
  const opacity = useTransform(progress, [0, endAt * 0.75], [0.15, 1]);

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      style={{ x, y, scale, rotate, opacity }}
      className={`will-change-transform origin-center ${className}`}
    >
      {children}
    </motion.div>
  );
}

const ITEM_SCATTER_OFFSETS = [
  { x: -36, y: 24, scale: 1.22, rotate: -4 },
  { x: 28, y: -22, scale: 1.18, rotate: 3.5 },
  { x: -22, y: -30, scale: 1.26, rotate: -2.5 },
  { x: 40, y: 28, scale: 1.2, rotate: 4 },
  { x: -42, y: 14, scale: 1.24, rotate: 2.5 },
  { x: 20, y: 34, scale: 1.16, rotate: -3.5 },
  { x: 34, y: -18, scale: 1.28, rotate: 3 },
  { x: -16, y: 38, scale: 1.19, rotate: -2 },
];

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
  return <FooterContent settings={settings} categories={categories} pathname={pathname} />;
}

function FooterContent({
  settings,
  categories,
  pathname,
}: {
  settings: PublicSiteSettings;
  categories: { name: string; slug: string }[];
  pathname: string | null;
}) {
  const prefersReducedMotion = useReducedMotion();
  const footerRef = useRef<HTMLElement>(null);
  const wordmarkRef = useRef<HTMLDivElement>(null);
  const [spotlight, setSpotlight] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const { scrollYProgress } = useScroll({
    target: footerRef,
    offset: ["start end", "end end"],
  });
  const [navbarHiddenAtCta, setNavbarHiddenAtCta] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  useEffect(() => {
    if (pathname !== "/") {
      setNavbarHiddenAtCta(false);
      return;
    }
    const check = () => {
      const campaign = document.getElementById("tgd-campaign-cta");
      setNavbarHiddenAtCta(campaign ? campaign.getBoundingClientRect().top <= 64 : false);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check, { passive: true });
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [pathname]);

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
  const connectIconClass =
    "text-white/45 hover:text-white transition-colors";

  return (
    <footer ref={footerRef} className="relative z-30 bg-black text-white">
      <div className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-10 pt-8 pb-6 sm:pt-12 sm:pb-8">
        {/* Borderless Minimal Dark Bento Layout */}
        <div className="bg-black">
          {/* Top Bar: Logo Left + Newsletter Right (each scattered individually) */}
          <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <FooterScatterItem
              progress={scrollYProgress}
              from={{ x: -48, y: -26, scale: 1.35, rotate: -6 }}
              endAt={0.78}
            >
              <Link href="/" aria-label={settings.brandName} className="inline-flex items-center gap-3 group">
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
            </FooterScatterItem>

            <FooterScatterItem
              progress={scrollYProgress}
              from={{ x: 52, y: -20, scale: 1.18, rotate: 3 }}
              endAt={0.8}
              className="w-full sm:w-auto"
            >
              <div id="newsletter" className="w-full sm:w-auto">
                <form
                  onSubmit={handleSubscribe}
                  className="flex items-stretch gap-2"
                >
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email for drop alerts"
                    aria-label="Email address for newsletter"
                    className="w-full sm:w-60 bg-white/[0.06] px-3.5 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none focus:bg-white/[0.1] rounded-none"
                  />
                  <button
                    type="submit"
                    disabled={status === "loading"}
                    className="rounded-none bg-white text-black hover:bg-white/85 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    {status === "loading" ? "..." : "Subscribe"}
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
            </FooterScatterItem>
          </div>

          {/* Middle Row: 4 Menu Columns Left + Brand Crest Right (individual item scatter) */}
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-9 py-8 lg:py-10 pr-0 lg:pr-10 grid grid-cols-2 sm:grid-cols-4 gap-8">
              {navColumns.map((col, colIdx) => (
                <div key={col.heading}>
                  <FooterScatterItem
                    progress={scrollYProgress}
                    from={ITEM_SCATTER_OFFSETS[colIdx % ITEM_SCATTER_OFFSETS.length]}
                    endAt={0.82}
                  >
                    <h3 className={navHeadingClass}>{col.heading}</h3>
                  </FooterScatterItem>
                  <ul className="space-y-2.5">
                    {col.links.map((item, linkIdx) => {
                      const scatter =
                        ITEM_SCATTER_OFFSETS[
                          (colIdx * 3 + linkIdx + 1) % ITEM_SCATTER_OFFSETS.length
                        ];
                      return (
                        <li key={`${col.heading}-${item.href}`}>
                          <FooterScatterItem
                            progress={scrollYProgress}
                            from={scatter}
                            endAt={0.88}
                          >
                            <Link href={item.href} className={navLinkClass}>
                              <SpinText text={item.label} />
                            </Link>
                          </FooterScatterItem>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>

            <div className="hidden lg:flex lg:col-span-3 items-center justify-center p-8">
              <FooterScatterItem
                progress={scrollYProgress}
                from={{ x: 64, y: 36, scale: 1.45, rotate: 10 }}
                endAt={0.88}
              >
                <motion.div
                  layoutId={
                    !prefersReducedMotion && navbarHiddenAtCta
                      ? "tgd-brand-mark"
                      : undefined
                  }
                  transition={{ type: "spring", stiffness: 190, damping: 22, mass: 0.95 }}
                  className="relative w-44 h-44 xl:w-52 xl:h-52 opacity-90"
                >
                  <Image
                    src={settings.logoUrl || "/brand/tgd-hair-logo-white.png"}
                    alt={settings.brandName}
                    fill
                    sizes="208px"
                    className="object-contain brightness-0 invert"
                  />
                </motion.div>
              </FooterScatterItem>
            </div>
          </div>

          {/* Bottom Bar: Copyright & Legal Left + Socials Right */}
          <div className="py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <FooterScatterItem
              progress={scrollYProgress}
              from={{ x: -32, y: 24, scale: 1.14, rotate: -2 }}
              endAt={0.92}
            >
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
            </FooterScatterItem>

            {(hasContactInfo || socialLinks.length > 0) && (
              <FooterScatterItem
                progress={scrollYProgress}
                from={{ x: 38, y: 22, scale: 1.24, rotate: 4 }}
                endAt={0.92}
              >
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
              </FooterScatterItem>
            )}
          </div>
        </div>

      </div>

      {/* Full-Width 100vw Outlined Wordmark with Bottom 1/4 Clipped + Cursor Spotlight & Scroll Rise */}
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
