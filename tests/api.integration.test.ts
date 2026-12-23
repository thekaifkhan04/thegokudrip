import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  createPkcePair,
  sanitizeRedirectPath,
  signOAuthStateCookie,
  verifyOAuthStateCookie,
} from "../lib/auth/oauth";
import { checkRateLimit } from "../lib/utils/rate-limit";
import { proxy } from "../proxy";
import { GET as healthGet } from "../app/api/health/route";
import { POST as adminLoginPost } from "../app/api/admin/auth/login/route";
import { POST as reconcilePost } from "../app/api/cart/reconcile/route";
import { GET as cronExpireGet } from "../app/api/cron/expire-orders/route";

test("OAuth PKCE, signed state cookie, and open-redirect sanitization", async () => {
  const { codeVerifier, codeChallenge } = createPkcePair();
  assert.ok(codeVerifier.length >= 32);
  assert.ok(codeChallenge.length >= 32);
  assert.notEqual(codeVerifier, codeChallenge);

  const token = await signOAuthStateCookie({
    state: "state-123",
    codeVerifier,
    provider: "google",
    scope: "admin",
    next: "/admin",
  });

  const decoded = await verifyOAuthStateCookie(token);
  assert.equal(decoded?.state, "state-123");
  assert.equal(decoded?.scope, "admin");
  assert.equal(decoded?.next, "/admin");

  const tampered = await verifyOAuthStateCookie(`${token}tamper`);
  assert.equal(tampered, null);

  assert.equal(sanitizeRedirectPath("/admin?tab=orders", "/account"), "/admin?tab=orders");
  assert.equal(sanitizeRedirectPath("https://evil.example", "/account"), "/account");
  assert.equal(sanitizeRedirectPath("//evil.example", "/account"), "/account");
});

test("Distributed rate limiter enforces window limits and retryAfterSeconds", async () => {
  const key = `unit-test-${Date.now()}`;
  const r1 = await checkRateLimit(key, 2, 5_000);
  const r2 = await checkRateLimit(key, 2, 5_000);
  const r3 = await checkRateLimit(key, 2, 5_000);

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSeconds >= 1);
});

test("proxy.ts blocks unauthenticated /api/admin mutations and sets security headers", async () => {
  const req = new NextRequest("http://localhost:3000/api/admin/orders");
  const res = await proxy(req);
  assert.equal(res.status, 401);
  assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(res.headers.get("X-Frame-Options"), "DENY");

  const meReq = new NextRequest("http://localhost:3000/api/admin/auth/me");
  const meRes = await proxy(meReq);
  assert.equal(meRes.status, 200);

  const loginReq = new NextRequest("http://localhost:3000/api/admin/auth/login", {
    method: "POST",
  });
  const loginRes = await proxy(loginReq);
  assert.equal(loginRes.status, 200);
});

test("POST /api/admin/auth/login validates email and password payload", async () => {
  const badReq = new Request("http://localhost:3000/api/admin/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "not-an-email", password: "short" }),
  });
  const badRes = await adminLoginPost(badReq);
  assert.ok([400, 503].includes(badRes.status));
});

test("cart reconcile validates input and returns clean response", async () => {
  const badReq = new Request("http://localhost:3000/api/cart/reconcile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items: [{ productId: "", variantId: "", size: "", quantity: 0 }] }),
  });
  const badRes = await reconcilePost(badReq);
  assert.equal(badRes.status, 400);
});

test("cron expire-orders rejects unauthorized callers", async () => {
  const prev = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "super-secret-cron-token";

  const req = new Request("http://localhost:3000/api/cron/expire-orders", {
    headers: { Authorization: "Bearer wrong-token" },
  });
  const res = await cronExpireGet(req);
  assert.equal(res.status, 401);

  process.env.CRON_SECRET = prev;
});

test("GET /api/health returns subsystem readiness metadata", async () => {
  const res = await healthGet();
  const data = (await res.json()) as {
    database: string;
    oauth: { google: boolean; github: boolean };
    razorpay: { enabled: boolean; mode: string };
    shippingProvider: string;
  };
  assert.ok(["connected", "not_configured", "error"].includes(data.database));
  assert.equal(typeof data.oauth.google, "boolean");
  assert.equal(typeof data.razorpay.enabled, "boolean");
  assert.ok(["shiprocket", "manual"].includes(data.shippingProvider));
});
