import crypto from "crypto";
import { prisma, isDatabaseConfigured } from "@/lib/prisma/client";
import type {
  CreateGatewayOrderInput,
  CreateGatewayOrderResult,
  PaymentProvider,
  RefundPaymentInput,
  RefundPaymentResult,
  VerifyPaymentInput,
} from "./provider";

export interface ResolvedRazorpayConfig {
  enabled: boolean;
  mode: "test" | "live";
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

export interface RazorpayOrderPaymentSnapshot {
  id: string;
  orderId: string;
  status: string;
  captured: boolean;
  amountInPaise: number;
  currency: string;
  method: string | null;
  errorDescription: string | null;
}

export type RazorpayDiagnosticCode =
  | "RAZORPAY_NOT_ENABLED"
  | "RAZORPAY_MISSING_KEY"
  | "RAZORPAY_INVALID_AMOUNT"
  | "RAZORPAY_AUTH_FAILED"
  | "RAZORPAY_UPSTREAM_ERROR"
  | "RAZORPAY_TIMEOUT"
  | "RAZORPAY_INVALID_RESPONSE";

export class RazorpayGatewayError extends Error {
  readonly code: RazorpayDiagnosticCode;
  readonly httpStatus: number;
  readonly mode: "test" | "live";
  readonly source: "env" | "db" | "none";
  readonly razorpayErrorCode: string | null;

