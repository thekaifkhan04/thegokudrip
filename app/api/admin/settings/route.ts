import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { requireAdminSession } from "@/lib/auth/session";
import { DEFAULT_SITE_SETTINGS } from "@/lib/services/default-catalog";
import { recordAdminAudit } from "@/lib/services/audit";
import { apiError, handleAdminError } from "@/lib/utils/api-response";
import { revalidateStorefront } from "@/lib/utils/revalidate";

const settingsPatchSchema = z
  .object({
    brandName: z.string().trim().min(1).max(80).optional(),
    brandIdentity: z.string().trim().min(1).max(20).optional(),
    tagline: z.string().trim().max(160).optional(),
    logoUrl: z.string().trim().min(1).max(500).optional(),
    legalBusinessName: z.string().trim().max(160).nullable().optional(),
    officialEmail: z.string().trim().email().nullable().optional().or(z.literal("")),
    supportEmail: z.string().trim().email().nullable().optional().or(z.literal("")),
    contactPhone: z.string().trim().max(30).nullable().optional(),
    registeredAddress: z.string().trim().max(400).nullable().optional(),
    operatingAddress: z.string().trim().max(400).nullable().optional(),
    supportHours: z.string().trim().max(120).nullable().optional(),
    gstNumber: z.string().trim().max(30).nullable().optional(),
    cinNumber: z.string().trim().max(40).nullable().optional(),
    governingJurisdiction: z.string().trim().max(160).nullable().optional(),
    instagramUrl: z.string().trim().max(300).nullable().optional(),
    twitterUrl: z.string().trim().max(300).nullable().optional(),
    youtubeUrl: z.string().trim().max(300).nullable().optional(),
    shippingCharge: z.number().min(0).max(5000).optional(),
    freeShippingThreshold: z.number().min(0).max(100000).optional(),
    estimatedProcessingDays: z.string().trim().max(60).nullable().optional(),
    estimatedDeliveryDays: z.string().trim().max(60).nullable().optional(),
    taxPercentage: z.number().min(0).max(50).optional(),
    returnWindowDays: z.number().int().min(0).max(90).nullable().optional(),
    refundProcessingDays: z.string().trim().max(60).nullable().optional(),
    codEnabled: z.boolean().optional(),
    razorpayEnabled: z.boolean().optional(),
    razorpayMode: z.enum(["test", "live"]).optional(),
    razorpayKeyId: z.string().trim().max(120).nullable().optional(),
    razorpayKeySecret: z.string().trim().max(160).nullable().optional(),
    razorpayWebhookSecret: z.string().trim().max(160).nullable().optional(),
    heroBadge: z.string().trim().max(80).optional(),
    heroTitle: z.string().trim().max(160).optional(),
    heroSubtitle: z.string().trim().max(300).optional(),
    heroCtaText: z.string().trim().max(60).optional(),
    heroBgAccent: z.string().trim().max(30).optional(),
    heroProductIds: z.array(z.string()).optional(),
    marqueeEnabled: z.boolean().optional(),
    marqueeItems: z.array(z.string().trim().max(160)).optional(),
    marqueeSpeed: z.number().int().min(5).max(120).optional(),
    marqueeBgColor: z.string().trim().max(30).optional(),
    marqueeTextColor: z.string().trim().max(30).optional(),
    wardrobeTitle: z.string().trim().max(120).optional(),
    wardrobeSubtitle: z.string().trim().max(300).optional(),
    wardrobeProductIds: z.array(z.string()).optional(),
    campaignHeading: z.string().trim().max(160).optional(),
    campaignSubheading: z.string().trim().max(300).optional(),
    campaignCtaText: z.string().trim().max(80).optional(),
    campaignImageUrl: z.string().trim().max(500).nullable().optional(),
    brandStoryHeading: z.string().trim().max(160).optional(),
    brandStoryBody: z.string().trim().max(1000).optional(),
    newsletterHeading: z.string().trim().max(160).optional(),
    newsletterSubheading: z.string().trim().max(300).optional(),
    newsletterCtaText: z.string().trim().max(80).optional(),
    themeConfig: z.record(z.string(), z.unknown()).optional(),
    carouselSlides: z.array(z.record(z.string(), z.unknown())).optional(),
    sizeChart: z.array(z.record(z.string(), z.unknown())).optional(),
  })
  .strict();

