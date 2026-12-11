import crypto from "crypto";
import type { Document } from "mongodb";
import { getAuthCollections, serializeDoc } from "./mongodb";
import { getResolvedSenderPreview, sanitizeSenderDisplayName } from "./mailer";

export const EMAIL_LOG_RETENTION_SECONDS = 7 * 24 * 60 * 60; // 7 days auto-cleanup

export interface EmailClientDTO {
  id: string;
  clientId: string;
  name: string;
  fromName: string;
  fromPreview: string;
  description: string;
  replyTo: string | null;
  enabled: boolean;
  hourlyLimit: number;
  sentCount: number;
  lastUsedAt: string | null;
  createdByUserId: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface EmailApiLogDTO {
  id: string;
  clientId: string;
  clientName: string;
  from: string;
  to: string[];
  subject: string;
  tag: string;
  ok: boolean;
  provider: string;
  messageId: string | null;
  error: string | null;
  createdAt: string;
}

export function generateEmailClientCredentials(): {
  clientId: string;
  clientSecret: string;
} {
  const clientId = `sse_mail_${crypto.randomBytes(12).toString("hex")}`;
  const clientSecret = `sse_msec_${crypto.randomBytes(32).toString("base64url")}`;
  return { clientId, clientSecret };
}

export function hashEmailSecret(secret: string): {
  secretHash: string;
  secretSalt: string;
} {
  const secretSalt = crypto.randomBytes(16).toString("hex");
  const secretHash = crypto.scryptSync(secret, secretSalt, 64).toString("hex");
  return { secretHash, secretSalt };
}

export function verifyEmailSecret(
  secret: string,
  expectedHash: string,
  salt: string
): boolean {
  try {
    const derived = crypto.scryptSync(secret, salt, 64);
    const expected = Buffer.from(expectedHash, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function serializeEmailClient(doc: Document): EmailClientDTO {
  const fromName = sanitizeSenderDisplayName(
    String(doc.fromName || doc.name || "SSE Accounts")
  );
  return serializeDoc({
    id: String(doc._id),
    clientId: String(doc.clientId || ""),
    name: String(doc.name || fromName),
    fromName,
    fromPreview: getResolvedSenderPreview(fromName).activeFrom,
    description: String(doc.description || ""),
    replyTo:
      typeof doc.replyTo === "string" && doc.replyTo.trim()
        ? doc.replyTo.trim()
        : null,
    enabled: doc.enabled !== false,
    hourlyLimit: Number(doc.hourlyLimit || 200),
    sentCount: Number(doc.sentCount || 0),
    lastUsedAt: doc.lastUsedAt
      ? new Date(doc.lastUsedAt as string | Date).toISOString()
      : null,
    createdByUserId:
      typeof doc.createdByUserId === "string" ? doc.createdByUserId : null,
    createdAt: doc.createdAt
      ? new Date(doc.createdAt as string | Date).toISOString()
      : null,
    updatedAt: doc.updatedAt
      ? new Date(doc.updatedAt as string | Date).toISOString()
      : null,
  });
}

let emailLogTtlPromise: Promise<void> | null = null;

async function ensureEmailLogTtlIndex(): Promise<void> {
  if (!emailLogTtlPromise) {
    emailLogTtlPromise = (async () => {
      try {
        const { emailApiLogs, emailClients } = await getAuthCollections();
        await Promise.all([
          emailApiLogs
            .createIndex(
              { createdAt: 1 },
              {
                name: "email_api_logs_ttl_7d",
                expireAfterSeconds: EMAIL_LOG_RETENTION_SECONDS,
              }
            )
            .catch(() => {}),
          emailApiLogs
            .createIndex(
              { clientId: 1, createdAt: -1 },
              { name: "email_api_logs_client_created" }
            )
            .catch(() => {}),
          emailClients
            .createIndex(
              { clientId: 1 },
              { name: "email_clients_clientId_unique", unique: true }
            )
            .catch(() => {}),
        ]);
      } catch {
        /* index may already exist */
      }
    })();
  }
  await emailLogTtlPromise;
}

export function extractEmailApiCredentials(
  req: Request,
  body?: Record<string, unknown> | null
): { clientId: string; clientSecret: string } | null {
  // 1. x-client-id + x-client-secret headers
  const hId = (req.headers.get("x-client-id") || "").trim();
  const hSec = (req.headers.get("x-client-secret") || "").trim();
  if (hId && hSec) {
    return { clientId: hId, clientSecret: hSec };
  }

  // 2. Authorization: Basic base64(clientId:clientSecret)
  const authHeader = (req.headers.get("authorization") || "").trim();
  if (authHeader.toLowerCase().startsWith("basic ")) {
    try {
      const decoded = Buffer.from(authHeader.slice(6).trim(), "base64").toString(
        "utf8"
      );
      const colonIdx = decoded.indexOf(":");
      if (colonIdx > 0) {
        const id = decoded.slice(0, colonIdx).trim();
        const sec = decoded.slice(colonIdx + 1).trim();
        if (id && sec) return { clientId: id, clientSecret: sec };
      }
    } catch {
      /* ignore malformed basic header */
    }
  }

  // 3. Optional JSON body credentials
  if (
    body &&
    typeof body.clientId === "string" &&
    typeof body.clientSecret === "string" &&
    body.clientId.trim() &&
    body.clientSecret.trim()
  ) {
    return {
      clientId: body.clientId.trim(),
      clientSecret: body.clientSecret.trim(),
    };
  }

  return null;
}

export async function authenticateEmailClient(params: {
  clientId: string;
  clientSecret: string;
}): Promise<
  | { ok: true; client: EmailClientDTO; usedLastHour: number }
  | { ok: false; status: number; error: string }
> {
  await ensureEmailLogTtlIndex();
  const { emailClients, emailApiLogs } = await getAuthCollections();
  const doc = await emailClients.findOne({ clientId: params.clientId });

  if (!doc || !doc.secretHash || !doc.secretSalt) {
    return { ok: false, status: 401, error: "Invalid email client credentials." };
  }

  const valid = verifyEmailSecret(
    params.clientSecret,
    String(doc.secretHash),
    String(doc.secretSalt)
  );
  if (!valid) {
    return { ok: false, status: 401, error: "Invalid email client credentials." };
  }

  if (doc.enabled === false) {
    return {
      ok: false,
      status: 403,
      error: "This email client is currently disabled in SSE Accounts Developers.",
    };
  }

  const client = serializeEmailClient(doc);
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const usedLastHour = await emailApiLogs.countDocuments({
    clientId: client.clientId,
    createdAt: { $gte: oneHourAgo },
  });

  if (usedLastHour >= client.hourlyLimit) {
    return {
      ok: false,
      status: 429,
      error: `Hourly email limit (${client.hourlyLimit}/hr) reached for ${client.name}.`,
    };
  }

  return { ok: true, client, usedLastHour };
}

export async function recordEmailApiDelivery(entry: {
  clientId: string;
  clientName: string;
  from: string;
  to: string[];
  subject: string;
  tag: string;
  ok: boolean;
  provider: string;
  messageId: string | null;
  error: string | null;
}): Promise<void> {
  try {
    await ensureEmailLogTtlIndex();
    const { emailApiLogs, emailClients } = await getAuthCollections();
    const now = new Date();
    await Promise.all([
      emailApiLogs.insertOne({
        ...entry,
        createdAt: now,
      }),
      ...(entry.ok
        ? [
            emailClients.updateOne(
              { clientId: entry.clientId },
              { $inc: { sentCount: 1 }, $set: { lastUsedAt: now } }
            ),
          ]
        : []),
    ]);
  } catch {
    /* non-fatal */
  }
}

export async function listRecentEmailApiLogs(
  limit = 40
): Promise<EmailApiLogDTO[]> {
  await ensureEmailLogTtlIndex();
  const { emailApiLogs } = await getAuthCollections();
  const cutoff = new Date(Date.now() - EMAIL_LOG_RETENTION_SECONDS * 1000);
  const docs = await emailApiLogs
    .find({ createdAt: { $gte: cutoff } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return docs.map((d) => ({
    id: String(d._id),
    clientId: String(d.clientId || ""),
    clientName: String(d.clientName || ""),
    from: String(d.from || ""),
    to: Array.isArray(d.to) ? d.to.map(String) : [],
    subject: String(d.subject || ""),
    tag: String(d.tag || "general"),
    ok: Boolean(d.ok),
    provider: String(d.provider || "none"),
    messageId: typeof d.messageId === "string" ? d.messageId : null,
    error: typeof d.error === "string" ? d.error : null,
    createdAt: d.createdAt
      ? new Date(d.createdAt as string | Date).toISOString()
      : new Date().toISOString(),
  }));
}
