import crypto from "crypto";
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
  | "RAZORPAY_CONFIG_CONFLICT"
  | "RAZORPAY_INVALID_AMOUNT"
  | "RAZORPAY_AUTH_FAILED"
  | "RAZORPAY_UPSTREAM_ERROR"
  | "RAZORPAY_TIMEOUT"
  | "RAZORPAY_INVALID_RESPONSE";

export class RazorpayGatewayError extends Error {
  readonly code: RazorpayDiagnosticCode;
  readonly httpStatus: number;
  readonly mode: "test" | "live";
  readonly source: "env" | "none";
  readonly razorpayErrorCode: string | null;

  constructor(params: {
    message: string;
    code: RazorpayDiagnosticCode;
    httpStatus?: number;
    mode?: "test" | "live";
    source?: "env" | "none";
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
  source: "env" | "none";
  environment: "production" | "preview" | "development";
  keyType: "live" | "test" | "missing" | "unknown";
  keyModeMatch: boolean;
  hasSecret: boolean;
  webhookConfigured: boolean;
  siteUrl: string;
  siteUrlValid: boolean;
  issues: string[];
  envIssue: string | null;
}

export interface RazorpayApiVerificationResult {
  checked: boolean;
  verified: boolean;
  httpStatus: number | null;
  issue: string | null;
}

const RAZORPAY_API_TIMEOUT_MS = 12_000;
const PRODUCTION_CANONICAL_URL = "https://thegokudrip.com";
const VERIFY_CACHE_TTL_MS = 60_000;

let cachedCredentialProbe: {
  fingerprint: string;
  expiresAt: number;
  result: RazorpayApiVerificationResult;
} | null = null;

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

function getRuntimeEnvironment(): "production" | "preview" | "development" {
  const vercelEnv = cleanSecretValue(process.env.VERCEL_ENV).toLowerCase();
  if (vercelEnv === "production") return "production";
  if (vercelEnv === "preview") return "preview";
  return process.env.NODE_ENV === "production" && cleanSecretValue(process.env.VERCEL) === "1"
    ? "production"
    : "development";
}

interface ValidatedEnvState {
  config: ResolvedRazorpayConfig;
  diagnostics: RazorpayHealthDiagnostics;
}

/**
 * Server environment variables are the single authoritative source of Razorpay
 * configuration and credentials. MongoDB settings are never consulted at runtime.
 */
function hasKeyAssignmentPrefix(value: string, expectedVarName: string): boolean {
  return value.toUpperCase().startsWith(`${expectedVarName.toUpperCase()}=`);
}

function resolveAuthoritativeEnvState(): ValidatedEnvState {
  const environment = getRuntimeEnvironment();
  const isVercelProd = environment === "production";

  const rawEnabled = cleanSecretValue(process.env.RAZORPAY_ENABLED);
  const enabledFlag = rawEnabled.toLowerCase() === "true";
  const rawModeVal = cleanSecretValue(process.env.RAZORPAY_MODE);
  const rawMode = rawModeVal.toLowerCase();
  const mode: "test" | "live" = rawMode === "live" ? "live" : "test";
  const effectiveMode: "test" | "live" = isVercelProd ? "live" : mode;
  const keyId = cleanSecretValue(process.env.RAZORPAY_KEY_ID);
  const keySecret = cleanSecretValue(process.env.RAZORPAY_KEY_SECRET);
  const webhookSecret = cleanSecretValue(process.env.RAZORPAY_WEBHOOK_SECRET);
  const siteUrl = cleanSecretValue(process.env.NEXT_PUBLIC_SITE_URL).replace(/\/+$/, "");

  const keyType = detectKeyType(keyId);
  const keyModeMatch = isKeyValidForMode(keyId, effectiveMode);
  const hasSecret = Boolean(keySecret);
  const webhookConfigured = Boolean(webhookSecret);
  const siteUrlValid = !isVercelProd || siteUrl === PRODUCTION_CANONICAL_URL;

  const secretHasPrefix = hasKeyAssignmentPrefix(keySecret, "RAZORPAY_KEY_SECRET");
  const webhookHasPrefix = hasKeyAssignmentPrefix(webhookSecret, "RAZORPAY_WEBHOOK_SECRET");

  const issues: string[] = [];

  if (!enabledFlag) {
    issues.push(
      hasKeyAssignmentPrefix(rawEnabled, "RAZORPAY_ENABLED")
        ? "RAZORPAY_ENABLED value includes 'RAZORPAY_ENABLED=' — set the Value field to only true"
        : `RAZORPAY_ENABLED is not set to true (current: ${rawEnabled ? "invalid value" : "unset"})`,
    );
  }
  if (isVercelProd && rawMode !== "live") {
    issues.push(
      hasKeyAssignmentPrefix(rawModeVal, "RAZORPAY_MODE")
        ? "RAZORPAY_MODE value includes 'RAZORPAY_MODE=' — set the Value field to only live"
        : `Production environment requires RAZORPAY_MODE=live (current: ${rawMode || "unset"})`,
    );
  } else if (rawMode && rawMode !== "live" && rawMode !== "test") {
    issues.push(`Invalid RAZORPAY_MODE value "${rawMode}" (expected live or test)`);
  }

  if (!keyId) {
    issues.push("RAZORPAY_KEY_ID is missing");
  } else if (hasKeyAssignmentPrefix(keyId, "RAZORPAY_KEY_ID")) {
    issues.push(
      `RAZORPAY_KEY_ID value includes 'RAZORPAY_KEY_ID=' — set only the ${effectiveMode === "live" ? "rzp_live_..." : "rzp_test_..."} key`,
    );
  } else if (!keyModeMatch) {
    issues.push(
      keyType === "unknown"
        ? `RAZORPAY_KEY_ID has unrecognized prefix for ${effectiveMode} mode (expected ${effectiveMode === "live" ? "rzp_live_" : "rzp_test_"})`
        : `RAZORPAY_MODE=${effectiveMode} conflicts with ${keyType} RAZORPAY_KEY_ID`,
    );
  }

  if (!hasSecret) {
    issues.push("RAZORPAY_KEY_SECRET is missing");
  } else if (secretHasPrefix) {
    issues.push(
      "RAZORPAY_KEY_SECRET value includes 'RAZORPAY_KEY_SECRET=' — enter only the secret value",
    );
  } else if (keyId && keySecret === keyId) {
    issues.push("RAZORPAY_KEY_SECRET must not match RAZORPAY_KEY_ID");
  }

  if (!webhookConfigured) {
    issues.push("RAZORPAY_WEBHOOK_SECRET is missing");
  } else if (webhookHasPrefix) {
    issues.push(
      "RAZORPAY_WEBHOOK_SECRET value includes 'RAZORPAY_WEBHOOK_SECRET=' — enter only the webhook secret",
    );
  } else if (webhookSecret === keyId || webhookSecret === keySecret) {
    issues.push("RAZORPAY_WEBHOOK_SECRET appears to reuse a Key ID or Key Secret");
  }

  if (isVercelProd && !siteUrlValid) {
    issues.push(
      hasKeyAssignmentPrefix(siteUrl, "NEXT_PUBLIC_SITE_URL")
        ? `NEXT_PUBLIC_SITE_URL value includes 'NEXT_PUBLIC_SITE_URL=' — set only ${PRODUCTION_CANONICAL_URL}`
        : `Production requires NEXT_PUBLIC_SITE_URL=${PRODUCTION_CANONICAL_URL} (current: ${siteUrl || "unset"})`,
    );
  }

  // Strict runtime gating: fail closed whenever authoritative env config is inconsistent
  const secretValid = hasSecret && !secretHasPrefix && (!keyId || keySecret !== keyId);
  const webhookRequiredAndValid =
    effectiveMode === "live" || isVercelProd
      ? webhookConfigured &&
        !webhookHasPrefix &&
        webhookSecret !== keyId &&
        webhookSecret !== keySecret
      : !webhookConfigured ||
        (!webhookHasPrefix && webhookSecret !== keyId && webhookSecret !== keySecret);
  const prodModeValid = !isVercelProd || (rawMode === "live" && siteUrlValid);

  const enabled =
    enabledFlag && keyModeMatch && secretValid && webhookRequiredAndValid && prodModeValid;

  const envIssue = issues.length > 0 ? issues[0] : null;

  return {
    config: {
      enabled,
      mode: effectiveMode,
      keyId: enabled ? keyId : "",
      keySecret: enabled ? keySecret : "",
      webhookSecret: webhookConfigured && (!isVercelProd || prodModeValid) ? webhookSecret : "",
    },
    diagnostics: {
      enabled,
      mode: effectiveMode,
      source: enabled ? "env" : "none",
      environment,
      keyType,
      keyModeMatch,
      hasSecret,
      webhookConfigured,
      siteUrl,
      siteUrlValid,
      issues,
      envIssue,
    },
  };
}

export function resolvePublicRazorpayStatus(): { enabled: boolean; mode: "test" | "live" } {
  const { config } = resolveAuthoritativeEnvState();
  return { enabled: config.enabled, mode: config.mode };
}

export function verifyRazorpayPaymentSignature(
  input: VerifyPaymentInput,
  secret: string,
): boolean {
  if (!secret || !input.providerOrderId || !input.providerPaymentId || !input.providerSignature) {
    return false;
  }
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

export class RazorpayPaymentProvider implements PaymentProvider {
  readonly name = "razorpay";

  getMode(): "test" | "live" {
    return resolveAuthoritativeEnvState().config.mode;
  }

  isEnabled(): boolean {
    return resolveAuthoritativeEnvState().config.enabled;
  }

  getHealthDiagnosticsSync(): RazorpayHealthDiagnostics {
    return resolveAuthoritativeEnvState().diagnostics;
  }

  async getConfig(): Promise<ResolvedRazorpayConfig> {
    return resolveAuthoritativeEnvState().config;
  }

  async getHealthDiagnostics(): Promise<RazorpayHealthDiagnostics> {
    return resolveAuthoritativeEnvState().diagnostics;
  }

  async isEnabledAsync(): Promise<boolean> {
    return resolveAuthoritativeEnvState().config.enabled;
  }

  /**
   * Executes a read-only GET /v1/orders?count=1 against Razorpay API to confirm
   * that Key ID and Key Secret form a valid matching credential pair.
   */
  async verifyCredentialsWithApi(forceRefresh = false): Promise<RazorpayApiVerificationResult> {
    const { config, diagnostics } = resolveAuthoritativeEnvState();
    if (!config.enabled) {
      return {
        checked: false,
        verified: false,
        httpStatus: null,
        issue: diagnostics.envIssue || "Razorpay is not enabled in environment configuration",
      };
    }

    const fingerprint = crypto
      .createHash("sha256")
      .update(`${config.mode}:${config.keyId}:${config.keySecret}`)
      .digest("hex");

    if (
      !forceRefresh &&
      cachedCredentialProbe &&
      cachedCredentialProbe.fingerprint === fingerprint &&
      cachedCredentialProbe.expiresAt > Date.now()
    ) {
      return cachedCredentialProbe.result;
    }

    const authHeader = `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`;
    try {
      const res = await fetch("https://api.razorpay.com/v1/orders?count=1", {
        method: "GET",
        signal: AbortSignal.timeout(6_000),
        headers: { Authorization: authHeader },
      });

      const result: RazorpayApiVerificationResult = res.ok
        ? { checked: true, verified: true, httpStatus: res.status, issue: null }
        : {
            checked: true,
            verified: false,
            httpStatus: res.status,
            issue:
              res.status === 401
                ? `Configured ${config.mode} Key ID and Key Secret failed Razorpay authentication (401)`
                : `Razorpay credential check returned HTTP ${res.status}`,
          };

      cachedCredentialProbe = {
        fingerprint,
        expiresAt: Date.now() + VERIFY_CACHE_TTL_MS,
        result,
      };
      return result;
    } catch {
      return {
        checked: false,
        verified: false,
        httpStatus: null,
        issue: "Could not reach Razorpay API to verify credential pair",
      };
    }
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

    const { config, diagnostics } = resolveAuthoritativeEnvState();
    if (!config.enabled) {
      throw new RazorpayGatewayError({
        message: diagnostics.envIssue || "Razorpay environment configuration is invalid or disabled.",
        code: !diagnostics.keyModeMatch || !diagnostics.siteUrlValid
          ? "RAZORPAY_CONFIG_CONFLICT"
          : diagnostics.keyType === "missing"
            ? "RAZORPAY_MISSING_KEY"
            : "RAZORPAY_NOT_ENABLED",
        httpStatus: 503,
        mode: config.mode,
        source: "none",
      });
    }

    const authHeader = `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`;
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
        mode: config.mode,
        source: "env",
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
        mode: config.mode,
        source: "env",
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
        mode: config.mode,
        source: "env",
      });
    }

    return {
      provider: this.name,
      providerOrderId,
      amountInPaise: responseAmount,
      currency: "INR",
      publicKeyId: config.keyId,
      mode: config.mode,
    };
  }

