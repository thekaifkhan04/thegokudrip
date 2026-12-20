import { NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured } from "@/lib/prisma/client";
import { reconcileCartItems } from "@/lib/services/cart";
import { apiError, handleCheckoutError } from "@/lib/utils/api-response";

const reconcileSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().min(1),
      name: z.string().optional(),
      slug: z.string().optional(),
      size: z.string().min(1),
      color: z.string().optional(),
      quantity: z.number().int().min(1).max(20),
    }),
  ),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = reconcileSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid cart items", 400);
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json({
        ok: true,
        reconciled: false,
        items: parsed.data.items,
        removedNames: [],
      });
    }

    const result = await reconcileCartItems(parsed.data.items);
    return NextResponse.json({
      ok: true,
      reconciled: true,
      items: result.items,
      removedNames: result.removedNames,
    });
  } catch (err) {
    return handleCheckoutError(err, "Could not reconcile cart items.");
  }
}
