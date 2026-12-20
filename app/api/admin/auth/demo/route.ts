import { NextRequest, NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { ADMIN_COOKIE, cookieOptions, signAdminToken } from "@/lib/auth/session";

export async function POST(req: NextRequest) {
  const host = req.headers.get("host") || "";
  const isLocalHost =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]");

  if (process.env.NODE_ENV === "production" || !isLocalHost) {
    return NextResponse.json(
      { ok: false, error: "Demo admin sign-in is only available on localhost in development." },
      { status: 403 },
    );
  }

  let sub = "demo-admin";
  const email = "demo-admin@thegokudrip.com";
  const name = "Demo Admin";
  let role: "SUPER_ADMIN" | "ADMIN" | "CUSTOMER_SUPPORT" = "SUPER_ADMIN";

  if (isDatabaseConfigured()) {
    try {
      const admin = await prisma.adminUser.upsert({
        where: { email },
        update: { isActive: true, name, role: "SUPER_ADMIN", lastLoginAt: new Date() },
        create: {
          email,
          name,
          role: "SUPER_ADMIN",
          isActive: true,
          lastLoginAt: new Date(),
        },
        select: { id: true, role: true },
      });
      sub = admin.id;
      role = admin.role;
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : "Database unavailable." },
        { status: 500 },
      );
    }
  }

  const token = await signAdminToken({ sub, email, name, role });
  const res = NextResponse.json({
    ok: true,
    admin: { id: sub, email, name, role },
  });
  res.cookies.set(ADMIN_COOKIE, token, cookieOptions(60 * 60 * 12));
  return res;
}
