import { after, NextResponse } from "next/server";
import { z } from "zod";
import {
  authenticateEmailClient,
  extractEmailApiCredentials,
  recordEmailApiDelivery,
} from "@/lib/email-clients";
import {
  buildAppEmailHtml,
  getEmailProviderName,
  sendAppEmail,
} from "@/lib/mailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

const templateSchema = z.object({
  heading: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(6000),
  code: z.string().trim().max(32).optional(),
  actionLabel: z.string().trim().max(60).optional(),
  actionUrl: z.string().url().max(600).optional(),
  footer: z.string().trim().max(240).optional(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});

const sendEmailSchema = z.object({
  clientId: z.string().trim().optional(),
  clientSecret: z.string().trim().optional(),
  to: z.union([
    z.string().trim().email("Recipient must be a valid email address."),
    z
      .array(z.string().trim().email("Each recipient must be a valid email address."))
      .min(1, "At least one recipient email is required.")
      .max(10, "Maximum 10 recipients per request."),
  ]),
  subject: z.string().trim().min(1, "Subject is required.").max(200),
  html: z.string().max(100_000).optional(),
  text: z.string().max(30_000).optional(),
  template: templateSchema.optional(),
  replyTo: z.string().trim().email().optional().or(z.literal("")),
  tag: z.string().trim().max(60).optional().default("general"),
});

/**
 * GET /api/email
 * Authenticates the caller's Client ID + Client Secret and returns sender info & quota status.
 */
export async function GET(req: Request) {
  const creds = extractEmailApiCredentials(req);
  if (!creds) {
    return NextResponse.json(
      {
        error:
          "Missing Client ID & Client Secret. Send x-client-id and x-client-secret headers (or HTTP Basic Auth).",
      },
      { status: 401, headers: NO_CACHE }
    );
  }

  const authRes = await authenticateEmailClient(creds);
  if (!authRes.ok) {
    return NextResponse.json(
      { error: authRes.error },
      { status: authRes.status, headers: NO_CACHE }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      provider: getEmailProviderName(),
      client: {
        clientId: authRes.client.clientId,
        name: authRes.client.name,
        fromName: authRes.client.fromName,
        from: authRes.client.fromPreview,
        hourlyLimit: authRes.client.hourlyLimit,
        usedLastHour: authRes.usedLastHour,
      },
    },
    { status: 200, headers: NO_CACHE }
  );
}

/**
 * POST /api/email
 * Central email gateway for SSE Vault, SSE Tournament, SSE Nexus, and other first-party apps.
 * Automatically replaces the `From` display name with the authenticated client's registered `fromName`.
 */
export async function POST(req: Request) {
  const rawBody = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!rawBody || typeof rawBody !== "object") {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const creds = extractEmailApiCredentials(req, rawBody);
  if (!creds) {
    return NextResponse.json(
      {
        error:
          "Authentication required. Provide x-client-id & x-client-secret headers or HTTP Basic Auth.",
      },
      { status: 401, headers: NO_CACHE }
    );
  }

  const authRes = await authenticateEmailClient(creds);
  if (!authRes.ok) {
    return NextResponse.json(
      { error: authRes.error },
      { status: authRes.status, headers: NO_CACHE }
    );
  }

  const parsed = sendEmailSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Invalid email payload.",
        details: parsed.error.issues,
      },
      { status: 400, headers: NO_CACHE }
    );
  }

  const d = parsed.data;
  if (!d.html?.trim() && !d.text?.trim() && !d.template) {
    return NextResponse.json(
      { error: "Provide at least one of: html, text, or template." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const recipients = Array.isArray(d.to) ? d.to : [d.to];
  const html =
    d.html?.trim() ||
    (d.template
      ? buildAppEmailHtml({
          appName: authRes.client.fromName,
          template: d.template,
        })
      : undefined);

  const text =
    d.text?.trim() ||
    (d.template
      ? `${d.template.heading}\n\n${d.template.message}${d.template.code ? `\n\nCode: ${d.template.code}` : ""}${d.template.actionUrl ? `\n\n${d.template.actionLabel || "Open"}: ${d.template.actionUrl}` : ""}\n\n— ${authRes.client.fromName}`
      : undefined);

  const result = await sendAppEmail({
    fromName: authRes.client.fromName,
    to: recipients,
    subject: d.subject,
    html,
    text,
    replyTo: d.replyTo || authRes.client.replyTo || null,
    purpose: `api:${d.tag || "general"}`,
  });

  after(() =>
    recordEmailApiDelivery({
      clientId: authRes.client.clientId,
      clientName: authRes.client.name,
      from: result.from,
      to: recipients,
      subject: d.subject,
      tag: d.tag || "general",
      ok: result.ok,
      provider: result.provider,
      messageId: result.messageId,
      error: result.error,
    })
  );

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error || "Email delivery failed.",
        hint: result.hint,
        provider: result.provider,
      },
      { status: 502, headers: NO_CACHE }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      id: result.messageId,
      provider: result.provider,
      from: result.from,
      to: recipients,
      client: authRes.client.name,
    },
    { status: 200, headers: NO_CACHE }
  );
}
