import type { Metadata } from "next";
import React from "react";
import { CheckoutResultClient } from "@/components/checkout/CheckoutResultClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Payment Unsuccessful",
};

export default async function CheckoutFailedPage({
  searchParams,
}: {
  searchParams: Promise<{ orderNumber?: string; reason?: string; token?: string }>;
}) {
  const { orderNumber, reason, token } = await searchParams;
  return (
    <CheckoutResultClient
      mode="failed"
      orderNumber={orderNumber?.trim().toUpperCase()}
      initialToken={token}
      initialReason={reason}
    />
  );
}
