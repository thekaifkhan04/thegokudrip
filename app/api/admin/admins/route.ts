import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { recordAdminAudit } from "@/lib/services/audit";
import { adminInviteSchema } from "@/lib/validations/schemas";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

const adminPatchSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "CUSTOMER_SUPPORT"]).optional(),
  isActive: z.boolean().optional(),
  name: z.string().trim().min(2).max(80).optional(),
  password: z.string().min(8).max(128).optional().or(z.literal("")),
});

export async function GET() {
  try {
    await requireAdminSession(["SUPER_ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const admins = await prisma.adminUser.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({ ok: true, admins });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireAdminSession(["SUPER_ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = adminInviteSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid admin details", 400);
    }

    const passwordHash = parsed.data.password
      ? await bcrypt.hash(parsed.data.password, 12)
      : undefined;

    const admin = await prisma.adminUser.upsert({
      where: { email: parsed.data.email },
      update: {
        name: parsed.data.name,
        role: parsed.data.role,
        isActive: true,
        ...(passwordHash ? { passwordHash } : {}),
      },
      create: {
        name: parsed.data.name,
        email: parsed.data.email,
        role: parsed.data.role,
        isActive: true,
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    await recordAdminAudit({
      admin: actor,
      action: "ADMIN_ALLOWLIST_UPSERT",
      entityType: "AdminUser",
      entityId: admin.id,
      summary: `Authorized OAuth admin ${admin.email} as ${admin.role}`,
      metadata: { email: admin.email, role: admin.role },
      request,
    });

    return NextResponse.json({ ok: true, admin }, { status: 201 });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const actor = await requireAdminSession(["SUPER_ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = adminPatchSchema.safeParse(body);
    if (!parsed.success || !isValidObjectId(parsed.data.id)) {
      return apiError("Valid admin id and fields are required.", 400);
    }

    if (parsed.data.id === actor.sub && (parsed.data.isActive === false || (parsed.data.role && parsed.data.role !== "SUPER_ADMIN"))) {
      return apiError("You cannot deactivate or demote your own Super Admin session.", 400);
    }

    const passwordHash = parsed.data.password
      ? await bcrypt.hash(parsed.data.password, 12)
      : undefined;

    const updated = await prisma.adminUser.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
      },
    });

    await recordAdminAudit({
      admin: actor,
      action: "ADMIN_ALLOWLIST_UPDATE",
      entityType: "AdminUser",
      entityId: updated.id,
      summary: `Updated admin ${updated.email} (role: ${updated.role}, active: ${updated.isActive})`,
      metadata: { role: updated.role, isActive: updated.isActive },
      request,
    });

    return NextResponse.json({ ok: true, admin: updated });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireAdminSession(["SUPER_ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const id = new URL(request.url).searchParams.get("id");
    if (!id || !isValidObjectId(id)) return apiError("Valid admin id is required.", 400);
    if (id === actor.sub) {
      return apiError("You cannot remove your own Super Admin account.", 400);
    }

    const deleted = await prisma.adminUser.delete({
      where: { id },
      select: { id: true, email: true, role: true },
    });

    await recordAdminAudit({
      admin: actor,
      action: "ADMIN_ALLOWLIST_REMOVE",
      entityType: "AdminUser",
      entityId: deleted.id,
      summary: `Removed admin allowlist access for ${deleted.email}`,
      metadata: { email: deleted.email },
      request,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleAdminError(err);
  }
}
