import React from "react";
import { HomeScrollNavbar } from "@/components/navigation/ConditionalNavbar";
import { Footer } from "@/components/layout/Footer";
import { getLayoutNavigation, getPublicSiteSettings } from "@/lib/services/storefront";

export const revalidate = 300;

export default async function HomeGroupLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [settings, { categories, collections }] = await Promise.all([
    getPublicSiteSettings(),
    getLayoutNavigation(),
  ]);

  return (
    <>
      <HomeScrollNavbar
        settings={settings}
        categories={categories}
        collections={collections}
      />
      <main className="flex-1">{children}</main>
      <Footer settings={settings} categories={categories} />
    </>
  );
}
