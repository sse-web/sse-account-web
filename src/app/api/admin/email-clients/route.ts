import { NextResponse } from "next/server";
import { z } from "zod";
import { getStrictAuthSession } from "@/lib/session";
import { getAuthCollections } from "@/lib/mongodb";
import { canManageEmailClients } from "@/lib/roles";
import {
  generateEmailClientCredentials,
  hashEmailSecret,
  listRecentEmailApiLogs,
  recordEmailApiDelivery,
  serializeEmailClient,
} from "@/lib/email-clients";
import {
  buildAppEmailHtml,
  getEmailProviderName,
  getResolvedSenderPreview,
  isEmailProviderConfigured,
  sanitizeSenderDisplayName,
  sendAppEmail,
} from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

const createSchema = z.object({
  action: z.literal("create").optional().default("create"),
  name: z.string().trim().min(2, "App name must be at least 2 characters.").max(60),
  fromName: z
    .string()
    .trim()
    .min(2, "Sender From name must be at least 2 characters.")
    .max(60)
    .optional(),
  description: z.string().trim().max(240).optional().default(""),
  replyTo: z.string().trim().email().optional().or(z.literal("")),
  hourlyLimit: z.number().int().min(10).max(5000).optional().default(200),
});

const testSendSchema = z.object({
  action: z.literal("test"),
  clientId: z.string().trim().min(1),
  to: z.string().trim().email("Enter a valid test recipient email."),
});

const patchSchema = z.object({
  clientId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(60).optional(),
  fromName: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  replyTo: z.string().trim().email().optional().or(z.literal("")),
  hourlyLimit: z.number().int().min(10).max(5000).optional(),
  enabled: z.boolean().optional(),
  rotate_secret: z.boolean().optional(),
});

export async function GET() {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canManageEmailClients(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const { emailClients } = await getAuthCollections();
  const [docs, logs] = await Promise.all([
    emailClients.find({}).sort({ createdAt: -1 }).toArray(),
    listRecentEmailApiLogs(30),
  ]);

  return NextResponse.json(
    {
      clients: docs.map(serializeEmailClient),
      logs,
      mailStatus: {
        configured: isEmailProviderConfigured(),
        provider: getEmailProviderName(),
        sampleFrom: getResolvedSenderPreview("SSE Vault").activeFrom,
      },
    },
    { status: 200, headers: NO_CACHE }
  );
}

export async function POST(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canManageEmailClients(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const body = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_CACHE });
  }

  // Test Send from Developers UI
  if (body.action === "test") {
    const parsedTest = testSendSchema.safeParse(body);
    if (!parsedTest.success) {
      return NextResponse.json(
        { error: parsedTest.error.issues[0]?.message || "Invalid test payload." },
        { status: 400, headers: NO_CACHE }
      );
    }

    const { emailClients } = await getAuthCollections();
    const doc = await emailClients.findOne({ clientId: parsedTest.data.clientId });
    if (!doc) {
      return NextResponse.json({ error: "Email client not found." }, { status: 404, headers: NO_CACHE });
    }
    const client = serializeEmailClient(doc);
    const subject = `Test Email from ${client.fromName}`;
    const html = buildAppEmailHtml({
      appName: client.fromName,
      template: {
        heading: `${client.fromName} Email API Connected`,
        message: `This is a live test email sent from SSE Accounts /api/email using the "${client.name}" client credentials.\n\nSender header: ${client.fromPreview}`,
        footer: `Sent by ${ctx.name} (${ctx.email}) from SSE Accounts Developer Portal.`,
      },
    });

    const result = await sendAppEmail({
      fromName: client.fromName,
      to: [parsedTest.data.to],
      subject,
      html,
      replyTo: client.replyTo,
      purpose: "api:test",
    });

    await recordEmailApiDelivery({
      clientId: client.clientId,
      clientName: client.name,
      from: result.from,
      to: [parsedTest.data.to],
      subject,
      tag: "test",
      ok: result.ok,
      provider: result.provider,
      messageId: result.messageId,
      error: result.error,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error, hint: result.hint },
        { status: 502, headers: NO_CACHE }
      );
    }

    return NextResponse.json(
      { ok: true, from: result.from, provider: result.provider, id: result.messageId },
      { status: 200, headers: NO_CACHE }
    );
  }

  // Create new Email Client
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid email client data." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const d = parsed.data;
  const { clientId, clientSecret } = generateEmailClientCredentials();
  const { secretHash, secretSalt } = hashEmailSecret(clientSecret);
  const fromName = sanitizeSenderDisplayName(d.fromName || d.name);
  const now = new Date();

  const { emailClients } = await getAuthCollections();
  const insertDoc = {
    clientId,
    secretHash,
    secretSalt,
    name: d.name.trim(),
    fromName,
    description: d.description.trim(),
    replyTo: d.replyTo ? d.replyTo.trim() : null,
    enabled: true,
    hourlyLimit: d.hourlyLimit,
    sentCount: 0,
    lastUsedAt: null,
    createdByUserId: ctx.userId,
    createdAt: now,
    updatedAt: now,
  };

  const inserted = await emailClients.insertOne(insertDoc);
  const created = await emailClients.findOne({ _id: inserted.insertedId });

  return NextResponse.json(
    {
      ok: true,
      client: created ? serializeEmailClient(created) : null,
      credentials: {
        client_id: clientId,
        client_secret: clientSecret,
      },
    },
    { status: 201, headers: NO_CACHE }
  );
}

export async function PATCH(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canManageEmailClients(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const d = parsed.data;
  const { emailClients } = await getAuthCollections();
  const existing = await emailClients.findOne({ clientId: d.clientId });
  if (!existing) {
    return NextResponse.json({ error: "Email client not found." }, { status: 404, headers: NO_CACHE });
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (d.name !== undefined) updates.name = d.name.trim();
  if (d.fromName !== undefined) updates.fromName = sanitizeSenderDisplayName(d.fromName);
  if (d.description !== undefined) updates.description = d.description.trim();
  if (d.replyTo !== undefined) updates.replyTo = d.replyTo.trim() || null;
  if (d.hourlyLimit !== undefined) updates.hourlyLimit = d.hourlyLimit;
  if (d.enabled !== undefined) updates.enabled = d.enabled;

  let newSecret: string | null = null;
  if (d.rotate_secret) {
    const creds = generateEmailClientCredentials();
    newSecret = creds.clientSecret;
    const { secretHash, secretSalt } = hashEmailSecret(newSecret);
    updates.secretHash = secretHash;
    updates.secretSalt = secretSalt;
  }

  await emailClients.updateOne({ clientId: d.clientId }, { $set: updates });
  const updated = await emailClients.findOne({ clientId: d.clientId });

  return NextResponse.json(
    {
      ok: true,
      client: updated ? serializeEmailClient(updated) : null,
      client_id: d.clientId,
      client_secret: newSecret,
    },
    { status: 200, headers: NO_CACHE }
  );
}

export async function DELETE(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canManageEmailClients(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const { searchParams } = new URL(req.url);
  const clientId = (searchParams.get("clientId") || "").trim();
  if (!clientId) {
    return NextResponse.json({ error: "clientId is required." }, { status: 400, headers: NO_CACHE });
  }

  const { emailClients } = await getAuthCollections();
  await emailClients.deleteOne({ clientId });
  return NextResponse.json({ ok: true }, { status: 200, headers: NO_CACHE });
}
