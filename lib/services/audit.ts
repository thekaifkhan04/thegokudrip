import type { AdminRole, Prisma } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { getClientIp } from "@/lib/utils/rate-limit";

export interface AdminAuditInput {
  admin: {
    sub: string;
    email: string;
    role: AdminRole;
  };
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
  request?: Request;
}

/**
 * Records an immutable audit trail entry for admin mutations without breaking
 * the caller if logging fails.
 */
export async function recordAdminAudit(input: AdminAuditInput): Promise<void> {
  if (!isDatabaseConfigured()) return;

  try {
    await prisma.adminAuditLog.create({
      data: {
        adminId: input.admin.sub,
        adminEmail: input.admin.email,
        role: input.admin.role,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        summary: input.summary,
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        ipAddress: input.request ? getClientIp(input.request) : null,
      },
    });
  } catch (err) {
    console.error("Failed to record admin audit log:", err);
  }
}
