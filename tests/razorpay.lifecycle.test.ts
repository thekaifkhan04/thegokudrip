import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { prisma } from "../lib/prisma/client";
import { signCustomerToken, signOrderAccessToken } from "../lib/auth/session";
import { POST as createOrderPost } from "../app/api/checkout/orders/route";
import { POST as quotePost } from "../app/api/checkout/quote/route";
import { POST as verifyPost } from "../app/api/payments/razorpay/verify/route";
import { POST as webhookPost } from "../app/api/payments/razorpay/webhook/route";
import { GET as statusGet, POST as statusPost } from "../app/api/checkout/orders/status/route";

const TEST_KEY_ID = "rzp_test_TGDUnit12345";
const TEST_KEY_SECRET = "test_secret_tgd_unit_987654";
const TEST_WEBHOOK_SECRET = "test_webhook_secret_tgd_12345";

const PROD_ID = "65f000000000000000000101";
const VAR_ID_1 = "65f000000000000000000201";
const VAR_ID_2 = "65f000000000000000000202";
const CAT_ID = "65f000000000000000000301";
const USER_ID = "65f000000000000000000401";
const CART_ID = "65f000000000000000000501";

interface MockOrderRow {
  id: string;
  orderNumber: string;
  userId: string | null;
  guestEmail: string;
  guestName: string;
  guestPhone: string;
  shippingAddress: Record<string, unknown>;
  subtotal: number;
  shippingCharge: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode: string | null;
  paymentMethod: "RAZORPAY" | "COD";
  paymentStatus: string;
  fulfillmentStatus: string;
  reservedUntil: Date | null;
  idempotencyKey: string | null;
  notes: string | null;
  statusHistory: unknown[];
  createdAt: Date;
  updatedAt: Date;
}

interface MockPaymentRow {
  id: string;
  orderId: string;
  provider: string;
  providerOrderId: string | null;
  providerPaymentId: string | null;
  providerSignature: string | null;
  amount: number;
  currency: string;
  status: string;
  mode: string;
  failureReason: string | null;
  rawPayload: unknown;
}

function makeOrderAddress() {
  return {
    fullName: "Kakarot Test",
    email: "kakarot@example.com",
    phone: "9876543210",
    houseNumber: "42B",
    street: "Capsule Corp Road",
    landmark: "Near Metro",
    city: "Delhi",
    state: "Delhi",
    pinCode: "110033",
  };
}

