import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

export const metadata: Metadata = {
  title: "Order Confirmed",
};

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ orderNumber?: string }>;
}) {
  const { orderNumber } = await searchParams;

  return (
    <div className="bg-[var(--theme-bg)] min-h-[65vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full rounded-[20px] border border-[var(--theme-border)] bg-[var(--theme-surface)] p-8 sm:p-10 text-center space-y-5">
        <CheckCircle2 className="w-12 h-12 text-[var(--theme-primary)] mx-auto" />
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--theme-primary)]">
          Thank you for shopping with TGD
        </p>
        <h1 className="tgd-display-page">Order Received</h1>
        {orderNumber && (
          <p className="text-sm font-semibold rounded-[12px] bg-[var(--theme-bg)] border border-[var(--theme-border)] py-3 px-4">
            Order Reference: <span className="text-[var(--theme-primary)]">{orderNumber}</span>
          </p>
        )}
        <p className="text-sm text-[var(--theme-muted)] leading-relaxed">
          You can track your shipment status, courier details, and invoice anytime using your order number and checkout email.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
          <Link
            href={orderNumber ? `/track-order?orderNumber=${encodeURIComponent(orderNumber)}` : "/track-order"}
            className="tgd-btn-primary px-6 py-3 text-xs"
          >
            Track Order
          </Link>
          <Link href="/shop" className="tgd-btn-secondary px-6 py-3 text-xs">
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
