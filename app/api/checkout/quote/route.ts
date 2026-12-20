import { NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured } from "@/lib/prisma/client";
import { calculateOrderQuote } from "@/lib/services/pricing";
import { apiError, handleCheckoutError } from "@/lib/utils/api-response";

const quoteSchema = z.object({
  couponCode: z.string().trim().max(40).nullable().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1),
});

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return apiError("Database must be connected to verify live prices and inventory.", 503);
  }

  try {
    const body = await request.json();
    const parsed = quoteSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid cart payload", 400);
    }

    const quote = await calculateOrderQuote({
      items: parsed.data.items,
      couponCode: parsed.data.couponCode,
    });
    return NextResponse.json({ ok: true, quote });
  } catch (err) {
    return handleCheckoutError(err, "Could not calculate quote.");
  }
}