  constructor(params: {
    message: string;
    code: RazorpayDiagnosticCode;
    httpStatus?: number;
    mode?: "test" | "live";
    source?: "env" | "db" | "none";
    razorpayErrorCode?: string | null;
  }) {
    super(params.message);
    this.name = "RazorpayGatewayError";
    this.code = params.code;
    this.httpStatus = params.httpStatus ?? 502;
    this.mode = params.mode ?? "test";
    this.source = params.source ?? "none";
    this.razorpayErrorCode = params.razorpayErrorCode ?? null;
  }
}

export interface RazorpayHealthDiagnostics {
  enabled: boolean;
  mode: "test" | "live";
  source: "env" | "db" | "none";
  keyType: "live" | "test" | "missing" | "unknown";
  keyModeMatch: boolean;
  hasSecret: boolean;
  webhookConfigured: boolean;
  envIssue: string | null;
}

const RAZORPAY_API_TIMEOUT_MS = 12_000;

function cleanSecretValue(value: string | null | undefined): string {
  return (value || "").trim().replace(/^["']|["']$/g, "").trim();
}

function detectKeyType(keyId: string): "live" | "test" | "missing" | "unknown" {
  if (!keyId) return "missing";
  if (keyId.startsWith("rzp_live_")) return "live";
  if (keyId.startsWith("rzp_test_")) return "test";
  return "unknown";
}

function isKeyValidForMode(keyId: string, mode: "test" | "live"): boolean {
  if (!keyId) return false;
  if (mode === "live") return keyId.startsWith("rzp_live_");
  return keyId.startsWith("rzp_test_");
}

function resolveEnvConfig(): ResolvedRazorpayConfig {
  const enabledFlag = cleanSecretValue(process.env.RAZORPAY_ENABLED).toLowerCase() === "true";
  const mode: "test" | "live" =
    cleanSecretValue(process.env.RAZORPAY_MODE).toLowerCase() === "live" ? "live" : "test";
  const keyId = cleanSecretValue(process.env.RAZORPAY_KEY_ID);
  const keySecret = cleanSecretValue(process.env.RAZORPAY_KEY_SECRET);
  const webhookSecret = cleanSecretValue(process.env.RAZORPAY_WEBHOOK_SECRET);

  const hasValidKeyForMode = isKeyValidForMode(keyId, mode);
  const enabled = enabledFlag && hasValidKeyForMode && Boolean(keySecret);

  return { enabled, mode, keyId, keySecret, webhookSecret };
}

type DbRazorpayFields = {
  razorpayEnabled?: boolean | null;
  razorpayMode?: string | null;
  razorpayKeyId?: string | null;
  razorpayKeySecret?: string | null;
  razorpayWebhookSecret?: string | null;
} | null;

function resolveDbConfig(
  dbSettings: DbRazorpayFields,
  envCfg: ResolvedRazorpayConfig,
): ResolvedRazorpayConfig | null {
  if (!dbSettings) return null;
  const mode: "test" | "live" =
    cleanSecretValue(dbSettings.razorpayMode).toLowerCase() === "live" ? "live" : "test";
  const dbKeyId = cleanSecretValue(dbSettings.razorpayKeyId);
  const dbKeySecret = cleanSecretValue(dbSettings.razorpayKeySecret);
  const keyId = dbKeyId || envCfg.keyId;
  // Never pair a DB keyId with a mismatched ENV keySecret
  const keySecret = dbKeySecret || (!dbKeyId || dbKeyId === envCfg.keyId ? envCfg.keySecret : "");
  const webhookSecret =
    cleanSecretValue(dbSettings.razorpayWebhookSecret) || envCfg.webhookSecret;
  const hasValidKeyForMode = isKeyValidForMode(keyId, mode);
  const rawEnabled =
    Boolean(dbSettings.razorpayEnabled) && hasValidKeyForMode && Boolean(keySecret);

  // Never downgrade an explicit RAZORPAY_ENABLED=true + RAZORPAY_MODE=live ENV to DB test mode
  const envFlag = cleanSecretValue(process.env.RAZORPAY_ENABLED).toLowerCase() === "true";
  if (envFlag && envCfg.mode === "live" && mode !== "live") {
    return { enabled: false, mode: "live", keyId: envCfg.keyId, keySecret: "", webhookSecret };
  }

  return { enabled: rawEnabled, mode, keyId, keySecret, webhookSecret };
}

export function resolvePublicRazorpayStatus(
  raw?: DbRazorpayFields,
): { enabled: boolean; mode: "test" | "live" } {
  const envCfg = resolveEnvConfig();
  if (envCfg.enabled) {
    return { enabled: true, mode: envCfg.mode };
  }

  const dbCfg = resolveDbConfig(raw ?? null, envCfg);
  if (dbCfg?.enabled) {
    return { enabled: true, mode: dbCfg.mode };
  }
  return { enabled: false, mode: dbCfg?.mode ?? envCfg.mode };
}

export function verifyRazorpayPaymentSignature(
  input: VerifyPaymentInput,
  secret: string,
): boolean {
  if (!secret) return false;
  const payload = `${input.providerOrderId}|${input.providerPaymentId}`;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(input.providerSignature, "utf8");
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function verifyRazorpayWebhookHmac(
  rawBody: string,
  signature: string,
  webhookSecret: string,
): boolean {
  if (!webhookSecret || !signature) return false;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

async function readDbRazorpaySettings() {
  if (!isDatabaseConfigured()) return null;
  try {
    return await prisma.siteSettings.findUnique({
      where: { key: "default" },
      select: {
        razorpayEnabled: true,
        razorpayMode: true,
        razorpayKeyId: true,
        razorpayKeySecret: true,
        razorpayWebhookSecret: true,
      },
    });
  } catch {
    return null;
  }
}

export class RazorpayPaymentProvider implements PaymentProvider {
  readonly name = "razorpay";

  getMode(): "test" | "live" {
    return resolveEnvConfig().mode;
  }

  isEnabled(): boolean {
    return resolveEnvConfig().enabled;
  }

  async getConfig(): Promise<ResolvedRazorpayConfig> {
    const envCfg = resolveEnvConfig();
    const dbSettings = await readDbRazorpaySettings();

    if (envCfg.enabled) {
      return {
        ...envCfg,
        // Inherit DB webhook secret when ENV enables Razorpay without a separate ENV webhook secret
        webhookSecret: envCfg.webhookSecret || cleanSecretValue(dbSettings?.razorpayWebhookSecret),
      };
    }

    const dbCfg = resolveDbConfig(dbSettings, envCfg);
    return dbCfg ?? envCfg;
  }

  async getHealthDiagnostics(): Promise<RazorpayHealthDiagnostics> {
    const envCfg = resolveEnvConfig();
    const dbSettings = await readDbRazorpaySettings();
    const envFlag = cleanSecretValue(process.env.RAZORPAY_ENABLED).toLowerCase() === "true";
    const envKeyType = detectKeyType(envCfg.keyId);
    let envIssue: string | null = null;
    if (envFlag && !envCfg.enabled) {
      if (!envCfg.keyId) {
        envIssue = "ENV RAZORPAY_KEY_ID is missing";
      } else if (!envCfg.keySecret) {
        envIssue = "ENV RAZORPAY_KEY_SECRET is missing";
      } else if (envKeyType === "unknown") {
        envIssue = `ENV RAZORPAY_KEY_ID has unrecognized prefix for ${envCfg.mode} mode (expected ${envCfg.mode === "live" ? "rzp_live_" : "rzp_test_"})`;
      } else {
        envIssue = `ENV RAZORPAY_MODE=${envCfg.mode} conflicts with ${envKeyType} RAZORPAY_KEY_ID`;
      }
    }

    if (envCfg.enabled) {
      const keyType = detectKeyType(envCfg.keyId);
      const webhookConfigured = Boolean(
        envCfg.webhookSecret || cleanSecretValue(dbSettings?.razorpayWebhookSecret),
      );
      return {
        enabled: true,
        mode: envCfg.mode,
        source: "env",
        keyType,
        keyModeMatch: isKeyValidForMode(envCfg.keyId, envCfg.mode),
        hasSecret: Boolean(envCfg.keySecret),
        webhookConfigured,
        envIssue: null,
      };
    }

    const dbCfg = resolveDbConfig(dbSettings, envCfg);
    if (dbCfg?.enabled) {
      return {
        enabled: true,
        mode: dbCfg.mode,
        source: "db",
        keyType: detectKeyType(dbCfg.keyId),
        keyModeMatch: isKeyValidForMode(dbCfg.keyId, dbCfg.mode),
        hasSecret: Boolean(dbCfg.keySecret),
        webhookConfigured: Boolean(dbCfg.webhookSecret),
        envIssue,
      };
    }

    const candidateKey = envFlag ? envCfg.keyId : cleanSecretValue(dbSettings?.razorpayKeyId) || envCfg.keyId;
    const candidateMode = envFlag ? envCfg.mode : cleanSecretValue(dbSettings?.razorpayMode) === "live" ? "live" : "test";
    const candidateSecret = envFlag ? envCfg.keySecret : cleanSecretValue(dbSettings?.razorpayKeySecret) || envCfg.keySecret;

    return {
      enabled: false,
      mode: candidateMode,
      source: "none",
      keyType: detectKeyType(candidateKey),
      keyModeMatch: isKeyValidForMode(candidateKey, candidateMode),
      hasSecret: Boolean(candidateSecret),
      webhookConfigured: Boolean(
        envCfg.webhookSecret || cleanSecretValue(dbSettings?.razorpayWebhookSecret),
      ),
      envIssue,
    };
  }

  async isEnabledAsync(): Promise<boolean> {
    return (await this.getConfig()).enabled;
  }

  private async requestRazorpayOrder(
    cfg: ResolvedRazorpayConfig,
    source: "env" | "db",
    input: CreateGatewayOrderInput,
  ): Promise<CreateGatewayOrderResult> {
    const authHeader = `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`;
    let response: Response;
    try {
      response = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        signal: AbortSignal.timeout(RAZORPAY_API_TIMEOUT_MS),
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: input.amountInPaise,
          currency: input.currency,
          receipt: input.receipt,
          notes: {
            orderId: input.orderId,
            orderNumber: input.orderNumber,
            ...(input.notes || {}),
          },
        }),
      });
    } catch (networkErr) {
      const isTimeout =
        networkErr instanceof Error &&
        (networkErr.name === "TimeoutError" || networkErr.name === "AbortError");
      throw new RazorpayGatewayError({
        message: isTimeout
          ? "Razorpay order creation timed out."
          : `Razorpay network error: ${networkErr instanceof Error ? networkErr.message : "unknown"}`,
        code: isTimeout ? "RAZORPAY_TIMEOUT" : "RAZORPAY_UPSTREAM_ERROR",
        httpStatus: 502,
        mode: cfg.mode,
        source,
      });
    }

    if (!response.ok) {
      const errText = await response.text();
      let razorpayErrorCode: string | null = null;
      let description = errText;
      try {
        const parsed = JSON.parse(errText) as {
          error?: { code?: string; description?: string };
        };
        razorpayErrorCode = parsed?.error?.code ?? null;
        description = parsed?.error?.description || errText;
      } catch {
        // non-JSON upstream error
      }

      throw new RazorpayGatewayError({
        message: `Razorpay order creation failed (${response.status}): ${errText}`,
        code: response.status === 401 ? "RAZORPAY_AUTH_FAILED" : "RAZORPAY_UPSTREAM_ERROR",
        httpStatus: response.status,
        mode: cfg.mode,
        source,
        razorpayErrorCode: razorpayErrorCode || description.slice(0, 80),
      });
    }

    const data = (await response.json()) as {
      id?: string;
      amount?: number;
      currency?: string;
    };

    const providerOrderId = typeof data?.id === "string" ? data.id.trim() : "";
    const responseAmount = Number(data?.amount);
    const responseCurrency = String(data?.currency || "").toUpperCase();

    if (
      !providerOrderId ||
      !Number.isFinite(responseAmount) ||
      responseAmount !== input.amountInPaise ||
      responseCurrency !== input.currency.toUpperCase()
    ) {
      throw new RazorpayGatewayError({
        message: `Invalid Razorpay order response payload (id=${Boolean(providerOrderId)}, amount=${responseAmount}, expected=${input.amountInPaise}, currency=${responseCurrency})`,
        code: "RAZORPAY_INVALID_RESPONSE",
        httpStatus: 502,
        mode: cfg.mode,
        source,
      });
    }

    return {
      provider: this.name,
      providerOrderId,
      amountInPaise: responseAmount,
      currency: "INR",
      publicKeyId: cfg.keyId,
      mode: cfg.mode,
    };
  }

  async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    if (!Number.isSafeInteger(input.amountInPaise) || input.amountInPaise < 100) {
      throw new RazorpayGatewayError({
        message: `Invalid Razorpay amount in paise: ${input.amountInPaise}. Minimum payable amount is 100 paise (INR 1.00).`,
        code: "RAZORPAY_INVALID_AMOUNT",
        httpStatus: 400,
      });
    }
    if (String(input.currency || "").toUpperCase() !== "INR") {
      throw new RazorpayGatewayError({
        message: `Unsupported Razorpay currency: ${input.currency}.`,
        code: "RAZORPAY_INVALID_AMOUNT",
        httpStatus: 400,
      });
    }

    const envCfg = resolveEnvConfig();
    const primary = await this.getConfig();
    if (!primary.enabled) {
      throw new RazorpayGatewayError({
        message:
          "Razorpay is not active. Configure RAZORPAY_ENABLED=true and valid server credentials matching the active mode.",
        code: !primary.keyId ? "RAZORPAY_MISSING_KEY" : "RAZORPAY_NOT_ENABLED",
        httpStatus: 503,
        mode: primary.mode,
        source: "none",
      });
    }

    const primarySource: "env" | "db" =
      envCfg.enabled && primary.keyId === envCfg.keyId ? "env" : "db";

    if (!primary.keyId) {
      throw new RazorpayGatewayError({
        message: "Razorpay public Key ID is missing.",
        code: "RAZORPAY_MISSING_KEY",
        httpStatus: 503,
        mode: primary.mode,
        source: primarySource,
      });
    }

    try {
      return await this.requestRazorpayOrder(primary, primarySource, input);
    } catch (err) {
      // If ENV credentials fail HTTP 401 auth, safely check same-mode fallback credentials
      // (never silently downgrade a live checkout to test credentials).
      if (err instanceof RazorpayGatewayError && err.code === "RAZORPAY_AUTH_FAILED") {
        const candidates = await this.getCandidateConfigs();
        const sameModeFallbacks = candidates.filter(
          (c) =>
            c.mode === primary.mode &&
            (c.keyId !== primary.keyId || c.keySecret !== primary.keySecret),
        );
        for (const fallbackCfg of sameModeFallbacks) {
          try {
            const recovered = await this.requestRazorpayOrder(
              fallbackCfg,
              envCfg.enabled && fallbackCfg.keyId === envCfg.keyId ? "env" : "db",
              input,
            );
            console.warn("[razorpay] Primary credentials returned 401; recovered using same-mode fallback config", {
              mode: primary.mode,
              orderNumber: input.orderNumber,
            });
            return recovered;
          } catch {
            // Keep trying any remaining same-mode config, otherwise throw original auth failure
          }
        }
      }
      throw err;
    }
  }

