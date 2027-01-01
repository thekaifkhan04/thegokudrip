import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { ADMIN_COOKIE, cookieOptions, signAdminToken } from "@/lib/auth/session";
import { scheduleAdminAudit } from "@/lib/services/audit";
import { apiError } from "@/lib/utils/api-response";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";
import { adminLoginSchema } from "@/lib/validations/schemas";

// Precomputed valid bcrypt hash so missing/OAuth-only accounts still take constant verification time.
const DUMMY_BCRYPT_HASH =
  "$2b$12$CwTycUXWue0Thq9StjUM0uJ8h9xP4zY1pL2vQ8xG4xW7mN9tO2hGe";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`admin-login:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many login attempts. Please wait a minute and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      },
    );
  }

  if (!isDatabaseConfigured()) {
    return apiError("Database is not configured.", 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid JSON request body.", 400);
  }

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(parsed.error.issues[0]?.message || "Email and password are required.", 400);
  }

  const { email, password } = parsed.data;

  try {
    const admin = await prisma.adminUser.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        passwordHash: true,
      },
    });

    const hashToVerify = admin?.passwordHash || DUMMY_BCRYPT_HASH;
    const passwordMatches = await bcrypt.compare(password, hashToVerify);

    if (!admin || !admin.isActive || !admin.passwordHash || !passwordMatches) {
      scheduleAdminAudit({
        admin: {
          sub: admin?.id ?? "000000000000000000000000",
          email,
          role: admin?.role ?? "ADMIN",
        },
        action: "ADMIN_LOGIN_FAILED",
        entityType: "AdminUser",
        entityId: admin?.id ?? null,
        summary: `Failed admin login attempt for ${email}`,
        request,
      });
      return apiError("Invalid admin email or password.", 401);
    }

    await prisma.adminUser.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    scheduleAdminAudit({
      admin: {
        sub: admin.id,
        email: admin.email,
        role: admin.role,
      },
      action: "ADMIN_PASSWORD_LOGIN",
      entityType: "AdminUser",
      entityId: admin.id,
      summary: "Admin signed in with email and password",
      request,
    });

    const token = await signAdminToken({
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    });

    const res = NextResponse.json({
      ok: true,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
    });
    res.cookies.set(ADMIN_COOKIE, token, cookieOptions(60 * 60 * 12));
    return res;
  } catch (err) {
    console.error("Admin password login error:", err);
    return apiError("Unable to verify admin credentials right now.", 500);
  }
}
