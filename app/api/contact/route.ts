import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { contactFormSchema, normalizeIndianPhone } from "@/lib/validations/schemas";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";
import { apiError } from "@/lib/utils/api-response";

export async function POST(request: Request) {
  const rl = await checkRateLimit(`contact:${getClientIp(request)}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many messages sent. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

  try {
    const body = await request.json();
    const parsed = contactFormSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Please check the form fields", 400);
    }

    const created = await prisma.contactMessage.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone ? normalizeIndianPhone(parsed.data.phone) : null,
        category: parsed.data.category,
        orderNumber: parsed.data.orderNumber || null,
        subject: parsed.data.subject,
        message: parsed.data.message,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        ticketId: created.id,
        message: "Your enquiry has been received by THE GOKU DRIP support team.",
      },
      { status: 201 },
    );
  } catch (err) {
    return apiError(err instanceof Error ? err.message : "Could not send message", 500);
  }
}
