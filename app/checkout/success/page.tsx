import type { Metadata } from "next";
import React from "react";
import { cookies } from "next/headers";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import {
  CUSTOMER_COOKIE,
  ORDER_ACCESS_COOKIE,
  verifyCustomerToken,
  verifyOrderAccessToken,
} from "@/lib/auth/session";
import {
  isOrderAccessAuthorized,
  serializeOrderReceipt,
  type VerifiedOrderReceipt,
} from "@/lib/services/orders";
import { getPublicSiteSettings } from "@/lib/services/storefront";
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
  const { orderNumber: rawOrderNumber, token } = await searchParams;
  const orderNumber = rawOrderNumber?.trim().toUpperCase();

  const cookieStore = await cookies();
  const customerJwt = cookieStore.get(CUSTOMER_COOKIE)?.value;
  const orderCookieJwt = cookieStore.get(ORDER_ACCESS_COOKIE)?.value;

  const [settings, session, accessToken, dbOrder] = await Promise.all([
    getPublicSiteSettings(),
    customerJwt ? verifyCustomerToken(customerJwt) : Promise.resolve(null),
    token
      ? verifyOrderAccessToken(token)
      : orderCookieJwt
        ? verifyOrderAccessToken(orderCookieJwt)
        : Promise.resolve(null),
    orderNumber && isDatabaseConfigured()
      ? prisma.order.findUnique({
          where: { orderNumber },
          include: { items: true, payments: true },
        })
      : Promise.resolve(null),
  ]);

  let initialOrder: VerifiedOrderReceipt | null = null;
  if (dbOrder && isOrderAccessAuthorized({ order: dbOrder, session, accessToken })) {
    const isPaidOrCod =
      dbOrder.paymentStatus === "CAPTURED" ||
      (dbOrder.paymentMethod === "COD" && dbOrder.fulfillmentStatus !== "CANCELLED");
    if (isPaidOrCod) {
      initialOrder = serializeOrderReceipt(dbOrder);
    }
  }

  return (
    <CheckoutResultClient
      mode="success"
      orderNumber={orderNumber}
      initialToken={token}
      initialOrder={initialOrder}
      supportContact={{
        email: settings.supportEmail || settings.officialEmail,
        phone: settings.contactPhone,
        hours: settings.supportHours,
        estimatedDeliveryDays: settings.estimatedDeliveryDays,
      }}
    />
  );
}