  verifySignature(input: VerifyPaymentInput): boolean {
    const { config } = resolveAuthoritativeEnvState();
    if (!config.enabled || !config.keySecret) return false;
    return verifyRazorpayPaymentSignature(input, config.keySecret);
  }

  async verifySignatureAsync(input: VerifyPaymentInput): Promise<boolean> {
    return this.verifySignature(input);
  }

  async fetchPaymentFromApi(
    providerPaymentId: string,
  ): Promise<RazorpayOrderPaymentSnapshot | null> {
    const { config } = resolveAuthoritativeEnvState();
    if (!config.enabled) return null;

    try {
      const authHeader = `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`;
      const res = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(providerPaymentId)}`,
        {
          signal: AbortSignal.timeout(RAZORPAY_API_TIMEOUT_MS),
          headers: { Authorization: authHeader },
        },
      );
      if (!res.ok) return null;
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
      return null;
    }
    return null;
  }

  async fetchOrderPaymentsFromApi(
    providerOrderId: string,
  ): Promise<RazorpayOrderPaymentSnapshot[]> {
    const { config } = resolveAuthoritativeEnvState();
    if (!config.enabled) return [];

    try {
      const authHeader = `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`;
      const res = await fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(providerOrderId)}/payments`,
        {
          signal: AbortSignal.timeout(RAZORPAY_API_TIMEOUT_MS),
          headers: { Authorization: authHeader },
        },
      );
      if (!res.ok) return [];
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
      return [];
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
    const { config } = resolveAuthoritativeEnvState();
    if (!config.webhookSecret) return false;
    return verifyRazorpayWebhookHmac(rawBody, signature, config.webhookSecret);
  }

  async verifyWebhookSignatureAsync(rawBody: string, signature: string): Promise<boolean> {
    return this.verifyWebhookSignature(rawBody, signature);
  }

  async createRefund(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    const { config, diagnostics } = resolveAuthoritativeEnvState();
    if (!config.enabled) {
      throw new Error(diagnostics.envIssue || "Razorpay is not enabled for automated refunds.");
    }

    const authHeader = `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`;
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
