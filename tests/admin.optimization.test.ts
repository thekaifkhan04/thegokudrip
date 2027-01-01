import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../lib/prisma/client";
import { ADMIN_COOKIE, signAdminToken } from "../lib/auth/session";
import { GET as overviewGet } from "../app/api/admin/overview/route";
import {
  POST as couponPost,
  PATCH as couponPatch,
  DELETE as couponDelete,
} from "../app/api/admin/coupons/route";
import { GET as auditLogsGet } from "../app/api/admin/audit-logs/route";
import { PATCH as settingsPatch } from "../app/api/admin/settings/route";
import { POST as adminLoginPost } from "../app/api/admin/auth/login/route";

const SUPER_ADMIN_ID = "65f000000000000000000901";

async function makeAdminHeaders(role: "SUPER_ADMIN" | "ADMIN" = "SUPER_ADMIN") {
  const token = await signAdminToken({
    sub: SUPER_ADMIN_ID,
    email: "admin-unit@thegokudrip.com",
    name: "Unit Admin",
    role,
  });
  return {
    "Content-Type": "application/json",
    cookie: `${ADMIN_COOKIE}=${encodeURIComponent(token)}`,
  };
}

test("GET /api/admin/overview omits readiness checklist and returns salesAnalytics + inventorySummary", async () => {
  const prevDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "mongodb://localhost:27017/unit_test";

  const originals = {
    adminFindUnique: prisma.adminUser.findUnique,
    orderFindMany: prisma.order.findMany,
    userCount: prisma.user.count,
    productCount: prisma.product.count,
    variantCount: prisma.productVariant.count,
    variantFindMany: prisma.productVariant.findMany,
    returnCount: prisma.returnRequest.count,
    messageCount: prisma.contactMessage.count,
  };

  try {
    (prisma.adminUser as unknown as Record<string, unknown>).findUnique = async () => ({
      id: SUPER_ADMIN_ID,
      email: "admin-unit@thegokudrip.com",
      name: "Unit Admin",
      role: "SUPER_ADMIN",
      isActive: true,
    });

    const now = new Date();
    let orderCall = 0;
    (prisma.order as unknown as Record<string, unknown>).findMany = async () => {
      orderCall += 1;
      if (orderCall === 1) {
        return [
          {
            id: "65f000000000000000000911",
            totalAmount: 1499,
            paymentMethod: "RAZORPAY",
            paymentStatus: "CAPTURED",
            fulfillmentStatus: "DELIVERED",
            createdAt: now,
          },
          {
            id: "65f000000000000000000912",
            totalAmount: 799,
            paymentMethod: "COD",
            paymentStatus: "PENDING",
            fulfillmentStatus: "CONFIRMED",
            createdAt: now,
          },
        ];
      }
      return [
        {
          id: "65f000000000000000000911",
          orderNumber: "TGD-UNIT-1",
          guestName: "Test Buyer",
          guestEmail: "buyer@example.com",
          totalAmount: 1499,
          paymentMethod: "RAZORPAY",
          paymentStatus: "CAPTURED",
          fulfillmentStatus: "DELIVERED",
          createdAt: now,
          items: [{ id: "it1", productName: "Goku Tee", size: "L", quantity: 1 }],
        },
      ];
    };

    (prisma.user as unknown as Record<string, unknown>).count = async () => 5;
    (prisma.product as unknown as Record<string, unknown>).count = async () => 9;
    let varCountCall = 0;
    (prisma.productVariant as unknown as Record<string, unknown>).count = async () => {
      varCountCall += 1;
      return varCountCall === 1 ? 1 : varCountCall === 2 ? 2 : 30;
    };
    (prisma.productVariant as unknown as Record<string, unknown>).findMany = async () => [];
    (prisma.returnRequest as unknown as Record<string, unknown>).count = async () => 1;
    (prisma.contactMessage as unknown as Record<string, unknown>).count = async () => 2;

    const req = new Request("http://localhost:3000/api/admin/overview", {
      headers: await makeAdminHeaders(),
    });
    const res = await overviewGet(req);
    assert.equal(res.status, 200);
    const json = (await res.json()) as Record<string, unknown>;
    assert.equal(json.ok, true);
    assert.equal("readiness" in json, false);

    const metrics = json.metrics as Record<string, number>;
    assert.equal(metrics.totalRevenue, 2298);
    assert.equal(metrics.totalOrders, 2);
    assert.equal(metrics.deliveredOrders, 1);
    assert.equal(metrics.pendingOrders, 1);
    assert.equal(metrics.totalCustomers, 5);

    const inv = json.inventorySummary as Record<string, number>;
    assert.equal(inv.outOfStockCount, 1);
    assert.equal(inv.lowStockCount, 2);
    assert.equal(inv.healthyStockCount, 30);

    const analytics = json.salesAnalytics as {
      daily: unknown[];
      weekly: unknown[];
      monthly: unknown[];
    };
    assert.equal(analytics.daily.length, 14);
    assert.equal(analytics.weekly.length, 8);
    assert.equal(analytics.monthly.length, 6);
  } finally {
    process.env.DATABASE_URL = prevDb;
    prisma.adminUser.findUnique = originals.adminFindUnique;
    prisma.order.findMany = originals.orderFindMany;
    prisma.user.count = originals.userCount;
    prisma.product.count = originals.productCount;
    prisma.productVariant.count = originals.variantCount;
    prisma.productVariant.findMany = originals.variantFindMany;
    prisma.returnRequest.count = originals.returnCount;
    prisma.contactMessage.count = originals.messageCount;
  }
});

