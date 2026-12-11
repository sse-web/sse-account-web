import { cache } from "react";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import type { Document, Filter } from "mongodb";
import { auth } from "./auth";
import {
  getAuthCollections,
  getMongoClient,
  userDocMatch,
  userIdFilter,
} from "./mongodb";
import { RoleBadge, resolveUserRolesAndPermissions } from "./roles";
import {
  AccountVerification,
  UserBadgeItem,
  resolveAccountVerification,
  resolveUserBadges,
} from "./badges";
import {
  AccountBanInfo,
  ImpersonationInfo,
  ProfileAppearance,
  ProfilePrivacy,
  ScheduledDeletionInfo,
  resolveAccountBan,
  resolveProfileAppearance,
  resolveProfilePrivacy,
  resolveScheduledDeletion,
} from "./account-features";
import {
  IMPERSONATION_COOKIE,
  verifyImpersonationToken,
} from "./server-features";

export interface LinkedAccountSummary {
  id: string;
  providerId: string;
  accountId: string;
  username: string | null;
  createdAt: string | null;
}

export interface ConnectedAppSummary {
  clientId: string;
  clientName: string;
  clientUri: string | null;
  clientIcon: string | null;
  scopes: string[];
  connectionType: "trusted" | "authorized";
  connectedAt: string | null;
}

export interface AuthSessionContext {
  userId: string;
  sessionId: string;
  name: string;
  username: string | null;
  bio: string | null;
  isPublicProfile: boolean;
  showPublicSocials: boolean;
  showPublicBadges: boolean;
  privacy: ProfilePrivacy;
  appearance: ProfileAppearance;
  verification: AccountVerification;
  email: string;
  emailVerified: boolean;
  image: string | null;
  discordId: string | null;
  discordUsername: string | null;
  githubId: string | null;
  githubUsername: string | null;
  hasPassword: boolean;
  twoFactorEnabled: boolean;
  passkeyCount: number;
  lastLoginMethod: string | null;
  securityScore: number;
  linkedProviders: string[];
  linkedAccounts: LinkedAccountSummary[];
  connectedAppsCount: number;
  role: string;
  roles: string[];
  roleDetails: RoleBadge[];
  permissions: string[];
  badges: UserBadgeItem[];
  allBadges: UserBadgeItem[];
  isEnvAdmin: boolean;
  isOwner: boolean;
  isAdmin: boolean;
  isHead: boolean;
  sseBrandingApproved: boolean;
  canUseSseBranding: boolean;
  ban: AccountBanInfo;
  scheduledDeletion: ScheduledDeletionInfo | null;
  impersonation: ImpersonationInfo | null;
  createdAt: string | null;
}

