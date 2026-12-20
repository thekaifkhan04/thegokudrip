export interface ThemeConfigData {
  appearance: "light" | "dark";
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  headerBgColor: string;
  textColor: string;
  mutedTextColor: string;
  buttonBgColor: string;
  buttonTextColor: string;
  borderColor: string;
  accentGradient: string | null;
  useAccentGradient: boolean;
}

export interface CarouselSlideData {
  id: string;
  slideType: "PRODUCT" | "PROMOTION" | "COLLECTION" | "DROP" | "OFFER";
  productId: string | null;
  badge: string | null;
  heading: string;
  subtitle: string | null;
  promoText: string | null;
  ctaLabel: string;
  ctaHref: string;
  secondaryCtaLabel: string | null;
  secondaryCtaHref: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export const DEFAULT_THEME_CONFIG: ThemeConfigData = {
  appearance: "light",
  primaryColor: "#1677FF",
  secondaryColor: "#07111F",
  accentColor: "#318BFF",
  backgroundColor: "#FFFFFF",
  surfaceColor: "#F5F8FC",
  headerBgColor: "#FFFFFF",
  textColor: "#171B23",
  mutedTextColor: "#7D8795",
  buttonBgColor: "#1677FF",
  buttonTextColor: "#FFFFFF",
  borderColor: "#E4EAF2",
  accentGradient: "linear-gradient(135deg, #07111F 0%, #0B1F3A 55%, #1677FF 100%)",
  useAccentGradient: true,
};

export const DARK_THEME_PRESET: ThemeConfigData = {
  appearance: "dark",
  primaryColor: "#1677FF",
  secondaryColor: "#0B1F3A",
  accentColor: "#318BFF",
  backgroundColor: "#07111F",
  surfaceColor: "#0B1F3A",
  headerBgColor: "#07111F",
  textColor: "#F5F8FC",
  mutedTextColor: "#A9D3FF",
  buttonBgColor: "#1677FF",
  buttonTextColor: "#FFFFFF",
  borderColor: "#1A3254",
  accentGradient: "linear-gradient(135deg, #07111F 0%, #0B1F3A 55%, #1677FF 100%)",
  useAccentGradient: true,
};

export function resolveThemeConfig(
  raw?: Partial<Record<keyof ThemeConfigData, string | boolean | null | undefined>> | null,
): ThemeConfigData {
  const appearance = raw?.appearance === "dark" ? "dark" : "light";
  const base = appearance === "dark" && !raw?.backgroundColor ? DARK_THEME_PRESET : DEFAULT_THEME_CONFIG;

  return {
    appearance,
    primaryColor: (raw?.primaryColor as string) || base.primaryColor,
    secondaryColor: (raw?.secondaryColor as string) || base.secondaryColor,
    accentColor: (raw?.accentColor as string) || base.accentColor,
    backgroundColor: (raw?.backgroundColor as string) || base.backgroundColor,
    surfaceColor: (raw?.surfaceColor as string) || base.surfaceColor,
    headerBgColor: (raw?.headerBgColor as string) || base.headerBgColor,
    textColor: (raw?.textColor as string) || base.textColor,
    mutedTextColor: (raw?.mutedTextColor as string) || base.mutedTextColor,
    buttonBgColor: (raw?.buttonBgColor as string) || base.buttonBgColor,
    buttonTextColor: (raw?.buttonTextColor as string) || base.buttonTextColor,
    borderColor: (raw?.borderColor as string) || base.borderColor,
    accentGradient:
      raw?.accentGradient !== undefined
        ? ((raw.accentGradient as string | null) ?? null)
        : base.accentGradient,
    useAccentGradient:
      typeof raw?.useAccentGradient === "boolean"
        ? raw.useAccentGradient
        : base.useAccentGradient,
  };
}

export function themeConfigToCssVars(theme: ThemeConfigData): Record<string, string> {
  return {
    "--theme-primary": theme.primaryColor,
    "--theme-secondary": theme.secondaryColor,
    "--theme-accent": theme.accentColor,
    "--theme-bg": theme.backgroundColor,
    "--theme-surface": theme.surfaceColor,
    "--theme-header-bg": theme.headerBgColor,
    "--theme-text": theme.textColor,
    "--theme-muted": theme.mutedTextColor,
    "--theme-button-bg": theme.buttonBgColor,
    "--theme-button-text": theme.buttonTextColor,
    "--theme-border": theme.borderColor,
    "--theme-gradient":
      theme.useAccentGradient && theme.accentGradient
        ? theme.accentGradient
        : `linear-gradient(135deg, ${theme.secondaryColor} 0%, ${theme.primaryColor} 100%)`,
  };
}

export function isSlideScheduledActive(
  slide: Pick<CarouselSlideData, "isActive" | "startsAt" | "endsAt">,
  now: Date = new Date(),
): boolean {
  if (!slide.isActive) return false;
  if (slide.startsAt) {
    const start = new Date(slide.startsAt);
    if (!Number.isNaN(start.getTime()) && now < start) return false;
  }
  if (slide.endsAt) {
    const end = new Date(slide.endsAt);
    if (!Number.isNaN(end.getTime()) && now > end) return false;
  }
  return true;
}

export const DEFAULT_CAROUSEL_SLIDES: CarouselSlideData[] = [
  {
    id: "slide-1",
    slideType: "PRODUCT",
    productId: null,
    badge: "SIGNATURE DROP",
    heading: "Goku Ronin Heavyweight Tee",
    subtitle:
      "240 GSM combed ring-spun cotton in a structured drop-shoulder silhouette with signature Ronin artwork.",
    promoText: "Limited Edition Drop",
    ctaLabel: "Shop Now",
    ctaHref: "/product/goku-ronin-streetwear-tee",
    secondaryCtaLabel: "Explore Tees",
    secondaryCtaHref: "/shop?category=oversized-t-shirts",
    imageUrl: "/images/products/goku-ronin-tee.webp",
    sortOrder: 1,
    isActive: true,
    startsAt: null,
    endsAt: null,
  },
  {
    id: "slide-2",
    slideType: "COLLECTION",
    productId: null,
    badge: "ATHLETIC & STREET",
    heading: "Engineered For Training & Streets",
    subtitle:
      "Second-skin 4-way stretch compression gear and heavyweight oversized silhouettes built with TGD discipline.",
    promoText: "Free shipping on qualifying orders",
    ctaLabel: "Shop Collection",
    ctaHref: "/collections/latest-drops",
    secondaryCtaLabel: "All Products",
    secondaryCtaHref: "/shop",
    imageUrl: "/images/tgd-showcase-stage.webp",
    sortOrder: 2,
    isActive: true,
    startsAt: null,
    endsAt: null,
  },
  {
    id: "slide-3",
    slideType: "PRODUCT",
    productId: null,
    badge: "URBAN UTILITY",
    heading: "Performance Wide-Leg Trouser",
    subtitle:
      "320 GSM heavy loopknit utility trousers with crisp wide-leg drape and signature TGD crest detailing.",
    promoText: "Bestseller Silhouette",
    ctaLabel: "View Trouser",
    ctaHref: "/product/performance-trouser-urban-limited-edition",
    secondaryCtaLabel: "Shop Trousers",
    secondaryCtaHref: "/shop?category=oversized-trousers",
    imageUrl: "/images/products/tgd-black-trouser.webp",
    sortOrder: 3,
    isActive: true,
    startsAt: null,
    endsAt: null,
  },
];
