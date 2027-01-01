import type { Metadata } from "next";
import React from "react";
import { CheckoutResultClient } from "@/components/checkout/CheckoutResultClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order Confirmed",
};

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ orderNumber?: string; token?: string }>;
}) {
  const { orderNumber, token } = await searchParams;
  return (
    <CheckoutResultClient
      mode="success"
      orderNumber={orderNumber?.trim().toUpperCase()}
      initialToken={token}
    />
  );
}
