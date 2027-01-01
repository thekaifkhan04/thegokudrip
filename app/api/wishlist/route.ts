import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import {
  GUEST_CART_COOKIE,
  cookieOptions,
  getCustomerSession,
  getOrCreateGuestSessionId,
} from "@/lib/auth/session";
import { apiError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

const wishlistSchema = z.object({
  productIds: z.array(z.string().min(1)),
});

export async function GET() {
  const session = await getCustomerSession();
  const guestId = await getOrCreateGuestSessionId();

  if (!isDatabaseConfigured()) {
    const res = NextResponse.json({ ok: true, productIds: [] });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  }

  try {
    const wishlist = await prisma.wishlist.findFirst({
      where: session ? { userId: session.sub } : { sessionId: guestId },
    });

    const res = NextResponse.json({ ok: true, productIds: wishlist?.productIds ?? [] });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  } catch {
    const res = NextResponse.json({ ok: true, productIds: [] });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  }
}

export async function POST(request: Request) {
  const session = await getCustomerSession();
  const guestId = await getOrCreateGuestSessionId();

  if (!isDatabaseConfigured()) {
    const res = NextResponse.json({ ok: true, persisted: false });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  }

  try {
    const body = await request.json();
    const parsed = wishlistSchema.safeParse(body);
    if (!parsed.success) {
      return apiError("Invalid wishlist payload", 400);
    }

    const validIds = parsed.data.productIds.filter((id) => isValidObjectId(id));
    const existing = await prisma.wishlist.findFirst({
      where: session ? { userId: session.sub } : { sessionId: guestId },
    });

    const saved = existing
      ? await prisma.wishlist.update({
          where: { id: existing.id },
          data: { productIds: validIds, userId: session?.sub ?? existing.userId },
        })
      : await prisma.wishlist.create({
          data: {
            userId: session?.sub ?? null,
            sessionId: guestId,
            productIds: validIds,
          },
        });

    const res = NextResponse.json({ ok: true, productIds: saved.productIds });
    res.cookies.set(GUEST_CART_COOKIE, guestId, cookieOptions(60 * 60 * 24 * 30));
    return res;
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Failed to save wishlist", 500);
  }
}
