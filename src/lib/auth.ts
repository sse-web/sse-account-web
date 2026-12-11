import { after } from "next/server";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import {
  captcha,
  deviceAuthorization,
  emailOTP,
  haveIBeenPwned,
  jwt,
  lastLoginMethod,
  multiSession,
  twoFactor,
} from "better-auth/plugins";
import { nextCookies, toNextJsHandler } from "better-auth/next-js";
import { oauthProvider } from "@better-auth/oauth-provider";
import { passkey } from "@better-auth/passkey";
import type { Document, Filter } from "mongodb";
import {
  mongoClient,
  getDbSync,
  userDocMatch,
  userIdFilter,
  getAuthCollections,
  logSecurityEvent,
} from "./mongodb";
import { SITE_SETTINGS } from "./site-settings";
import { getActiveScopeSlugs } from "./scopes";
import {
  isEnvAdminMatch,
  isEnvOwnerDiscordId,
  resolveUserRolesAndPermissions,
} from "./roles";
import {
  sanitizeInitialSocialName,
  validateSseBrandingFields,
} from "./sse-branding";
import { resolveAccountVerification, resolveUserBadges } from "./badges";
import {
  buildAppEmailHtml,
  isEmailProviderConfigured,
  sendAppEmail,
  sendOtpEmail,
} from "./mailer";
import {
  resolveAccountBan,
  resolveProfileAppearance,
  resolveScheduledDeletion,
} from "./account-features";

function normalizeOrigin(url?: string | null): string | null {
  const cleaned = (url || "").trim().replace(/\/+$/, "");
  if (!cleaned) return null;
  if (!/^https?:\/\//i.test(cleaned)) {
    return `https://${cleaned}`;
  }
  return cleaned;
}

const appUrl =
  normalizeOrigin(process.env.BETTER_AUTH_URL) ||
  normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL) ||
  normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
  normalizeOrigin(process.env.VERCEL_URL) ||
  "http://localhost:3000";

const isHttps = appUrl.startsWith("https://");

const rpID = (() => {
  try {
    return new URL(appUrl).hostname;
  } catch {
    return "localhost";
  }
})();

const extraTrustedOrigins = (process.env.TRUSTED_ORIGINS || "")
  .split(",")
  .map((o) => normalizeOrigin(o))
  .filter((o): o is string => Boolean(o));

const trustedOrigins = Array.from(
  new Set(
    [
      appUrl,
      normalizeOrigin(process.env.BETTER_AUTH_URL),
      normalizeOrigin(process.env.NEXT_PUBLIC_APP_URL),
      normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL),
      normalizeOrigin(process.env.VERCEL_URL),
      ...extraTrustedOrigins,
      ...(process.env.NODE_ENV !== "production"
        ? ["http://localhost:3000", "http://127.0.0.1:3000"]
        : []),
    ].filter((o): o is string => Boolean(o))
  )
);

const turnstileSecret = (process.env.TURNSTILE_SECRET_KEY || "").trim();

export function resolveSseRole(
  discordId: string | null | undefined,
  email: string | null | undefined
): "admin" | "member" {
  return isEnvAdminMatch(discordId, email) ? "admin" : "member";
}

export function getConfiguredSocialProviders() {
  return {
    discord:
      SITE_SETTINGS.features.enableDiscordOAuth &&
      Boolean((process.env.DISCORD_CLIENT_ID || "").trim()) &&
      Boolean((process.env.DISCORD_CLIENT_SECRET || "").trim()),
    github:
      SITE_SETTINGS.features.enableGitHubOAuth &&
      Boolean((process.env.GITHUB_CLIENT_ID || "").trim()) &&
      Boolean((process.env.GITHUB_CLIENT_SECRET || "").trim()),
  };
}

