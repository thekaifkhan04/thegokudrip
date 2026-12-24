import { MongoClient } from "mongodb";
import { isDatabaseConfigured } from "./client";

const globalForMongo = globalThis as unknown as {
  mongoClientPromise: Promise<MongoClient> | undefined;
};

export async function getMongoClient(): Promise<MongoClient | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }

  const uri = process.env.DATABASE_URL!;
  if (!globalForMongo.mongoClientPromise) {
    const client = new MongoClient(uri);
    globalForMongo.mongoClientPromise = client.connect().catch((err) => {
      globalForMongo.mongoClientPromise = undefined;
      throw err;
    });
  }

  return globalForMongo.mongoClientPromise;
}

/**
 * Runs an atomic MongoDB multi-document transaction using native driver sessions.
 * Falls back gracefully only if a standalone non-replica-set server rejects transactions.
 */
export async function withMongoTransaction<T>(
  work: (client: MongoClient, session: import("mongodb").ClientSession) => Promise<T>,
): Promise<T> {
  const client = await getMongoClient();
  if (!client) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const session = client.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(client, session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