  verifySignature(input: VerifyPaymentInput): boolean {
    return verifyRazorpayPaymentSignature(input, resolveEnvConfig().keySecret);
  }

  async getCandidateConfigs(): Promise<ResolvedRazorpayConfig[]> {
    const configs: ResolvedRazorpayConfig[] = [];
    const envCfg = resolveEnvConfig();
    if (envCfg.enabled && envCfg.keyId && envCfg.keySecret) {
      configs.push(envCfg);
    }

    const dbSettings = await readDbRazorpaySettings();
    const dbCfg = resolveDbConfig(dbSettings, envCfg);
    if (
      dbCfg?.enabled &&
      !configs.some(
        (c) =>
          c.keyId === dbCfg.keyId &&
          c.keySecret === dbCfg.keySecret &&
          c.webhookSecret === dbCfg.webhookSecret,
      )
    ) {
      configs.push(dbCfg);
    }

    return configs;
  }

  async verifySignatureAsync(input: VerifyPaymentInput): Promise<boolean> {
    const configs = await this.getCandidateConfigs();
    return configs.some((cfg) => verifyRazorpayPaymentSignature(input, cfg.keySecret));
  }

  async fetchPaymentFromApi(
    providerPaymentId: string,
  ): Promise<RazorpayOrderPaymentSnapshot | null> {
    const configs = await this.getCandidateConfigs();
    for (const cfg of configs) {
      try {
        const authHeader = `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`;
        const res = await fetch(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(providerPaymentId)}`,
          {
            signal: AbortSignal.timeout(RAZORPAY_API_TIMEOUT_MS),
            headers: { Authorization: authHeader },
          },
        );
        if (!res.ok) continue;
        const data = (await res.json()) as {
          id?: string;
          order_id?: string;
          status?: string;
          captured?: boolean;
          amount?: number;
          currency?: string;
          method?: string;
          error_description?: string | null;
        };
        if (data.id && data.order_id && data.status) {
          return {
            id: data.id,
            orderId: data.order_id,
            status: data.status,
            captured: Boolean(data.captured),
            amountInPaise: Number(data.amount ?? 0),
            currency: String(data.currency || "INR").toUpperCase(),
            method: data.method ?? null,
            errorDescription: data.error_description ?? null,
          };
        }
      } catch {
        // Try next candidate config
      }
    }
    return null;
  }

  async fetchOrderPaymentsFromApi(
    providerOrderId: string,
  ): Promise<RazorpayOrderPaymentSnapshot[]> {
    const configs = await this.getCandidateConfigs();
    for (const cfg of configs) {
      try {
        const authHeader = `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`;
        const res = await fetch(
          `https://api.razorpay.com/v1/orders/${encodeURIComponent(providerOrderId)}/payments`,
          {
            signal: AbortSignal.timeout(RAZORPAY_API_TIMEOUT_MS),
            headers: { Authorization: authHeader },
          },
        );
        if (!res.ok) continue;
        const data = (await res.json()) as {
          items?: {
            id?: string;
            order_id?: string;
            status?: string;
            captured?: boolean;
            amount?: number;
            currency?: string;
            method?: string;
            error_description?: string | null;
          }[];
        };
        if (Array.isArray(data.items)) {
          return data.items
            .filter((p) => p.id && p.order_id && p.status)
            .map((p) => ({
              id: p.id!,
              orderId: p.order_id!,
              status: p.status!,
              captured: Boolean(p.captured),
              amountInPaise: Number(p.amount ?? 0),
              currency: String(p.currency || "INR").toUpperCase(),
              method: p.method ?? null,
              errorDescription: p.error_description ?? null,
            }));
        }
      } catch {
        // Try next candidate config
      }
    }
    return [];
  }

  async verifyCapturedPaymentFromApi(input: {
    providerOrderId: string;
    providerPaymentId: string;
    expectedAmountInPaise: number;
    expectedCurrency?: string;
  }): Promise<boolean> {
    const expectedCurrency = (input.expectedCurrency || "INR").toUpperCase();
    const snap = await this.fetchPaymentFromApi(input.providerPaymentId);
    if (!snap) return false;
    return (
      snap.id === input.providerPaymentId &&
      snap.orderId === input.providerOrderId &&
      snap.currency === expectedCurrency &&
      snap.status === "captured" &&
      snap.captured === true &&
      snap.amountInPaise >= input.expectedAmountInPaise
    );
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    return verifyRazorpayWebhookHmac(rawBody, signature, resolveEnvConfig().webhookSecret);
  }

  async verifyWebhookSignatureAsync(rawBody: string, signature: string): Promise<boolean> {
    const secrets = new Set<string>();
    const envSecret = resolveEnvConfig().webhookSecret;
    if (envSecret) secrets.add(envSecret);

    const dbSettings = await readDbRazorpaySettings();
    const dbSecret = cleanSecretValue(dbSettings?.razorpayWebhookSecret);
    if (dbSecret) secrets.add(dbSecret);

    const configs = await this.getCandidateConfigs();
    for (const cfg of configs) {
      if (cfg.webhookSecret) secrets.add(cfg.webhookSecret);
    }

    for (const secret of secrets) {
      if (verifyRazorpayWebhookHmac(rawBody, signature, secret)) {
        return true;
      }
    }
    return false;
  }

  async createRefund(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    const cfg = await this.getConfig();
    if (!cfg.enabled) {
      throw new Error("Razorpay is not enabled for automated refunds.");
    }

    const authHeader = `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`;
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(input.providerPaymentId)}/refund`,
      {
        method: "POST",
        signal: AbortSignal.timeout(RAZORPAY_API_TIMEOUT_MS),
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: input.amountInPaise,
          notes: input.notes || {},
        }),
      },
    );

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Razorpay refund failed (${response.status}): ${errText}`);
    }

    const data = (await response.json()) as { id: string; status: string };
    return {
      providerRefundId: data.id,
      status: data.status,
      rawPayload: data,
    };
  }
}

export const razorpayProvider = new RazorpayPaymentProvider();
