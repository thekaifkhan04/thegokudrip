import React from "react";
import { Navbar } from "@/components/navigation/Navbar";
import { Footer } from "@/components/layout/Footer";
import { getLayoutNavigation, getPublicSiteSettings } from "@/lib/services/storefront";

export const revalidate = 300;

export default async function StoreGroupLayout({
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
      <Navbar
        settings={settings}
        categories={categories}
        collections={collections}
      />
      <main className="flex-1">{children}</main>
      <Footer settings={settings} categories={categories} />
    </>
  );
}
