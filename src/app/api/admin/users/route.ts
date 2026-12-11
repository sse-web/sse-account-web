import { after, NextResponse } from "next/server";
import type { Document, Filter } from "mongodb";
import { z } from "zod";
import { getStrictAuthSession } from "@/lib/session";
import {
  getAuthCollections,
  logSecurityEvent,
  serializeDoc,
  userDocMatch,
  userIdFilter,
} from "@/lib/mongodb";
import {
  canApproveSseBranding,
  canVerifyUsers,
  hasPermission,
  listAllRoles,
  normalizeRoleSlug,
  resolveUserRolesAndPermissions,
} from "@/lib/roles";
import {
  listAllBadges,
  normalizeBadgeSlug,
  resolveAccountVerification,
  resolveUserBadges,
  type BadgeTier,
} from "@/lib/badges";
import {
  resolveAccountBan,
  resolveScheduledDeletion,
} from "@/lib/account-features";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const verificationSchema = z.object({
  isVerified: z.boolean(),
  kind: z
    .enum(["official", "head", "staff", "creator", "partner"])
    .optional()
    .default("official"),
  label: z.string().trim().max(48).optional().nullable(),
  note: z.string().trim().max(180).optional().nullable(),
});

const moderationSchema = z.object({
  action: z.enum(["ban", "unban", "revoke_sessions"]),
  reason: z.string().trim().max(240).optional().nullable(),
  durationDays: z.number().int().min(0).max(3650).optional().default(0),
});

const updateUserSchema = z.object({
  userId: z.string().min(1),
  roles: z.array(z.string().min(1)).optional(),
  badges: z.array(z.string().min(1)).optional(),
  badgeTiers: z
    .record(z.string(), z.number().int().min(1).max(4))
    .optional(),
  verification: verificationSchema.optional(),
  moderation: moderationSchema.optional(),
  sseBrandingAllowed: z.boolean().optional(),
});

