import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const memoryStore = new Map<string, { count: number; resetAt: number }>();

function pruneMemoryStore(now: number) {
  if (memoryStore.size < 500) return;
  for (const [k, v] of memoryStore.entries()) {
    if (v.resetAt <= now) memoryStore.delete(k);
  }
}

function checkMemoryRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  pruneMemoryStore(now);
  const entry = memoryStore.get(key);
  if (!entry || entry.resetAt <= now) {
    memoryStore.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (entry.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  entry.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - entry.count),
    retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

async function checkUpstashRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;

  try {
    const bucketKey = `tgd:rl:${key}`;
    const res = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", bucketKey],
        ["PTTL", bucketKey],
      ]),
    });
    if (!res.ok) return null;

    const data = (await res.json()) as { result?: number }[];
    const count = Number(data?.[0]?.result ?? 1);
    let ttlMs = Number(data?.[1]?.result ?? -1);

    if (count === 1 || ttlMs < 0) {
      await fetch(`${url.replace(/\/+$/, "")}/pexpire/${encodeURIComponent(bucketKey)}/${windowMs}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      ttlMs = windowMs;
    }

    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: Math.max(1, Math.ceil(ttlMs / 1000)),
    };
  } catch {
    return null;
  }
}

async function checkMongoRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult | null> {
  if (!isDatabaseConfigured()) return null;

  try {
    const now = new Date();
    const nextReset = new Date(now.getTime() + windowMs);

    const existing = await prisma.rateLimitBucket.findUnique({ where: { key } });
    if (existing && existing.resetAt > now) {
      const updated = await prisma.rateLimitBucket.update({
        where: { key },
        data: { count: { increment: 1 } },
      });
      return {
        allowed: updated.count <= limit,
        remaining: Math.max(0, limit - updated.count),
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((updated.resetAt.getTime() - now.getTime()) / 1000),
        ),
      };
    }

    await prisma.rateLimitBucket.upsert({
      where: { key },
      update: { count: 1, resetAt: nextReset },
      create: { key, count: 1, resetAt: nextReset },
    });

    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  } catch {
    return null;
  }
}

/**
 * Distributed sliding/fixed-window rate limiter.
 * Priority: Upstash Redis -> MongoDB RateLimitBucket -> in-memory fallback.
 */
export async function checkRateLimit(
  key: string,
  limit = 20,
  windowMs = 60_000,
): Promise<RateLimitResult> {
  const redisResult = await checkUpstashRateLimit(key, limit, windowMs);
  if (redisResult) return redisResult;

  const mongoResult = await checkMongoRateLimit(key, limit, windowMs);
  if (mongoResult) return mongoResult;

  return checkMemoryRateLimit(key, limit, windowMs);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}
