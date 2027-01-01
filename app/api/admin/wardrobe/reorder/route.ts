import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";
import { revalidateStorefront } from "@/lib/utils/revalidate";

const reorderSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        wardrobeOrder: z.number().int().min(0),
        isWardrobeItem: z.boolean().optional(),
      }),
    )
    .min(1),
});

export async function PATCH(request: Request) {
  try {
    await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = reorderSchema.safeParse(body);
    if (!parsed.success || parsed.data.items.some((item) => !isValidObjectId(item.id))) {
      return apiError("Invalid wardrobe reorder payload", 400);
    }

    await Promise.all(
      parsed.data.items.map((item) =>
        prisma.product.update({
          where: { id: item.id },
          data: {
            wardrobeOrder: item.wardrobeOrder,
            ...(typeof item.isWardrobeItem === "boolean"
              ? { isWardrobeItem: item.isWardrobeItem }
              : {}),
          },
        }),
      ),
    );

    revalidateStorefront();
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAdminError(err);
  }
}