function signRzpPayment(orderId: string, paymentId: string, secret = TEST_KEY_SECRET) {
  return crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

function signRzpWebhook(rawBody: string, secret = TEST_WEBHOOK_SECRET) {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

function createInMemoryStore() {
  const variants = new Map<
    string,
    {
      id: string;
      productId: string;
      size: string;
      color: string;
      sku: string;
      stock: number;
      priceOverride: number | null;
      isActive: boolean;
      product: {
        id: string;
        name: string;
        slug: string;
        price: number;
        categoryId: string;
        isActive: boolean;
        images: { url: string; isPrimary: boolean; sortOrder: number }[];
      };
    }
  >();

  variants.set(VAR_ID_1, {
    id: VAR_ID_1,
    productId: PROD_ID,
    size: "L",
    color: "Obsidian",
    sku: "TGD-RONIN-L",
    stock: 5,
    priceOverride: null,
    isActive: true,
    product: {
      id: PROD_ID,
      name: "Goku Ronin Tee",
      slug: "goku-ronin-streetwear-tee",
      price: 899,
      categoryId: CAT_ID,
      isActive: true,
      images: [{ url: "/images/products/goku-ronin-tee.webp", isPrimary: true, sortOrder: 0 }],
    },
  });

  variants.set(VAR_ID_2, {
    id: VAR_ID_2,
    productId: PROD_ID,
    size: "M",
    color: "Obsidian",
    sku: "TGD-RONIN-M",
    stock: 0,
    priceOverride: null,
    isActive: true,
    product: {
      id: PROD_ID,
      name: "Goku Ronin Tee",
      slug: "goku-ronin-streetwear-tee",
      price: 899,
      categoryId: CAT_ID,
      isActive: true,
      images: [{ url: "/images/products/goku-ronin-tee.webp", isPrimary: true, sortOrder: 0 }],
    },
  });

  const coupons = new Map<
    string,
    {
      code: string;
      isActive: boolean;
      discountType: "PERCENTAGE" | "FIXED";
      discountValue: number;
      minCartValue: number;
      maxDiscountAmount: number | null;
      usageLimit: number | null;
      usedCount: number;
      expiresAt: Date | null;
      applicableCategoryIds: string[];
      applicableProductIds: string[];
    }
  >([
    [
      "DRIP10",
      {
        code: "DRIP10",
        isActive: true,
        discountType: "PERCENTAGE",
        discountValue: 10,
        minCartValue: 500,
        maxDiscountAmount: 200,
        usageLimit: 5,
        usedCount: 0,
        expiresAt: new Date(Date.now() + 86400_000),
        applicableCategoryIds: [],
        applicableProductIds: [],
      },
    ],
    [
      "EXPIRED50",
      {
        code: "EXPIRED50",
        isActive: true,
        discountType: "FIXED",
        discountValue: 50,
        minCartValue: 0,
        maxDiscountAmount: null,
        usageLimit: null,
        usedCount: 0,
        expiresAt: new Date(Date.now() - 86400_000),
        applicableCategoryIds: [],
        applicableProductIds: [],
      },
    ],
  ]);

  const orders = new Map<string, MockOrderRow>();
  const orderItems = new Map<string, Array<Record<string, unknown>>>();
  const payments = new Map<string, MockPaymentRow>();
  const carts = new Map<string, { id: string; userId: string | null; sessionId: string | null; couponCode: string | null }>();
  const cartItems = new Map<string, Array<{ id: string; cartId: string; variantId: string; quantity: number }>>();
  const webhookEvents = new Map<string, Record<string, unknown>>();
  const inventoryLogs: Array<Record<string, unknown>> = [];
  const rateLimits = new Map<string, { count: number; resetAt: Date }>();

  carts.set(CART_ID, {
    id: CART_ID,
    userId: USER_ID,
    sessionId: "guest-sess-1",
    couponCode: "DRIP10",
  });
  cartItems.set(CART_ID, [
    { id: "ci-1", cartId: CART_ID, variantId: VAR_ID_1, quantity: 1 },
    { id: "ci-2", cartId: CART_ID, variantId: "65f000000000000000000299", quantity: 1 }, // unrelated item
  ]);

  let seq = 1;
  const nextOid = () => `65f10000000000000000${String(seq++).padStart(4, "0")}`;

  const hydrateOrder = (ord: MockOrderRow) => ({
    ...ord,
    items: orderItems.get(ord.id) || [],
    payments: Array.from(payments.values()).filter((p) => p.orderId === ord.id),
  });

  return {
    variants,
    coupons,
    orders,
    orderItems,
    payments,
    carts,
    cartItems,
    webhookEvents,
    inventoryLogs,
    rateLimits,
    hydrateOrder,
    nextOid,
  };
}

function installMocks(
  store: ReturnType<typeof createInMemoryStore>,
  razorpayGatewayPayments: Map<string, Array<Record<string, unknown>>>,
) {
  const originals = {
    $transaction: prisma.$transaction,
    siteSettings: prisma.siteSettings,
    user: prisma.user,
    productVariant: prisma.productVariant,
    inventoryLog: prisma.inventoryLog,
    coupon: prisma.coupon,
    order: prisma.order,
    payment: prisma.payment,
    cart: prisma.cart,
    cartItem: prisma.cartItem,
    webhookEvent: prisma.webhookEvent,
    rateLimitBucket: prisma.rateLimitBucket,
    emailNotification: prisma.emailNotification,
    fetch: globalThis.fetch,
  };

  let rzpOrderCounter = 1;

  // Stub Razorpay HTTP API endpoints cleanly without live network calls
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;

    if (url === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
      const parsed = JSON.parse(String(init.body || "{}")) as { amount: number; currency: string };
      const rzpOrderId = `order_TestRzp_${rzpOrderCounter++}`;
      if (!razorpayGatewayPayments.has(rzpOrderId)) {
        razorpayGatewayPayments.set(rzpOrderId, []);
      }
      return new Response(
        JSON.stringify({ id: rzpOrderId, amount: parsed.amount, currency: parsed.currency }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    const orderPaymentsMatch = url.match(/^https:\/\/api\.razorpay\.com\/v1\/orders\/([^/]+)\/payments$/);
    if (orderPaymentsMatch) {
      const rzpOrderId = decodeURIComponent(orderPaymentsMatch[1]);
      const items = razorpayGatewayPayments.get(rzpOrderId) || [];
      return new Response(JSON.stringify({ items }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const paymentMatch = url.match(/^https:\/\/api\.razorpay\.com\/v1\/payments\/([^/]+)$/);
    if (paymentMatch) {
      const payId = decodeURIComponent(paymentMatch[1]);
      for (const list of razorpayGatewayPayments.values()) {
        const hit = list.find((p) => p.id === payId);
        if (hit) {
          return new Response(JSON.stringify(hit), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
      }
      return new Response(JSON.stringify({ error: { description: "Not found" } }), { status: 404 });
    }

    return new Response("Unexpected external fetch in test", { status: 500 });
  }) as typeof fetch;

  Object.assign(prisma, {
    $transaction: async <T>(fn: (tx: typeof prisma) => Promise<T>) => fn(prisma),
    siteSettings: {
      findUnique: async () => ({
        key: "default",
        shippingCharge: 0,
        freeShippingThreshold: 0,
        taxPercentage: 0,
        codEnabled: false,
        // Simulate legacy test credentials present in DB to prove runtime ignores them completely
        razorpayEnabled: true,
        razorpayMode: "test",
        razorpayKeyId: TEST_KEY_ID,
        razorpayKeySecret: TEST_KEY_SECRET,
        razorpayWebhookSecret: "legacy_exposed_db_webhook_secret",
      }),
    },
    user: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        where.id === USER_ID
          ? { id: USER_ID, email: "kakarot@example.com", name: "Kakarot Test", isActive: true }
          : null,
    },
    productVariant: {
      findMany: async ({ where }: { where: { id: { in: string[] }; isActive: boolean } }) =>
        where.id.in.map((id) => store.variants.get(id)).filter(Boolean),
      findUnique: async ({ where }: { where: { id: string } }) => store.variants.get(where.id) || null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; isActive?: boolean; stock?: { gte: number } };
        data: { stock: { decrement?: number; increment?: number } };
      }) => {
        const v = store.variants.get(where.id);
        if (!v) return { count: 0 };
        if (where.isActive !== undefined && v.isActive !== where.isActive) return { count: 0 };
        if (where.stock?.gte !== undefined && v.stock < where.stock.gte) return { count: 0 };
        if (data.stock.decrement) v.stock -= data.stock.decrement;
        if (data.stock.increment) v.stock += data.stock.increment;
        return { count: 1 };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { stock: { decrement?: number; increment?: number } };
      }) => {
        const v = store.variants.get(where.id)!;
        if (data.stock.decrement) v.stock -= data.stock.decrement;
        if (data.stock.increment) v.stock += data.stock.increment;
        return v;
      },
    },
    inventoryLog: {
      createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
        store.inventoryLogs.push(...data);
        return { count: data.length };
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        store.inventoryLogs.push(data);
        return data;
      },
    },
    coupon: {
      findUnique: async ({ where }: { where: { code: string } }) =>
        store.coupons.get(where.code) || null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { code: string; isActive?: boolean; usedCount?: { lt?: number; gt?: number } };
        data: { usedCount: { increment?: number; decrement?: number } };
      }) => {
        const c = store.coupons.get(where.code);
        if (!c) return { count: 0 };
        if (where.usedCount?.lt !== undefined && c.usedCount >= where.usedCount.lt) return { count: 0 };
        if (where.usedCount?.gt !== undefined && c.usedCount <= where.usedCount.gt) return { count: 0 };
        if (data.usedCount.increment) c.usedCount += data.usedCount.increment;
        if (data.usedCount.decrement) c.usedCount -= data.usedCount.decrement;
        return { count: 1 };
      },
      update: async ({
        where,
        data,
      }: {
        where: { code: string };
        data: { usedCount: { increment?: number } };
      }) => {
        const c = store.coupons.get(where.code)!;
        if (data.usedCount.increment) c.usedCount += data.usedCount.increment;
        return c;
      },
    },
    order: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const list = Array.from(store.orders.values()).filter((ord) => {
          if (where.idempotencyKey && ord.idempotencyKey !== where.idempotencyKey) return false;
          const fs = where.fulfillmentStatus as { not?: string } | undefined;
          if (fs?.not && ord.fulfillmentStatus === fs.not) return false;
          return true;
        });
        list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return list[0] ? store.hydrateOrder(list[0]) : null;
      },
      findUnique: async ({ where }: { where: { id?: string; orderNumber?: string } }) => {
        const ord = where.id
          ? store.orders.get(where.id)
          : Array.from(store.orders.values()).find((o) => o.orderNumber === where.orderNumber);
        return ord ? store.hydrateOrder(ord) : null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const id = store.nextOid();
        const now = new Date();
        const row: MockOrderRow = {
          id,
          orderNumber: String(data.orderNumber),
          userId: (data.userId as string | null) ?? null,
          guestEmail: String(data.guestEmail),
          guestName: String(data.guestName),
          guestPhone: String(data.guestPhone),
          shippingAddress: data.shippingAddress as Record<string, unknown>,
          subtotal: Number(data.subtotal),
          shippingCharge: Number(data.shippingCharge),
          discountAmount: Number(data.discountAmount ?? 0),
          taxAmount: Number(data.taxAmount ?? 0),
          totalAmount: Number(data.totalAmount),
          couponCode: (data.couponCode as string | null) ?? null,
          paymentMethod: data.paymentMethod as "RAZORPAY" | "COD",
          paymentStatus: String(data.paymentStatus),
          fulfillmentStatus: String(data.fulfillmentStatus),
          reservedUntil: (data.reservedUntil as Date | null) ?? null,
          idempotencyKey: (data.idempotencyKey as string | null) ?? null,
          notes: (data.notes as string | null) ?? null,
          statusHistory: (data.statusHistory as unknown[]) || [],
          createdAt: now,
          updatedAt: now,
        };
        store.orders.set(id, row);

        const itemsCreate = ((data.items as { create: Array<Record<string, unknown>> })?.create || []).map(
          (it, idx) => ({ id: `${id}-it-${idx}`, orderId: id, ...it }),
        );
        store.orderItems.set(id, itemsCreate);

        const payCreate = (data.payments as { create: Record<string, unknown> })?.create;
        if (payCreate) {
          const pid = store.nextOid();
          store.payments.set(pid, {
            id: pid,
            orderId: id,
            provider: String(payCreate.provider),
            providerOrderId: (payCreate.providerOrderId as string | null) ?? null,
            providerPaymentId: null,
            providerSignature: null,
            amount: Number(payCreate.amount),
            currency: String(payCreate.currency || "INR"),
            status: String(payCreate.status || "PENDING"),
            mode: String(payCreate.mode || "test"),
            failureReason: null,
            rawPayload: payCreate.rawPayload ?? null,
          });
        }
        return store.hydrateOrder(row);
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; fulfillmentStatus?: { not: string } };
        data: Record<string, unknown>;
      }) => {
        const ord = store.orders.get(where.id);
        if (!ord) return { count: 0 };
        if (where.fulfillmentStatus?.not && ord.fulfillmentStatus === where.fulfillmentStatus.not) {
          return { count: 0 };
        }
        Object.assign(ord, data, { updatedAt: new Date() });
        return { count: 1 };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const ord = store.orders.get(where.id)!;
        const { statusHistory, ...rest } = data;
        Object.assign(ord, rest, { updatedAt: new Date() });
        if (statusHistory && typeof statusHistory === "object" && "push" in statusHistory) {
          ord.statusHistory.push((statusHistory as { push: unknown }).push);
        }
        return store.hydrateOrder(ord);
      },
    },
    payment: {
      findFirst: async ({
        where,
      }: {
        where: { orderId?: string; providerOrderId?: string; providerPaymentId?: string };
      }) => {
        const p = Array.from(store.payments.values()).find((row) => {
          if (where.orderId && row.orderId !== where.orderId) return false;
          if (where.providerOrderId && row.providerOrderId !== where.providerOrderId) return false;
          if (where.providerPaymentId && row.providerPaymentId !== where.providerPaymentId) return false;
          return true;
        });
        if (!p) return null;
        const ord = store.orders.get(p.orderId);
        return { ...p, order: ord ? store.hydrateOrder(ord) : null };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const p = store.payments.get(where.id)!;
        Object.assign(p, data);
        return p;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; status?: { not?: string; notIn?: string[] } };
        data: Record<string, unknown>;
      }) => {
        const p = store.payments.get(where.id);
        if (!p) return { count: 0 };
        if (where.status?.not && p.status === where.status.not) return { count: 0 };
        if (where.status?.notIn && where.status.notIn.includes(p.status)) return { count: 0 };
        Object.assign(p, data);
        return { count: 1 };
      },
    },
    cart: {
      findMany: async ({ where }: { where: { OR: Array<{ userId?: string; sessionId?: string }> } }) =>
        Array.from(store.carts.values()).filter((c) =>
          where.OR.some(
            (clause) =>
              (clause.userId && c.userId === clause.userId) ||
              (clause.sessionId && c.sessionId === clause.sessionId),
          ),
        ),
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const c = store.carts.get(where.id)!;
        Object.assign(c, data);
        return c;
      },
    },
    cartItem: {
      deleteMany: async ({
        where,
      }: {
        where: { cartId: { in: string[] }; variantId: { in: string[] } };
      }) => {
        let removed = 0;
        for (const cid of where.cartId.in) {
          const rows = store.cartItems.get(cid) || [];
          const next = rows.filter((r) => {
            const drop = where.variantId.in.includes(r.variantId);
            if (drop) removed++;
            return !drop;
          });
          store.cartItems.set(cid, next);
        }
        return { count: removed };
      },
      count: async ({ where }: { where: { cartId: string } }) =>
        (store.cartItems.get(where.cartId) || []).length,
    },
    webhookEvent: {
      findUnique: async ({ where }: { where: { eventId: string } }) =>
        store.webhookEvents.get(where.eventId) || null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const eventId = String(data.eventId);
        if (store.webhookEvents.has(eventId)) {
          const err = new Error("Unique constraint failed") as Error & { code: string };
          err.code = "P2002";
          throw err;
        }
        store.webhookEvents.set(eventId, { ...data });
        return data;
      },
      update: async ({ where, data }: { where: { eventId: string }; data: Record<string, unknown> }) => {
        const ev = store.webhookEvents.get(where.eventId)!;
        Object.assign(ev, data);
        return ev;
      },
    },
    rateLimitBucket: {
      findUnique: async ({ where }: { where: { key: string } }) => {
        const r = store.rateLimits.get(where.key);
        return r ? { key: where.key, ...r } : null;
      },
      update: async ({ where }: { where: { key: string } }) => {
        const r = store.rateLimits.get(where.key)!;
        r.count += 1;
        return { key: where.key, ...r };
      },
      upsert: async ({
        where,
        create,
      }: {
        where: { key: string };
        create: { key: string; count: number; resetAt: Date };
      }) => {
        const next = { count: create.count, resetAt: create.resetAt };
        store.rateLimits.set(where.key, next);
        return { key: where.key, ...next };
      },
    },
    emailNotification: {
      create: async ({ data }: { data: Record<string, unknown> }) => data,
    },
  });

  return () => {
    Object.assign(prisma, originals);
    globalThis.fetch = originals.fetch;
  };
}

