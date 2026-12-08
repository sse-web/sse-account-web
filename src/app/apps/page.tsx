"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ExternalLink,
  LayoutGrid,
  Search,
  Sparkles,
} from "lucide-react";
import { SITE_SETTINGS } from "@/lib/site-settings";
import { ScopeIcon } from "@/components/ScopeIcon";
import type { SseEcosystemApp } from "@/lib/ecosystem-apps";

export default function PublicAppsPage() {
  const [apps, setApps] = useState<SseEcosystemApp[]>([]);
  const [query, setQuery] = useState("");
  const [badgeFilter, setBadgeFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch("/api/apps", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.apps)) {
          setApps(d.apps);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const badges = useMemo(
    () => Array.from(new Set(apps.map((a) => a.badge).filter(Boolean))),
    [apps]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (badgeFilter !== "all" && a.badge !== badgeFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.badge.toLowerCase().includes(q) ||
        a.domain.toLowerCase().includes(q) ||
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

        {/* Search & Category Filters */}
        {apps.length > 0 && (
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setBadgeFilter("all")}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  badgeFilter === "all"
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-800 bg-slate-950/70 text-slate-300 hover:text-white"
                }`}
              >
                All ({apps.length})
              </button>
              {badges.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBadgeFilter(b)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    badgeFilter === b
                      ? "bg-indigo-600 text-white"
                      : "border border-slate-800 bg-slate-950/70 text-slate-300 hover:text-white"
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>

            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search apps or domains..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-xs text-white"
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
              className="h-36 animate-pulse rounded-3xl bg-slate-900/70"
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
          {filtered.map((app) => (
            <a
              key={app.slug}
              href={app.href}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col justify-between gap-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5 transition hover:border-indigo-500/60 hover:bg-slate-900"
            >
              <div className="flex items-start gap-3.5">
                {app.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={app.icon}
                    alt={app.name}
                    className="h-11 w-11 shrink-0 rounded-2xl object-cover"
                  />
                ) : (
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                    style={{
                      backgroundColor: `${app.accent}22`,
                      color: app.accent,
                    }}
                  >
                    <ScopeIcon
                      icon={app.svgSlug || "globe"}
                      className="h-5 w-5"
                    />
                  </span>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="truncate text-sm font-extrabold text-white group-hover:text-indigo-300">
                      {app.name}
                    </h2>
                    <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-300">
                      {app.badge}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs leading-relaxed text-slate-400">
                    {app.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                <span className="truncate font-mono text-[11px] text-slate-500">
                  {app.domain}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-indigo-400 group-hover:text-indigo-300">
                  Open
                  <ExternalLink className="h-3.5 w-3.5" />
                </span>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
