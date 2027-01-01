import "dotenv/config";
import { MongoClient } from "mongodb";

const LEGACY_RAZORPAY_FIELDS = [
  "razorpayEnabled",
  "razorpayMode",
  "razorpayKeyId",
  "razorpayKeySecret",
  "razorpayWebhookSecret",
] as const;

async function main() {
  const uri = process.env.DATABASE_URL?.trim();
  if (!uri) {
    throw new Error("DATABASE_URL is missing.");
  }

  const client = new MongoClient(uri);
  await client.connect();
  try {
    const db = client.db();
    const collection = db.collection("SiteSettings");
    const ordersCollection = db.collection("Order");
    const paymentsCollection = db.collection("Payment");

    const beforeDoc = await collection.findOne({ key: "default" });
    if (!beforeDoc) {
      console.log(JSON.stringify({ ok: true, skipped: true, reason: "SiteSettings default doc not found" }));
      return;
    }

    const beforeOrders = await ordersCollection.countDocuments();
    const beforePayments = await paymentsCollection.countDocuments();

    const presentLegacyFields = LEGACY_RAZORPAY_FIELDS.filter((field) => field in beforeDoc);
    const nonRazorpayKeysBefore = Object.keys(beforeDoc).filter(
      (k) => !LEGACY_RAZORPAY_FIELDS.includes(k as (typeof LEGACY_RAZORPAY_FIELDS)[number]),
    );

    if (presentLegacyFields.length > 0) {
      const unsetSpec = Object.fromEntries(presentLegacyFields.map((f) => [f, ""]));
      await collection.updateOne({ _id: beforeDoc._id }, { $unset: unsetSpec });
    }

    const afterDoc = await collection.findOne({ key: "default" });
    const remainingLegacyFields = afterDoc
      ? LEGACY_RAZORPAY_FIELDS.filter((field) => field in afterDoc)
      : [];
    const nonRazorpayKeysAfter = afterDoc
      ? Object.keys(afterDoc).filter(
          (k) => !LEGACY_RAZORPAY_FIELDS.includes(k as (typeof LEGACY_RAZORPAY_FIELDS)[number]),
        )
      : [];

    const afterOrders = await ordersCollection.countDocuments();
    const afterPayments = await paymentsCollection.countDocuments();

    console.log(
      JSON.stringify(
        {
          ok: remainingLegacyFields.length === 0,
          removedFields: presentLegacyFields,
          remainingLegacyFields,
          preservedSettingsFieldsCount: nonRazorpayKeysAfter.length,
          allNonRazorpayKeysPreserved:
            nonRazorpayKeysBefore.every((k) => nonRazorpayKeysAfter.includes(k)),
          ordersCountBefore: beforeOrders,
          ordersCountAfter: afterOrders,
          paymentsCountBefore: beforePayments,
          paymentsCountAfter: afterPayments,
        },
        null,
        2,
      ),
    );
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
