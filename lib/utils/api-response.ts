import { NextResponse } from "next/server";

export function apiError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    { ok: false, error: message, ...(details ? { details } : {}) },
    { status },
  );
}

export function isDatabaseConnectionError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error && typeof error.name === "string" ? error.name : "";
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  return (
    name === "PrismaClientInitializationError" ||
    /Server selection timeout|No available servers|ECONNREFUSED|os error 10061|Topology|querySrv|EBADRESP|ENOTFOUND|ETIMEDOUT/i.test(
      message,
    )
  );
}

export function isInternalPrismaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error && typeof error.name === "string" ? error.name : "";
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  return (
    name.startsWith("PrismaClient") ||
    /Invalid `.*` invocation|Malformed ObjectID|Inconsistent column data|__TURBOPACK__|Raw query failed/i.test(
      message,
    )
  );
}

/**
 * Maps internal Prisma/database errors to safe user-facing HTTP responses
 * without leaking invocation stacks or internal file paths.
 */
export function handleCheckoutError(error: unknown, fallback = "Unable to process request.") {
  if (isDatabaseConnectionError(error)) {
    return apiError("Database is temporarily unavailable. Please try again shortly.", 503);
  }
  if (isInternalPrismaError(error)) {
    return apiError(fallback, 400);
  }
  return apiError(error instanceof Error ? error.message : fallback, 400);
}

export function handleAdminError(error: unknown) {
  if (error instanceof Error) {
    if (error.message === "UNAUTHORIZED") {
      return apiError("Admin authentication required.", 401);
    }
    if (error.message === "FORBIDDEN") {
      return apiError("You do not have permission for this action.", 403);
    }
    return apiError(error.message, 400);
  }
  return apiError("Unexpected server error.", 500);
}
