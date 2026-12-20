import { NextResponse } from "next/server";
import { CUSTOMER_COOKIE, cookieOptions, getCustomerSession } from "@/lib/auth/session";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ ok: true, user: null });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: true, user: session });
  }
  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { id: true, name: true, email: true, phone: true, isEmailVerified: true },
  });
  return NextResponse.json({ ok: true, user });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(CUSTOMER_COOKIE, "", cookieOptions(0));
  return res;
}