export async function GET(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !hasPermission(ctx, "users:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const rawQ = (searchParams.get("q") || "").trim();
  const q = rawQ.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  const [{ users, sessions }, availableRoles, availableBadges] = await Promise.all([
    getAuthCollections(),
    listAllRoles(),
    listAllBadges(),
  ]);

  const filter = q
    ? {
        $or: [
          { name: { $regex: q, $options: "i" } },
          { email: { $regex: q, $options: "i" } },
          { username: { $regex: q, $options: "i" } },
          { discordId: { $regex: q, $options: "i" } },
          { discordUsername: { $regex: q, $options: "i" } },
          { githubId: { $regex: q, $options: "i" } },
          { githubUsername: { $regex: q, $options: "i" } },
        ],
      }
    : {};

  const rows = await users
    .find(filter)
    .sort({ createdAt: -1 })
    .limit(60)
    .toArray();

  const allUserIds = rows.flatMap((u) => [String(u.id || u._id), String(u._id)]);
  const sessionCountsRaw =
    allUserIds.length > 0
      ? await sessions
          .aggregate([
            { $match: { userId: userIdFilter(...allUserIds) } },
            { $group: { _id: { $toString: "$userId" }, count: { $sum: 1 } } },
          ])
          .toArray()
          .catch(() => [])
      : [];

  const sessionCountMap = new Map<string, number>(
    sessionCountsRaw.map((s) => [String(s._id), Number(s.count || 0)])
  );

  const resolvedUsers = await Promise.all(
    rows.map(async (u) => {
      const discordId = typeof u.discordId === "string" ? u.discordId : null;
      const githubId = typeof u.githubId === "string" ? u.githubId : null;
      const email = typeof u.email === "string" ? u.email : "";
      const uid = String(u.id || u._id);
      const oidStr = String(u._id);
      const activeSessionCount =
        uid === oidStr
          ? sessionCountMap.get(uid) || 0
          : (sessionCountMap.get(uid) || 0) + (sessionCountMap.get(oidStr) || 0);

      const roleState = await resolveUserRolesAndPermissions({
        storedRoles: u.roles,
        discordId,
        email,
      });

      const badgeState = await resolveUserBadges({
        storedBadges: u.badges,
        badgeTiers: u.badgeTiers,
        pinnedBadges: u.pinnedBadges,
        twoFactorEnabled: Boolean(u.twoFactorEnabled),
        emailVerified: Boolean(u.emailVerified),
        discordLinked: Boolean(discordId),
        githubLinked: Boolean(githubId),
        isAdmin: roleState.isAdmin,
      });

      const badgeTiers: Record<string, BadgeTier> = {};
      if (u.badgeTiers && typeof u.badgeTiers === "object") {
        for (const [k, v] of Object.entries(
          u.badgeTiers as Record<string, unknown>
        )) {
          const n = Number(v);
          if (n === 1 || n === 2 || n === 3 || n === 4) {
            badgeTiers[normalizeBadgeSlug(k)] = n;
          }
        }
      }

      return serializeDoc({
        id: uid,
        name: u.name || "User",
        username: u.username || null,
        email,
        image: u.image || null,
        discordId,
        discordUsername: u.discordUsername || null,
        githubId,
        githubUsername: u.githubUsername || null,
        twoFactorEnabled: Boolean(u.twoFactorEnabled),
        verification: resolveAccountVerification(u.verification),
        ban: resolveAccountBan(u),
        scheduledDeletion: resolveScheduledDeletion(u.scheduledDeletion),
        activeSessionCount,
        role: roleState.primaryRole,
        roles: roleState.roles,
        roleDetails: roleState.roleDetails,
        badges: badgeState.earnedBadges,
        storedBadges: Array.isArray(u.badges) ? u.badges.map(String) : [],
        badgeTiers,
        isEnvAdmin: roleState.isEnvAdmin,
        sseBrandingAllowed: Boolean(u.sseBrandingAllowed),
        canUseSseBranding: Boolean(
          roleState.isOwner ||
            roleState.isHead ||
            roleState.isEnvAdmin ||
            u.sseBrandingAllowed
        ),
        createdAt: u.createdAt || null,
      });
    })
  );

  return NextResponse.json(
    {
      users: resolvedUsers,
      availableRoles,
      availableBadges,
      canVerify: canVerifyUsers(ctx),
      canImpersonate: Boolean(ctx.isAdmin || ctx.isHead || ctx.isOwner),
      canManageSseBranding: canApproveSseBranding(ctx),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function PATCH(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !hasPermission(ctx, "users:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400 }
    );
  }

  const [{ users, sessions }, allRoles, allBadges] = await Promise.all([
    getAuthCollections(),
    listAllRoles(),
    listAllBadges(),
  ]);

  const targetUser = await users.findOne(
    userDocMatch(parsed.data.userId) as unknown as Filter<Document>
  );
  if (!targetUser) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  const targetUid = String(targetUser.id || targetUser._id);
  const targetFilter = { userId: userIdFilter(targetUid, String(targetUser._id)) };

  // Handle Moderation Actions
  if (parsed.data.moderation) {
    const mod = parsed.data.moderation;
    if (mod.action === "revoke_sessions") {
      const res = await sessions.deleteMany(targetFilter);
      after(() =>
        logSecurityEvent({
          userId: targetUid,
          action: "admin_sessions_revoked",
          title: "Sessions Revoked by Admin",
          detail: `${ctx.name} signed out ${res.deletedCount} active session(s).`,
          status: "warning",
        })
      );
      return NextResponse.json({ ok: true, revokedCount: res.deletedCount });
    }

    if (mod.action === "ban") {
      if (targetUid === ctx.userId) {
        return NextResponse.json(
          { error: "You cannot ban your own account." },
          { status: 400 }
        );
      }
      const targetRoles = await resolveUserRolesAndPermissions({
        storedRoles: targetUser.roles,
        discordId: typeof targetUser.discordId === "string" ? targetUser.discordId : null,
        email: typeof targetUser.email === "string" ? targetUser.email : null,
      });
      if ((targetRoles.isOwner || targetRoles.isHead || targetRoles.isEnvAdmin) && !ctx.isOwner) {
        return NextResponse.json(
          { error: "You cannot suspend an SSE Owner or Head account." },
          { status: 403 }
        );
      }
      const now = new Date();
      const expiresAt =
        mod.durationDays && mod.durationDays > 0
          ? new Date(now.getTime() + mod.durationDays * 24 * 60 * 60 * 1000)
          : null;
      await users.updateOne(
        { _id: targetUser._id },
        {
          $set: {
            ban: {
              banned: true,
              reason: (mod.reason || "").trim() || "Suspended by SSE Administrator.",
              expiresAt,
              bannedAt: now,
              bannedBy: ctx.userId,
            },
            updatedAt: now,
          },
        }
      );
      await sessions.deleteMany(targetFilter);
      after(() =>
        logSecurityEvent({
          userId: targetUid,
          action: "admin_banned",
          title: "Account Suspended by Admin",
          detail: (mod.reason || "").trim() || "Suspended by SSE Administrator.",
          status: "warning",
        })
      );
      return NextResponse.json({ ok: true });
    }

    if (mod.action === "unban") {
      await users.updateOne(
        { _id: targetUser._id },
        {
          $set: {
            ban: {
              banned: false,
              reason: null,
              expiresAt: null,
              bannedAt: null,
              bannedBy: null,
            },
            updatedAt: new Date(),
          },
        }
      );
      after(() =>
        logSecurityEvent({
          userId: targetUid,
          action: "admin_unbanned",
          title: "Account Suspension Lifted",
          detail: `Reinstated by ${ctx.name}.`,
          status: "success",
        })
      );
      return NextResponse.json({ ok: true });
    }
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };

  if (parsed.data.roles !== undefined) {
    const validRoleSlugs = new Set(allRoles.map((r) => r.slug));
    const cleanRoles = new Set<string>(["member"]);
    for (const r of parsed.data.roles) {
      const slug = normalizeRoleSlug(r);
      if (slug && validRoleSlugs.has(slug)) cleanRoles.add(slug);
    }
    updates.roles = Array.from(cleanRoles);
  }

  if (parsed.data.badges !== undefined) {
    const validBadgeSlugs = new Set(allBadges.map((b) => b.slug));
    const cleanBadges = Array.from(
      new Set(
        parsed.data.badges
          .map((b) => normalizeBadgeSlug(b))
          .filter((b) => validBadgeSlugs.has(b))
      )
    );
    updates.badges = cleanBadges;
  }

  if (parsed.data.badgeTiers !== undefined) {
    const validBadgeSlugs = new Set(allBadges.map((b) => b.slug));
    const cleanTiers: Record<string, number> = {};
    for (const [rawSlug, tierVal] of Object.entries(parsed.data.badgeTiers)) {
      const slug = normalizeBadgeSlug(rawSlug);
      if (validBadgeSlugs.has(slug) && tierVal >= 2 && tierVal <= 4) {
        cleanTiers[slug] = tierVal;
      }
    }
    updates.badgeTiers = cleanTiers;
  }

  if (parsed.data.verification !== undefined) {
    if (!canVerifyUsers(ctx)) {
      return NextResponse.json(
        {
          error:
            "Only SSE Admins and Heads can grant or revoke verification badges.",
        },
        { status: 403 }
      );
    }

    const v = parsed.data.verification;
    const prev = resolveAccountVerification(targetUser.verification);
    updates.verification = v.isVerified
      ? {
          isVerified: true,
          kind: v.kind || "official",
          label: v.label ? v.label.trim() : null,
          note: v.note ? v.note.trim() : null,
          verifiedAt:
            prev.isVerified && prev.verifiedAt
              ? new Date(prev.verifiedAt)
              : new Date(),
          verifiedBy: ctx.userId,
        }
      : {
          isVerified: false,
          kind: "official",
          label: null,
          note: null,
          verifiedAt: null,
          verifiedBy: null,
        };
  }

  if (parsed.data.sseBrandingAllowed !== undefined) {
    if (!canApproveSseBranding(ctx)) {
      return NextResponse.json(
        {
          error:
            "Only the SSE Owner or Head can grant or revoke SSE branding permission.",
        },
        { status: 403 }
      );
    }
    updates.sseBrandingAllowed = parsed.data.sseBrandingAllowed;
    updates.sseBrandingApprovedAt = parsed.data.sseBrandingAllowed
      ? new Date()
      : null;
    updates.sseBrandingApprovedBy = parsed.data.sseBrandingAllowed
      ? ctx.userId
      : null;

    after(() =>
      logSecurityEvent({
        userId: targetUid,
        action: parsed.data.sseBrandingAllowed
          ? "sse_branding_approved"
          : "sse_branding_revoked",
        title: parsed.data.sseBrandingAllowed
          ? "SSE Branding Permission Granted"
          : "SSE Branding Permission Revoked",
        detail: `${ctx.name} ${
          parsed.data.sseBrandingAllowed ? "granted" : "revoked"
        } permission to use SSE in profile fields.`,
        status: parsed.data.sseBrandingAllowed ? "success" : "warning",
      })
    );
  }

  await users.updateOne({ _id: targetUser._id }, { $set: updates });
  return NextResponse.json({ ok: true });
}
