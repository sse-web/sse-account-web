import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  Globe,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getAuthCollections } from "@/lib/mongodb";
import {
  filterAppForViewer,
  getSseEcosystemApps,
} from "@/lib/ecosystem-apps";
import { getAuthSession } from "@/lib/session";
import { SITE_SETTINGS } from "@/lib/site-settings";
import { HomeHeroActions } from "@/components/HomeHeroActions";
import { ScopeIcon } from "@/components/ScopeIcon";

export const dynamic = "force-dynamic";

let cachedIdentityStats: {
  totalUsers: number;
  totalApps: number;
  expiresAt: number;
} | null = null;

async function getIdentityStats() {
  if (cachedIdentityStats && Date.now() < cachedIdentityStats.expiresAt) {
    return {
      totalUsers: cachedIdentityStats.totalUsers,
      totalApps: cachedIdentityStats.totalApps,
    };
  }
  try {
    const { users, oauthClients } = await getAuthCollections();
    const [totalUsers, totalApps] = await Promise.all([
      users.estimatedDocumentCount(),
      oauthClients.estimatedDocumentCount(),
    ]);
    cachedIdentityStats = {
      totalUsers,
      totalApps,
      expiresAt: Date.now() + 60_000,
    };
    return { totalUsers, totalApps };
  } catch {
    return { totalUsers: 0, totalApps: 0 };
  }
}

export default async function HomePage() {
  const [stats, rawEcosystemApps, viewer] = await Promise.all([
    getIdentityStats(),
    getSseEcosystemApps(),
    getAuthSession().catch(() => null),
  ]);
  const ecosystemApps = rawEcosystemApps.map((app) =>
    filterAppForViewer(app, viewer)
  );

  return (
    <div className="space-y-12">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-[#101525] to-indigo-950/60 p-8 sm:p-12">
        <div className="max-w-3xl space-y-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-semibold text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            {SITE_SETTINGS.siteName} · OAuth 2.1 / OIDC Identity Provider
          </span>

          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            One {SITE_SETTINGS.brandPrefix} Profile for every{" "}
            {SITE_SETTINGS.brandPrefix} website.
          </h1>

          <p className="text-base text-slate-300 sm:text-lg">
            {SITE_SETTINGS.description}
          </p>

          <HomeHeroActions />
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800/90 bg-slate-950/60 p-5">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
              {SITE_SETTINGS.brandPrefix} Profiles
            </div>
            <div className="mt-2 text-3xl font-bold text-white">
              {stats.totalUsers}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-800/90 bg-slate-950/60 p-5">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Connected SSO Apps
            </div>
            <div className="mt-2 text-3xl font-bold text-indigo-400">
              {stats.totalApps}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-800/90 bg-slate-950/60 p-5">
            <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Auth Standard
            </div>
            <div className="mt-2 text-2xl font-bold text-emerald-400">
              OAuth 2.1 / OIDC
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 transition hover:-translate-y-0.5 hover:border-indigo-500/40">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-white">
            Passkeys, 2FA &amp; Social Links
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Sign in with Passkeys, Email + Password, Discord, or GitHub—then
            manage your profile, badges, and active sessions from one place.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 transition hover:-translate-y-0.5 hover:border-indigo-500/40">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Globe className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-white">
            Centralized Single Sign-On
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Sign in with {SITE_SETTINGS.brandPrefix} across all official{" "}
            {SITE_SETTINGS.brandPrefix} portals without creating separate
            accounts on every site.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 transition hover:-translate-y-0.5 hover:border-indigo-500/40">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
            <KeyRound className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-white">
            Full Privacy Control
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Review every connected website, see exactly which scopes each app can
            read, and revoke access or active browser sessions in one click.
          </p>
        </div>
      </section>

      {/* Official Ecosystem Portals (Dynamically Loaded from Studio Apps) */}
      {ecosystemApps.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-white">
              Powered by {SITE_SETTINGS.siteName}
            </h2>
            <Link
              href="/apps"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-300 transition hover:underline"
            >
              View All Apps ({ecosystemApps.length})
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {ecosystemApps.slice(0, 6).map((app) => (
              <div
                key={app.clientId}
                className="group flex items-start justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 transition hover:-translate-y-0.5 hover:border-indigo-500/50 hover:bg-slate-900"
              >
                <div className="flex min-w-0 items-start gap-3">
                  {app.iconSvg ? (
                    <div
                      className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl p-2 [&>svg]:h-full [&>svg]:w-full"
                      style={{
                        backgroundColor: `${app.accent}1a`,
                        color: app.accent,
                        border: `1px solid ${app.accent}3d`,
                      }}
                      dangerouslySetInnerHTML={{ __html: app.iconSvg }}
                    />
                  ) : app.icon ? (
                    <div
                      className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl p-1.5"
                      style={{
                        backgroundColor: `${app.accent}16`,
                        border: `1px solid ${app.accent}35`,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={app.icon}
                        alt={app.name}
                        className="h-full w-full rounded-lg object-contain"
                      />
                    </div>
                  ) : (
                    <div
                      className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold"
                      style={{
                        backgroundColor: `${app.accent}1a`,
                        color: app.accent,
                        border: `1px solid ${app.accent}3d`,
                      }}
                    >
                      {app.svgSlug ? (
                        <ScopeIcon icon={app.svgSlug} className="h-5 w-5" />
                      ) : (
                        app.name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-bold text-white">
                        {app.name}
                      </span>
                      <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-300">
                        {app.badge}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">
                      {app.description}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {app.githubUrl && (
                    <a
                      href={app.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${app.name} GitHub repository`}
                      title={`View ${app.name} on GitHub`}
                      className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 transition hover:border-indigo-500 hover:text-white"
                    >
                      <svg
                        className="h-4 w-4 fill-current"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                      </svg>
                    </a>
                  )}
                  <a
                    href={app.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-indigo-500 hover:text-white"
                  >
                    Open
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
