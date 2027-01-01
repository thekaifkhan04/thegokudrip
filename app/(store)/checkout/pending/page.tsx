import type { Metadata } from "next";
import React from "react";
import { CheckoutResultClient } from "@/components/checkout/CheckoutResultClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Confirming Payment",
};

export default async function CheckoutPendingPage({
  searchParams,
}: {
  searchParams: Promise<{ orderNumber?: string; token?: string }>;
}) {
  const { orderNumber, token } = await searchParams;
  return (
    <CheckoutResultClient
      mode="pending"
      orderNumber={orderNumber?.trim().toUpperCase()}
      initialToken={token}
    />
  );
}
