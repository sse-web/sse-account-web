import { NextResponse } from "next/server";
import { getStrictAuthSession, getConnectedAppsForUser } from "@/lib/session";
import { getAuthCollections, serializeDoc, userIdFilter } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getStrictAuthSession();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { securityLogs } = await getAuthCollections();
  const [connectedApps, recentLogs] = await Promise.all([
    getConnectedAppsForUser(ctx.userId),
    securityLogs
      .find({ userId: userIdFilter(ctx.userId) })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    profile: {
      userId: ctx.userId,
      name: ctx.name,
      username: ctx.username,
      email: ctx.email,
      emailVerified: ctx.emailVerified,
      bio: ctx.bio,
      image: ctx.image,
      privacy: ctx.privacy,
      appearance: ctx.appearance,
      createdAt: ctx.createdAt,
    },
    security: {
      twoFactorEnabled: ctx.twoFactorEnabled,
      passkeyCount: ctx.passkeyCount,
      hasPassword: ctx.hasPassword,
      lastLoginMethod: ctx.lastLoginMethod,
      securityScore: ctx.securityScore,
      scheduledDeletion: ctx.scheduledDeletion,
    },
    connections: ctx.linkedAccounts,
    connectedApps,
    verification: ctx.verification,
    roles: ctx.roles,
    permissions: ctx.permissions,
    badges: ctx.badges,
    recentSecurityActivity: recentLogs.map((l) =>
      serializeDoc({
        action: String(l.action || ""),
        title: String(l.title || ""),
        detail: String(l.detail || ""),
        createdAt: l.createdAt || null,
      })
    ),
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="sse-account-export-${ctx.userId.slice(0, 8)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
