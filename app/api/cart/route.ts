import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import {
  GUEST_CART_COOKIE,
  cookieOptions,
  getCustomerSession,
  getOrCreateGuestSessionId,
} from "@/lib/auth/session";
import { apiError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

const syncCartSchema = z.object({
  couponCode: z.string().trim().max(40).nullable().optional(),
  items: z.array(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().min(1),
      quantity: z.number().int().min(1).max(20),
    }),
  ),
});

async function findCart(userId: string | null, sessionId: string) {
  if (userId) {
    const userCart = await prisma.cart.findFirst({
      where: { userId },
      include: {
        items: {
          include: {
            product: { include: { images: { orderBy: { sortOrder: "asc" } } } },
            variant: true,
          },
        },
      },
    });
    if (userCart) return userCart;
  }

  return prisma.cart.findFirst({
    where: { sessionId },
    include: {
      items: {
        include: {
          product: { include: { images: { orderBy: { sortOrder: "asc" } } } },
          variant: true,
        },
      },
    },
  });
}

export async function GET() {
  const session = await getCustomerSession();
  const guestId = await getOrCreateGuestSessionId();

  if (!isDatabaseConfigured()) {
    const res = NextResponse.json({ ok: true, cart: null });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  }

  try {
    const cart = await findCart(session?.sub ?? null, guestId);
    const res = NextResponse.json({ ok: true, cart });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  } catch {
    const res = NextResponse.json({ ok: true, cart: null });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  }
}

export async function POST(request: Request) {
  const session = await getCustomerSession();
  const guestId = await getOrCreateGuestSessionId();

  if (!isDatabaseConfigured()) {
    const res = NextResponse.json({ ok: true, persisted: false });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  }

  try {
    const body = await request.json();
    const parsed = syncCartSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid cart payload", 400);
    }

    // Filter out non-ObjectId preview items and verify active product/variant pairs
    const candidateItems = parsed.data.items.filter(
      (i) => isValidObjectId(i.productId) && isValidObjectId(i.variantId),
    );
    const variantIds = Array.from(new Set(candidateItems.map((i) => i.variantId)));
    const activeVariants = variantIds.length
      ? await prisma.productVariant.findMany({
          where: { id: { in: variantIds }, isActive: true },
          include: { product: { select: { id: true, isActive: true } } },
        })
      : [];
    const activeMap = new Map(
      activeVariants
        .filter((v) => v.product.isActive)
        .map((v) => [v.id, v]),
    );
    const validItemsMap = new Map<string, { productId: string; variantId: string; quantity: number }>();
    for (const i of candidateItems) {
      const variant = activeMap.get(i.variantId);
      if (!variant || variant.productId !== i.productId || variant.stock <= 0) continue;
      const existing = validItemsMap.get(i.variantId);
      const nextQty = Math.min(20, variant.stock, existing ? existing.quantity + i.quantity : i.quantity);
      validItemsMap.set(i.variantId, {
        productId: i.productId,
        variantId: i.variantId,
        quantity: nextQty,
      });
    }
    const validItems = Array.from(validItemsMap.values());

    let cart = await findCart(session?.sub ?? null, guestId);
    if (!cart) {
      cart = await prisma.cart.create({
        data: {
          userId: session?.sub ?? null,
          sessionId: guestId,
          couponCode: parsed.data.couponCode ?? null,
        },
        include: {
          items: {
            include: {
              product: { include: { images: { orderBy: { sortOrder: "asc" } } } },
              variant: true,
            },
          },
        },
      });
    }

    const activeVariantIds = validItems.map((i) => i.variantId);
    await prisma.cartItem.deleteMany({
      where: {
        cartId: cart.id,
        ...(activeVariantIds.length > 0 ? { variantId: { notIn: activeVariantIds } } : {}),
      },
    });
    if (validItems.length > 0) {
      await Promise.all(
        validItems.map((i) =>
          prisma.cartItem.upsert({
            where: {
              cartId_variantId: {
                cartId: cart!.id,
                variantId: i.variantId,
              },
            },
            update: { quantity: i.quantity },
            create: {
              cartId: cart!.id,
              productId: i.productId,
              variantId: i.variantId,
              quantity: i.quantity,
            },
          }),
        ),
      );
    }

    const updated = await prisma.cart.update({
      where: { id: cart.id },
      data: {
        userId: session?.sub ?? cart.userId,
        couponCode: parsed.data.couponCode ?? null,
      },
      include: {
        items: {
          include: {
            product: { include: { images: { orderBy: { sortOrder: "asc" } } } },
            variant: true,
          },
        },
      },
    });

    const res = NextResponse.json({ ok: true, cart: updated });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Failed to sync cart", 500);
  }
}
