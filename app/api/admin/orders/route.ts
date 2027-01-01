import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { apiError, handleAdminError } from "@/lib/utils/api-response";

export async function GET(request: Request) {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const status = new URL(request.url).searchParams.get("status");
    const orders = await prisma.order.findMany({
      where: status && status !== "ALL" ? { fulfillmentStatus: status as never } : undefined,
      include: {
        items: true,
        payments: {
          select: {
            id: true,
            provider: true,
            providerOrderId: true,
            providerPaymentId: true,
            amount: true,
            currency: true,
            status: true,
            mode: true,
            failureReason: true,
            createdAt: true,
          },
        },
        returnRequests: true,
        refunds: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    return NextResponse.json(
      { ok: true, orders },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return handleAdminError(err);
  }
}