test("Coupons API validates percentage caps, conflicts, and single-row CRUD", async () => {
  const prevDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "mongodb://localhost:27017/unit_test";

  const originals = {
    adminFindUnique: prisma.adminUser.findUnique,
    couponFindUnique: prisma.coupon.findUnique,
    couponFindFirst: prisma.coupon.findFirst,
    couponCreate: prisma.coupon.create,
    couponUpdate: prisma.coupon.update,
    couponDelete: prisma.coupon.delete,
    auditCreate: prisma.adminAuditLog.create,
  };

  try {
    (prisma.adminUser as unknown as Record<string, unknown>).findUnique = async () => ({
      id: SUPER_ADMIN_ID,
      email: "admin-unit@thegokudrip.com",
      name: "Unit Admin",
      role: "SUPER_ADMIN",
      isActive: true,
    });
    (prisma.adminAuditLog as unknown as Record<string, unknown>).create = async () => ({ id: "aud" });

    const headers = await makeAdminHeaders();

    // Reject > 100%
    const badRes = await couponPost(
      new Request("http://localhost:3000/api/admin/coupons", {
        method: "POST",
        headers,
        body: JSON.stringify({
          code: "BAD200",
          discountType: "PERCENTAGE",
          discountValue: 150,
          minCartValue: 0,
        }),
      }),
    );
    assert.equal(badRes.status, 400);

    // Reject duplicate cleanly (409)
    (prisma.coupon as unknown as Record<string, unknown>).findUnique = async () => ({
      id: "65f000000000000000000955",
    });
    const dupRes = await couponPost(
      new Request("http://localhost:3000/api/admin/coupons", {
        method: "POST",
        headers,
        body: JSON.stringify({
          code: "DUP10",
          discountType: "PERCENTAGE",
          discountValue: 10,
          minCartValue: 499,
        }),
      }),
    );
    assert.equal(dupRes.status, 409);

    // Single-row create + update + delete
    (prisma.coupon as unknown as Record<string, unknown>).findUnique = async () => null;
    (prisma.coupon as unknown as Record<string, unknown>).create = async ({
      data,
    }: {
      data: Record<string, unknown>;
    }) => ({
      id: "65f000000000000000000956",
      ...data,
      usedCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const createRes = await couponPost(
      new Request("http://localhost:3000/api/admin/coupons", {
        method: "POST",
        headers,
        body: JSON.stringify({
          code: "TGD20",
          discountType: "PERCENTAGE",
          discountValue: 20,
          minCartValue: 999,
          isActive: true,
        }),
      }),
    );
    assert.equal(createRes.status, 201);
    const createdJson = (await createRes.json()) as { coupon: { id: string; code: string } };
    assert.equal(createdJson.coupon.code, "TGD20");

    (prisma.coupon as unknown as Record<string, unknown>).findFirst = async () => null;
    (prisma.coupon as unknown as Record<string, unknown>).update = async ({
      data,
    }: {
      data: Record<string, unknown>;
    }) => ({
      id: "65f000000000000000000956",
      code: "TGD20",
      discountType: "PERCENTAGE",
      discountValue: 20,
      minCartValue: 999,
      usedCount: 0,
      ...data,
    });

    const patchRes = await couponPatch(
      new Request("http://localhost:3000/api/admin/coupons", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ id: "65f000000000000000000956", isActive: false }),
      }),
    );
    assert.equal(patchRes.status, 200);
    const patchJson = (await patchRes.json()) as { coupon: { isActive: boolean } };
    assert.equal(patchJson.coupon.isActive, false);

    (prisma.coupon as unknown as Record<string, unknown>).delete = async () => ({
      id: "65f000000000000000000956",
      code: "TGD20",
    });
    const delRes = await couponDelete(
      new Request("http://localhost:3000/api/admin/coupons?id=65f000000000000000000956", {
        method: "DELETE",
        headers,
      }),
    );
    assert.equal(delRes.status, 200);
  } finally {
    process.env.DATABASE_URL = prevDb;
    prisma.adminUser.findUnique = originals.adminFindUnique;
    prisma.coupon.findUnique = originals.couponFindUnique;
    prisma.coupon.findFirst = originals.couponFindFirst;
    prisma.coupon.create = originals.couponCreate;
    prisma.coupon.update = originals.couponUpdate;
    prisma.coupon.delete = originals.couponDelete;
    prisma.adminAuditLog.create = originals.auditCreate;
  }
});

