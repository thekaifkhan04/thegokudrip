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
    <div className="bg-[#F5F8FC] min-h-[75vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full rounded-none border border-[#E4EAF2] border-t-2 border-t-[#07111F] bg-white p-8 sm:p-12 text-center space-y-5">
        <div className="w-12 h-12 mx-auto border border-[#E4EAF2] bg-[#F5F8FC] flex items-center justify-center">
          <CheckCircle2 className="w-6 h-6 text-[#07111F]" />
        </div>
        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#7D8795]">
          Thank you for shopping with TGD
        </p>
        <h1 className="tgd-display-page">Order Received</h1>
        {orderNumber && (
          <p className="text-xs font-bold uppercase tracking-[0.14em] rounded-none bg-[#F5F8FC] border border-[#E4EAF2] py-3.5 px-4 text-[#7D8795]">
            Order Reference:{" "}
            <span className="text-[#07111F] ml-1">{orderNumber}</span>
          </p>
        )}
        <p className="text-sm text-[#7D8795] leading-relaxed">
          You can track your shipment status, courier details, and invoice anytime using your order number and checkout email.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
          <Link
            href={orderNumber ? `/track-order?orderNumber=${encodeURIComponent(orderNumber)}` : "/track-order"}
            className="tgd-btn-primary px-6 py-3.5 text-xs uppercase tracking-[0.16em]"
          >
            Track Order
          </Link>
          <Link href="/shop" className="tgd-btn-secondary px-6 py-3.5 text-xs uppercase tracking-[0.16em]">
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