test("Complete Razorpay checkout lifecycle covers all 18 reliability & security scenarios", async () => {
  const prevEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    VERCEL_ENV: process.env.VERCEL_ENV,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    RAZORPAY_ENABLED: process.env.RAZORPAY_ENABLED,
    RAZORPAY_MODE: process.env.RAZORPAY_MODE,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
  };

  delete process.env.VERCEL_ENV;
  process.env.DATABASE_URL = "mongodb://localhost:27017/tgd-test";
  process.env.AUTH_SECRET = "tgd_test_auth_secret_32_characters_minimum";
  process.env.RAZORPAY_ENABLED = "true";
  process.env.RAZORPAY_MODE = "test";
  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

  const store = createInMemoryStore();
  const gatewayPayments = new Map<string, Array<Record<string, unknown>>>();
  const restore = installMocks(store, gatewayPayments);

  try {
    // Scenario 11 & 12: Expired/invalid coupon and out-of-stock product are rejected cleanly
    const expiredCouponRes = await quotePost(
      new Request("http://localhost:3000/api/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponCode: "EXPIRED50",
          items: [{ productId: PROD_ID, variantId: VAR_ID_1, quantity: 1 }],
        }),
      }),
    );
    assert.equal(expiredCouponRes.status, 400);

    const oosRes = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address: makeOrderAddress(),
          paymentMethod: "RAZORPAY",
          items: [{ productId: PROD_ID, variantId: VAR_ID_2, quantity: 1 }],
        }),
      }),
    );
    assert.equal(oosRes.status, 400);

    // Scenario 6 & 17: Idempotency key prevents duplicate orders / double stock deduction on repeated Pay clicks
    const idempKey = "chk_test_idemp_1";
    const createPayload = {
      address: makeOrderAddress(),
      paymentMethod: "RAZORPAY",
      couponCode: "DRIP10",
      notes: "Ring doorbell",
      items: [{ productId: PROD_ID, variantId: VAR_ID_1, quantity: 1 }],
    };

    const customerJwt = await signCustomerToken({
      sub: USER_ID,
      email: "kakarot@example.com",
      name: "Kakarot Test",
    });

    const createReq1 = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempKey,
          Cookie: `tgd_customer_session=${customerJwt}; tgd_guest_session=guest-sess-1`,
        },
        body: JSON.stringify(createPayload),
      }),
    );
    assert.equal(createReq1.status, 201);
    const created1 = (await createReq1.json()) as {
      ok: boolean;
      order: MockOrderRow;
      razorpay: { providerOrderId: string; amountInPaise: number; publicKeyId: string };
      orderAccessToken: string;
    };
    assert.equal(created1.ok, true);
    assert.equal(created1.order.totalAmount, 809.1); // 899 - 10% (89.9) computed server-side
    assert.equal(created1.razorpay.amountInPaise, 80910);
    assert.equal(created1.razorpay.publicKeyId, TEST_KEY_ID);
    assert.equal(store.variants.get(VAR_ID_1)!.stock, 4);

    // Scenario 3 & 6: Modal dismissed / duplicate Pay click replays same order without second deduction
    const createReq2 = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempKey,
          Cookie: `tgd_customer_session=${customerJwt}`,
        },
        body: JSON.stringify(createPayload),
      }),
    );
    assert.equal(createReq2.status, 200);
    const created2 = (await createReq2.json()) as {
      idempotentReplay: boolean;
      order: MockOrderRow;
      razorpay: { providerOrderId: string };
    };
    assert.equal(created2.idempotentReplay, true);
    assert.equal(created2.order.id, created1.order.id);
    assert.equal(created2.razorpay.providerOrderId, created1.razorpay.providerOrderId);
    assert.equal(store.variants.get(VAR_ID_1)!.stock, 4);

    // Scenario 9 & 10: Invalid signature & invalid order reference rejected
    const badOrderVerify = await verifyPost(
      new Request("http://localhost:3000/api/payments/razorpay/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: "not-an-objectid",
          razorpay_order_id: created1.razorpay.providerOrderId,
          razorpay_payment_id: "pay_bad_1",
          razorpay_signature: "bad_sig",
        }),
      }),
    );
    assert.equal(badOrderVerify.status, 400);

    const badSigVerify = await verifyPost(
      new Request("http://localhost:3000/api/payments/razorpay/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: created1.order.id,
          razorpay_order_id: created1.razorpay.providerOrderId,
          razorpay_payment_id: "pay_fake_sig",
          razorpay_signature: "0".repeat(64),
        }),
      }),
    );
    assert.equal(badSigVerify.status, 400);
    // Cart must remain intact after failed verification (Scenario 16)
    assert.equal(store.cartItems.get(CART_ID)!.length, 2);

    // Scenario 2 & 16: Inline payment failure marks payment FAILED while preserving cart & allowing retry
    const markFailRes = await statusPost(
      new Request("http://localhost:3000/api/checkout/orders/status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `tgd_order_access=${created1.orderAccessToken}`,
        },
        body: JSON.stringify({
          orderNumber: created1.order.orderNumber,
          action: "MARK_FAILED",
          providerPaymentId: "pay_declined_1",
          reason: "Insufficient funds",
        }),
      }),
    );
    assert.equal(markFailRes.status, 200);
    const failedState = (await markFailRes.json()) as {
      order: { paymentStatus: string; canRetryPayment: boolean; failureReason: string };
    };
    assert.equal(failedState.order.paymentStatus, "FAILED");
    assert.equal(failedState.order.canRetryPayment, true);
    assert.equal(store.cartItems.get(CART_ID)!.length, 2);

    // Scenario 1, 14, 15 & 18: Retry succeeds, verifies signature, updates order once, clears ONLY purchased variant from server cart
    const validPayId = "pay_Success_001";
    const validSig = signRzpPayment(created1.razorpay.providerOrderId, validPayId);
    const verifyOkRes = await verifyPost(
      new Request("http://localhost:3000/api/payments/razorpay/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: created1.order.id,
          razorpay_order_id: created1.razorpay.providerOrderId,
          razorpay_payment_id: validPayId,
          razorpay_signature: validSig,
        }),
      }),
    );
    assert.equal(verifyOkRes.status, 200);
    const verifiedJson = (await verifyOkRes.json()) as {
      ok: boolean;
      order: MockOrderRow;
      cartClearedVariantIds: string[];
    };
    assert.equal(verifiedJson.order.paymentStatus, "CAPTURED");
    assert.equal(verifiedJson.order.fulfillmentStatus, "CONFIRMED");
    assert.deepEqual(verifiedJson.cartClearedVariantIds, [VAR_ID_1]);
    // Purchased variant VAR_ID_1 removed, unrelated item preserved in MongoDB Cart
    assert.deepEqual(
      store.cartItems.get(CART_ID)!.map((c) => c.variantId),
      ["65f000000000000000000299"],
    );

    // Scenario 17: Re-submitting same idempotencyKey after payment returns alreadyPaid without creating duplicate order
    const replayPaidRes = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempKey,
          Cookie: `tgd_customer_session=${customerJwt}`,
        },
        body: JSON.stringify(createPayload),
      }),
    );
    const replayPaidJson = (await replayPaidRes.json()) as { alreadyPaid: boolean };
    assert.equal(replayPaidJson.alreadyPaid, true);
    assert.equal(store.orders.size, 1);

    // Scenario 7, 8 & 14: Late order.paid & duplicate webhooks + out-of-order payment.failed never corrupt CAPTURED state
    const badWebhook = await webhookPost(
      new Request("http://localhost:3000/api/payments/razorpay/webhook", {
        method: "POST",
        headers: { "x-razorpay-signature": "bad_hmac" },
        body: JSON.stringify({ event: "order.paid" }),
      }),
    );
    assert.equal(badWebhook.status, 401);

    const lateOrderPaidBody = JSON.stringify({
      event: "order.paid",
      payload: {
        order: {
          entity: {
            id: created1.razorpay.providerOrderId,
            status: "paid",
            amount_paid: 80910,
            currency: "INR",
          },
        },
        payment: {
          entity: {
            id: validPayId,
            order_id: created1.razorpay.providerOrderId,
            amount: 80910,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });
    const whHeaders = {
      "x-razorpay-signature": signRzpWebhook(lateOrderPaidBody),
      "x-razorpay-event-id": "evt_order_paid_1",
    };
    const wh1 = await webhookPost(
      new Request("http://localhost:3000/api/payments/razorpay/webhook", {
        method: "POST",
        headers: whHeaders,
        body: lateOrderPaidBody,
      }),
    );
    assert.equal(wh1.status, 200);
    // Duplicate webhook eventId returns duplicate: true idempotently
    const whDup = await webhookPost(
      new Request("http://localhost:3000/api/payments/razorpay/webhook", {
        method: "POST",
        headers: whHeaders,
        body: lateOrderPaidBody,
      }),
    );
    assert.equal(((await whDup.json()) as { duplicate: boolean }).duplicate, true);

    // Out-of-order payment.failed webhook must NOT downgrade CAPTURED order or restore stock
    const outOfOrderFailBody = JSON.stringify({
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            id: "pay_declined_1",
            order_id: created1.razorpay.providerOrderId,
            amount: 80910,
            currency: "INR",
            status: "failed",
            error_description: "Late fail notification",
          },
        },
      },
    });
    const whFailAfterCapture = await webhookPost(
      new Request("http://localhost:3000/api/payments/razorpay/webhook", {
        method: "POST",
        headers: {
          "x-razorpay-signature": signRzpWebhook(outOfOrderFailBody),
          "x-razorpay-event-id": "evt_late_fail_1",
        },
        body: outOfOrderFailBody,
      }),
    );
    assert.equal(whFailAfterCapture.status, 200);
    assert.equal(store.orders.get(created1.order.id)!.paymentStatus, "CAPTURED");
    assert.equal(store.orders.get(created1.order.id)!.fulfillmentStatus, "CONFIRMED");
    assert.equal(store.variants.get(VAR_ID_1)!.stock, 4);

    // Scenario 4, 5 & 13: Payment succeeds at Razorpay while browser closed / callback failed -> status endpoint reconciles via API & clears cart
    store.cartItems.get(CART_ID)!.push({
      id: "ci-3",
      cartId: CART_ID,
      variantId: VAR_ID_1,
      quantity: 1,
    });
    const order2Res = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "chk_test_idemp_2",
          Cookie: `tgd_customer_session=${customerJwt}`,
        },
        body: JSON.stringify({
          address: makeOrderAddress(),
          paymentMethod: "RAZORPAY",
          items: [{ productId: PROD_ID, variantId: VAR_ID_1, quantity: 1 }],
        }),
      }),
    );
    assert.equal(order2Res.status, 201);
    const createdOrder2 = (await order2Res.json()) as {
      order: MockOrderRow;
      razorpay: { providerOrderId: string; amountInPaise: number };
      orderAccessToken: string;
    };
    assert.equal(store.variants.get(VAR_ID_1)!.stock, 3);

    // Simulate user paid inside UPI app after browser closed: Razorpay API reports captured
    gatewayPayments.set(createdOrder2.razorpay.providerOrderId, [
      {
        id: "pay_UpiBg_002",
        order_id: createdOrder2.razorpay.providerOrderId,
        status: "captured",
        captured: true,
        amount: createdOrder2.razorpay.amountInPaise,
        currency: "INR",
        method: "upi",
      },
    ]);

    // Unauthorized access without token or session is rejected (403)
    const unauthStatus = await statusGet(
      new Request(
        `http://localhost:3000/api/checkout/orders/status?orderNumber=${createdOrder2.order.orderNumber}`,
      ),
    );
    assert.equal(unauthStatus.status, 403);

    // Authorized token reconciles order against Razorpay API and marks CAPTURED + clears server cart
    const tokenObj = await signOrderAccessToken({
      orderId: createdOrder2.order.id,
      orderNumber: createdOrder2.order.orderNumber,
    });
    const reconciledRes = await statusGet(
      new Request(
        `http://localhost:3000/api/checkout/orders/status?orderNumber=${createdOrder2.order.orderNumber}&token=${tokenObj}&reconcile=1`,
      ),
    );
    assert.equal(reconciledRes.status, 200);
    const reconciledJson = (await reconciledRes.json()) as {
      order: { paymentStatus: string; fulfillmentStatus: string; paymentRef: string };
    };
    assert.equal(reconciledJson.order.paymentStatus, "CAPTURED");
    assert.equal(reconciledJson.order.fulfillmentStatus, "CONFIRMED");
    assert.equal(reconciledJson.order.paymentRef, "pay_UpiBg_002");
    assert.deepEqual(
      store.cartItems.get(CART_ID)!.map((c) => c.variantId),
      ["65f000000000000000000299"],
    );
  } finally {
    restore();
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("Screenshot INR 1 coupon scenario, production ENV isolation, live webhook check, and 401 stock release", async () => {
  const prevEnv = {
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_SECRET: process.env.AUTH_SECRET,
    VERCEL_ENV: process.env.VERCEL_ENV,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    RAZORPAY_ENABLED: process.env.RAZORPAY_ENABLED,
    RAZORPAY_MODE: process.env.RAZORPAY_MODE,
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
  };

  delete process.env.VERCEL_ENV;
  process.env.DATABASE_URL = "mongodb://localhost:27017/tgd-test";
  process.env.AUTH_SECRET = "tgd_test_auth_secret_32_characters_minimum";
  process.env.RAZORPAY_ENABLED = "true";
  process.env.RAZORPAY_MODE = "test";
  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

  const store = createInMemoryStore();
  const mikasaProdId = "65f000000000000000000199";
  const mikasaVarId = "65f000000000000000000288";
  store.variants.set(mikasaVarId, {
    id: mikasaVarId,
    productId: mikasaProdId,
    size: "M",
    color: "Crimson",
    sku: "TGD-MIKASA-M",
    stock: 20,
    priceOverride: null,
    isActive: true,
    product: {
      id: mikasaProdId,
      name: "Mikasa Crimson Division Oversized Tee",
      slug: "mikasa-crimson-division-tee",
      price: 799,
      categoryId: CAT_ID,
      isActive: true,
      images: [{ url: "/images/products/goku-ronin-tee.webp", isPrimary: true, sortOrder: 0 }],
    },
  });
  store.coupons.set("FREE", {
    code: "FREE",
    isActive: true,
    discountType: "FIXED",
    discountValue: 798,
    minCartValue: 499,
    maxDiscountAmount: null,
    usageLimit: null,
    usedCount: 0,
    expiresAt: null,
    applicableCategoryIds: [],
    applicableProductIds: [],
  });
  store.coupons.set("FREEZERO", {
    code: "FREEZERO",
    isActive: true,
    discountType: "FIXED",
    discountValue: 799,
    minCartValue: 0,
    maxDiscountAmount: null,
    usageLimit: null,
    usedCount: 0,
    expiresAt: null,
    applicableCategoryIds: [],
    applicableProductIds: [],
  });
  store.cartItems.set(CART_ID, [
    { id: "ci-mikasa", cartId: CART_ID, variantId: mikasaVarId, quantity: 1 },
  ]);

  const gatewayPayments = new Map<string, Array<Record<string, unknown>>>();
  const restore = installMocks(store, gatewayPayments);

  try {
    const customerJwt = await signCustomerToken({
      sub: USER_ID,
      email: "kakarot@example.com",
      name: "Kakarot Test",
    });

    // 1. Sub-INR-1 payable total (INR 0) rejected cleanly before reserving stock
    const zeroRes = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Checkout-Attempt-Id": "att_zero_1" },
        body: JSON.stringify({
          address: makeOrderAddress(),
          paymentMethod: "RAZORPAY",
          couponCode: "FREEZERO",
          items: [{ productId: mikasaProdId, variantId: mikasaVarId, quantity: 1 }],
        }),
      }),
    );
    assert.equal(zeroRes.status, 400);
    const zeroJson = (await zeroRes.json()) as { details?: { diagnosticCode?: string; attemptId?: string } };
    assert.equal(zeroJson.details?.diagnosticCode, "RAZORPAY_INVALID_AMOUNT");
    assert.equal(zeroJson.details?.attemptId, "att_zero_1");
    assert.equal(store.variants.get(mikasaVarId)!.stock, 20);

    // 2. Quote for Rs 799 + FREE (-Rs 798) = Rs 1
    const quoteRes = await quotePost(
      new Request("http://localhost:3000/api/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponCode: "FREE",
          items: [{ productId: mikasaProdId, variantId: mikasaVarId, quantity: 1 }],
        }),
      }),
    );
    assert.equal(quoteRes.status, 200);
    const quoteJson = (await quoteRes.json()) as {
      quote: { subtotal: number; discountAmount: number; shippingCharge: number; totalAmount: number };
    };
    assert.equal(quoteJson.quote.subtotal, 799);
    assert.equal(quoteJson.quote.discountAmount, 798);
    assert.equal(quoteJson.quote.shippingCharge, 0);
    assert.equal(quoteJson.quote.totalAmount, 1);

    // 3. Exact screenshot scenario: INR 1 -> 100 paise order created, verified, captured, cart cleared
    const oneReRes = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "chk_one_rupee",
          "X-Checkout-Attempt-Id": "att_one_rupee",
          Cookie: `tgd_customer_session=${customerJwt}`,
        },
        body: JSON.stringify({
          address: makeOrderAddress(),
          paymentMethod: "RAZORPAY",
          couponCode: "FREE",
          items: [{ productId: mikasaProdId, variantId: mikasaVarId, quantity: 1 }],
        }),
      }),
    );
    assert.equal(oneReRes.status, 201);
    const oneReJson = (await oneReRes.json()) as {
      attemptId: string;
      order: MockOrderRow & { totalAmount: number; discountAmount: number };
      razorpay: { providerOrderId: string; amountInPaise: number; currency: string; publicKeyId: string };
      orderAccessToken: string;
    };
    assert.equal(oneReJson.attemptId, "att_one_rupee");
    assert.equal(oneReJson.order.totalAmount, 1);
    assert.equal(oneReJson.order.discountAmount, 798);
    assert.equal(oneReJson.razorpay.amountInPaise, 100);
    assert.equal(oneReJson.razorpay.currency, "INR");
    assert.equal(oneReJson.razorpay.publicKeyId, TEST_KEY_ID);
    assert.equal(store.variants.get(mikasaVarId)!.stock, 19);

    // Client failure logging does not corrupt pending order
    const diagLogRes = await statusPost(
      new Request("http://localhost:3000/api/checkout/orders/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: oneReJson.order.orderNumber,
          token: oneReJson.orderAccessToken,
          action: "LOG_GATEWAY_CLIENT_FAILURE",
          attemptId: "att_one_rupee",
          diagnosticCode: "SDK_LOAD_FAILED",
          stage: "sdk_load",
          reason: "Simulated transient network glitch",
        }),
      }),
    );
    assert.equal(diagLogRes.status, 200);

    // Complete verification for the 100 paise order
    const payId = "pay_OneRupee_001";
    gatewayPayments.set(oneReJson.razorpay.providerOrderId, [
      {
        id: payId,
        order_id: oneReJson.razorpay.providerOrderId,
        status: "captured",
        captured: true,
        amount: 100,
        currency: "INR",
        method: "upi",
      },
    ]);
    const verifyRes = await verifyPost(
      new Request("http://localhost:3000/api/payments/razorpay/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: oneReJson.order.id,
          razorpay_order_id: oneReJson.razorpay.providerOrderId,
          razorpay_payment_id: payId,
          razorpay_signature: signRzpPayment(oneReJson.razorpay.providerOrderId, payId),
        }),
      }),
    );
    assert.equal(verifyRes.status, 200);
    assert.equal(store.orders.get(oneReJson.order.id)!.paymentStatus, "CAPTURED");
    assert.equal(store.cartItems.get(CART_ID)!.length, 0);
    assert.equal(store.variants.get(mikasaVarId)!.stock, 19);

    // 4. Production environment NEVER falls back to legacy MongoDB test credentials or webhook secrets
    const baseFetch = globalThis.fetch;
    process.env.VERCEL_ENV = "production";
    process.env.NEXT_PUBLIC_SITE_URL = "https://thegokudrip.com";
    process.env.RAZORPAY_MODE = "test";
    process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = TEST_KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

    const prodConflictRes = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Checkout-Attempt-Id": "att_prod_conflict" },
        body: JSON.stringify({
          address: makeOrderAddress(),
          paymentMethod: "RAZORPAY",
          couponCode: "FREE",
          items: [{ productId: mikasaProdId, variantId: mikasaVarId, quantity: 1 }],
        }),
      }),
    );
    assert.equal(prodConflictRes.status, 503);
    assert.equal(store.variants.get(mikasaVarId)!.stock, 19);

    // Switch to valid LIVE production configuration from ENV + reject exposed DB webhook secret
    const LIVE_KEY_ID = "rzp_live_ProdLive12345";
    const LIVE_KEY_SECRET = "live_secret_prod_987654321";
    const LIVE_WEBHOOK_SECRET = "live_webhook_prod_secret_98765";
    process.env.RAZORPAY_MODE = "live";
    process.env.RAZORPAY_KEY_ID = LIVE_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = LIVE_KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = LIVE_WEBHOOK_SECRET;

    const liveOrderRes = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Checkout-Attempt-Id": "att_prod_live_ok",
          Cookie: `tgd_customer_session=${customerJwt}`,
        },
        body: JSON.stringify({
          address: makeOrderAddress(),
          paymentMethod: "RAZORPAY",
          couponCode: "FREE",
          items: [{ productId: mikasaProdId, variantId: mikasaVarId, quantity: 1 }],
        }),
      }),
    );
    assert.equal(liveOrderRes.status, 201);
    const liveOrderJson = (await liveOrderRes.json()) as {
      order: MockOrderRow;
      razorpay: { providerOrderId: string; publicKeyId: string; mode: string; amountInPaise: number };
    };
    assert.equal(liveOrderJson.razorpay.mode, "live");
    assert.equal(liveOrderJson.razorpay.publicKeyId, LIVE_KEY_ID);
    assert.equal(liveOrderJson.razorpay.amountInPaise, 100);
    assert.equal(store.variants.get(mikasaVarId)!.stock, 18);

    // Live webhook MUST reject signature computed using exposed DB/test webhook secret
    const liveWebhookBody = JSON.stringify({
      event: "order.paid",
      payload: {
        order: {
          entity: {
            id: liveOrderJson.razorpay.providerOrderId,
            status: "paid",
            amount_paid: 100,
            currency: "INR",
          },
        },
      },
    });
    const exposedSecretWebhook = await webhookPost(
      new Request("http://localhost:3000/api/payments/razorpay/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": signRzpWebhook(liveWebhookBody, "legacy_exposed_db_webhook_secret"),
          "x-razorpay-event-id": "evt_exposed_1",
        },
        body: liveWebhookBody,
      }),
    );
    assert.equal(exposedSecretWebhook.status, 401);

    const validLiveWebhook = await webhookPost(
      new Request("http://localhost:3000/api/payments/razorpay/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-razorpay-signature": signRzpWebhook(liveWebhookBody, LIVE_WEBHOOK_SECRET),
          "x-razorpay-event-id": "evt_live_ok_1",
        },
        body: liveWebhookBody,
      }),
    );
    assert.equal(validLiveWebhook.status, 200);
    assert.equal(store.orders.get(liveOrderJson.order.id)!.paymentStatus, "CAPTURED");

    // 5. Live ENV 401 auth failure releases reserved stock & coupon usage without falling back
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === "https://api.razorpay.com/v1/orders" && init?.method === "POST") {
        return new Response(
          JSON.stringify({ error: { code: "BAD_REQUEST_ERROR", description: "Authentication failed" } }),
          { status: 401, headers: { "Content-Type": "application/json" } },
        );
      }
      return baseFetch(input, init);
    }) as typeof fetch;

    process.env.RAZORPAY_KEY_SECRET = "mismatched_live_secret_xyz";
    const freeUsedBefore = store.coupons.get("FREE")!.usedCount;
    const liveFailRes = await createOrderPost(
      new Request("http://localhost:3000/api/checkout/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Checkout-Attempt-Id": "att_live_401" },
        body: JSON.stringify({
          address: makeOrderAddress(),
          paymentMethod: "RAZORPAY",
          couponCode: "FREE",
          items: [{ productId: mikasaProdId, variantId: mikasaVarId, quantity: 1 }],
        }),
      }),
    );
    assert.equal(liveFailRes.status, 502);
    const liveFailJson = (await liveFailRes.json()) as {
      error: string;
      details?: { attemptId?: string; diagnosticCode?: string; releasedStock?: boolean };
    };
    assert.match(liveFailJson.error, /Payment gateway could not be initialized/);
    assert.equal(liveFailJson.details?.attemptId, "att_live_401");
    assert.equal(liveFailJson.details?.diagnosticCode, "RAZORPAY_AUTH_FAILED");
    assert.equal(liveFailJson.details?.releasedStock, true);
    assert.equal(store.variants.get(mikasaVarId)!.stock, 18);
    assert.equal(store.coupons.get("FREE")!.usedCount, freeUsedBefore);
  } finally {
    restore();
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