async function fetchSocialUsername(
  provider: "discord" | "github",
  accessToken: string
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    if (provider === "discord") {
      const res = await fetch("https://discord.com/api/v10/users/@me", {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) return null;
      const d = (await res.json()) as { username?: string };
      return d.username || null;
    } else {
      const res = await fetch("https://api.github.com/user", {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "SSE-Accounts",
        },
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) return null;
      const g = (await res.json()) as { login?: string };
      return g.login || null;
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function getConnectedAppsForUser(
  ...userIds: Array<string | null | undefined>
): Promise<ConnectedAppSummary[]> {
  const {
    oauthConsents,
    oauthAccessTokens,
    oauthRefreshTokens,
    oauthClients,
  } = await getAuthCollections();

  const filter = { userId: userIdFilter(...userIds) };
  const [consents, accessTokens, refreshTokens] = await Promise.all([
    oauthConsents.find(filter).toArray(),
    oauthAccessTokens.find(filter).toArray(),
    oauthRefreshTokens.find(filter).toArray(),
  ]);

  const byClient = new Map<
    string,
    {
      scopes: Set<string>;
      hasConsent: boolean;
      connectedAt: Date | null;
    }
  >();

  const record = (
    clientId: string,
    rawScopes: unknown,
    isConsent: boolean,
    ts: unknown
  ) => {
    if (!clientId) return;
    let entry = byClient.get(clientId);
    if (!entry) {
      entry = { scopes: new Set<string>(), hasConsent: false, connectedAt: null };
      byClient.set(clientId, entry);
    }
    if (isConsent) entry.hasConsent = true;

    if (Array.isArray(rawScopes)) {
      for (const s of rawScopes) {
        if (s) entry.scopes.add(String(s));
      }
    } else if (typeof rawScopes === "string") {
      for (const s of rawScopes.split(/\s+/).filter(Boolean)) {
        entry.scopes.add(s);
      }
    }

    if (ts) {
      const dt = new Date(ts as string | Date);
      if (
        !Number.isNaN(dt.getTime()) &&
        (!entry.connectedAt || dt.getTime() > entry.connectedAt.getTime())
      ) {
        entry.connectedAt = dt;
      }
    }
  };

  for (const c of consents) {
    record(String(c.clientId || ""), c.scopes, true, c.updatedAt || c.createdAt);
  }
  for (const t of accessTokens) {
    record(String(t.clientId || ""), t.scopes, false, t.createdAt);
  }
  for (const r of refreshTokens) {
    record(String(r.clientId || ""), r.scopes, false, r.createdAt);
  }

  const clientIds = Array.from(byClient.keys());
  if (clientIds.length === 0) return [];

  const clients = await oauthClients
    .find({ clientId: { $in: clientIds } })
    .toArray();
  const clientMap = new Map(clients.map((c) => [String(c.clientId), c]));

  return clientIds
    .map((cid) => {
      const meta = clientMap.get(cid);
      const info = byClient.get(cid)!;
      const defaultScopes = Array.isArray(meta?.scopes)
        ? meta.scopes.map(String)
        : [];
      const scopes =
        info.scopes.size > 0 ? Array.from(info.scopes) : defaultScopes;

      return {
        clientId: cid,
        clientName: String(meta?.name || cid),
        clientUri: typeof meta?.uri === "string" ? meta.uri : null,
        clientIcon: typeof meta?.icon === "string" ? meta.icon : null,
        scopes,
        connectionType: (meta?.skipConsent
          ? "trusted"
          : "authorized") as "trusted" | "authorized",
        connectedAt: info.connectedAt ? info.connectedAt.toISOString() : null,
      };
    })
    .sort((a, b) => a.clientName.localeCompare(b.clientName));
}

async function countConnectedAppsForUser(
  ...userIds: Array<string | null | undefined>
): Promise<number> {
  const { oauthConsents, oauthAccessTokens, oauthRefreshTokens } =
    await getAuthCollections();
  const filter = { userId: userIdFilter(...userIds) };
  const [cIds, aIds, rIds] = await Promise.all([
    oauthConsents.distinct("clientId", filter),
    oauthAccessTokens.distinct("clientId", filter),
    oauthRefreshTokens.distinct("clientId", filter),
  ]);
  const unique = new Set<string>();
  for (const id of [...cIds, ...aIds, ...rIds]) {
    if (id) unique.add(String(id));
  }
  return unique.size;
}

async function buildContextForUser(params: {
  targetUserId: string;
  sessionId: string;
  fallbackName?: string | null;
  fallbackEmail?: string | null;
  fallbackEmailVerified?: boolean;
  fallbackImage?: string | null;
  fallbackTwoFactor?: boolean;
  impersonation: ImpersonationInfo | null;
}): Promise<AuthSessionContext | null> {
  const { users, accounts, twoFactors, passkeys } = await getAuthCollections();
  const userDoc = await users.findOne(
    userDocMatch(params.targetUserId) as unknown as Filter<Document>
  );

  if (!userDoc && params.impersonation) return null;

  const resolvedUserId = userDoc
    ? String(userDoc.id || userDoc._id)
    : params.targetUserId;

  const allUserIds = [
    params.targetUserId,
    resolvedUserId,
    userDoc?._id ? String(userDoc._id) : null,
    typeof userDoc?.id === "string" ? userDoc.id : null,
  ];

  const [userAccounts, twoFactorDoc, connectedAppsCount, passkeyCount] =
    await Promise.all([
      accounts
        .find(
          { userId: userIdFilter(...allUserIds) },
          {
            projection: {
              _id: 1,
              id: 1,
              providerId: 1,
              accountId: 1,
              password: 1,
              accessToken: 1,
              createdAt: 1,
            },
          }
        )
        .toArray(),
      twoFactors.findOne(
        { userId: userIdFilter(...allUserIds) },
        { projection: { _id: 1, verified: 1 } }
      ),
      countConnectedAppsForUser(...allUserIds),
      passkeys
        .countDocuments({ userId: userIdFilter(...allUserIds) })
        .catch(() => 0),
    ]);

  const discordAccount = userAccounts.find((a) => a.providerId === "discord");
  const githubAccount = userAccounts.find((a) => a.providerId === "github");

  const discordId = discordAccount?.accountId
    ? String(discordAccount.accountId)
    : typeof userDoc?.discordId === "string" && userDoc.discordId
      ? userDoc.discordId
      : null;

  const githubId = githubAccount?.accountId
    ? String(githubAccount.accountId)
    : typeof userDoc?.githubId === "string" && userDoc.githubId
      ? userDoc.githubId
      : null;

  const discordUsername =
    typeof userDoc?.discordUsername === "string" && userDoc.discordUsername
      ? userDoc.discordUsername
      : null;
  const githubUsername =
    typeof userDoc?.githubUsername === "string" && userDoc.githubUsername
      ? userDoc.githubUsername
      : null;

  if (!params.impersonation && userDoc) {
    const immediateBackfill: Record<string, unknown> = {};
    if (discordId && userDoc.discordId !== discordId) {
      immediateBackfill.discordId = discordId;
    }
    if (githubId && userDoc.githubId !== githubId) {
      immediateBackfill.githubId = githubId;
    }
    if (!Array.isArray(userDoc.roles)) {
      immediateBackfill.roles = ["member"];
    }

    const needDiscordName = Boolean(
      discordAccount &&
        !discordUsername &&
        typeof discordAccount.accessToken === "string"
    );
    const needGithubName = Boolean(
      githubAccount &&
        !githubUsername &&
        typeof githubAccount.accessToken === "string"
    );

    if (
      Object.keys(immediateBackfill).length > 0 ||
      needDiscordName ||
      needGithubName
    ) {
      const targetDocId = userDoc._id;
      const runBackfill = async () => {
        const updates: Record<string, unknown> = { ...immediateBackfill };
        const [dName, gName] = await Promise.all([
          needDiscordName
            ? fetchSocialUsername("discord", String(discordAccount!.accessToken))
            : Promise.resolve(null),
          needGithubName
            ? fetchSocialUsername("github", String(githubAccount!.accessToken))
            : Promise.resolve(null),
        ]);
        if (dName) updates.discordUsername = dName;
        if (gName) updates.githubUsername = gName;
        if (Object.keys(updates).length > 0) {
          await users
            .updateOne({ _id: targetDocId }, { $set: updates })
            .catch(() => {});
        }
      };
      try {
        after(runBackfill);
      } catch {
        void runBackfill();
      }
    }
  }

  const hasPassword = userAccounts.some(
    (a) => a.providerId === "credential" && Boolean(a.password)
  );
  const linkedProviders = Array.from(
    new Set(userAccounts.map((a) => String(a.providerId)))
  );
  const linkedAccounts: LinkedAccountSummary[] = userAccounts
    .filter((a) => a.providerId !== "credential")
    .map((a) => {
      const pid = String(a.providerId);
      return {
        id: String(a.id || a._id),
        providerId: pid,
        accountId: String(a.accountId || ""),
        username:
          pid === "discord"
            ? discordUsername
            : pid === "github"
              ? githubUsername
              : null,
        createdAt: a.createdAt
          ? new Date(a.createdAt as string | Date).toISOString()
          : null,
      };
    });

  const resolvedEmail = String(userDoc?.email || params.fallbackEmail || "");
  const emailVerified = Boolean(
    userDoc?.emailVerified ?? params.fallbackEmailVerified
  );
  const twoFactorEnabled = Boolean(
    userDoc?.twoFactorEnabled ??
      params.fallbackTwoFactor ??
      (twoFactorDoc && twoFactorDoc.verified !== false)
  );

  const roleState = await resolveUserRolesAndPermissions({
    storedRoles: userDoc?.roles,
    discordId,
    email: resolvedEmail,
  });

  const badgeState = await resolveUserBadges({
    storedBadges: userDoc?.badges,
    badgeTiers: userDoc?.badgeTiers,
    pinnedBadges: userDoc?.pinnedBadges,
    twoFactorEnabled,
    emailVerified,
    discordLinked: Boolean(discordId),
    githubLinked: Boolean(githubId),
    isAdmin: roleState.isAdmin,
  });

  const verification = resolveAccountVerification(userDoc?.verification);
  const privacy = resolveProfilePrivacy(userDoc);
  const appearance = resolveProfileAppearance(userDoc);

  const ban = resolveAccountBan(userDoc);
  const scheduledDeletion = resolveScheduledDeletion(userDoc?.scheduledDeletion);

  // Compute live Security Score (0–100)
  let securityScore = 15;
  if (hasPassword) securityScore += 15;
  if (emailVerified) securityScore += 15;
  if (discordId || githubId) securityScore += 10;
  if (discordId && githubId) securityScore += 5;
  if (twoFactorEnabled) securityScore += 30;
  if (passkeyCount > 0) securityScore += 15;
  securityScore = Math.min(100, securityScore);

  return {
    userId: resolvedUserId,
    sessionId: params.sessionId,
    name: String(userDoc?.name || params.fallbackName || "User"),
    username: typeof userDoc?.username === "string" ? userDoc.username : null,
    bio: typeof userDoc?.bio === "string" ? userDoc.bio : null,
    isPublicProfile: privacy.profile !== "private",
    showPublicSocials: privacy.socials !== "private",
    showPublicBadges: privacy.badges !== "private",
    privacy,
    appearance,
    verification,
    email: resolvedEmail,
    emailVerified,
    image: (userDoc?.image as string | null) ?? params.fallbackImage ?? null,
    discordId,
    discordUsername,
    githubId,
    githubUsername,
    hasPassword,
    twoFactorEnabled,
    passkeyCount,
    lastLoginMethod:
      typeof userDoc?.lastLoginMethod === "string"
        ? userDoc.lastLoginMethod
        : null,
    securityScore,
    linkedProviders,
    linkedAccounts,
    connectedAppsCount,
    role: roleState.primaryRole,
    roles: roleState.roles,
    roleDetails: roleState.roleDetails,
    permissions: roleState.permissions,
    badges: badgeState.earnedBadges,
    allBadges: badgeState.allBadges,
    isEnvAdmin: roleState.isEnvAdmin,
    isOwner: roleState.isOwner,
    isAdmin: roleState.isAdmin,
    isHead: roleState.isHead,
    sseBrandingApproved: Boolean(userDoc?.sseBrandingAllowed),
    canUseSseBranding: Boolean(
      roleState.isOwner ||
        roleState.isHead ||
        roleState.isEnvAdmin ||
        userDoc?.sseBrandingAllowed
    ),
    ban,
    scheduledDeletion,
    impersonation: params.impersonation,
    createdAt: userDoc?.createdAt
      ? new Date(userDoc.createdAt as string | Date).toISOString()
      : null,
  };
}

async function loadRealAuthSession(
  strict: boolean
): Promise<AuthSessionContext | null> {
  await getMongoClient();
  const hdrs = await headers();
  const session = await auth.api.getSession({
    headers: hdrs,
    ...(strict ? { query: { disableCookieCache: true } } : {}),
  });
  if (!session?.user) return null;

  return buildContextForUser({
    targetUserId: session.user.id,
    sessionId: session.session.id,
    fallbackName: session.user.name,
    fallbackEmail: session.user.email,
    fallbackEmailVerified: session.user.emailVerified,
    fallbackImage: session.user.image,
    fallbackTwoFactor: Boolean(
      (session.user as unknown as Record<string, unknown>).twoFactorEnabled
    ),
    impersonation: null,
  });
}

/**
 * Returns the real underlying authenticated user, deduplicated per render via React cache().
 */
export const getRealAuthSession = cache(
  async (): Promise<AuthSessionContext | null> => loadRealAuthSession(false)
);

/**
 * Strictly validates the session directly against MongoDB (bypassing cookieCache).
 * Use on sensitive admin, impersonation, and account security mutations.
 */
export async function getStrictRealAuthSession(): Promise<AuthSessionContext | null> {
  return loadRealAuthSession(true);
}

async function resolveImpersonation(
  realCtx: AuthSessionContext | null
): Promise<AuthSessionContext | null> {
  if (!realCtx) return null;

  try {
    const cookieStore = await cookies();
    const rawImp = cookieStore.get(IMPERSONATION_COOKIE)?.value;
    if (rawImp && realCtx.isAdmin) {
      const payload = verifyImpersonationToken(rawImp);
      if (
        payload &&
        payload.adminUserId === realCtx.userId &&
        payload.targetUserId !== realCtx.userId
      ) {
        const targetCtx = await buildContextForUser({
          targetUserId: payload.targetUserId,
          sessionId: realCtx.sessionId,
          impersonation: {
            active: true,
            adminUserId: realCtx.userId,
            adminName: realCtx.name,
            adminEmail: realCtx.email,
          },
        });
        if (targetCtx) return targetCtx;
      }
    }
  } catch {
    // ignore cookie errors in static contexts
  }

  return realCtx;
}

/**
 * Returns the active session context (including impersonated target if an Admin/Head enabled safe impersonation),
 * deduplicated per render via React cache().
 */
export const getAuthSession = cache(
  async (): Promise<AuthSessionContext | null> =>
    resolveImpersonation(await getRealAuthSession())
);

/**
 * Strict live-DB version of getAuthSession() that bypasses cookieCache for zero revocation lag.
 */
export async function getStrictAuthSession(): Promise<AuthSessionContext | null> {
  return resolveImpersonation(await getStrictRealAuthSession());
}
