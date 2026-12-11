import { after, NextResponse } from "next/server";
import type { Document } from "mongodb";
import { z } from "zod";
import { getAuthSession, getStrictAuthSession } from "@/lib/session";
import {
  getAuthCollections,
  logSecurityEvent,
  serializeDoc,
  userIdFilter,
} from "@/lib/mongodb";
import { canApproveSseBranding, getEnvRoleConfig } from "@/lib/roles";
import {
  buildAppEmailHtml,
  isEmailProviderConfigured,
  sendAppEmail,
} from "@/lib/mailer";
import { SITE_SETTINGS } from "@/lib/site-settings";
import type { SseBrandingRequestDTO, SseBrandingRequestStatus } from "@/lib/sse-branding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "private, no-store" };

const createRequestSchema = z.object({
  requestedName: z.string().trim().max(64).optional().or(z.literal("")),
  requestedUsername: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^[a-zA-Z0-9._-]{3,32}$/.test(v),
      "Requested username must be 3–32 letters, numbers, ., _, or -."
    )
    .optional()
    .or(z.literal("")),
  requestedBio: z.string().trim().max(240).optional().or(z.literal("")),
  reason: z
    .string()
    .trim()
    .min(8, "Please explain briefly why you need permission to use SSE (at least 8 characters).")
    .max(400, "Reason must be 400 characters or fewer."),
});

function serializeRequestDoc(doc: Document): SseBrandingRequestDTO {
  const status: SseBrandingRequestStatus =
    doc.status === "approved" || doc.status === "rejected"
      ? doc.status
      : "pending";
  return serializeDoc({
    id: String(doc._id),
    userId: String(doc.userId || ""),
    userEmail: String(doc.userEmail || ""),
    currentName: String(doc.currentName || ""),
    currentUsername:
      typeof doc.currentUsername === "string" && doc.currentUsername
        ? doc.currentUsername
        : null,
    requestedName:
      typeof doc.requestedName === "string" && doc.requestedName
        ? doc.requestedName
        : null,
    requestedUsername:
      typeof doc.requestedUsername === "string" && doc.requestedUsername
        ? doc.requestedUsername
        : null,
    requestedBio:
      typeof doc.requestedBio === "string" && doc.requestedBio
        ? doc.requestedBio
        : null,
    reason: String(doc.reason || ""),
    status,
    reviewedBy: typeof doc.reviewedBy === "string" ? doc.reviewedBy : null,
    reviewerName:
      typeof doc.reviewerName === "string" ? doc.reviewerName : null,
    reviewNote: typeof doc.reviewNote === "string" ? doc.reviewNote : null,
    reviewedAt: doc.reviewedAt
      ? new Date(doc.reviewedAt as string | Date).toISOString()
      : null,
    createdAt: doc.createdAt
      ? new Date(doc.createdAt as string | Date).toISOString()
      : null,
    updatedAt: doc.updatedAt
      ? new Date(doc.updatedAt as string | Date).toISOString()
      : null,
  });
}

function getAppOrigin(): string {
  const raw = (
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    "https://sse-account.vercel.app"
  ).trim();
  return (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(/\/+$/, "");
}

export async function GET() {
  const ctx = await getAuthSession();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE });
  }

  const { sseBrandRequests } = await getAuthCollections();
  const docs = await sseBrandRequests
    .find({ userId: userIdFilter(ctx.userId) })
    .sort({ createdAt: -1 })
    .limit(10)
    .toArray();

  const requests = docs.map(serializeRequestDoc);
  return NextResponse.json(
    {
      canUseSseBranding: ctx.canUseSseBranding,
      isOwnerOrHead: canApproveSseBranding(ctx),
      latestRequest: requests[0] || null,
      requests,
    },
    { status: 200, headers: NO_CACHE }
  );
}

export async function POST(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE });
  }

  if (ctx.canUseSseBranding) {
    return NextResponse.json(
      { error: "Your account already has permission to use SSE in profile fields." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const { sseBrandRequests } = await getAuthCollections();
  const existingPending = await sseBrandRequests.findOne({
    userId: userIdFilter(ctx.userId),
    status: "pending",
  });
  if (existingPending) {
    return NextResponse.json(
      {
        error:
          "You already have a pending SSE branding request awaiting Owner review.",
      },
      { status: 409, headers: NO_CACHE }
    );
  }

  const now = new Date();
  const requestedName = parsed.data.requestedName?.trim() || null;
  const requestedUsername = parsed.data.requestedUsername?.trim()
    ? parsed.data.requestedUsername.trim().toLowerCase()
    : null;
  const requestedBio = parsed.data.requestedBio?.trim() || null;

  const doc = {
    userId: ctx.userId,
    userEmail: ctx.email,
    currentName: ctx.name,
    currentUsername: ctx.username,
    requestedName,
    requestedUsername,
    requestedBio,
    reason: parsed.data.reason.trim(),
    status: "pending" as const,
    reviewedBy: null,
    reviewerName: null,
    reviewNote: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const inserted = await sseBrandRequests.insertOne(doc);

  after(async () => {
    await logSecurityEvent({
      userId: ctx.userId,
      action: "sse_branding_requested",
      title: "Requested SSE Branding Permission",
      detail: `Submitted request to Owner${requestedUsername ? ` (@${requestedUsername})` : ""}`,
      status: "info",
    });

    const ownerEmails = Array.from(
      new Set([
        ...(process.env.OWNER_EMAIL
          ? process.env.OWNER_EMAIL.split(",").map((e) => e.trim().toLowerCase())
          : []),
        ...Array.from(getEnvRoleConfig().adminEmails),
      ])
    ).filter((e) => e && !e.endsWith(".sse-world.local"));

    if (ownerEmails.length > 0 && isEmailProviderConfigured()) {
      const details = [
        `Account: ${ctx.name} (${ctx.email})`,
        requestedName ? `Requested Display Name: ${requestedName}` : null,
        requestedUsername ? `Requested Username: @${requestedUsername}` : null,
        requestedBio ? `Requested Bio: ${requestedBio}` : null,
        `Reason: ${doc.reason}`,
      ]
        .filter(Boolean)
        .join("\n");

      const html = buildAppEmailHtml({
        appName: SITE_SETTINGS.siteName,
        template: {
          heading: "New SSE Branding Permission Request",
          message: `A user has requested Owner approval to use "SSE" in their profile.\n\n${details}`,
          actionLabel: "Review Request in Admin Panel",
          actionUrl: `${getAppOrigin()}/admin/users`,
          accentColor: "#6366f1",
        },
      });

      await sendAppEmail({
        fromName: SITE_SETTINGS.siteName,
        to: ownerEmails.slice(0, 5),
        subject: `${SITE_SETTINGS.siteName}: SSE Permission Request from ${ctx.name}`,
        html,
        purpose: "owner:sse-branding-request",
      }).catch(() => {});
    }
  });

  return NextResponse.json(
    {
      ok: true,
      request: serializeRequestDoc({ _id: inserted.insertedId, ...doc }),
    },
    { status: 201, headers: NO_CACHE }
  );
}

export async function DELETE() {
  const ctx = await getStrictAuthSession();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_CACHE });
  }

  const { sseBrandRequests } = await getAuthCollections();
  const res = await sseBrandRequests.deleteMany({
    userId: userIdFilter(ctx.userId),
    status: "pending",
  });

  return NextResponse.json(
    { ok: true, deletedCount: res.deletedCount },
    { status: 200, headers: NO_CACHE }
  );
}
