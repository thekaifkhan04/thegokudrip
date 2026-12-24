import { z } from "zod";

export const indianPhoneRegex = /^(?:\+91[\-\s]?)?[6-9]\d{9}$/;
export const indianPinRegex = /^[1-9][0-9]{5}$/;

export function normalizeIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  phone: z
    .string()
    .trim()
    .regex(indianPhoneRegex, "Enter a valid 10-digit Indian mobile number")
    .optional()
    .or(z.literal("")),
});

export const addressUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: z
    .string()
    .trim()
    .regex(indianPhoneRegex, "Enter a valid 10-digit Indian mobile number")
    .optional(),
  houseNumber: z.string().trim().min(1).max(80).optional(),
  street: z.string().trim().min(3).max(160).optional(),
  landmark: z.string().trim().max(120).nullable().optional().or(z.literal("")),
  city: z.string().trim().min(2).max(80).optional(),
  state: z.string().trim().min(2).max(80).optional(),
  pinCode: z.string().trim().regex(indianPinRegex, "Enter a valid 6-digit Indian PIN code").optional(),
  isDefault: z.boolean().optional(),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().email("Valid admin email is required").toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const adminInviteSchema = z.object({
  name: z.string().trim().min(2, "Admin name is required").max(80),
  email: z.string().trim().email("Valid admin email is required").toLowerCase(),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "CUSTOMER_SUPPORT"]).default("ADMIN"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .optional()
    .or(z.literal("")),
});

export const shipOrderSchema = z.object({
  courierName: z.string().trim().max(80).optional(),
  trackingNumber: z.string().trim().max(80).optional(),
  lengthCm: z.number().positive().max(200).default(30),
  breadthCm: z.number().positive().max(200).default(24),
  heightCm: z.number().positive().max(200).default(6),
  weightKg: z.number().positive().max(50).default(0.5),
});

export const checkoutAddressSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(80),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(indianPhoneRegex, "Enter a valid 10-digit Indian mobile number"),
  houseNumber: z.string().trim().min(1, "House / Flat number is required").max(80),
  street: z.string().trim().min(3, "Street / Area is required").max(160),
  landmark: z.string().trim().max(120).nullable().optional().or(z.literal("")),
  city: z.string().trim().min(2, "City is required").max(80),
  state: z.string().trim().min(2, "State is required").max(80),
  pinCode: z.string().trim().regex(indianPinRegex, "Enter a valid 6-digit Indian PIN code"),
});

export const checkoutOrderSchema = z.object({
  address: checkoutAddressSchema,
  paymentMethod: z.enum(["RAZORPAY", "COD"]),
  couponCode: z.string().trim().max(40).nullable().optional().or(z.literal("")),
  notes: z.string().trim().max(500).nullable().optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1, "Your cart is empty"),
});

export const newsletterSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  source: z.string().trim().max(40).optional(),
});

export const contactFormSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(80),
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(indianPhoneRegex, "Enter a valid 10-digit Indian mobile number")
    .optional()
    .or(z.literal("")),
  category: z.enum(["Order Support", "Shipping", "Payment", "Product", "Returns", "General"]).default("General"),
  orderNumber: z.string().trim().max(40).optional().or(z.literal("")),
  subject: z.string().trim().min(3, "Subject is required").max(120),
  message: z.string().trim().min(10, "Please share at least 10 characters").max(2000),
});

export const reviewSchema = z.object({
  productId: z.string().min(1),
  customerName: z.string().trim().min(2, "Name is required").max(60),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(100).optional().or(z.literal("")),
  comment: z.string().trim().min(8, "Review must be at least 8 characters").max(1000),
});

export const returnRequestSchema = z.object({
  orderNumber: z.string().trim().min(4, "Order number is required"),
  email: z.string().trim().email("Email is required").toLowerCase(),
  reason: z.string().trim().min(3, "Reason is required").max(120),
  details: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const productUpsertSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(180).optional(),
  shortDescription: z.string().trim().max(300).optional().or(z.literal("")),
  description: z.string().trim().min(10).max(5000),
  price: z.number().positive(),
  compareAtPrice: z.number().positive().nullable().optional(),
  sku: z.string().trim().min(2).max(60),
  fabric: z.string().trim().max(120).optional().or(z.literal("")),
  fit: z.string().trim().max(120).optional().or(z.literal("")),
  washCare: z.string().trim().max(300).optional().or(z.literal("")),
  tags: z.array(z.string().trim()).default([]),
  collectionSlugs: z.array(z.string().trim()).default([]),
  categoryId: z.string().min(1),
  isFeatured: z.boolean().default(false),
  isBestseller: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  isWardrobeItem: z.boolean().default(false),
  wardrobeImageUrl: z.string().trim().nullable().optional().or(z.literal("")),
  wardrobeImagePid: z.string().trim().nullable().optional(),
  wardrobeOrder: z.number().int().min(0).default(0),
  garmentType: z
    .enum(["TSHIRT", "COMPRESSION", "HOODIE", "SWEATSHIRT", "TROUSERS", "OTHER"])
    .default("TSHIRT"),
  wardrobeScale: z.number().min(0.6).max(1.5).default(1.0),
  wardrobeOffsetY: z.number().int().min(-80).max(80).default(0),
  hangerStyle: z.enum(["DEFAULT", "BLACK", "WOODEN"]).default("BLACK"),
  isActive: z.boolean().default(true),
  seoTitle: z.string().trim().max(160).optional().or(z.literal("")),
  seoDescription: z.string().trim().max(300).optional().or(z.literal("")),
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        publicId: z.string().nullable().optional(),
        alt: z.string().nullable().optional(),
        sortOrder: z.number().int().default(0),
        isPrimary: z.boolean().default(false),
      }),
    )
    .min(1, "At least one product image is required"),
  variants: z
    .array(
      z.object({
        id: z.string().optional(),
        size: z.string().trim().min(1),
        color: z.string().trim().min(1).default("Default"),
        colorHex: z.string().trim().nullable().optional(),
        sku: z.string().trim().min(2),
        stock: z.number().int().min(0),
        priceOverride: z.number().positive().nullable().optional(),
        isActive: z.boolean().default(true),
      }),
    )
    .min(1, "At least one size/color variant is required"),
});

export const couponSchema = z.object({
  code: z.string().trim().min(2).max(30).toUpperCase(),
  description: z.string().trim().max(200).optional().or(z.literal("")),
  discountType: z.enum(["PERCENTAGE", "FIXED"]),
  discountValue: z.number().positive(),
  minCartValue: z.number().min(0).default(0),
  maxDiscountAmount: z.number().positive().nullable().optional(),
  usageLimit: z.number().int().positive().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  applicableCategoryIds: z.array(z.string()).default([]),
  applicableProductIds: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});
