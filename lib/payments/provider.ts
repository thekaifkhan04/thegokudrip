export interface CreateGatewayOrderInput {
  orderId: string;
  orderNumber: string;
  amountInPaise: number;
  currency: "INR";
  receipt: string;
  notes?: Record<string, string>;
}

export interface CreateGatewayOrderResult {
  provider: string;
  providerOrderId: string;
  amountInPaise: number;
  currency: "INR";
  publicKeyId: string;
  mode: "test" | "live";
}

export interface VerifyPaymentInput {
  providerOrderId: string;
  providerPaymentId: string;
  providerSignature: string;
}

export interface RefundPaymentInput {
  providerPaymentId: string;
  amountInPaise: number;
  notes?: Record<string, string>;
}

export interface RefundPaymentResult {
  providerRefundId: string;
  status: string;
  rawPayload: unknown;
}

export interface PaymentProvider {
  readonly name: string;
  isEnabled(): boolean;
  getMode(): "test" | "live";
  createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult>;
  verifySignature(input: VerifyPaymentInput): boolean;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;
  createRefund(input: RefundPaymentInput): Promise<RefundPaymentResult>;
}
