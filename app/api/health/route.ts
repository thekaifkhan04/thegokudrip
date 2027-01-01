import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { isEmailConfigured } from "@/lib/services/email";
import { shiprocketProvider } from "@/lib/shipping/shiprocket";
import { getConfiguredOAuthProviders } from "@/lib/auth/oauth";

export async function GET() {
  let dbConnected = false;
  if (isDatabaseConfigured()) {
    try {
      await prisma.siteSettings.findUnique({
        where: { key: "default" },
        select: { id: true },
      });
      dbConnected = true;
    } catch {
      dbConnected = false;
    }
  }

  const rzpDiagnostics = await razorpayProvider.getHealthDiagnostics();

  return NextResponse.json(
    {
      ok: dbConnected || !isDatabaseConfigured(),
      database: isDatabaseConfigured() ? (dbConnected ? "connected" : "error") : "not_configured",
      oauth: getConfiguredOAuthProviders(),
      razorpay: {
        enabled: rzpDiagnostics.enabled,
        mode: rzpDiagnostics.mode,
        source: rzpDiagnostics.source,
        keyType: rzpDiagnostics.keyType,
        keyModeMatch: rzpDiagnostics.keyModeMatch,
        hasSecret: rzpDiagnostics.hasSecret,
        webhookConfigured: rzpDiagnostics.webhookConfigured,
        ...(rzpDiagnostics.envIssue ? { envIssue: rzpDiagnostics.envIssue } : {}),
      },
      emailConfigured: isEmailConfigured(),
      shippingProvider: shiprocketProvider.isConfigured() ? "shiprocket" : "manual",
      timestamp: new Date().toISOString(),
    },
    { status: isDatabaseConfigured() && !dbConnected ? 503 : 200 },
  );
}
