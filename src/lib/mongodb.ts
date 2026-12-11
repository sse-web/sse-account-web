import { MongoClient, MongoClientOptions, Db, Document, ObjectId } from "mongodb";
import { attachDatabasePool } from "@vercel/functions";

const uri = (process.env.MONGODB_URI || "mongodb://127.0.0.1:27017").trim();
const dbName = (process.env.MONGODB_DB_NAME || "sse_accounts").trim();

declare global {
  // eslint-disable-next-line no-var
  var _sseAccountsMongoClient: MongoClient | undefined;
  // eslint-disable-next-line no-var
  var _sseAccountsMongoConnectPromise: Promise<MongoClient> | undefined;
}

const options: MongoClientOptions = {
  maxPoolSize: 10,
  minPoolSize: 0,
  maxIdleTimeMS: 10_000,
  serverSelectionTimeoutMS: 15_000,
  connectTimeoutMS: 10_000,
  socketTimeoutMS: 30_000,
  appName: "SSE-Accounts-SSO",
};

function createClient(): MongoClient {
  const client = new MongoClient(uri, options);
  attachDatabasePool(client);
  return client;
}

export const mongoClient: MongoClient =
  globalThis._sseAccountsMongoClient ??
  (globalThis._sseAccountsMongoClient = createClient());

export async function getMongoClient(): Promise<MongoClient> {
  if (!process.env.MONGODB_URI || !process.env.MONGODB_URI.trim()) {
    throw new Error("MONGODB_URI is not set in environment variables.");
  }
  if (!globalThis._sseAccountsMongoConnectPromise) {
    globalThis._sseAccountsMongoConnectPromise = mongoClient
      .connect()
      .catch((err) => {
        globalThis._sseAccountsMongoConnectPromise = undefined;
        throw err;
      });
  }
  return globalThis._sseAccountsMongoConnectPromise;
}

export function getDbSync(): Db {
  return mongoClient.db(dbName);
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(dbName);
}

export function userIdFilter(
  ...rawIds: Array<string | ObjectId | null | undefined>
): { $in: Array<string | ObjectId> } {
  const seen = new Set<string>();
  const values: Array<string | ObjectId> = [];

  for (const raw of rawIds) {
    if (!raw) continue;
    const str =
      typeof raw === "string"
        ? raw.trim()
        : typeof raw.toHexString === "function"
          ? raw.toHexString()
          : String(raw);
    if (!str) continue;
    if (!seen.has(`s:${str}`)) {
      seen.add(`s:${str}`);
      values.push(str);
    }
    if (ObjectId.isValid(str) && !seen.has(`o:${str}`)) {
      seen.add(`o:${str}`);
      values.push(new ObjectId(str));
    }
  }
  return { $in: values };
}

export function userDocMatch(userId: string) {
  return {
    $or: [{ _id: userIdFilter(userId) }, { id: userId }],
  };
}

let coreIndexesInitialized = false;

function ensureCoreIndexesBackground(db: Db): void {
  if (coreIndexesInitialized) return;
  coreIndexesInitialized = true;
  void Promise.all([
    db.collection("user").createIndex({ id: 1 }).catch(() => {}),
    db.collection("user").createIndex({ username: 1 }).catch(() => {}),
    db.collection("session").createIndex({ userId: 1 }).catch(() => {}),
    db.collection("account").createIndex({ userId: 1 }).catch(() => {}),
    db.collection("account").createIndex({ providerId: 1, accountId: 1 }).catch(() => {}),
    db.collection("twoFactor").createIndex({ userId: 1 }).catch(() => {}),
    db.collection("passkey").createIndex({ userId: 1 }).catch(() => {}),
    db.collection("oauthClient").createIndex({ clientId: 1 }).catch(() => {}),
    db.collection("oauthConsent").createIndex({ userId: 1 }).catch(() => {}),
    db.collection("oauthConsent").createIndex({ clientId: 1 }).catch(() => {}),
    db.collection("oauthAccessToken").createIndex({ userId: 1 }).catch(() => {}),
    db.collection("oauthAccessToken").createIndex({ clientId: 1 }).catch(() => {}),
    db.collection("oauthRefreshToken").createIndex({ userId: 1 }).catch(() => {}),
    db.collection("oauthRefreshToken").createIndex({ clientId: 1 }).catch(() => {}),
    db.collection("security_logs").createIndex({ userId: 1, createdAt: -1 }).catch(() => {}),
    db.collection("email_api_logs").createIndex({ clientId: 1, createdAt: -1 }).catch(() => {}),
    db.collection("sse_brand_requests").createIndex({ userId: 1, createdAt: -1 }).catch(() => {}),
    db.collection("sse_brand_requests").createIndex({ status: 1, createdAt: -1 }).catch(() => {}),
  ]);
}

export async function getAuthCollections() {
  const db = await getDb();
  ensureCoreIndexesBackground(db);
  return {
    db,
    users: db.collection<Document>("user"),
    accounts: db.collection<Document>("account"),
    sessions: db.collection<Document>("session"),
    twoFactors: db.collection<Document>("twoFactor"),
    passkeys: db.collection<Document>("passkey"),
    deviceCodes: db.collection<Document>("deviceCode"),
    oauthClients: db.collection<Document>("oauthClient"),
    oauthConsents: db.collection<Document>("oauthConsent"),
    oauthAccessTokens: db.collection<Document>("oauthAccessToken"),
    oauthRefreshTokens: db.collection<Document>("oauthRefreshToken"),
    roles: db.collection<Document>("roles"),
    badges: db.collection<Document>("badges"),
    oauthScopes: db.collection<Document>("oauth_scopes"),
    securityLogs: db.collection<Document>("security_logs"),
    emailClients: db.collection<Document>("email_clients"),
    emailApiLogs: db.collection<Document>("email_api_logs"),
    svgAssets: db.collection<Document>("svg_assets"),
    studioApps: db.collection<Document>("studio_apps"),
    sseBrandRequests: db.collection<Document>("sse_brand_requests"),
  };
}

export async function logSecurityEvent(event: {
  userId: string;
  action: string;
  title: string;
  detail?: string;
  status?: "info" | "success" | "warning";
}): Promise<void> {
  try {
    const { securityLogs } = await getAuthCollections();
    await securityLogs.insertOne({
      userId: event.userId,
      action: event.action,
      title: event.title,
      detail: event.detail || "",
      status: event.status || "info",
      createdAt: new Date(),
    });
  } catch {
    // non-fatal telemetry
  }
}

export function serializeDoc<T extends Record<string, unknown>>(doc: T): T {
  return JSON.parse(
    JSON.stringify(doc, (_key, value) => {
      if (
        value &&
        typeof value === "object" &&
        typeof value.toHexString === "function"
      ) {
        return value.toHexString();
      }
      return value;
    })
  );
}
