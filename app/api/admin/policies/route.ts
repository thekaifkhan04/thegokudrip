import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { recordAdminAudit } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { revalidateStorefront } from "@/lib/utils/revalidate";

const policyUpdateSchema = z.object({
  slug: z.string().min(2),
  title: z.string().min(2).max(140),
  effectiveDate: z.string().nullable().optional(),
  summary: z.string().min(10).max(500),
  isPublished: z.boolean(),
  sections: z
    .array(
      z.object({
        heading: z.string().min(2).max(160),
        body: z.string().min(5).max(5000),
      }),
    )
    .min(1),
});

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);
    const policies = await prisma.policyPage.findMany({ orderBy: { slug: "asc" } });
    return NextResponse.json({ ok: true, policies });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = await request.json();
    const parsed = policyUpdateSchema.safeParse(body);
    if (!parsed.success) return apiError(parsed.error.issues[0]?.message || "Invalid policy", 400);

    const policy = await prisma.policyPage.upsert({
      where: { slug: parsed.data.slug },
      update: {
        title: parsed.data.title,
        effectiveDate: parsed.data.effectiveDate || null,
        summary: parsed.data.summary,
        isPublished: parsed.data.isPublished,
        sections: parsed.data.sections,
      },
      create: {
        slug: parsed.data.slug,
        title: parsed.data.title,
        effectiveDate: parsed.data.effectiveDate || null,
        summary: parsed.data.summary,
        isPublished: parsed.data.isPublished,
        sections: parsed.data.sections,
      },
    });

    await recordAdminAudit({
      admin,
      action: "POLICY_UPDATE",
      entityType: "PolicyPage",
      entityId: policy.id,
      summary: `Updated policy page ${policy.slug}`,
      request,
    });

    revalidateStorefront([`/${policy.slug}`]);
    return NextResponse.json({ ok: true, policy });
  } catch (err) {
    return handleAdminError(err);
  }
}
