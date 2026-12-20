import crypto from "crypto";
import type {
  CreateGatewayOrderInput,
  CreateGatewayOrderResult,
  PaymentProvider,
  RefundPaymentInput,
  RefundPaymentResult,
  VerifyPaymentInput,
} from "./provider";

export class RazorpayPaymentProvider implements PaymentProvider {
  readonly name = "razorpay";

  private getKeyId(): string {
    return process.env.RAZORPAY_KEY_ID?.trim() || "";
  }

  private getKeySecret(): string {
    return process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  }

  private getWebhookSecret(): string {
    return process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "";
  }

  getMode(): "test" | "live" {
    return process.env.RAZORPAY_MODE === "live" ? "live" : "test";
  }

  isEnabled(): boolean {
    if (process.env.RAZORPAY_ENABLED !== "true") {
      return false;
    }
    const keyId = this.getKeyId();
    const keySecret = this.getKeySecret();
    if (!keyId || !keySecret) {
      return false;
    }
    if (this.getMode() === "live" && !keyId.startsWith("rzp_live_")) {
      return false;
    }
    return true;
  }

  private getAuthHeader(): string {
    const token = Buffer.from(`${this.getKeyId()}:${this.getKeySecret()}`).toString("base64");
    return `Basic ${token}`;
  }

  async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    if (!this.isEnabled()) {
      throw new Error(
        "Razorpay is not active. Configure RAZORPAY_ENABLED=true and valid server credentials.",
      );
    }

    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: this.getAuthHeader(),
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
      publicKeyId: this.getKeyId(),
      mode: this.getMode(),
    };
  }

  verifySignature(input: VerifyPaymentInput): boolean {
    const secret = this.getKeySecret();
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

  verifyWebhookSignature(rawBody: string, signature: string): boolean {
    const webhookSecret = this.getWebhookSecret();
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

  async createRefund(input: RefundPaymentInput): Promise<RefundPaymentResult> {
    if (!this.isEnabled()) {
      throw new Error("Razorpay is not enabled for automated refunds.");
    }

    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(input.providerPaymentId)}/refund`,
      {
        method: "POST",
        headers: {
          Authorization: this.getAuthHeader(),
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
