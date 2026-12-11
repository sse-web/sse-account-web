import { after, NextResponse } from "next/server";
import { ObjectId, type Document, type Filter } from "mongodb";
import { z } from "zod";
import { getStrictAuthSession } from "@/lib/session";
import {
  getAuthCollections,
  logSecurityEvent,
  serializeDoc,
  userDocMatch,
  userIdFilter,
} from "@/lib/mongodb";
import { canApproveSseBranding } from "@/lib/roles";
import {
  buildAppEmailHtml,
  isEmailProviderConfigured,
  sendAppEmail,
} from "@/lib/mailer";
import { SITE_SETTINGS } from "@/lib/site-settings";
import type {
  SseBrandingRequestDTO,
  SseBrandingRequestStatus,
} from "@/lib/sse-branding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "private, no-store" };

const reviewSchema = z.object({
  requestId: z.string().trim().min(1),
  decision: z.enum(["approve", "reject"]),
  reviewNote: z.string().trim().max(240).optional().nullable(),
  applyRequestedProfile: z.boolean().optional().default(true),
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
  const ctx = await getStrictAuthSession();
  if (!ctx || !canApproveSseBranding(ctx)) {
    return NextResponse.json(
      { error: "Only the SSE Owner or Head can review SSE branding requests." },
      { status: 403, headers: NO_CACHE }
    );
  }

  const { sseBrandRequests } = await getAuthCollections();
  const docs = await sseBrandRequests
    .find({})
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  const requests = docs.map(serializeRequestDoc).sort((a, b) => {
    if (a.status === "pending" && b.status !== "pending") return -1;
    if (a.status !== "pending" && b.status === "pending") return 1;
    return (b.createdAt || "").localeCompare(a.createdAt || "");
  });

  const pendingCount = requests.filter((r) => r.status === "pending").length;
  return NextResponse.json(
    { requests, pendingCount },
    { status: 200, headers: NO_CACHE }
  );
}

export async function PATCH(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canApproveSseBranding(ctx)) {
    return NextResponse.json(
      { error: "Only the SSE Owner or Head can approve or reject SSE branding requests." },
      { status: 403, headers: NO_CACHE }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid review payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const { requestId, decision, reviewNote, applyRequestedProfile } = parsed.data;
  if (!ObjectId.isValid(requestId)) {
    return NextResponse.json(
      { error: "Invalid requestId." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const { sseBrandRequests, users } = await getAuthCollections();
  const reqDoc = await sseBrandRequests.findOne({ _id: new ObjectId(requestId) });
  if (!reqDoc) {
    return NextResponse.json(
      { error: "SSE branding request not found." },
      { status: 404, headers: NO_CACHE }
    );
  }

  const now = new Date();
  const targetUserId = String(reqDoc.userId || "");
  const cleanNote = (reviewNote || "").trim() || null;
  let appliedFields: string[] = [];
  let usernameSkipped = false;

  if (decision === "approve") {
    const userUpdates: Record<string, unknown> = {
      sseBrandingAllowed: true,
      sseBrandingApprovedAt: now,
      sseBrandingApprovedBy: ctx.userId,
      updatedAt: now,
    };

    if (applyRequestedProfile) {
      if (
        typeof reqDoc.requestedName === "string" &&
        reqDoc.requestedName.trim().length >= 2
      ) {
        userUpdates.name = reqDoc.requestedName.trim();
        appliedFields.push("name");
      }
      if (
        typeof reqDoc.requestedUsername === "string" &&
        /^[a-zA-Z0-9._-]{3,32}$/.test(reqDoc.requestedUsername.trim())
      ) {
        const cleanU = reqDoc.requestedUsername.trim().toLowerCase();
        const taken = await users.findOne({
          username: cleanU,
          _id: { $nin: userIdFilter(targetUserId).$in },
          id: { $ne: targetUserId },
        } as unknown as Filter<Document>);
        if (!taken) {
          userUpdates.username = cleanU;
          appliedFields.push("username");
        } else {
          usernameSkipped = true;
        }
      }
      if (typeof reqDoc.requestedBio === "string" && reqDoc.requestedBio.trim()) {
        userUpdates.bio = reqDoc.requestedBio.trim();
        appliedFields.push("bio");
      }
    }

    await Promise.all([
      users.updateOne(
        userDocMatch(targetUserId) as unknown as Filter<Document>,
        { $set: userUpdates }
      ),
      sseBrandRequests.updateOne(
        { _id: reqDoc._id },
        {
          $set: {
            status: "approved",
            reviewedBy: ctx.userId,
            reviewerName: ctx.name,
            reviewNote: cleanNote,
            reviewedAt: now,
            updatedAt: now,
          },
        }
      ),
    ]);
  } else {
    await sseBrandRequests.updateOne(
      { _id: reqDoc._id },
      {
        $set: {
          status: "rejected",
          reviewedBy: ctx.userId,
          reviewerName: ctx.name,
          reviewNote: cleanNote,
          reviewedAt: now,
          updatedAt: now,
        },
      }
    );
  }

  after(async () => {
    await logSecurityEvent({
      userId: targetUserId,
      action:
        decision === "approve"
          ? "sse_branding_approved"
          : "sse_branding_rejected",
      title:
        decision === "approve"
          ? "SSE Branding Permission Approved"
          : "SSE Branding Permission Declined",
      detail:
        decision === "approve"
          ? `Approved by ${ctx.name}${cleanNote ? ` · ${cleanNote}` : ""}`
          : `Declined by ${ctx.name}${cleanNote ? ` · ${cleanNote}` : ""}`,
      status: decision === "approve" ? "success" : "warning",
    });

    const userEmail =
      typeof reqDoc.userEmail === "string" ? reqDoc.userEmail : "";
    if (
      userEmail &&
      !userEmail.endsWith(".sse-world.local") &&
      isEmailProviderConfigured()
    ) {
      const html = buildAppEmailHtml({
        appName: SITE_SETTINGS.siteName,
        template: {
          heading:
            decision === "approve"
              ? "SSE Branding Request Approved"
              : "SSE Branding Request Declined",
          message:
            decision === "approve"
              ? `Hi ${String(reqDoc.currentName || "there")},\n\nThe SSE Owner (${ctx.name}) has approved your request to use "SSE" in your profile.${appliedFields.length > 0 ? `\n\nUpdated fields: ${appliedFields.join(", ")}.` : ""}${cleanNote ? `\n\nOwner Note: ${cleanNote}` : ""}`
              : `Hi ${String(reqDoc.currentName || "there")},\n\nYour request to use "SSE" in your profile was declined by the SSE Owner (${ctx.name}).${cleanNote ? `\n\nOwner Note: ${cleanNote}` : ""}`,
          actionLabel: "Open Account Settings",
          actionUrl: `${getAppOrigin()}/account`,
          accentColor: decision === "approve" ? "#10b981" : "#f43f5e",
        },
      });
      await sendAppEmail({
        fromName: SITE_SETTINGS.siteName,
        to: [userEmail],
        subject:
          decision === "approve"
            ? `${SITE_SETTINGS.siteName}: Your SSE Branding Request Was Approved`
            : `${SITE_SETTINGS.siteName}: Update on Your SSE Branding Request`,
        html,
        purpose: `account:sse-branding-${decision}`,
      }).catch(() => {});
    }
  });

  return NextResponse.json(
    { ok: true, decision, appliedFields, usernameSkipped },
    { status: 200, headers: NO_CACHE }
  );
}