function maskAdminSettings(raw: Record<string, unknown>) {
  return {
    ...raw,
    hasRazorpayKeySecret: Boolean(
      typeof raw.razorpayKeySecret === "string" && raw.razorpayKeySecret.trim(),
    ),
    hasRazorpayWebhookSecret: Boolean(
      typeof raw.razorpayWebhookSecret === "string" && raw.razorpayWebhookSecret.trim(),
    ),
    razorpayKeySecret: "",
    razorpayWebhookSecret: "",
  };
}

export async function GET() {
  try {
    await requireAdminSession();
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const settings = await prisma.siteSettings.findUnique({ where: { key: "default" } });
    return NextResponse.json({
      ok: true,
      settings: maskAdminSettings((settings ?? DEFAULT_SITE_SETTINGS) as Record<string, unknown>),
    });
  } catch (err) {
    return handleAdminError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdminSession(["SUPER_ADMIN", "ADMIN"]);
    if (!isDatabaseConfigured()) return apiError("Database is not configured.", 503);

    const body = (await request.json()) as Record<string, unknown>;
    // Strip unknown client metadata keys (id, key, updatedAt, etc.) before strict validation
    const filtered: Record<string, unknown> = {};
    const allowedKeys = Object.keys(settingsPatchSchema.shape);
    for (const k of allowedKeys) {
      if (k in body) filtered[k] = body[k];
    }

    const parsed = settingsPatchSchema.safeParse(filtered);
    if (!parsed.success) {
      return apiError(parsed.error.issues[0]?.message || "Invalid site settings payload", 400);
    }

    const updateData = parsed.data as Record<string, unknown>;
    if (updateData.razorpayKeySecret === "" || updateData.razorpayKeySecret === null) {
      delete updateData.razorpayKeySecret;
    }
    if (updateData.razorpayWebhookSecret === "" || updateData.razorpayWebhookSecret === null) {
      delete updateData.razorpayWebhookSecret;
    }
    const existing = await prisma.siteSettings.findUnique({ where: { key: "default" } });

    let updated;
    if (!existing) {
      updated = await prisma.siteSettings.create({
        data: {
          ...DEFAULT_SITE_SETTINGS,
          ...updateData,
        } as never,
      });
    } else {
      // MongoDB Atlas M0 rejects aggregation-pipeline updates with > 50 stages;
      // filter to changed fields and apply in batches of <= 20 fields.
      const existingRecord = existing as unknown as Record<string, unknown>;
      const changedEntries = Object.entries(updateData).filter(
        ([k, v]) => JSON.stringify(existingRecord[k]) !== JSON.stringify(v),
      );

      if (changedEntries.length === 0) {
        updated = existing;
      } else {
        const CHUNK_SIZE = 20;
        for (let i = 0; i < changedEntries.length; i += CHUNK_SIZE) {
          const chunk = Object.fromEntries(changedEntries.slice(i, i + CHUNK_SIZE));
          updated = await prisma.siteSettings.update({
            where: { key: "default" },
            data: chunk as never,
          });
        }
      }
    }

    if (!updated) {
      updated = existing ?? DEFAULT_SITE_SETTINGS;
    }

    await recordAdminAudit({
      admin,
      action: "SETTINGS_UPDATE",
      entityType: "SiteSettings",
      entityId: "id" in updated && typeof updated.id === "string" ? updated.id : null,
      summary: `Updated store settings (${Object.keys(updateData).join(", ") || "default"})`,
      metadata: { fields: Object.keys(updateData) },
      request,
    });

    revalidateStorefront([
      "/return-policy",
      "/refund-policy",
      "/cancellation-policy",
      "/shipping-policy",
      "/privacy-policy",
      "/terms-and-conditions",
    ]);
    return NextResponse.json({
      ok: true,
      settings: maskAdminSettings(updated as unknown as Record<string, unknown>),
    });
  } catch (err) {
    return handleAdminError(err);
  }
}
