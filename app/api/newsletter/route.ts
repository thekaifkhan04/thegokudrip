import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { newsletterSchema } from "@/lib/validations/schemas";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";
import { apiError } from "@/lib/utils/api-response";

export async function POST(request: Request) {
  const rl = await checkRateLimit(`newsletter:${getClientIp(request)}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many subscription requests." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  if (!isDatabaseConfigured()) return apiError("Newsletter storage is not configured yet.", 503);

  try {
    const body = await request.json();
    const parsed = newsletterSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Valid email is required", 400);
    }

    const existing = await prisma.newsletterSubscriber.findUnique({
      where: { email: parsed.data.email },
    });
    if (existing) {
      return NextResponse.json({
        ok: true,
        alreadySubscribed: true,
        message: "You are already on the TGD drop list.",
      });
    }

    await prisma.newsletterSubscriber.create({
      data: {
        email: parsed.data.email,
        source: parsed.data.source || "homepage",
      },
    });

    return NextResponse.json(
      {
        ok: true,
        alreadySubscribed: false,
        message: "Welcome to the TGD list. You'll get early access to upcoming drops.",
      },
      { status: 201 },
    );
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Subscription failed", 500);
  }
}
