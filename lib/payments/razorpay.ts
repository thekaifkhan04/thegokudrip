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

const RAZORPAY_API_TIMEOUT_MS = 12_000;

function cleanSecretValue(value: string | null | undefined): string {
  return (value || "").trim().replace(/^["']|["']$/g, "").trim();
}

function resolveEnvConfig(): ResolvedRazorpayConfig {
  const enabledFlag = cleanSecretValue(process.env.RAZORPAY_ENABLED).toLowerCase() === "true";
  const mode: "test" | "live" =
    cleanSecretValue(process.env.RAZORPAY_MODE).toLowerCase() === "live" ? "live" : "test";
  const keyId = cleanSecretValue(process.env.RAZORPAY_KEY_ID);
  const keySecret = cleanSecretValue(process.env.RAZORPAY_KEY_SECRET);
  const webhookSecret = cleanSecretValue(process.env.RAZORPAY_WEBHOOK_SECRET);

  const hasValidKeyForMode = mode === "live" ? keyId.startsWith("rzp_live_") : Boolean(keyId);
  const enabled = enabledFlag && hasValidKeyForMode && Boolean(keySecret);

  return { enabled, mode, keyId, keySecret, webhookSecret };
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

    if (!dbSettings) {
      return envCfg;
    }

    const mode: "test" | "live" =
      cleanSecretValue(dbSettings.razorpayMode).toLowerCase() === "live" ? "live" : "test";
    const keyId = cleanSecretValue(dbSettings.razorpayKeyId) || envCfg.keyId;
    const keySecret = cleanSecretValue(dbSettings.razorpayKeySecret) || envCfg.keySecret;
    const webhookSecret =
      cleanSecretValue(dbSettings.razorpayWebhookSecret) || envCfg.webhookSecret;
    const hasValidKeyForMode = mode === "live" ? keyId.startsWith("rzp_live_") : Boolean(keyId);
    const enabled = Boolean(dbSettings.razorpayEnabled) && hasValidKeyForMode && Boolean(keySecret);

    return { enabled, mode, keyId, keySecret, webhookSecret };
  }

  async isEnabledAsync(): Promise<boolean> {
    return (await this.getConfig()).enabled;
  }

  async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    const cfg = await this.getConfig();
    if (!cfg.enabled) {
      throw new Error(
        "Razorpay is not active. Configure RAZORPAY_ENABLED=true and valid server credentials.",
      );
    }

    const authHeader = `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`;
    const response = await fetch("https://api.razorpay.com/v1/orders", {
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

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Razorpay order creation failed (${response.status}): ${errText}`);
    }

    const data = (await response.json()) as {
      id: string;
      amount: number;
      currency: "INR";
    };

    return {
      provider: this.name,
      providerOrderId: data.id,
      amountInPaise: data.amount,
      currency: data.currency,
      publicKeyId: cfg.keyId,
      mode: cfg.mode,
    };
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
    if (dbSettings) {
      const mode: "test" | "live" =
        cleanSecretValue(dbSettings.razorpayMode).toLowerCase() === "live" ? "live" : "test";
      const keyId = cleanSecretValue(dbSettings.razorpayKeyId) || envCfg.keyId;
      const keySecret = cleanSecretValue(dbSettings.razorpayKeySecret) || envCfg.keySecret;
      const webhookSecret =
        cleanSecretValue(dbSettings.razorpayWebhookSecret) || envCfg.webhookSecret;
      const hasValidKeyForMode = mode === "live" ? keyId.startsWith("rzp_live_") : Boolean(keyId);
      const enabled =
        Boolean(dbSettings.razorpayEnabled) && hasValidKeyForMode && Boolean(keySecret);
      if (
        enabled &&
        keyId &&
        keySecret &&
        !configs.some(
          (c) =>
            c.keyId === keyId &&
            c.keySecret === keySecret &&
            c.webhookSecret === webhookSecret,
        )
      ) {
        configs.push({ enabled, mode, keyId, keySecret, webhookSecret });
      }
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
