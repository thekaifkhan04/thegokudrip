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
    if (envCfg.enabled) {
      return envCfg;
    }

    if (!isDatabaseConfigured()) {
      return envCfg;
    }

    try {
      const dbSettings = await prisma.siteSettings.findUnique({
        where: { key: "default" },
        select: {
          razorpayEnabled: true,
          razorpayMode: true,
          razorpayKeyId: true,
          razorpayKeySecret: true,
          razorpayWebhookSecret: true,
        },
      });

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
    } catch {
      return envCfg;
    }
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

    if (isDatabaseConfigured()) {
      try {
        const dbSettings = await prisma.siteSettings.findUnique({
          where: { key: "default" },
          select: {
            razorpayEnabled: true,
            razorpayMode: true,
            razorpayKeyId: true,
            razorpayKeySecret: true,
            razorpayWebhookSecret: true,
          },
        });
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
            !configs.some((c) => c.keyId === keyId && c.keySecret === keySecret)
          ) {
            configs.push({ enabled, mode, keyId, keySecret, webhookSecret });
          }
        }
      } catch {
        // Ignore DB read failures when env config is already available
      }
    }

    return configs;
  }

  async verifySignatureAsync(input: VerifyPaymentInput): Promise<boolean> {
    const configs = await this.getCandidateConfigs();
    return configs.some((cfg) => verifyRazorpayPaymentSignature(input, cfg.keySecret));
  }

  async verifyCapturedPaymentFromApi(input: {
    providerOrderId: string;
    providerPaymentId: string;
    expectedAmountInPaise: number;
  }): Promise<boolean> {
    const configs = await this.getCandidateConfigs();
    for (const cfg of configs) {
      try {
        const authHeader = `Basic ${Buffer.from(`${cfg.keyId}:${cfg.keySecret}`).toString("base64")}`;
        const res = await fetch(
          `https://api.razorpay.com/v1/payments/${encodeURIComponent(input.providerPaymentId)}`,
          { headers: { Authorization: authHeader } },
        );
        if (!res.ok) continue;
        const data = (await res.json()) as {
          id?: string;
          order_id?: string;
          status?: string;
          captured?: boolean;
          amount?: number;
        };
        if (
          data.id === input.providerPaymentId &&
          data.order_id === input.providerOrderId &&
          data.status === "captured" &&
          data.captured === true &&
          Number(data.amount ?? 0) >= input.expectedAmountInPaise
        ) {
          return true;
        }
      } catch {
        // Try next candidate config
      }
    }
    return false;
  }

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    return verifyRazorpayWebhookHmac(rawBody, signature, resolveEnvConfig().webhookSecret);
  }

  async verifyWebhookSignatureAsync(rawBody: string, signature: string): Promise<boolean> {
    const cfg = await this.getConfig();
    return verifyRazorpayWebhookHmac(rawBody, signature, cfg.webhookSecret);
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
