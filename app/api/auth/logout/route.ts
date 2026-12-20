import { NextResponse } from "next/server";
import { CUSTOMER_COOKIE, cookieOptions } from "@/lib/auth/session";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CUSTOMER_COOKIE, "", cookieOptions(0));
  return res;
}
