import { CouponType } from "@prisma/client";
import { prisma } from "@/lib/prisma/client";
import { isValidObjectId } from "@/lib/utils/object-id";

export interface PricedLineItem {
  productId: string;
  variantId: string;
  productName: string;
  productSlug: string;
  productImage: string | null;
  categoryId: string;
  sku: string;
  size: string;
  color: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  availableStock: number;
}

export interface OrderPricingQuote {
  items: PricedLineItem[];
  subtotal: number;
  shippingCharge: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode: string | null;
  couponUsageLimit?: number | null;
  couponMessage?: string;
}

export interface PrefetchedPricingSettings {
  shippingCharge: number;
  freeShippingThreshold: number;
  taxPercentage: number;
}

export async function calculateOrderQuote(params: {
  items: { productId: string; variantId: string; quantity: number }[];
  couponCode?: string | null;
  prefetchedSettings?: PrefetchedPricingSettings | null;
}): Promise<OrderPricingQuote> {
  if (!params.items.length) {
    throw new Error("Cart is empty.");
  }

  for (const item of params.items) {
    if (!isValidObjectId(item.productId) || !isValidObjectId(item.variantId)) {
      throw new Error(
        "One or more items in your cart are from offline preview mode or no longer available. Please refresh your cart or re-add them from the shop.",
      );
    }
  }

  const variantIds = Array.from(new Set(params.items.map((i) => i.variantId)));
  const rawCode = params.couponCode?.trim().toUpperCase();

  const [variants, fetchedSettings, coupon] = await Promise.all([
    prisma.productVariant.findMany({
      where: { id: { in: variantIds }, isActive: true },
      include: {
        product: {
          include: {
            images: { orderBy: { sortOrder: "asc" } },
          },
        },
      },
    }),
    params.prefetchedSettings !== undefined
      ? Promise.resolve(params.prefetchedSettings)
      : prisma.siteSettings.findUnique({
          where: { key: "default" },
          select: {
            shippingCharge: true,
            freeShippingThreshold: true,
            taxPercentage: true,
          },
        }),
    rawCode ? prisma.coupon.findUnique({ where: { code: rawCode } }) : Promise.resolve(null),
  ]);

  const variantMap = new Map(variants.map((v) => [v.id, v]));
  const pricedItems: PricedLineItem[] = [];

  for (const item of params.items) {
    const variant = variantMap.get(item.variantId);
    if (!variant || !variant.product.isActive || variant.productId !== item.productId) {
      throw new Error("One or more selected products are no longer available.");
    }
    if (variant.stock < item.quantity) {
      throw new Error(
        `Insufficient stock for ${variant.product.name} (${variant.size}). Available: ${variant.stock}.`,
      );
    }

    const unitPrice = variant.priceOverride ?? variant.product.price;
    const totalPrice = Math.round(unitPrice * item.quantity * 100) / 100;
    const primaryImage =
      variant.product.images.find((img) => img.isPrimary)?.url ??
      variant.product.images[0]?.url ??
      null;

    pricedItems.push({
      productId: variant.product.id,
      variantId: variant.id,
      productName: variant.product.name,
      productSlug: variant.product.slug,
      productImage: primaryImage,
      categoryId: variant.product.categoryId,
      sku: variant.sku,
      size: variant.size,
      color: variant.color,
      quantity: item.quantity,
      unitPrice,
      totalPrice,
      availableStock: variant.stock,
    });
  }

  const subtotal = Math.round(
    pricedItems.reduce((acc, row) => acc + row.totalPrice, 0) * 100,
  ) / 100;

  const settings = fetchedSettings;
  const baseShipping = settings?.shippingCharge ?? 0;
  const freeThreshold = settings?.freeShippingThreshold ?? 0;
  const taxPct = settings?.taxPercentage ?? 0;

  let discountAmount = 0;
  let appliedCouponCode: string | null = null;
  let couponUsageLimit: number | null = null;
  let couponMessage: string | undefined;

  if (rawCode) {
    if (!coupon || !coupon.isActive) {
      throw new Error(`Coupon "${rawCode}" is invalid or inactive.`);
    }
    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      throw new Error(`Coupon "${rawCode}" has expired.`);
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      throw new Error(`Coupon "${rawCode}" has reached its usage limit.`);
    }
    if (subtotal < coupon.minCartValue) {
      throw new Error(
        `Coupon "${rawCode}" requires a minimum cart value of ₹${coupon.minCartValue}.`,
      );
    }

    let eligibleSubtotal = subtotal;
    if (
      coupon.applicableCategoryIds.length > 0 ||
      coupon.applicableProductIds.length > 0
    ) {
      eligibleSubtotal = pricedItems
        .filter(
          (item) =>
            coupon.applicableCategoryIds.includes(item.categoryId) ||
            coupon.applicableProductIds.includes(item.productId),
        )
        .reduce((acc, item) => acc + item.totalPrice, 0);

      if (eligibleSubtotal <= 0) {
        throw new Error(`Coupon "${rawCode}" does not apply to items in your cart.`);
      }
    }

    if (coupon.discountType === CouponType.PERCENTAGE) {
      discountAmount = (eligibleSubtotal * coupon.discountValue) / 100;
      if (coupon.maxDiscountAmount) {
        discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
      }
    } else {
      discountAmount = Math.min(coupon.discountValue, eligibleSubtotal);
    }

    discountAmount = Math.round(discountAmount * 100) / 100;
    appliedCouponCode = coupon.code;
    couponUsageLimit = coupon.usageLimit ?? null;
    couponMessage = `Applied ${coupon.code} (-₹${Math.round(discountAmount)})`;
  }

  const netMerchandise = Math.max(0, subtotal - discountAmount);
  const shippingCharge =
    baseShipping <= 0 || netMerchandise >= freeThreshold || netMerchandise === 0 ? 0 : baseShipping;
  const taxAmount = taxPct > 0 ? Math.round(((netMerchandise * taxPct) / 100) * 100) / 100 : 0;
  const totalAmount = Math.max(
    0,
    Math.round((netMerchandise + shippingCharge + taxAmount) * 100) / 100,
  );

  return {
    items: pricedItems,
    subtotal,
    shippingCharge,
    discountAmount,
    taxAmount,
    totalAmount,
    couponCode: appliedCouponCode,
    couponUsageLimit,
    couponMessage,
  };
}
