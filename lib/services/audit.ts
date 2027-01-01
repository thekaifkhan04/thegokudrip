import { after } from "next/server";
import type { AdminRole, Prisma } from "@prisma/client";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { isValidObjectId } from "@/lib/utils/object-id";
import { getClientIp } from "@/lib/utils/rate-limit";

const UNKNOWN_OBJECT_ID = "000000000000000000000000";

export const CRITICAL_AUDIT_ACTIONS = [
  "ADMIN_LOGIN_FAILED",
  "ADMIN_PASSWORD_LOGIN",
  "ADMIN_ALLOWLIST_UPSERT",
  "ADMIN_ALLOWLIST_UPDATE",
  "ADMIN_ALLOWLIST_REMOVE",
  "CUSTOMER_STATUS_UPDATE",
  "PRODUCT_CREATE",
  "PRODUCT_DELETE",
  "PRODUCT_ARCHIVE",
  "ORDER_FULFILLMENT_UPDATE",
  "ORDER_CANCEL",
  "ORDER_RETURN_DECISION",
  "ORDER_REFUND_RECORD",
  "ORDER_SHIPMENT_CREATED",
  "RETURN_STATUS_UPDATE",
  "COUPON_CREATE",
  "COUPON_UPDATE",
  "COUPON_DELETE",
  "SETTINGS_CRITICAL_UPDATE",
] as const;

export const CRITICAL_SETTINGS_FIELDS = new Set([
  "legalBusinessName",
  "officialEmail",
  "supportEmail",
  "contactPhone",
  "registeredAddress",
  "operatingAddress",
  "gstNumber",
  "cinNumber",
  "governingJurisdiction",
  "shippingCharge",
  "freeShippingThreshold",
  "taxPercentage",
  "returnWindowDays",
  "codEnabled",
]);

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

function compactMetadata(metadata?: Record<string, unknown>): Prisma.InputJsonValue | undefined {
  if (!metadata) return undefined;
  const compact: Record<string, string | number | boolean | null> = {};
  for (const [key, val] of Object.entries(metadata).slice(0, 6)) {
    if (val === undefined) continue;
    if (typeof val === "string") {
      compact[key] = val.slice(0, 120);
    } else if (typeof val === "number" || typeof val === "boolean" || val === null) {
      compact[key] = val;
    } else if (Array.isArray(val)) {
      compact[key] = val.slice(0, 6).map(String).join(", ").slice(0, 120);
    }
  }
  return Object.keys(compact).length > 0 ? compact : undefined;
}

/**
 * Records a compact immutable audit trail entry without breaking the caller if logging fails.
 */
export async function recordAdminAudit(input: AdminAuditInput): Promise<void> {
  if (!isDatabaseConfigured()) return;

  try {
    await prisma.adminAuditLog.create({
      data: {
        adminId: isValidObjectId(input.admin.sub) ? input.admin.sub : UNKNOWN_OBJECT_ID,
        adminEmail: input.admin.email.slice(0, 120),
        role: input.admin.role,
        action: input.action.slice(0, 64),
        entityType: input.entityType.slice(0, 64),
        entityId: input.entityId ?? null,
        summary: input.summary.trim().slice(0, 180),
        metadata: compactMetadata(input.metadata),
        ipAddress: input.request ? getClientIp(input.request) : null,
      },
    });
  } catch (err) {
    console.error("Failed to record admin audit log:", err);
  }
}

/**
 * Schedules audit persistence via Next.js after() so admin mutations return immediately.
 * Falls back cleanly inside standalone unit tests.
 */
export function scheduleAdminAudit(input: AdminAuditInput): void {
  const ipAddress = input.request ? getClientIp(input.request) : null;
  const safeInput: AdminAuditInput = { ...input, request: undefined };

  const persist = async () => {
    if (!isDatabaseConfigured()) return;
    try {
      await prisma.adminAuditLog.create({
        data: {
          adminId: isValidObjectId(safeInput.admin.sub) ? safeInput.admin.sub : UNKNOWN_OBJECT_ID,
          adminEmail: safeInput.admin.email.slice(0, 120),
          role: safeInput.admin.role,
          action: safeInput.action.slice(0, 64),
          entityType: safeInput.entityType.slice(0, 64),
          entityId: safeInput.entityId ?? null,
          summary: safeInput.summary.trim().slice(0, 180),
          metadata: compactMetadata(safeInput.metadata),
          ipAddress,
        },
      });
    } catch (err) {
      console.error("Failed to record deferred admin audit log:", err);
    }
  };

  try {
    after(persist);
  } catch {
    void persist();
  }
}