export function isTurnstileConfigured(): boolean {
  return Boolean(
    turnstileSecret && (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim()
  );
}

async function resolveOidcClaims(user: Record<string, unknown>) {
  const userId = String(user.id || "");
  let discordId = typeof user.discordId === "string" ? user.discordId : null;
  let discordUsername =
    typeof user.discordUsername === "string" ? user.discordUsername : null;
  let githubId = typeof user.githubId === "string" ? user.githubId : null;
  let githubUsername =
    typeof user.githubUsername === "string" ? user.githubUsername : null;
  let username = typeof user.username === "string" ? user.username : null;
  let email = typeof user.email === "string" ? user.email : null;
  let emailVerified = Boolean(user.emailVerified);
  let twoFactorEnabled = Boolean(user.twoFactorEnabled);
  let storedRoles: unknown = user.roles;
  let storedBadges: unknown = user.badges;
  let badgeTiers: unknown = user.badgeTiers;
  let pinnedBadges: unknown = user.pinnedBadges;
  let rawVerification: unknown = user.verification;
  let freshDoc: Document | null = null;

  if (userId) {
    try {
      const { users } = await getAuthCollections();
      freshDoc = await users.findOne(
        userDocMatch(userId) as unknown as Filter<Document>
      );
      if (freshDoc) {
        if (typeof freshDoc.discordId === "string") discordId = freshDoc.discordId;
        if (typeof freshDoc.discordUsername === "string")
          discordUsername = freshDoc.discordUsername;
        if (typeof freshDoc.githubId === "string") githubId = freshDoc.githubId;
        if (typeof freshDoc.githubUsername === "string")
          githubUsername = freshDoc.githubUsername;
        if (typeof freshDoc.username === "string") username = freshDoc.username;
        if (typeof freshDoc.email === "string") email = freshDoc.email;
        emailVerified = Boolean(freshDoc.emailVerified);
        twoFactorEnabled = Boolean(freshDoc.twoFactorEnabled);
        storedRoles = freshDoc.roles;
        storedBadges = freshDoc.badges;
        badgeTiers = freshDoc.badgeTiers;
        pinnedBadges = freshDoc.pinnedBadges;
        rawVerification = freshDoc.verification;
      }
    } catch {
      // fall back to session fields
    }
  }

  const roleState = await resolveUserRolesAndPermissions({
    storedRoles,
    discordId,
    email,
  });

  const badgeState = await resolveUserBadges({
    storedBadges,
    badgeTiers,
    pinnedBadges,
    twoFactorEnabled,
    emailVerified,
    discordLinked: Boolean(discordId),
    githubLinked: Boolean(githubId),
    isAdmin: roleState.isAdmin,
  });

  const verification = resolveAccountVerification(rawVerification);
  const appearance = resolveProfileAppearance(freshDoc);

  return {
    username,
    discord_id: discordId,
    discord_username: discordUsername,
    github_id: githubId,
    github_username: githubUsername,
    sse_role: roleState.primaryRole,
    sse_roles: roleState.roles,
    sse_permissions: roleState.permissions,
    sse_badges: badgeState.badgeSlugs,
    sse_verified: verification.isVerified,
    sse_verification: verification,
    banner_url: appearance.bannerUrl,
    accent_color: appearance.accentColor,
    two_factor_enabled: twoFactorEnabled,
  };
}

const socialProviders: Record<string, unknown> = {};

if (SITE_SETTINGS.features.enableDiscordOAuth) {
  socialProviders.discord = {
    clientId: (process.env.DISCORD_CLIENT_ID || "").trim(),
    clientSecret: (process.env.DISCORD_CLIENT_SECRET || "").trim(),
    scope: ["identify", "email", "guilds"],
    mapProfileToUser: (profile: {
      id: string;
      username?: string;
      global_name?: string | null;
      email?: string | null;
      avatar?: string | null;
    }) => {
      const avatarUrl = profile.avatar
        ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png?size=256`
        : undefined;
      const rawName =
        profile.global_name || profile.username || `User ${profile.id}`;
      const isPrivileged =
        isEnvOwnerDiscordId(String(profile.id)) ||
        isEnvAdminMatch(String(profile.id), profile.email || null);
      const safeName = isPrivileged
        ? rawName
        : sanitizeInitialSocialName(rawName, `Member ${String(profile.id).slice(-4)}`);
      return {
        name: safeName,
        email: profile.email || `${profile.id}@discord.sse-world.local`,
        image: avatarUrl,
        discordId: String(profile.id),
        discordUsername: profile.username || String(profile.id),
      };
    },
  };
}

if (SITE_SETTINGS.features.enableGitHubOAuth) {
  socialProviders.github = {
    clientId: (process.env.GITHUB_CLIENT_ID || "").trim(),
    clientSecret: (process.env.GITHUB_CLIENT_SECRET || "").trim(),
    scope: ["read:user", "user:email"],
    mapProfileToUser: (profile: {
      id: number | string;
      login?: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string | null;
    }) => {
      const rawName =
        profile.name || profile.login || `GitHub User ${profile.id}`;
      const isPrivileged = isEnvAdminMatch(null, profile.email || null);
      const safeName = isPrivileged
        ? rawName
        : sanitizeInitialSocialName(rawName, `Developer ${String(profile.id).slice(-4)}`);
      return {
        name: safeName,
        email: profile.email || `${profile.id}@github.sse-world.local`,
        image: profile.avatar_url || undefined,
        githubId: String(profile.id),
        githubUsername: profile.login || String(profile.id),
      };
    },
  };
}

function createAuthInstance(activeScopes: string[]) {
  return betterAuth({
  appName: SITE_SETTINGS.siteName,
  baseURL: appUrl,
  trustedOrigins,
  secret:
    (process.env.BETTER_AUTH_SECRET || "").trim() ||
    "build-placeholder-secret-change-me",
  disabledPaths: ["/token"],
  database: mongodbAdapter(getDbSync(), {
    client: mongoClient,
  }),
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 60,
      strategy: "jwe",
    },
  },
  advanced: {
    useSecureCookies: isHttps,
    defaultCookieAttributes: {
      sameSite: "lax",
      httpOnly: true,
      secure: isHttps,
      path: "/",
    },
  },
  emailAndPassword: {
    enabled: SITE_SETTINGS.features.enableEmailPassword,
    requireEmailVerification: SITE_SETTINGS.features.requireEmailVerification,
    autoSignIn: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      username: { type: "string", required: false, input: true },
      bio: { type: "string", required: false, input: true },
      discordId: { type: "string", required: false, input: false },
      discordUsername: { type: "string", required: false, input: false },
      githubId: { type: "string", required: false, input: false },
      githubUsername: { type: "string", required: false, input: false },
    },
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  socialProviders: socialProviders as any,
  account: {
    updateAccountOnSignIn: true,
    accountLinking: {
      enabled: true,
      trustedProviders: ["discord", "github"],
      allowDifferentEmails: true,
      updateUserInfoOnLink: false,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const u = user as Record<string, unknown>;
          const discordId =
            typeof u.discordId === "string" ? u.discordId : null;
          const email = typeof u.email === "string" ? u.email : null;
          const isPrivileged =
            isEnvOwnerDiscordId(discordId) || isEnvAdminMatch(discordId, email);
          if (!isPrivileged) {
            const check = validateSseBrandingFields({
              name: typeof u.name === "string" ? u.name : null,
              username: typeof u.username === "string" ? u.username : null,
              bio: typeof u.bio === "string" ? u.bio : null,
            });
            if (!check.ok) {
              throw new Error(check.message);
            }
          }
          return { data: user };
        },
        after: async (user) => {
          if (!user?.id) return;
          const db = getDbSync();
          const users = db.collection("user");
          await users
            .updateOne(userDocMatch(String(user.id)) as never, {
              $setOnInsert: { roles: ["member"], badges: [], pinnedBadges: [] },
            })
            .catch(() => {});
          const logCreate = () =>
            logSecurityEvent({
              userId: String(user.id),
              action: "account_created",
              title: "SSE Account Created",
              detail: `Registered with ${user.email}`,
              status: "success",
            });
          try {
            after(logCreate);
          } catch {
            void logCreate();
          }
        },
      },
      update: {
        before: async (data, context) => {
          const d = data as Record<string, unknown>;
          const touchingRestrictedField =
            d.name !== undefined ||
            d.username !== undefined ||
            d.bio !== undefined;
          if (!touchingRestrictedField) return { data };

          const check = validateSseBrandingFields({
            name: typeof d.name === "string" ? d.name : null,
            username: typeof d.username === "string" ? d.username : null,
            bio: typeof d.bio === "string" ? d.bio : null,
          });
          if (check.ok) return { data };

          const ctxObj = context as unknown as {
            context?: { session?: { user?: { id?: string } } };
          } | null;
          const sessionUserId =
            ctxObj?.context?.session?.user?.id ||
            (typeof d.id === "string" ? d.id : null);
          if (sessionUserId) {
            const { users } = await getAuthCollections();
            const existing = await users.findOne(
              userDocMatch(String(sessionUserId)) as unknown as Filter<Document>,
              { projection: { roles: 1, discordId: 1, email: 1, sseBrandingAllowed: 1 } }
            );
            if (existing) {
              const roleState = await resolveUserRolesAndPermissions({
                storedRoles: existing.roles,
                discordId:
                  typeof existing.discordId === "string"
                    ? existing.discordId
                    : null,
                email:
                  typeof existing.email === "string" ? existing.email : null,
              });
              if (
                roleState.isOwner ||
                roleState.isHead ||
                roleState.isEnvAdmin ||
                Boolean(existing.sseBrandingAllowed)
              ) {
                return { data };
              }
            }
          }

          throw new Error(check.message);
        },
      },
    },
    account: {
      create: {
        after: async (account) => {
          if (!account?.userId || !account?.accountId) return;
          const db = getDbSync();
          const users = db.collection("user");
          const filter = userDocMatch(String(account.userId));
          if (account.providerId === "discord") {
            await users
              .updateOne(filter as never, {
                $set: {
                  discordId: String(account.accountId),
                  updatedAt: new Date(),
                },
              })
              .catch(() => {});
            const logDiscord = () =>
              logSecurityEvent({
                userId: String(account.userId),
                action: "social_linked",
                title: "Discord Account Linked",
                detail: `Connected Discord ID ${account.accountId}`,
                status: "success",
              });
            try {
              after(logDiscord);
            } catch {
              void logDiscord();
            }
          } else if (account.providerId === "github") {
            await users
              .updateOne(filter as never, {
                $set: {
                  githubId: String(account.accountId),
                  updatedAt: new Date(),
                },
              })
              .catch(() => {});
            const logGithub = () =>
              logSecurityEvent({
                userId: String(account.userId),
                action: "social_linked",
                title: "GitHub Account Linked",
                detail: `Connected GitHub ID ${account.accountId}`,
                status: "success",
              });
            try {
              after(logGithub);
            } catch {
              void logGithub();
            }
          }
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          if (!session?.userId) return;
          try {
            const { users } = await getAuthCollections();
            const userDoc = await users.findOne(
              userDocMatch(String(session.userId)) as unknown as Filter<Document>,
              { projection: { ban: 1 } }
            );
            const ban = resolveAccountBan(userDoc);
            if (ban.banned) {
              throw new Error(
                `Account suspended: ${ban.reason || "Contact SSE support."}`
              );
            }
          } catch (err) {
            if (err instanceof Error && err.message.startsWith("Account suspended:")) {
              throw err;
            }
          }
        },
        after: async (session) => {
          if (!session?.userId) return;
          const uid = String(session.userId);
          const ip = String(session.ipAddress || "Unknown IP");
          const ua = String(session.userAgent || "Unknown Browser");

          const runPostLogin = async () => {
            try {
              const [{ users, sessions }] = await Promise.all([
                getAuthCollections(),
                logSecurityEvent({
                  userId: uid,
                  action: "sign_in",
                  title: "New Sign-In Session",
                  detail: `${ip} · ${ua.slice(0, 72)}`,
                  status: "info",
                }),
              ]);

              const userDoc = await users.findOne(
                userDocMatch(uid) as unknown as Filter<Document>,
                { projection: { _id: 1, name: 1, email: 1, scheduledDeletion: 1 } }
              );
              if (!userDoc) return;

              // 1. Auto-cancel pending 14-day scheduled deletion if user signs back in
              const scheduled = resolveScheduledDeletion(userDoc.scheduledDeletion);
              if (scheduled) {
                await Promise.all([
                  users.updateOne(
                    { _id: userDoc._id },
                    { $unset: { scheduledDeletion: "" }, $set: { updatedAt: new Date() } }
                  ),
                  logSecurityEvent({
                    userId: uid,
                    action: "deletion_cancelled",
                    title: "Scheduled Deletion Cancelled",
                    detail:
                      "Automatic reversal because you signed back in before the 14-day deadline.",
                    status: "success",
                  }),
                ]);
              }

              // 2. New-device login email alert (automatic when unseen device + mail configured)
              const email = typeof userDoc.email === "string" ? userDoc.email : "";

              if (
                email &&
                !email.endsWith(".sse-world.local") &&
                isEmailProviderConfigured()
              ) {
                const allIds = [uid, String(userDoc._id)];
                const [priorMatches, totalSessions] = await Promise.all([
                  sessions.countDocuments({
                    userId: userIdFilter(...allIds),
                    userAgent: ua,
                    id: { $ne: session.id },
                  }),
                  sessions.countDocuments({
                    userId: userIdFilter(...allIds),
                  }),
                ]);

                // Only alert when the user has signed in before and this device UA was not seen
                if (priorMatches === 0 && totalSessions > 1) {
                  const html = buildAppEmailHtml({
                    appName: SITE_SETTINGS.siteName,
                    template: {
                      heading: "New Device Sign-In Detected",
                      message: `Hi ${String(userDoc.name || "there")},

A new sign-in to your ${SITE_SETTINGS.siteName} profile was detected.

IP Address: ${ip}
Device / Browser: ${ua.slice(0, 120)}
Time: ${new Date().toUTCString()}

If this was you, no action is needed. Otherwise, revoke active sessions and change your password immediately.`,
                      actionLabel: "Review Active Sessions",
                      actionUrl: `${appUrl}/account/security`,
                      accentColor: "#f59e0b",
                    },
                  });
                  await sendAppEmail({
                    fromName: SITE_SETTINGS.siteName,
                    to: [email],
                    subject: `New sign-in to your ${SITE_SETTINGS.siteName} profile`,
                    html,
                    purpose: "security:new-device",
                  }).catch(() => {});
                }
              }
            } catch {
              // non-fatal post-login workflow
            }
          };

          try {
            after(runPostLogin);
          } catch {
            void runPostLogin();
          }
        },
      },
    },
  },
  plugins: [
    jwt({
      disableSettingJwtHeader: true,
    }),
    passkey({
      rpID,
      rpName: SITE_SETTINGS.siteName,
      origin: trustedOrigins,
    }),
    multiSession({
      maximumSessions: 5,
    }),
    haveIBeenPwned({
      customPasswordCompromisedMessage:
        "This password appeared in a known data breach. Please choose a stronger, unique password.",
    }),
    lastLoginMethod({
      storeInDatabase: true,
    }),
    deviceAuthorization({
      verificationUri: "/device",
    }),
    ...(turnstileSecret
      ? [
          captcha({
            provider: "cloudflare-turnstile" as const,
            secretKey: turnstileSecret,
          }),
        ]
      : []),
    twoFactor({
      issuer: SITE_SETTINGS.siteName,
      totpOptions: {
        digits: 6,
        period: 30,
      },
      otpOptions: {
        period: 5,
        async sendOTP({ user, otp }) {
          await sendOtpEmail({
            to: user.email,
            otp,
            purpose: "2fa",
          });
        },
      },
      backupCodeOptions: {
        amount: 10,
        length: 10,
      },
    }),
    emailOTP({
      overrideDefaultEmailVerification: true,
      otpLength: 6,
      expiresIn: 300,
      async sendVerificationOTP({ email, otp, type }) {
        const purpose =
          type === "sign-in"
            ? "sign-in"
            : type === "email-verification"
              ? "email-verification"
              : "forget-password";
        await sendOtpEmail({
          to: email,
          otp,
          purpose,
        });
      },
    }),
    oauthProvider({
      loginPage: "/sign-in",
      consentPage: "/oauth/consent",
      selectAccount: {
        page: "/oauth/select-account",
        shouldRedirect: async ({ headers }) => {
          try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const api = liveAuthState.instance.api as any;
            if (typeof api?.listDeviceSessions !== "function") return false;
            const deviceSessions = (await api.listDeviceSessions({
              headers,
            })) as Array<{
              session?: { token?: string };
              user?: { id?: string };
            }>;
            if (!Array.isArray(deviceSessions)) return false;
            const uniqueUserIds = new Set(
              deviceSessions
                .map((item) => item?.user?.id)
                .filter((id): id is string => typeof id === "string" && id.length > 0)
            );
            return uniqueUserIds.size > 1;
          } catch {
            return false;
          }
        },
      },
      scopes: activeScopes,
      allowPublicClientPrelogin: true,
      customUserInfoClaims: async ({ user }) => {
        return resolveOidcClaims(user as unknown as Record<string, unknown>);
      },
      customIdTokenClaims: async ({ user }) => {
        const claims = await resolveOidcClaims(
          user as unknown as Record<string, unknown>
        );
        return {
          username: claims.username,
          discord_id: claims.discord_id,
          github_id: claims.github_id,
          sse_role: claims.sse_role,
          sse_roles: claims.sse_roles,
          sse_permissions: claims.sse_permissions,
          sse_badges: claims.sse_badges,
          sse_verified: claims.sse_verified,
          two_factor_enabled: claims.two_factor_enabled,
        };
      },
    }),
    nextCookies(),
  ],
});
}

export const auth = createAuthInstance(SITE_SETTINGS.oauth.defaultScopes);

let liveAuthState: {
  sig: string;
  instance: ReturnType<typeof createAuthInstance>;
  handler: ReturnType<typeof toNextJsHandler>;
} = {
  sig: [...SITE_SETTINGS.oauth.defaultScopes].sort().join(" "),
  instance: auth,
  handler: toNextJsHandler(auth),
};

/**
 * Returns a Better Auth instance whose OAuth Provider `scopes` list is synced
 * live with MongoDB `oauth_scopes` — custom scopes created in Scope Studio work
 * immediately without redeploying!
 */
export async function getLiveAuth(): Promise<ReturnType<typeof createAuthInstance>> {
  const activeSlugs = await getActiveScopeSlugs();
  const sig = [...activeSlugs].sort().join(" ");
  if (sig !== liveAuthState.sig) {
    const instance = createAuthInstance(activeSlugs);
    liveAuthState = {
      sig,
      instance,
      handler: toNextJsHandler(instance),
    };
  }
  return liveAuthState.instance;
}

export async function getLiveAuthHandler(): Promise<ReturnType<typeof toNextJsHandler>> {
  await getLiveAuth();
  return liveAuthState.handler;
}

export type Session = typeof auth.$Infer.Session;
