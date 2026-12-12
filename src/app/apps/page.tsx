"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  LayoutGrid,
  Pin,
  Search,
  Sparkles,
  Tag,
} from "lucide-react";
import { SITE_SETTINGS } from "@/lib/site-settings";
import { ScopeIcon } from "@/components/ScopeIcon";
import type { AppTagSummary, SseEcosystemApp } from "@/lib/ecosystem-apps";

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "APP";
}

function AppCardIcon({ app }: { app: SseEcosystemApp }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (app.iconSvg) {
    return (
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl p-2 shadow-sm transition-transform duration-150 group-hover:scale-105 [&>svg]:h-full [&>svg]:w-full"
        style={{
          backgroundColor: `${app.accent}1a`,
          color: app.accent,
          border: `1px solid ${app.accent}3d`,
        }}
        dangerouslySetInnerHTML={{ __html: app.iconSvg }}
      />
    );
  }

  if (app.icon && !imgFailed) {
    return (
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl p-1.5 shadow-sm transition-transform duration-150 group-hover:scale-105"
        style={{
          backgroundColor: `${app.accent}16`,
          border: `1px solid ${app.accent}35`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={app.icon}
          alt={app.name}
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-xl object-contain"
        />
      </span>
    );
  }

  if (app.svgSlug) {
    return (
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm transition-transform duration-150 group-hover:scale-105"
        style={{
          backgroundColor: `${app.accent}1a`,
          color: app.accent,
          border: `1px solid ${app.accent}3d`,
        }}
      >
        <ScopeIcon icon={app.svgSlug} className="h-5 w-5" />
      </span>
    );
  }

  return (
    <span
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold shadow-sm transition-transform duration-150 group-hover:scale-105"
      style={{
        backgroundColor: `${app.accent}1c`,
        color: app.accent,
        border: `1px solid ${app.accent}3f`,
      }}
    >
      {getInitials(app.name)}
    </span>
  );
}

export default function PublicAppsPage() {
  const [apps, setApps] = useState<SseEcosystemApp[]>([]);
  const [apiTags, setApiTags] = useState<AppTagSummary[]>([]);
  const [query, setQuery] = useState("");
  const [badgeFilter, setBadgeFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [currentHost, setCurrentHost] = useState("");

  useEffect(() => {
    setCurrentHost(
      window.location.hostname.replace(/^www\./i, "").toLowerCase()
    );
    setLoading(true);
    fetch("/api/apps")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.apps)) {
          setApps(d.apps);
        }
        if (Array.isArray(d?.availableTags)) {
          setApiTags(d.availableTags as AppTagSummary[]);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const tagOptions = useMemo(() => {
    if (apiTags.length > 0) return apiTags;
    const map = new Map<string, AppTagSummary>();
    for (const a of apps) {
      const clean = (a.badge || "").trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      const prev = map.get(key);
      if (prev) prev.count += 1;
      else map.set(key, { name: clean, count: 1 });
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    );
  }, [apiTags, apps]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (
        badgeFilter !== "all" &&
        a.badge.trim().toLowerCase() !== badgeFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.badge.toLowerCase().includes(q) ||
        a.domain.toLowerCase().includes(q) ||
        (a.githubUrl || "").toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q)
      );
    });
  }, [apps, query, badgeFilter]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-[#101525] to-indigo-950/50 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-300">
              <Sparkles className="h-3 w-3" />
              {SITE_SETTINGS.brandPrefix} Ecosystem Directory
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {SITE_SETTINGS.brandPrefix} Apps &amp; Websites
            </h1>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Explore every official {SITE_SETTINGS.brandPrefix} web portal and
              service powered by {SITE_SETTINGS.siteName}.
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-indigo-500/60 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-indigo-400" />
            Back Home
          </Link>
        </div>

        {/* Search & Tag Dropdown / Filter Chips */}
        {apps.length > 0 && (
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Tag className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-indigo-400" />
                <select
                  value={badgeFilter}
                  onChange={(e) => setBadgeFilter(e.target.value)}
                  aria-label="Filter apps by tag"
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-xs font-semibold text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="all">All Tags ({apps.length})</option>
                  {tagOptions.map((t) => (
                    <option key={t.name.toLowerCase()} value={t.name}>
                      {t.name} ({t.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="hidden flex-wrap gap-1.5 md:flex">
                <button
                  type="button"
                  onClick={() => setBadgeFilter("all")}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    badgeFilter === "all"
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-indigo-500/40 hover:text-white"
                  }`}
                >
                  All ({apps.length})
                </button>
                {tagOptions.slice(0, 6).map((t) => (
                  <button
                    key={t.name.toLowerCase()}
                    type="button"
                    onClick={() => setBadgeFilter(t.name)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      badgeFilter.toLowerCase() === t.name.toLowerCase()
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-800 bg-slate-950/70 text-slate-300 hover:border-indigo-500/40 hover:text-white"
                    }`}
                  >
                    {t.name} ({t.count})
                  </button>
                ))}
              </div>
            </div>

            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search apps, tags, or domains..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        )}
      </section>

      {/* Apps Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="h-40 animate-pulse rounded-3xl border border-slate-800/60 bg-slate-900/70"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-800 bg-slate-900/60 p-10 text-center">
          <LayoutGrid className="mx-auto mb-3 h-9 w-9 text-indigo-400" />
          <div className="text-sm font-extrabold text-white">
            {apps.length === 0
              ? `No ${SITE_SETTINGS.brandPrefix} Apps Published Yet`
              : "No Matching Apps Found"}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {apps.length === 0
              ? `Apps added in Studio → Apps will appear here automatically.`
              : `No apps matched "${query}".`}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((app) => {
            const cleanDomain = app.domain.replace(/^www\./i, "").toLowerCase();
            const isCurrent =
              Boolean(currentHost) && cleanDomain === currentHost;

            return (
              <div
                key={app.slug}
                className={`group flex flex-col justify-between gap-4 rounded-3xl border p-5 transition duration-150 hover:-translate-y-0.5 ${
                  isCurrent
                    ? "border-indigo-500/50 bg-indigo-500/10"
                    : "border-slate-800 bg-slate-900/70 hover:border-indigo-500/60 hover:bg-slate-900"
                }`}
              >
                <a
                  href={app.href}
                  target={isCurrent ? undefined : "_blank"}
                  rel={isCurrent ? undefined : "noopener noreferrer"}
                  className="flex items-start gap-3.5"
                >
                  <AppCardIcon app={app} />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="truncate text-sm font-extrabold text-white transition-colors group-hover:text-indigo-300">
                        {app.name}
                      </h2>
                      {isCurrent ? (
                        <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-indigo-300">
                          Here
                        </span>
                      ) : (
                        <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                          {app.badge}
                        </span>
                      )}
                    </div>
                    <p className="line-clamp-2 text-xs leading-relaxed text-slate-400">
                      {app.description}
                    </p>
                  </div>
                </a>

                <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-mono text-[11px] text-slate-500">
                      {app.domain}
                    </span>
                    {app.showInLauncher && (
                      <span
                        title="Pinned in SSE App Launcher"
                        className="inline-flex shrink-0 items-center gap-0.5 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-bold text-slate-400"
                      >
                        <Pin className="h-2.5 w-2.5 text-indigo-400" />
                        Pinned
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {app.githubUrl && (
                      <a
                        href={app.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`GitHub Repository: ${app.githubUrl}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-indigo-500/60 hover:text-white"
                      >
                        <svg
                          className="h-3.5 w-3.5 shrink-0 fill-current"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                        </svg>
                        <span>GitHub</span>
                      </a>
                    )}
                    <a
                      href={app.href}
                      target={isCurrent ? undefined : "_blank"}
                      rel={isCurrent ? undefined : "noopener noreferrer"}
                      className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-bold text-indigo-400 transition hover:text-indigo-300"
                    >
                      {isCurrent ? "Current" : "Open"}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
