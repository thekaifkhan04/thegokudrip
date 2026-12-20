import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { recordAdminAudit } from "@/lib/services/audit";
import { sendContactReplyEmail } from "@/lib/services/email";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { isValidObjectId } from "@/lib/utils/object-id";

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const [messages, subscribers] = await Promise.all([
      prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
      prisma.newsletterSubscriber.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    ]);
    return NextResponse.json({ ok: true, messages, subscribers });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN", "CUSTOMER_SUPPORT"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = (await request.json()) as { id?: string; status?: string; adminReply?: string };
    if (!body.id || !isValidObjectId(body.id)) return apiError("Valid message id is required.", 400);

    const updated = await prisma.contactMessage.update({
      where: { id: body.id },
      data: {
        status: body.status || "RESOLVED",
        adminReply: body.adminReply || null,
      },
    });

    await recordAdminAudit({
      admin,
      action: "CONTACT_MESSAGE_UPDATE",
      entityType: "ContactMessage",
      entityId: updated.id,
      summary: `Updated support ticket from ${updated.email} to ${updated.status}`,
      request,
    });

    if (body.adminReply?.trim()) {
      await sendContactReplyEmail({
        name: updated.name,
        email: updated.email,
        subject: updated.subject,
        replyText: body.adminReply.trim(),
      });
    }

    return NextResponse.json({ ok: true, message: updated });
  } catch (err) {
    return handleAdminError(err);
  }
}
