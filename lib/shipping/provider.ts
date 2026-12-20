export interface CreateShipmentInput {
  orderId: string;
  orderNumber: string;
  createdAt: Date;
  paymentMethod: "RAZORPAY" | "COD";
  subtotal: number;
  totalAmount: number;
  shippingAddress: {
    fullName: string;
    email: string;
    phone: string;
    houseNumber: string;
    street: string;
    landmark?: string | null;
    city: string;
    state: string;
    pinCode: string;
  };
  items: {
    productName: string;
    sku: string;
    quantity: number;
    unitPrice: number;
  }[];
  dimensions: {
    lengthCm: number;
    breadthCm: number;
    heightCm: number;
    weightKg: number;
  };
}

export interface CreateShipmentResult {
  provider: string;
  providerOrderId: string | null;
  providerShipmentId: string | null;
  awbCode: string | null;
  courierName: string | null;
  labelUrl: string | null;
}

export interface ShippingProvider {
  readonly name: string;
  isConfigured(): boolean;
  createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult>;
  cancelShipment(providerOrderId: string): Promise<void>;
}
