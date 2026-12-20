import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { apiError, handleAdminError } from "@/lib/utils/api-response";

export async function GET(request: Request) {
  try {
    await requireAdminSession(["SUPER_ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const { searchParams } = new URL(request.url);
    const entityType = searchParams.get("entityType")?.trim() || undefined;
    const limit = Math.min(100, Math.max(10, Number(searchParams.get("limit") || 50)));

    const logs = await prisma.adminAuditLog.findMany({
      where: entityType ? { entityType } : undefined,
      orderBy: { createdAt: "desc" },
      take: limit,
    });

    return NextResponse.json({ ok: true, logs });
  } catch (err) {
    return handleAdminError(err);
  }
}
