import type {
  CreateShipmentInput,
  CreateShipmentResult,
  ShippingProvider,
} from "./provider";

let cachedToken: { token: string; expiresAt: number } | null = null;

export class ShiprocketShippingProvider implements ShippingProvider {
  readonly name = "shiprocket";

  isConfigured(): boolean {
    return Boolean(
      process.env.SHIPPING_PROVIDER === "shiprocket" &&
        process.env.SHIPROCKET_EMAIL?.trim() &&
        process.env.SHIPROCKET_PASSWORD?.trim(),
    );
  }

  private async getToken(): Promise<string> {
    const now = Date.now();
    if (cachedToken && cachedToken.expiresAt > now) {
      return cachedToken.token;
    }

    const email = process.env.SHIPROCKET_EMAIL?.trim();
    const password = process.env.SHIPROCKET_PASSWORD?.trim();
    if (!email || !password) {
      throw new Error("Shiprocket credentials are not configured.");
    }

    const res = await fetch("https://apiv2.shiprocket.in/v1/external/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Shiprocket auth failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { token?: string };
    if (!data.token) {
      throw new Error("Shiprocket auth response missing token.");
    }

    // Shiprocket tokens last 10 days; cache for 24h in-process
    cachedToken = { token: data.token, expiresAt: now + 24 * 60 * 60_000 };
    return data.token;
  }

  async createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult> {
    if (!this.isConfigured()) {
      throw new Error("Shiprocket shipping provider is not enabled.");
    }

    const token = await this.getToken();
    const pickupLocation = process.env.SHIPROCKET_PICKUP_LOCATION?.trim() || "Primary";
    const [firstName, ...rest] = input.shippingAddress.fullName.trim().split(/\s+/);
    const lastName = rest.join(" ") || "-";

    const orderDate = input.createdAt.toISOString().slice(0, 16).replace("T", " ");
    const addressLine = [
      input.shippingAddress.houseNumber,
      input.shippingAddress.street,
      input.shippingAddress.landmark,
    ]
      .filter(Boolean)
      .join(", ");

    const createRes = await fetch(
      "https://apiv2.shiprocket.in/v1/external/orders/create/adhoc",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          order_id: input.orderNumber,
          order_date: orderDate,
          pickup_location: pickupLocation,
          billing_customer_name: firstName,
          billing_last_name: lastName,
          billing_address: addressLine,
          billing_city: input.shippingAddress.city,
          billing_pincode: input.shippingAddress.pinCode,
          billing_state: input.shippingAddress.state,
          billing_country: "India",
          billing_email: input.shippingAddress.email,
          billing_phone: input.shippingAddress.phone,
          shipping_is_billing: true,
          order_items: input.items.map((item) => ({
            name: item.productName,
            sku: item.sku,
            units: item.quantity,
            selling_price: item.unitPrice,
          })),
          payment_method: input.paymentMethod === "COD" ? "COD" : "Prepaid",
          sub_total: input.totalAmount,
          length: input.dimensions.lengthCm,
          breadth: input.dimensions.breadthCm,
          height: input.dimensions.heightCm,
          weight: input.dimensions.weightKg,
        }),
      },
    );

    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`Shiprocket order creation failed (${createRes.status}): ${errText}`);
    }

    const created = (await createRes.json()) as {
      order_id?: number;
      shipment_id?: number;
      awb_code?: string;
      courier_name?: string;
    };

    const providerOrderId = created.order_id ? String(created.order_id) : null;
    const providerShipmentId = created.shipment_id ? String(created.shipment_id) : null;
    let awbCode = created.awb_code || null;
    let courierName = created.courier_name || null;
    let labelUrl: string | null = null;

    if (created.shipment_id && !awbCode) {
      const awbRes = await fetch(
        "https://apiv2.shiprocket.in/v1/external/courier/assign/awb",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ shipment_id: created.shipment_id }),
        },
      );
      if (awbRes.ok) {
        const awbData = (await awbRes.json()) as {
          response?: { data?: { awb_code?: string; courier_name?: string } };
        };
        awbCode = awbData.response?.data?.awb_code || awbCode;
        courierName = awbData.response?.data?.courier_name || courierName;
      }
    }

    if (created.shipment_id && awbCode) {
      const labelRes = await fetch(
        "https://apiv2.shiprocket.in/v1/external/courier/generate/label",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ shipment_id: [created.shipment_id] }),
        },
      );
      if (labelRes.ok) {
        const labelData = (await labelRes.json()) as { label_url?: string };
        labelUrl = labelData.label_url || null;
      }
    }

    return {
      provider: this.name,
      providerOrderId,
      providerShipmentId,
      awbCode,
      courierName,
      labelUrl,
    };
  }

  async cancelShipment(providerOrderId: string): Promise<void> {
    if (!this.isConfigured() || !providerOrderId) return;
    const token = await this.getToken();
    await fetch("https://apiv2.shiprocket.in/v1/external/orders/cancel", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ids: [Number(providerOrderId) || providerOrderId] }),
    });
  }
}

export const shiprocketProvider = new ShiprocketShippingProvider();
