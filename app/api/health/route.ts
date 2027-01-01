import { NextResponse } from "next/server";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import { razorpayProvider } from "@/lib/payments/razorpay";
import { isEmailConfigured } from "@/lib/services/email";
import { shiprocketProvider } from "@/lib/shipping/shiprocket";
import { getConfiguredOAuthProviders } from "@/lib/auth/oauth";

export async function GET(request?: Request) {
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
  const runProbe = request
    ? new URL(request.url).searchParams.get("probe") === "razorpay"
    : false;
  const credentialVerification = runProbe
    ? await razorpayProvider.verifyCredentialsWithApi()
    : undefined;

  return NextResponse.json(
    {
      ok: dbConnected || !isDatabaseConfigured(),
      database: isDatabaseConfigured() ? (dbConnected ? "connected" : "error") : "not_configured",
      oauth: getConfiguredOAuthProviders(),
      razorpay: {
        enabled: rzpDiagnostics.enabled,
        mode: rzpDiagnostics.mode,
        source: rzpDiagnostics.source,
        environment: rzpDiagnostics.environment,
        keyType: rzpDiagnostics.keyType,
        keyModeMatch: rzpDiagnostics.keyModeMatch,
        hasSecret: rzpDiagnostics.hasSecret,
        webhookConfigured: rzpDiagnostics.webhookConfigured,
        siteUrlValid: rzpDiagnostics.siteUrlValid,
        issues: rzpDiagnostics.issues,
        ...(rzpDiagnostics.envIssue ? { envIssue: rzpDiagnostics.envIssue } : {}),
        ...(credentialVerification ? { credentialVerification } : {}),
      },
      emailConfigured: isEmailConfigured(),
      shippingProvider: shiprocketProvider.isConfigured() ? "shiprocket" : "manual",
      timestamp: new Date().toISOString(),
    },
    { status: isDatabaseConfigured() && !dbConnected ? 503 : 200 },
  );
}
