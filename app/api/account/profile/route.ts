import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { getCustomerSession } from "@/lib/auth/session";
import {
  checkoutAddressSchema,
  normalizeIndianPhone,
  profileUpdateSchema,
} from "@/lib/validations/schemas";
import { apiError } from "@/lib/utils/api-response";

export async function GET() {
  const session = await getCustomerSession();
  if (!session) return apiError("Authentication required.", 401);
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

  const [user, addresses, orders] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.sub },
      select: { id: true, name: true, email: true, phone: true, avatarUrl: true, createdAt: true },
    }),
    prisma.address.findMany({ where: { userId: session.sub }, orderBy: { isDefault: "desc" } }),
    prisma.order.findMany({
      where: { userId: session.sub },
      include: { items: true, payments: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return NextResponse.json({ ok: true, user, addresses, orders });
}

export async function PATCH(request: Request) {
  const session = await getCustomerSession();
  if (!session) return apiError("Authentication required.", 401);
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

  try {
    const body = await request.json();
    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid profile update", 400);
    }

    const updated = await prisma.user.update({
      where: { id: session.sub },
      data: {
        name: parsed.data.name,
        phone: parsed.data.phone ? normalizeIndianPhone(parsed.data.phone) : null,
      },
      select: { id: true, name: true, email: true, phone: true, avatarUrl: true },
    });

    return NextResponse.json({ ok: true, user: updated });
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Could not update profile", 500);
  }
}

export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) return apiError("Authentication required.", 401);
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

  try {
    const body = await request.json();
    const parsed = checkoutAddressSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid address", 400);
    }

    const existingCount = await prisma.address.count({ where: { userId: session.sub } });
    const address = await prisma.address.create({
      data: {
        userId: session.sub,
        fullName: parsed.data.fullName,
        phone: normalizeIndianPhone(parsed.data.phone),
        houseNumber: parsed.data.houseNumber,
        street: parsed.data.street,
        landmark: parsed.data.landmark || null,
        city: parsed.data.city,
        state: parsed.data.state,
        pinCode: parsed.data.pinCode,
        isDefault: existingCount === 0,
      },
    });

    return NextResponse.json({ ok: true, address }, { status: 201 });
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Could not save address", 500);
  }
}
