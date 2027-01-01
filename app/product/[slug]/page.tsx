import type { Metadata } from "next";
import React from "react";
import { notFound } from "next/navigation";
import { getProductBySlug, getPublicSiteSettings, queryShopProducts } from "@/lib/services/storefront";
import { ProductDetailClient } from "@/components/products/ProductDetailClient";

export const revalidate = 300;

export async function generateStaticParams() {
  try {
    const { products } = await queryShopProducts({ limit: 48 });
    return products.map((p) => ({ slug: p.slug }));
  } catch {
    return [];
  }
}

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://thegokudrip.com";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProductBySlug(slug);
  if (!data) {
    return { title: "Product Not Found" };
  }

  const primaryImg = data.product.images[0]?.url || "/brand/tgd-world-banner.webp";
  return {
    title: data.product.seoTitle || data.product.name,
    description: data.product.seoDescription || data.product.shortDescription || data.product.description,
    alternates: { canonical: `/product/${data.product.slug}` },
    openGraph: {
      title: data.product.name,
      description: data.product.shortDescription || data.product.description,
      images: [{ url: primaryImg }],
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [data, settings] = await Promise.all([
    getProductBySlug(slug),
    getPublicSiteSettings(),
  ]);

  if (!data) {
    notFound();
  }

  const totalStock = data.product.variants.reduce((acc, v) => acc + v.stock, 0);
  const primaryImage = data.product.images[0]?.url || "/images/products/goku-ronin-tee.webp";

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: data.product.name,
    sku: data.product.sku,
    description: data.product.description,
    image: primaryImage.startsWith("http") ? primaryImage : `${siteUrl}${primaryImage}`,
    brand: { "@type": "Brand", name: "THE GOKU DRIP" },
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: data.product.price,
      availability:
        totalStock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${siteUrl}/product/${data.product.slug}`,
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
      {
        "@type": "ListItem",
        position: 2,
        name: data.product.category.name,
        item: `${siteUrl}/shop?category=${data.product.category.slug}`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: data.product.name,
        item: `${siteUrl}/product/${data.product.slug}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <ProductDetailClient
        product={data.product}
        reviews={data.reviews}
        relatedProducts={data.relatedProducts}
        settings={settings}
      />
    </>
  );
}
