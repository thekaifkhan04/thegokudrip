import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import {
  ORDER_ACCESS_COOKIE,
  getCustomerSession,
  readCookieValue,
  verifyOrderAccessToken,
} from "@/lib/auth/session";
import { isOrderAccessAuthorized } from "@/lib/services/orders";
import { apiError } from "@/lib/utils/api-response";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const orderNumber = searchParams.get("orderNumber")?.trim().toUpperCase();
  const email = searchParams.get("email")?.trim().toLowerCase();

  if (!orderNumber) {
    return apiError("Order number is required.", 400);
  }
  if (!isDatabaseConfigured()) {
    return apiError("Database is not configured.", 503);
  }

  let order = null;
  if (email) {
    order = await prisma.order.findFirst({
      where: { orderNumber, guestEmail: email },
      include: {
        items: true,
        returnRequests: true,
      },
    });
  } else {
    const cookieToken = await readCookieValue(ORDER_ACCESS_COOKIE, request);
    const [session, accessToken, candidate] = await Promise.all([
      getCustomerSession(request),
      cookieToken ? verifyOrderAccessToken(cookieToken) : Promise.resolve(null),
      prisma.order.findUnique({
        where: { orderNumber },
        include: {
          items: true,
          returnRequests: true,
        },
      }),
    ]);

    if (
      candidate &&
      isOrderAccessAuthorized({ order: candidate, session, accessToken })
    ) {
      order = candidate;
    } else {
      return apiError("Order number and checkout email are required.", 400);
    }
  }

  if (!order) {
    return apiError("No matching order found for that order number and email.", 404);
  }

  return NextResponse.json({
    ok: true,
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      createdAt: order.createdAt,
      subtotal: order.subtotal,
      shippingCharge: order.shippingCharge,
      discountAmount: order.discountAmount,
      taxAmount: order.taxAmount,
      totalAmount: order.totalAmount,
      couponCode: order.couponCode,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      fulfillmentStatus: order.fulfillmentStatus,
      trackingNumber: order.trackingNumber,
      courierName: order.courierName,
      statusHistory: order.statusHistory,
      items: order.items,
      returnRequests: order.returnRequests,
    },
  });
}
