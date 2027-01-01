import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { AdminRole } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";

export const CUSTOMER_COOKIE = "tgd_customer_session";
export const ADMIN_COOKIE = "tgd_admin_session";
export const GUEST_CART_COOKIE = "tgd_guest_session";
export const OAUTH_STATE_COOKIE = "tgd_oauth_state";
export const ORDER_ACCESS_COOKIE = "tgd_order_access";

const ephemeralSecret = crypto.randomBytes(32).toString("hex");

export function getSecretKey(envName: "AUTH_SECRET" | "ADMIN_AUTH_SECRET"): Uint8Array {
  const secret =
    process.env[envName]?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    (process.env.NODE_ENV === "production" ? "" : ephemeralSecret);

  if (!secret || secret.length < 16) {
    throw new Error(`${envName} must be configured with at least 16 characters in production.`);
  }

  return new TextEncoder().encode(secret);
}

export interface CustomerTokenPayload {
  sub: string;
  email: string;
  name: string;
  type: "customer";
}

export interface AdminTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: AdminRole;
  type: "admin";
}

export async function signCustomerToken(payload: Omit<CustomerTokenPayload, "type">): Promise<string> {
  return new SignJWT({ ...payload, type: "customer" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(getSecretKey("AUTH_SECRET"));
}

export async function signAdminToken(payload: Omit<AdminTokenPayload, "type">): Promise<string> {
  return new SignJWT({ ...payload, type: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getSecretKey("ADMIN_AUTH_SECRET"));
}

export async function verifyCustomerToken(token: string): Promise<CustomerTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey("AUTH_SECRET"));
    if (payload.type !== "customer" || typeof payload.sub !== "string") {
      return null;
    }
    return payload as unknown as CustomerTokenPayload;
  } catch {
    return null;
  }
}

export async function verifyAdminToken(token: string): Promise<AdminTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey("ADMIN_AUTH_SECRET"));
    if (payload.type !== "admin" || typeof payload.sub !== "string") {
      return null;
    }
    return payload as unknown as AdminTokenPayload;
  } catch {
    return null;
  }
}

export async function readCookieValue(
  name: string,
  request?: Request,
): Promise<string | undefined> {
  try {
    const cookieStore = await cookies();
    const val = cookieStore.get(name)?.value;
    if (val !== undefined) return val;
  } catch {
    // Fallback when invoked outside Next.js AsyncLocalStorage request scope (e.g., node:test)
  }

  const rawHeader = request?.headers.get("cookie");
  if (!rawHeader) return undefined;
  for (const part of rawHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return undefined;
}

export async function getCustomerSession(request?: Request): Promise<CustomerTokenPayload | null> {
  const token = await readCookieValue(CUSTOMER_COOKIE, request);
  if (!token) return null;
  const decoded = await verifyCustomerToken(token);
  if (!decoded) return null;

  if (isDatabaseConfigured()) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: { id: true, email: true, name: true, isActive: true },
      });
      if (!user || !user.isActive) return null;
      return {
        sub: user.id,
        email: user.email,
        name: user.name,
        type: "customer",
      };
    } catch {
      return null;
    }
  }

  return decoded;
}

export async function requireCustomerSession(): Promise<CustomerTokenPayload> {
  const session = await getCustomerSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

export async function getAdminSession(request?: Request): Promise<AdminTokenPayload | null> {
  const token = await readCookieValue(ADMIN_COOKIE, request);
  if (!token) return null;
  const decoded = await verifyAdminToken(token);
  if (!decoded) return null;

  if (isDatabaseConfigured()) {
    try {
      const admin = await prisma.adminUser.findUnique({
        where: { id: decoded.sub },
        select: { id: true, isActive: true, role: true, email: true, name: true },
      });
      if (!admin || !admin.isActive) return null;
      return {
        sub: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        type: "admin",
      };
    } catch {
      return null;
    }
  }

  return decoded;
}

export async function requireAdminSession(
  allowedRoles: AdminRole[] = ["SUPER_ADMIN", "ADMIN", "CUSTOMER_SUPPORT"],
  request?: Request,
): Promise<AdminTokenPayload> {
  const session = await getAdminSession(request);
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  if (!allowedRoles.includes(session.role)) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

export async function getOrCreateGuestSessionId(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(GUEST_CART_COOKIE)?.value;
  if (existing) return existing;
  return crypto.randomUUID();
}

export function cookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export interface OrderAccessTokenPayload {
  orderId: string;
  orderNumber: string;
  type: "order_access";
}

export async function signOrderAccessToken(payload: {
  orderId: string;
  orderNumber: string;
}): Promise<string> {
  return new SignJWT({ ...payload, type: "order_access" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getSecretKey("AUTH_SECRET"));
}

export async function verifyOrderAccessToken(
  token: string,
): Promise<OrderAccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey("AUTH_SECRET"));
    if (
      payload.type !== "order_access" ||
      typeof payload.orderId !== "string" ||
      typeof payload.orderNumber !== "string"
    ) {
      return null;
    }
    return payload as unknown as OrderAccessTokenPayload;
  } catch {
    return null;
  }
}
