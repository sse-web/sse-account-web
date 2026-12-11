import { after, NextResponse } from "next/server";
import type { Document, Filter } from "mongodb";
import { z } from "zod";
import { getStrictAuthSession } from "@/lib/session";
import {
  getAuthCollections,
  logSecurityEvent,
  userDocMatch,
  userIdFilter,
} from "@/lib/mongodb";
import {
  buildAppEmailHtml,
  isEmailProviderConfigured,
  sendAppEmail,
} from "@/lib/mailer";
import { SITE_SETTINGS } from "@/lib/site-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GRACE_DAYS = 14;

const deleteSchema = z.object({
  mode: z.enum(["schedule", "cancel", "immediate"]).optional().default("schedule"),
  confirmEmail: z.string().trim().email().optional(),
  reason: z.string().trim().max(240).optional(),
});

export async function POST(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (ctx.impersonation?.active) {
    return NextResponse.json(
      { error: "Account deletion cannot be performed while impersonating a user." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid deletion request." },
      { status: 400 }
    );
  }

  const { mode, confirmEmail, reason } = parsed.data;
  const {
    users,
    accounts,
    sessions,
    twoFactors,
    passkeys,
    oauthConsents,
    oauthAccessTokens,
    oauthRefreshTokens,
    securityLogs,
  } = await getAuthCollections();

  if (mode === "cancel") {
    await users.updateOne(
      userDocMatch(ctx.userId) as unknown as Filter<Document>,
      {
        $unset: { scheduledDeletion: "" },
        $set: { updatedAt: new Date() },
      }
    );
    after(() =>
      logSecurityEvent({
        userId: ctx.userId,
        action: "deletion_cancelled",
        title: "Cancelled Scheduled Deletion",
        detail: "Your SSE account will remain active.",
        status: "success",
      })
    );
    return NextResponse.json({ ok: true, mode: "cancel" });
  }

  if (
    !confirmEmail ||
    confirmEmail.toLowerCase() !== ctx.email.toLowerCase()
  ) {
    return NextResponse.json(
      { error: "Please type your exact account email to confirm deletion." },
      { status: 400 }
    );
  }

  if (mode === "schedule") {
    const now = new Date();
    const deleteAfter = new Date(
      now.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000
    );
    await users.updateOne(
      userDocMatch(ctx.userId) as unknown as Filter<Document>,
      {
        $set: {
          scheduledDeletion: {
            scheduledAt: now,
            deleteAfter,
            reason: reason || null,
          },
          updatedAt: now,
        },
      }
    );

    after(async () => {
      await logSecurityEvent({
        userId: ctx.userId,
        action: "deletion_scheduled",
        title: "Account Scheduled for Deletion (14 Days)",
        detail: `Scheduled permanent removal after ${deleteAfter.toDateString()}. Sign back in anytime to cancel.`,
        status: "warning",
      });

      if (
        ctx.email &&
        !ctx.email.endsWith(".sse-world.local") &&
        isEmailProviderConfigured()
      ) {
        const html = buildAppEmailHtml({
          appName: SITE_SETTINGS.siteName,
          template: {
            heading: "Account Deletion Scheduled (14-Day Grace Period)",
            message: `Hi ${ctx.name},

Your ${SITE_SETTINGS.siteName} profile is scheduled for permanent deletion on ${deleteAfter.toUTCString()}.

Changed your mind? Simply sign back into ${SITE_SETTINGS.siteName} before that date and your deletion request will be automatically cancelled.`,
            accentColor: "#f43f5e",
          },
        });
        await sendAppEmail({
          fromName: SITE_SETTINGS.siteName,
          to: [ctx.email],
          subject: `${SITE_SETTINGS.siteName}: Account Deletion Scheduled`,
          html,
          purpose: "account:deletion-scheduled",
        }).catch(() => {});
      }
    });

    return NextResponse.json({
      ok: true,
      mode: "schedule",
      deleteAfter: deleteAfter.toISOString(),
    });
  }

  // Immediate permanent delete
  const userDoc = await users.findOne(
    userDocMatch(ctx.userId) as unknown as Filter<Document>
  );
  const idMatch = {
    userId: userIdFilter(ctx.userId, userDoc?._id ? String(userDoc._id) : null),
  };

  await Promise.all([
    sessions.deleteMany(idMatch),
    accounts.deleteMany(idMatch),
    twoFactors.deleteMany(idMatch),
    passkeys.deleteMany(idMatch),
    oauthConsents.deleteMany(idMatch),
    oauthAccessTokens.deleteMany(idMatch),
    oauthRefreshTokens.deleteMany(idMatch),
    securityLogs.deleteMany(idMatch),
    users.deleteOne(userDocMatch(ctx.userId) as unknown as Filter<Document>),
  ]);

  return NextResponse.json({ ok: true, mode: "immediate" });
}
