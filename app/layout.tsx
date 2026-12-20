import type { Metadata } from "next";
import { Bebas_Neue, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { StoreProvider } from "@/store/store-context";
import { AnnouncementMarquee } from "@/components/navigation/AnnouncementMarquee";
import { Navbar } from "@/components/navigation/Navbar";
import { Footer } from "@/components/layout/Footer";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { getPublicSiteSettings } from "@/lib/services/storefront";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { SEED_CATEGORIES, SEED_COLLECTIONS } from "@/lib/services/default-catalog";
import { themeConfigToCssVars } from "@/lib/theme";

const bebasNeue = Bebas_Neue({
  variable: "--font-bebas",
  subsets: ["latin"],
  weight: "400",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://www.thegokudrip.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "THE GOKU DRIP (TGD) — Anime-Inspired Premium Streetwear",
    template: "%s | THE GOKU DRIP",
  },
  description:
    "Anime-inspired oversized streetwear tees, athletic compression wear, puff print tees, and wide-leg utility trousers by THE GOKU DRIP.",
  openGraph: {
    type: "website",
    siteName: "THE GOKU DRIP",
    title: "THE GOKU DRIP (TGD) — Anime-Inspired Premium Streetwear",
    description:
      "Heavyweight anime-inspired streetwear and athletic silhouettes built for the gym and the streets.",
    images: [{ url: "/brand/tgd-world-banner.webp", width: 1484, height: 1060, alt: "THE GOKU DRIP" }],
  },
  alternates: {
    canonical: "/",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const settings = await getPublicSiteSettings();
  const themeVars = themeConfigToCssVars(settings.themeConfig) as React.CSSProperties;

  let categories = SEED_CATEGORIES.map((c) => ({ name: c.name, slug: c.slug }));
  let collections = SEED_COLLECTIONS.map((c) => ({ name: c.name, slug: c.slug }));

  if (isDatabaseConfigured()) {
    try {
      const [dbCats, dbCols] = await Promise.all([
        prisma.category.findMany({
          where: { isActive: true },
          select: { name: true, slug: true },
          orderBy: { sortOrder: "asc" },
        }),
        prisma.collection.findMany({
          where: { isActive: true },
          select: { name: true, slug: true },
          orderBy: { sortOrder: "asc" },
        }),
      ]);
      if (dbCats.length) {
        categories = dbCats.filter((c) => c.slug !== "puff-print-t-shirts");
      }
      if (dbCols.length) collections = dbCols;
    } catch {
      // Keep fallback nav items if DB is temporarily unreachable
    }
  }

  return (
    <html
      lang="en"
      style={themeVars}
      className={`${bebasNeue.variable} ${plusJakartaSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-body bg-[var(--theme-bg)] text-[var(--theme-text)] selection:bg-[var(--theme-primary)] selection:text-white">
        <StoreProvider>
          <AnnouncementMarquee
            enabled={settings.marqueeEnabled}
            items={settings.marqueeItems}
            speedSeconds={settings.marqueeSpeed}
            bgColor={settings.marqueeBgColor}
            textColor={settings.marqueeTextColor}
          />
          <Navbar settings={settings} categories={categories} collections={collections} />
          <main className="flex-1">{children}</main>
          <Footer settings={settings} categories={categories} />
          <CartDrawer settings={settings} />
        </StoreProvider>
      </body>
    </html>
  );
}
