import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  calculateDiscountPercentage,
  formatINR,
  generateOrderNumber,
  slugify,
} from "../lib/utils/format";
import {
  checkoutAddressSchema,
  normalizeIndianPhone,
  productUpsertSchema,
  profileUpdateSchema,
} from "../lib/validations/schemas";
import { RazorpayPaymentProvider } from "../lib/payments/razorpay";
import { evaluateLaunchReadiness } from "../lib/services/launch-readiness";
import { interpolatePolicyText } from "../lib/services/storefront";
import { DEFAULT_SITE_SETTINGS } from "../lib/services/default-catalog";
import {
  canUseNextImage,
  detectMediaKind,
  isTransparentCutoutUrl,
} from "../lib/utils/media";
import { getProductBySlug, queryShopProducts } from "../lib/services/storefront";
import { isValidObjectId } from "../lib/utils/object-id";
import {
  isDatabaseConnectionError,
  isInternalPrismaError,
} from "../lib/utils/api-response";
import { calculateOrderQuote } from "../lib/services/pricing";

test("formatINR and calculateDiscountPercentage compute exact values", () => {
  assert.equal(formatINR(1699), "₹1,699");
  assert.equal(calculateDiscountPercentage(899, 1399), 36);
  assert.equal(calculateDiscountPercentage(899, null), 0);
  assert.equal(slugify("Goku Ronin Streetwear Tee – Limited Edition"), "goku-ronin-streetwear-tee-limited-edition");
  assert.match(generateOrderNumber(), /^TGD-\d{6}-[A-Z0-9]{5}$/);
});

test("Indian mobile and PIN code validation", () => {
  const valid = checkoutAddressSchema.safeParse({
    fullName: "Aarav Sharma",
    email: "aarav@example.com",
    phone: "+91 9876543210",
    houseNumber: "42B",
    street: "Indiranagar 100ft Road",
    landmark: "Near Metro",
    city: "Bengaluru",
    state: "Karnataka",
    pinCode: "560038",
  });
  assert.equal(valid.success, true);
  assert.equal(normalizeIndianPhone("+91 9876543210"), "9876543210");

  const badPin = checkoutAddressSchema.safeParse({
    fullName: "Aarav Sharma",
    email: "aarav@example.com",
    phone: "9876543210",
    houseNumber: "42B",
    street: "Street",
    city: "Bengaluru",
    state: "Karnataka",
    pinCode: "012345",
  });
  assert.equal(badPin.success, false);

  const badPhone = profileUpdateSchema.safeParse({
    name: "Test User",
    phone: "12345",
  });
  assert.equal(badPhone.success, false);

  const validProfile = profileUpdateSchema.safeParse({
    name: "Test User",
    phone: "+91 9876543210",
  });
  assert.equal(validProfile.success, true);
});

