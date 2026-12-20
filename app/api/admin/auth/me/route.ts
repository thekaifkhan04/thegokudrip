import { NextResponse } from "next/server";
import { ADMIN_COOKIE, cookieOptions, getAdminSession } from "@/lib/auth/session";

export async function GET() {
  const admin = await getAdminSession();
  return NextResponse.json({ ok: true, admin });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", cookieOptions(0));
  return res;
}
