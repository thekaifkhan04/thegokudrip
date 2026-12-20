import { ObjectId } from "mongodb";
import { withMongoTransaction } from "@/lib/prisma/mongoClient";

export interface RestoreOrderInventoryParams {
  orderId: string;
  reason: string;
  nextPaymentStatus?: "FAILED" | "REFUNDED" | "PENDING";
  statusLabel: string;
  statusNote: string;
  updatedBy: string;
}

/**
 * Atomically cancels an order (guarded by fulfillmentStatus != CANCELLED so
 * stock is never double-restored) and restores variant stock + coupon usage.
 */
export async function restoreOrderInventory(
  params: RestoreOrderInventoryParams,
): Promise<{ restored: boolean; orderNumber?: string }> {
  return withMongoTransaction(async (client, session) => {
    const db = client.db();
    const orderOid = new ObjectId(params.orderId);
    const now = new Date();

    const setFields: Record<string, unknown> = {
      fulfillmentStatus: "CANCELLED",
      updatedAt: now,
    };
    if (params.nextPaymentStatus) {
      setFields.paymentStatus = params.nextPaymentStatus;
    }

    const orderDoc = await db.collection("Order").findOneAndUpdate(
      {
        _id: orderOid,
        fulfillmentStatus: { $ne: "CANCELLED" },
      },
      {
        $set: setFields,
        $push: {
          statusHistory: {
            status: params.statusLabel,
            note: params.statusNote,
            updatedBy: params.updatedBy,
            createdAt: now,
          },
        } as never,
      },
      { session, returnDocument: "before" },
    );

    if (!orderDoc) {
      return { restored: false };
    }

    const orderNumber = String(orderDoc.orderNumber || params.orderId);
    const items = await db
      .collection("OrderItem")
      .find({ orderId: orderOid }, { session })
      .toArray();

    const variantCol = db.collection("ProductVariant");
    const inventoryLogCol = db.collection("InventoryLog");

    for (const item of items) {
      const qty = Number(item.quantity ?? 0);
      if (qty <= 0 || !item.variantId) continue;

      const updatedVariant = await variantCol.findOneAndUpdate(
        { _id: item.variantId },
        { $inc: { stock: qty }, $set: { updatedAt: now } },
        { session, returnDocument: "before" },
      );

      if (updatedVariant) {
        const prevStock = Number(updatedVariant.stock ?? 0);
        await inventoryLogCol.insertOne(
          {
            variantId: item.variantId,
            delta: qty,
            previousStock: prevStock,
            newStock: prevStock + qty,
            reason: params.reason,
            referenceId: orderNumber,
            createdAt: now,
          },
          { session },
        );
      }
    }

    if (orderDoc.couponCode) {
      await db.collection("Coupon").updateOne(
        { code: String(orderDoc.couponCode), usedCount: { $gt: 0 } },
        { $inc: { usedCount: -1 }, $set: { updatedAt: now } },
        { session },
      );
    }

    return { restored: true, orderNumber };
  });
}
