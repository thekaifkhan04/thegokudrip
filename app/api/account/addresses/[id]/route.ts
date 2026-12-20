import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { getCustomerSession } from "@/lib/auth/session";
import { addressUpdateSchema, normalizeIndianPhone } from "@/lib/validations/schemas";
import { apiError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCustomerSession();
  if (!session) return apiError("Authentication required.", 401);
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

  const { id } = await context.params;
  if (!isValidObjectId(id)) return apiError("Invalid address id.", 400);

  try {
    const existing = await prisma.address.findFirst({
      where: { id, userId: session.sub },
    });
    if (!existing) return apiError("Address not found.", 404);

    const body = await request.json();
    const parsed = addressUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid address update", 400);
    }

    if (parsed.data.isDefault) {
      await prisma.address.updateMany({
        where: { userId: session.sub, id: { not: id } },
        data: { isDefault: false },
      });
    }

    const updated = await prisma.address.update({
      where: { id },
      data: {
        ...(parsed.data.fullName !== undefined ? { fullName: parsed.data.fullName } : {}),
        ...(parsed.data.phone !== undefined
          ? { phone: normalizeIndianPhone(parsed.data.phone) }
          : {}),
        ...(parsed.data.houseNumber !== undefined
          ? { houseNumber: parsed.data.houseNumber }
          : {}),
        ...(parsed.data.street !== undefined ? { street: parsed.data.street } : {}),
        ...(parsed.data.landmark !== undefined
          ? { landmark: parsed.data.landmark || null }
          : {}),
        ...(parsed.data.city !== undefined ? { city: parsed.data.city } : {}),
        ...(parsed.data.state !== undefined ? { state: parsed.data.state } : {}),
        ...(parsed.data.pinCode !== undefined ? { pinCode: parsed.data.pinCode } : {}),
        ...(parsed.data.isDefault !== undefined ? { isDefault: parsed.data.isDefault } : {}),
      },
    });

    return NextResponse.json({ ok: true, address: updated });
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Could not update address", 500);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCustomerSession();
  if (!session) return apiError("Authentication required.", 401);
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

  const { id } = await context.params;
  if (!isValidObjectId(id)) return apiError("Invalid address id.", 400);

  const existing = await prisma.address.findFirst({
    where: { id, userId: session.sub },
  });
  if (!existing) return apiError("Address not found.", 404);

  await prisma.address.delete({ where: { id } });

  if (existing.isDefault) {
    const nextAddress = await prisma.address.findFirst({
      where: { userId: session.sub },
      orderBy: { createdAt: "desc" },
    });
    if (nextAddress) {
      await prisma.address.update({
        where: { id: nextAddress.id },
        data: { isDefault: true },
      });
    }
  }

  return NextResponse.json({ ok: true });
}
