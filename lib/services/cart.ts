import { prisma } from "@/lib/prisma/client";
import { isValidObjectId } from "@/lib/utils/object-id";

export interface ReconcileInputItem {
  productId: string;
  variantId: string;
  name?: string;
  slug?: string;
  size: string;
  color?: string;
  quantity: number;
}

export interface ReconciledCartItem {
  productId: string;
  variantId: string;
  name: string;
  slug: string;
  image: string | null;
  size: string;
  color: string;
  price: number;
  compareAtPrice: number | null;
  quantity: number;
  maxStock: number;
}

/**
 * Merges an anonymous guest cart and wishlist into a signed-in customer's
 * persisted DB cart and wishlist upon OAuth sign-in.
 */
export async function mergeGuestCartAndWishlist(
  userId: string,
  guestSessionId: string | null | undefined,
): Promise<void> {
  if (!guestSessionId) return;

  const [guestCart, userCart] = await Promise.all([
    prisma.cart.findFirst({
      where: { sessionId: guestSessionId, userId: null },
      include: { items: true },
    }),
    prisma.cart.findFirst({
      where: { userId },
      include: { items: true },
    }),
  ]);

  if (guestCart) {
    if (!userCart) {
      await prisma.cart.update({
        where: { id: guestCart.id },
        data: { userId },
      });
    } else if (guestCart.id !== userCart.id) {
      const existingByVariant = new Map(
        userCart.items.map((it) => [it.variantId, it]),
      );

      for (const item of guestCart.items) {
        const match = existingByVariant.get(item.variantId);
        if (match) {
          await prisma.cartItem.update({
            where: { id: match.id },
            data: { quantity: Math.min(20, match.quantity + item.quantity) },
          });
        } else {
          await prisma.cartItem.create({
            data: {
              cartId: userCart.id,
              productId: item.productId,
              variantId: item.variantId,
              quantity: item.quantity,
            },
          });
        }
      }

      if (!userCart.couponCode && guestCart.couponCode) {
        await prisma.cart.update({
          where: { id: userCart.id },
          data: { couponCode: guestCart.couponCode },
        });
      }

      await prisma.cart.delete({ where: { id: guestCart.id } });
    }
  }

  const [guestWishlist, userWishlist] = await Promise.all([
    prisma.wishlist.findFirst({ where: { sessionId: guestSessionId, userId: null } }),
    prisma.wishlist.findFirst({ where: { userId } }),
  ]);

  if (guestWishlist) {
    if (!userWishlist) {
      await prisma.wishlist.update({
        where: { id: guestWishlist.id },
        data: { userId },
      });
    } else if (guestWishlist.id !== userWishlist.id) {
      const merged = Array.from(
        new Set([...userWishlist.productIds, ...guestWishlist.productIds]),
      );
      await prisma.wishlist.update({
        where: { id: userWishlist.id },
        data: { productIds: merged },
      });
      await prisma.wishlist.delete({ where: { id: guestWishlist.id } });
    }
  }
}

/**
 * Reconciles preview/local cart items against live MongoDB catalog variants.
 */
export async function reconcileCartItems(items: ReconcileInputItem[]): Promise<{
  items: ReconciledCartItem[];
  removedNames: string[];
}> {
  const reconciled: ReconciledCartItem[] = [];
  const removedNames: string[] = [];

  for (const raw of items) {
    let product = null;

    if (isValidObjectId(raw.productId)) {
      product = await prisma.product.findFirst({
        where: { id: raw.productId, isActive: true },
        include: {
          images: { orderBy: { sortOrder: "asc" } },
          variants: { where: { isActive: true } },
        },
      });
    }

    if (!product && raw.slug) {
      product = await prisma.product.findFirst({
        where: { slug: raw.slug, isActive: true },
        include: {
          images: { orderBy: { sortOrder: "asc" } },
          variants: { where: { isActive: true } },
        },
      });
    }

    if (!product) {
      removedNames.push(raw.name || raw.slug || "Unavailable item");
      continue;
    }

    const variant =
      (isValidObjectId(raw.variantId)
        ? product.variants.find((v) => v.id === raw.variantId)
        : undefined) ||
      product.variants.find(
        (v) =>
          v.size.toLowerCase() === raw.size.toLowerCase() &&
          (!raw.color || v.color.toLowerCase() === raw.color.toLowerCase()),
      ) ||
      product.variants.find((v) => v.size.toLowerCase() === raw.size.toLowerCase());

    if (!variant || variant.stock <= 0) {
      removedNames.push(`${product.name} (${raw.size})`);
      continue;
    }

    const image =
      product.images.find((img) => img.isPrimary)?.url ?? product.images[0]?.url ?? null;

    reconciled.push({
      productId: product.id,
      variantId: variant.id,
      name: product.name,
      slug: product.slug,
      image,
      size: variant.size,
      color: variant.color,
      price: variant.priceOverride ?? product.price,
      compareAtPrice: product.compareAtPrice ?? null,
      quantity: Math.min(variant.stock, Math.max(1, raw.quantity)),
      maxStock: variant.stock,
    });
  }

  return { items: reconciled, removedNames };
}

/**
 * Removes purchased variant items from persisted user/guest MongoDB carts
 * while preserving any unrelated items left in the bag.
 */
export async function clearPurchasedCartItems(params: {
  userId?: string | null;
  guestSessionId?: string | null;
  variantIds: string[];
}): Promise<void> {
  const validVariantIds = Array.from(
    new Set(params.variantIds.filter((id) => isValidObjectId(id))),
  );
  if (!validVariantIds.length) return;

  const cartFilters: { userId?: string; sessionId?: string }[] = [];
  if (params.userId && isValidObjectId(params.userId)) {
    cartFilters.push({ userId: params.userId });
  }
  if (params.guestSessionId?.trim()) {
    cartFilters.push({ sessionId: params.guestSessionId.trim() });
  }
  if (!cartFilters.length) return;

  try {
    const matchingCarts = await prisma.cart.findMany({
      where: { OR: cartFilters },
      select: { id: true },
    });
    if (!matchingCarts.length) return;

    const cartIds = matchingCarts.map((c) => c.id);
    await prisma.cartItem.deleteMany({
      where: {
        cartId: { in: cartIds },
        variantId: { in: validVariantIds },
      },
    });

    await Promise.all(
      cartIds.map(async (cartId) => {
        const remaining = await prisma.cartItem.count({ where: { cartId } });
        if (remaining === 0) {
          await prisma.cart.update({
            where: { id: cartId },
            data: { couponCode: null },
          });
        }
      }),
    );
  } catch {
    // Non-blocking: cart cleanup failure must never fail payment confirmation
  }
}
