import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { CRITICAL_AUDIT_ACTIONS } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";

export async function GET(request: Request) {
  try {
    await requireAdminSession(["SUPER_ADMIN"], request);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const { searchParams } = new URL(request.url);
    const entityType = searchParams.get("entityType")?.trim() || undefined;
    const scope = searchParams.get("scope") === "all" ? "all" : "critical";
    const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);
    const limit = Math.min(50, Math.max(10, Number(searchParams.get("limit") || 20) || 20));
    const skip = (page - 1) * limit;

    const where = {
      ...(entityType ? { entityType } : {}),
      ...(scope === "critical" ? { action: { in: [...CRITICAL_AUDIT_ACTIONS] } } : {}),
    };

    const [logs, total] = await Promise.all([
      prisma.adminAuditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          adminEmail: true,
          role: true,
          action: true,
          entityType: true,
          entityId: true,
          summary: true,
          ipAddress: true,
          createdAt: true,
        },
      }),
      prisma.adminAuditLog.count({ where }),
    ]);

    return NextResponse.json({
      ok: true,
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      scope,
    });
  } catch (err) {
    return handleAdminError(err);
  }
}
