import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { getCustomerSession } from "@/lib/auth/session";
import { reviewSchema } from "@/lib/validations/schemas";
import { apiError, handleCheckoutError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

export async function POST(request: Request) {
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

  try {
    const body = await request.json();
    const parsed = reviewSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid review input", 400);
    }

    const session = await getCustomerSession();
    if (!isValidObjectId(parsed.data.productId)) {
      return apiError("Product not found.", 404);
    }
    const product = await prisma.product.findUnique({ where: { id: parsed.data.productId } });
    if (!product) {
      return apiError("Product not found.", 404);
    }

    let isVerifiedPurchase = false;
    if (session) {
      const priorOrder = await prisma.order.findFirst({
        where: {
          userId: session.sub,
          items: { some: { productId: product.id } },
        },
      });
      isVerifiedPurchase = Boolean(priorOrder);
    }

    const review = await prisma.review.create({
      data: {
        productId: product.id,
        userId: session?.sub ?? null,
        customerName: parsed.data.customerName,
        rating: parsed.data.rating,
        title: parsed.data.title || null,
        comment: parsed.data.comment,
        isVerifiedPurchase,
        isApproved: true,
      },
    });

    return NextResponse.json({ ok: true, review }, { status: 201 });
  } catch (err) {
    return handleCheckoutError(err, "Could not submit review.");
  }
}