test("Razorpay signature and webhook HMAC verification", () => {
  const prevSecret = process.env.RAZORPAY_KEY_SECRET;
  const prevWebhook = process.env.RAZORPAY_WEBHOOK_SECRET;
  const prevEnabled = process.env.RAZORPAY_ENABLED;
  const prevKey = process.env.RAZORPAY_KEY_ID;
  const prevMode = process.env.RAZORPAY_MODE;
  const prevVercelEnv = process.env.VERCEL_ENV;
  const prevSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  try {
    delete process.env.VERCEL_ENV;
    process.env.RAZORPAY_KEY_ID = "rzp_test_unit123";
    process.env.RAZORPAY_KEY_SECRET = "test_secret_key_for_unit";
    process.env.RAZORPAY_WEBHOOK_SECRET = "webhook_secret_unit";
    process.env.RAZORPAY_ENABLED = "true";
    process.env.RAZORPAY_MODE = "test";

    const provider = new RazorpayPaymentProvider();
    assert.equal(provider.isEnabled(), true);

    const orderId = "order_Test123";
    const paymentId = "pay_Test456";
    const sig = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    assert.equal(
      provider.verifySignature({
        providerOrderId: orderId,
        providerPaymentId: paymentId,
        providerSignature: sig,
      }),
      true,
    );

    assert.equal(
      provider.verifySignature({
        providerOrderId: orderId,
        providerPaymentId: paymentId,
        providerSignature: "0".repeat(sig.length),
      }),
      false,
    );

    const rawBody = JSON.stringify({ event: "payment.captured" });
    const webhookSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest("hex");

    assert.equal(provider.verifyWebhookSignature(rawBody, webhookSig), true);
    assert.equal(provider.verifyWebhookSignature(rawBody + " ", webhookSig), false);

    // Live mode guard must reject test keys
    process.env.RAZORPAY_MODE = "live";
    assert.equal(provider.isEnabled(), false);

    // Test mode guard must reject unrecognized/placeholder or live keys
    process.env.RAZORPAY_MODE = "test";
    process.env.RAZORPAY_KEY_ID = "placeholder_not_a_key";
    assert.equal(provider.isEnabled(), false);
    process.env.RAZORPAY_KEY_ID = "rzp_live_mismatch123";
    assert.equal(provider.isEnabled(), false);

    // Vercel Production strict env validation: rejects test mode, missing webhook, or mismatched NEXT_PUBLIC_SITE_URL
    process.env.VERCEL_ENV = "production";
    process.env.RAZORPAY_ENABLED = "RAZORPAY_ENABLED=true";
    process.env.RAZORPAY_MODE = "RAZORPAY_MODE=live";
    process.env.RAZORPAY_KEY_ID = "RAZORPAY_KEY_ID=rzp_live_unit123";
    process.env.RAZORPAY_KEY_SECRET = "RAZORPAY_KEY_SECRET=secret123";
    process.env.RAZORPAY_WEBHOOK_SECRET = "RAZORPAY_WEBHOOK_SECRET=whsec123";
    process.env.NEXT_PUBLIC_SITE_URL = "https://thegokudrip.com";
    assert.equal(provider.isEnabled(), false);
    const prefixIssues = provider.getHealthDiagnosticsSync().issues;
    assert.ok(prefixIssues.some((m) => m.includes("'RAZORPAY_ENABLED='")));
    assert.ok(prefixIssues.some((m) => m.includes("'RAZORPAY_MODE='")));
    assert.ok(prefixIssues.some((m) => m.includes("'RAZORPAY_KEY_ID='")));
    assert.ok(prefixIssues.some((m) => m.includes("'RAZORPAY_KEY_SECRET='")));
    assert.ok(prefixIssues.some((m) => m.includes("'RAZORPAY_WEBHOOK_SECRET='")));

    process.env.RAZORPAY_ENABLED = "true";
    process.env.RAZORPAY_MODE = "test";
    process.env.RAZORPAY_KEY_ID = "rzp_test_unit123";
    process.env.RAZORPAY_KEY_SECRET = "test_secret_key_for_unit";
    process.env.RAZORPAY_WEBHOOK_SECRET = "webhook_secret_unit";
    assert.equal(provider.isEnabled(), false);
    assert.equal(provider.getMode(), "live");
    assert.ok(provider.getHealthDiagnosticsSync().issues.some((m) => m.includes("RAZORPAY_MODE=live")));

    process.env.RAZORPAY_MODE = "live";
    process.env.RAZORPAY_KEY_ID = "rzp_live_unit123";
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    assert.equal(provider.isEnabled(), false);
    assert.equal(provider.getHealthDiagnosticsSync().siteUrlValid, false);

    process.env.NEXT_PUBLIC_SITE_URL = "https://thegokudrip.com";
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    assert.equal(provider.isEnabled(), false);

    process.env.RAZORPAY_WEBHOOK_SECRET = "live_webhook_secret_unit";
    assert.equal(provider.isEnabled(), true);
    assert.equal(provider.getHealthDiagnosticsSync().source, "env");
    assert.equal(provider.getHealthDiagnosticsSync().issues.length, 0);
  } finally {
    if (prevSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevSecret;
    if (prevWebhook === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWebhook;
    if (prevEnabled === undefined) delete process.env.RAZORPAY_ENABLED;
    else process.env.RAZORPAY_ENABLED = prevEnabled;
    if (prevKey === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKey;
    if (prevMode === undefined) delete process.env.RAZORPAY_MODE;
    else process.env.RAZORPAY_MODE = prevMode;
    if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = prevVercelEnv;
    if (prevSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevSiteUrl;
  }
});

test("Launch readiness flags missing business fields honestly", () => {
  const prevEnabled = process.env.RAZORPAY_ENABLED;
  delete process.env.RAZORPAY_ENABLED;
  const result = evaluateLaunchReadiness(null, []);
  if (prevEnabled !== undefined) process.env.RAZORPAY_ENABLED = prevEnabled;
  assert.equal(result.readyForGatewayReview, false);
  assert.equal(result.completedCount, 0);

  const text = interpolatePolicyText(
    "Entity: {{legalBusinessName}} | Window: {{returnWindowDays}}",
    {
      ...DEFAULT_SITE_SETTINGS,
      legalBusinessName: null,
      returnWindowDays: null,
      razorpayEnabled: false,
      razorpayMode: "test",
    },
  );
  assert.match(text, /Pending Admin Configuration/);
});

test("productUpsertSchema validates interactive wardrobe fields", () => {
  const validProduct = productUpsertSchema.safeParse({
    name: "Test Wardrobe Hoodie",
    description: "Heavyweight anime streetwear hoodie for digital wardrobe testing.",
    price: 1899,
    sku: "TGD-HD-TEST",
    categoryId: "65f000000000000000000001",
    isWardrobeItem: true,
    wardrobeImageUrl: "/images/wardrobe/goku-ronin-tee.png",
    wardrobeOrder: 2,
    garmentType: "HOODIE",
    wardrobeScale: 1.05,
    wardrobeOffsetY: -6,
    hangerStyle: "WOODEN",
    images: [{ url: "/images/wardrobe/goku-ronin-tee.png", sortOrder: 0, isPrimary: true }],
    variants: [{ size: "M", color: "Obsidian", sku: "TGD-HD-TEST-M", stock: 12, isActive: true }],
  });
  assert.equal(validProduct.success, true);

  const badScale = productUpsertSchema.safeParse({
    name: "Bad Scale Hoodie",
    description: "Invalid wardrobe scale test description.",
    price: 1899,
    sku: "TGD-HD-BAD",
    categoryId: "65f000000000000000000001",
    wardrobeScale: 3.0,
    images: [{ url: "/images/wardrobe/goku-ronin-tee.png", sortOrder: 0, isPrimary: true }],
    variants: [{ size: "M", color: "Obsidian", sku: "TGD-HD-BAD-M", stock: 12, isActive: true }],
  });
  assert.equal(badScale.success, false);
});

test("media utility detects image, GIF, and video URLs accurately", () => {
  assert.equal(detectMediaKind("/uploads/tgd-carousel/promo.mp4"), "video");
  assert.equal(detectMediaKind("https://res.cloudinary.com/demo/video/upload/v1/drop"), "video");
  assert.equal(detectMediaKind("https://cdn.example.com/loop.webm?v=2"), "video");
  assert.equal(detectMediaKind("https://media.giphy.com/media/123/giphy.gif"), "gif");
  assert.equal(detectMediaKind("/images/products/goku-ronin-tee.webp"), "image");

  assert.equal(isTransparentCutoutUrl("/images/wardrobe/goku-ronin-tee.png?v=1"), true);
  assert.equal(isTransparentCutoutUrl("/images/products/goku-ronin-tee.webp"), false);

  assert.equal(canUseNextImage("/images/products/goku-ronin-tee.webp"), true);
  assert.equal(canUseNextImage("https://res.cloudinary.com/demo/image/upload/v1/sample.jpg"), true);
  assert.equal(canUseNextImage("https://thegokudrip.com/images/hero/hero-1.jpg"), true);
  assert.equal(canUseNextImage("https://www.thegokudrip.com/images/hero/hero-1.jpg"), true);
  assert.equal(canUseNextImage("https://images.unsplash.com/photo-123.jpg"), false);
  assert.equal(canUseNextImage("/uploads/tgd-carousel/anim.gif"), false);
  assert.equal(canUseNextImage("/uploads/tgd-carousel/reel.mp4"), false);
});

test("storefront catalog and product queries fall back cleanly when DATABASE_URL is absent", async () => {
  const prevDbUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;

  try {
    const shop = await queryShopProducts({ limit: 4 });
    assert.ok(shop.products.length > 0);
    assert.ok(shop.categories.length > 0);

    const detail = await getProductBySlug(shop.products[0].slug);
    assert.ok(detail);
    assert.equal(detail.product.slug, shop.products[0].slug);
  } finally {
    if (prevDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDbUrl;
  }
});

test("isValidObjectId and calculateOrderQuote reject preview IDs cleanly", async () => {
  assert.equal(isValidObjectId("65f000000000000000000001"), true);
  assert.equal(isValidObjectId("preview-var-1-2"), false);
  assert.equal(isValidObjectId("preview-prod-1"), false);
  assert.equal(isValidObjectId(""), false);

  await assert.rejects(
    () =>
      calculateOrderQuote({
        items: [
          {
            productId: "preview-prod-1",
            variantId: "preview-var-1-2",
            quantity: 1,
          },
        ],
      }),
    /offline preview mode or no longer available/i,
  );
});

test("Prisma and DB connection errors are detected for safe sanitization", () => {
  const malformedErr = new Error(
    'Invalid `__TURBOPACK__imported__module__` invocation: Inconsistent column data: Malformed ObjectID: "preview-var-1-2"',
  );
  assert.equal(isInternalPrismaError(malformedErr), true);
  assert.equal(isDatabaseConnectionError(malformedErr), false);

  const connErr = new Error(
    "Server selection timeout: No available servers. os error 10061",
  );
  assert.equal(isDatabaseConnectionError(connErr), true);
});
