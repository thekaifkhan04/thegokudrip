import type { Metadata } from "next";
import { Syncopate, Plus_Jakarta_Sans } from "next/font/google";
import { preconnect } from "react-dom";
import "./globals.css";
import { StoreProvider } from "@/store/store-context";
import { ConditionalNavbar } from "@/components/navigation/ConditionalNavbar";
import { Footer } from "@/components/layout/Footer";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { RouteTransitionOverlay } from "@/components/navigation/RouteTransitionOverlay";
import { getLayoutNavigation, getPublicSiteSettings } from "@/lib/services/storefront";
import { themeConfigToCssVars } from "@/lib/theme";

export const revalidate = 300;

const syncopate = Syncopate({
  variable: "--font-syncopate",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://thegokudrip.com";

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
    images: [
      {
        url: "https://res.cloudinary.com/nb6gxbjv/image/upload/v1797797457/tgd-brand/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "THE GOKU DRIP — Anime-Inspired Premium Streetwear",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "THE GOKU DRIP (TGD) — Anime-Inspired Premium Streetwear",
    description:
      "Heavyweight anime-inspired streetwear and athletic silhouettes built for the gym and the streets.",
    images: ["https://res.cloudinary.com/nb6gxbjv/image/upload/v1797797457/tgd-brand/og-image.jpg"],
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
  preconnect("https://res.cloudinary.com");
  const [settings, { categories, collections }] = await Promise.all([
    getPublicSiteSettings(),
    getLayoutNavigation(),
  ]);
  const themeVars = themeConfigToCssVars(settings.themeConfig) as React.CSSProperties;

  return (
    <html
      lang="en"
      style={themeVars}
      className={`${syncopate.variable} ${plusJakartaSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-body bg-[var(--theme-bg)] text-[var(--theme-text)] selection:bg-[var(--theme-primary)] selection:text-white">
        <StoreProvider>
          <ConditionalNavbar
            settings={settings}
            categories={categories}
            collections={collections}
          />
          <main className="flex-1">{children}</main>
          <Footer settings={settings} categories={categories} />
          <CartDrawer settings={settings} />
          <RouteTransitionOverlay />
        </StoreProvider>
      </body>
    </html>
  );
}