test("Audit strategy filters critical events, skips copy-only settings noise, and logs login failures", async () => {
  const prevDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "mongodb://localhost:27017/unit_test";

  const originals = {
    adminFindUnique: prisma.adminUser.findUnique,
    settingsFindUnique: prisma.siteSettings.findUnique,
    settingsUpdate: prisma.siteSettings.update,
    auditCreate: prisma.adminAuditLog.create,
    auditFindMany: prisma.adminAuditLog.findMany,
    auditCount: prisma.adminAuditLog.count,
    rateFind: prisma.rateLimitBucket.findUnique,
    rateCreate: prisma.rateLimitBucket.create,
    rateUpdate: prisma.rateLimitBucket.update,
    rateUpsert: prisma.rateLimitBucket.upsert,
  };

  const recordedAudits: { action: string; summary: string }[] = [];

  try {
    (prisma.adminUser as unknown as Record<string, unknown>).findUnique = async ({
      where,
    }: {
      where: { id?: string; email?: string };
    }) => {
      if (where.id === SUPER_ADMIN_ID) {
        return {
          id: SUPER_ADMIN_ID,
          email: "admin-unit@thegokudrip.com",
          name: "Unit Admin",
          role: "SUPER_ADMIN",
          isActive: true,
        };
      }
      return null;
    };

    (prisma.adminAuditLog as unknown as Record<string, unknown>).create = async ({
      data,
    }: {
      data: { action: string; summary: string };
    }) => {
      recordedAudits.push({ action: data.action, summary: data.summary });
      return { id: "aud-1" };
    };

    (prisma.siteSettings as unknown as Record<string, unknown>).findUnique = async () => ({
      id: "65f000000000000000000999",
      marqueeEnabled: false,
      codEnabled: false,
    });
    (prisma.siteSettings as unknown as Record<string, unknown>).update = async ({
      data,
    }: {
      data: Record<string, unknown>;
    }) => ({
      id: "65f000000000000000000999",
      ...data,
    });

    const headers = await makeAdminHeaders();

    // Non-critical marquee toggle should NOT create audit log row
    await settingsPatch(
      new Request("http://localhost:3000/api/admin/settings", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ marqueeEnabled: true }),
      }),
    );
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(recordedAudits.length, 0);

    // Critical payment/fulfilment toggle SHOULD create SETTINGS_CRITICAL_UPDATE
    await settingsPatch(
      new Request("http://localhost:3000/api/admin/settings", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ codEnabled: true }),
      }),
    );
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(recordedAudits.some((a) => a.action === "SETTINGS_CRITICAL_UPDATE"), true);

    // Failed login should log ADMIN_LOGIN_FAILED
    (prisma.rateLimitBucket as unknown as Record<string, unknown>).findUnique = async () => null;
    (prisma.rateLimitBucket as unknown as Record<string, unknown>).create = async () => ({
      count: 1,
      resetAt: new Date(Date.now() + 60_000),
    });
    (prisma.rateLimitBucket as unknown as Record<string, unknown>).upsert = async () => ({
      count: 1,
      resetAt: new Date(Date.now() + 60_000),
    });
    const loginRes = await adminLoginPost(
      new Request("http://localhost:3000/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "intruder@example.com", password: "wrongpass123" }),
      }),
    );
    assert.equal(loginRes.status, 401);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(recordedAudits.some((a) => a.action === "ADMIN_LOGIN_FAILED"), true);

    // Paginated audit log endpoint
    let capturedWhere: Record<string, unknown> | undefined;
    (prisma.adminAuditLog as unknown as Record<string, unknown>).findMany = async ({
      where,
    }: {
      where?: Record<string, unknown>;
    }) => {
      capturedWhere = where;
      return [];
    };
    (prisma.adminAuditLog as unknown as Record<string, unknown>).count = async () => 0;

    const auditRes = await auditLogsGet(
      new Request("http://localhost:3000/api/admin/audit-logs?page=1&limit=20&scope=critical", {
        headers,
      }),
    );
    assert.equal(auditRes.status, 200);
    assert.ok(capturedWhere && "action" in capturedWhere);
  } finally {
    process.env.DATABASE_URL = prevDb;
    prisma.adminUser.findUnique = originals.adminFindUnique;
    prisma.siteSettings.findUnique = originals.settingsFindUnique;
    prisma.siteSettings.update = originals.settingsUpdate;
    prisma.adminAuditLog.create = originals.auditCreate;
    prisma.adminAuditLog.findMany = originals.auditFindMany;
    prisma.adminAuditLog.count = originals.auditCount;
    prisma.rateLimitBucket.findUnique = originals.rateFind;
    prisma.rateLimitBucket.create = originals.rateCreate;
    prisma.rateLimitBucket.update = originals.rateUpdate;
    prisma.rateLimitBucket.upsert = originals.rateUpsert;
  }
});
