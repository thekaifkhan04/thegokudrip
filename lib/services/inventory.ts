import { prisma } from "@/lib/prisma/client";

export interface RestoreOrderInventoryParams {
  orderId: string;
  reason: string;
  nextPaymentStatus?: "FAILED" | "REFUNDED" | "PENDING";
  statusLabel: string;
  statusNote: string;
  updatedBy: string;
}

function isReplicaSetRequiredError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err && typeof err.code === "string" ? err.code : "";
  const msg = "message" in err && typeof err.message === "string" ? err.message : "";
  return code === "P2031" || /replica set/i.test(msg);
}

async function restoreOrderInventoryWithClient(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0] | typeof prisma,
  params: RestoreOrderInventoryParams,
): Promise<{ restored: boolean; orderNumber?: string }> {
  const now = new Date();
  const updateData: {
    fulfillmentStatus: "CANCELLED";
    paymentStatus?: "FAILED" | "REFUNDED" | "PENDING";
    statusHistory: {
      push: { status: string; note: string; updatedBy: string; createdAt: Date };
    };
  } = {
    fulfillmentStatus: "CANCELLED",
    statusHistory: {
      push: {
        status: params.statusLabel,
        note: params.statusNote,
        updatedBy: params.updatedBy,
        createdAt: now,
      },
    },
  };
  if (params.nextPaymentStatus) {
    updateData.paymentStatus = params.nextPaymentStatus;
  }

  const cancelled = await tx.order.updateMany({
    where: {
      id: params.orderId,
      fulfillmentStatus: { not: "CANCELLED" },
    },
    data: {
      fulfillmentStatus: "CANCELLED",
      ...(params.nextPaymentStatus ? { paymentStatus: params.nextPaymentStatus } : {}),
    },
  });

  if (cancelled.count !== 1) {
    return { restored: false };
  }

  const orderDoc = await tx.order.update({
    where: { id: params.orderId },
    data: {
      statusHistory: updateData.statusHistory,
    },
    include: { items: true },
  });

  const orderNumber = orderDoc.orderNumber || params.orderId;

  for (const item of orderDoc.items) {
    const qty = Number(item.quantity ?? 0);
    if (qty <= 0 || !item.variantId) continue;

    const updatedVariant = await tx.productVariant.update({
      where: { id: item.variantId },
      data: { stock: { increment: qty } },
      select: { stock: true },
    });

    const newStock = Number(updatedVariant.stock ?? 0);
    const prevStock = newStock - qty;

    await tx.inventoryLog.create({
      data: {
        variantId: item.variantId,
        delta: qty,
        previousStock: prevStock,
        newStock,
        reason: params.reason,
        referenceId: orderNumber,
      },
    });
  }

  if (orderDoc.couponCode) {
    await tx.coupon.updateMany({
      where: { code: orderDoc.couponCode, usedCount: { gt: 0 } },
      data: { usedCount: { decrement: 1 } },
    });
  }

  return { restored: true, orderNumber };
}

/**
 * Atomically cancels an order (guarded by fulfillmentStatus != CANCELLED so
 * stock is never double-restored) and restores variant stock + coupon usage.
 */
export async function restoreOrderInventory(
  params: RestoreOrderInventoryParams,
): Promise<{ restored: boolean; orderNumber?: string }> {
  try {
    return await prisma.$transaction(
      (tx) => restoreOrderInventoryWithClient(tx, params),
      { maxWait: 10000, timeout: 20000 },
    );
  } catch (err) {
    if (!isReplicaSetRequiredError(err)) {
      throw err;
    }
    return restoreOrderInventoryWithClient(prisma, params);
  }
}
