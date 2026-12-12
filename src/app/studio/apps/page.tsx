"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe,
  LayoutGrid,
  Lock,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AppTagFilterDropdown } from "@/components/AppTagFilterDropdown";
import { ScopeIcon } from "@/components/ScopeIcon";
import type { AppTagSummary, SseEcosystemApp } from "@/lib/ecosystem-apps";

export default function AppsStudioListPage() {
  const [apps, setApps] = useState<SseEcosystemApp[]>([]);
  const [availableTags, setAvailableTags] = useState<AppTagSummary[]>([]);
  const [maxLauncherApps, setMaxLauncherApps] = useState(6);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [tagFilter, setTagFilter] = useState("all");
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/studio-apps", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const j = await res.json();
        setApps(j.apps || []);
        if (Array.isArray(j.availableTags)) {
          setAvailableTags(j.availableTags as AppTagSummary[]);
        }
        if (j.maxLauncherApps) setMaxLauncherApps(Number(j.maxLauncherApps));
      } else {
        const j = await res.json().catch(() => ({}));
        setError(j.error || "Could not load Studio Apps.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pinnedCount = useMemo(
    () => apps.filter((a) => a.enabled && a.showInLauncher).length,
    [apps]
  );

  async function toggleLauncherPin(app: SseEcosystemApp) {
    setBusySlug(app.slug);
    setError(null);
    try {
      const res = await fetch("/api/admin/studio-apps", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: app.slug,
          showInLauncher: !app.showInLauncher,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Could not update Launcher pin.");
        return;
      }
      flash(
        app.showInLauncher
          ? `Removed "${app.name}" from Launcher (still listed on /apps).`
          : `Pinned "${app.name}" to the App Launcher.`
      );
      await load();
    } finally {
      setBusySlug(null);
    }
  }

  async function deleteApp(app: SseEcosystemApp) {
    if (!confirm(`Delete "${app.name}" from Apps Studio?`)) return;
    setBusySlug(app.slug);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/studio-apps?slug=${encodeURIComponent(app.slug)}`,
        { method: "DELETE", credentials: "include" }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error || "Could not delete app.");
        return;
      }
      flash(`Deleted "${app.name}".`);
      await load();
    } finally {
      setBusySlug(null);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (
        tagFilter !== "all" &&
        a.badge.trim().toLowerCase() !== tagFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q) ||
        a.href.toLowerCase().includes(q) ||
        (a.githubUrl || "").toLowerCase().includes(q) ||
        a.badge.toLowerCase().includes(q)
      );
    });
  }, [apps, query, tagFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-white">
            <LayoutGrid className="h-5 w-5 text-indigo-400" />
            Apps Studio ({apps.length})
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Manage websites displayed in the App Launcher (max {maxLauncherApps}{" "}
            pinned) and the full{" "}
            <Link href="/apps" className="text-indigo-400 hover:underline">
              /apps
            </Link>{" "}
            directory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-2 text-xs font-bold text-indigo-300">
            Launcher: {pinnedCount} / {maxLauncherApps}
          </span>
          <Link
            href="/studio/apps/new"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Add Website App
          </Link>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps by name, domain, or tag..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-8 pr-8 text-xs text-white focus:border-indigo-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-2 rounded p-0.5 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {availableTags.length > 0 && (
          <div className="w-full sm:w-56">
            <AppTagFilterDropdown
              value={tagFilter}
              onChange={setTagFilter}
              options={availableTags}
              totalCount={apps.length}
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[0, 1].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-3xl bg-slate-900/70"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-10 text-center">
          <LayoutGrid className="mx-auto mb-3 h-9 w-9 text-indigo-400" />
          <div className="text-sm font-extrabold text-white">
            {apps.length === 0 ? "No Apps Added Yet" : "No Matching Apps"}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Add your SSE websites here to display up to {maxLauncherApps} in the
            App Launcher and all of them on /apps.
          </p>
          {apps.length === 0 && (
            <Link
              href="/studio/apps/new"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              Add First App
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((app) => (
            <div
              key={app.slug}
              className={`flex flex-col justify-between gap-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5 ${
                app.enabled ? "" : "opacity-65"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  {app.iconSvg ? (
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl p-2 [&>svg]:h-full [&>svg]:w-full"
                      style={{
                        backgroundColor: `${app.accent}1f`,
                        color: app.accent,
                        border: `1px solid ${app.accent}3d`,
                      }}
                      dangerouslySetInnerHTML={{ __html: app.iconSvg }}
                    />
                  ) : app.icon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={app.icon}
                      alt={app.name}
                      className="h-10 w-10 shrink-0 rounded-2xl object-cover"
                    />
                  ) : (
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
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
                      <h3 className="truncate text-sm font-extrabold text-white">
                        {app.name}
                      </h3>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                        {app.badge}
                      </span>
                      {app.showInLauncher && app.enabled ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          In Launcher
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                          Directory Only
                        </span>
                      )}
                      {!app.enabled && (
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                          Hidden
                        </span>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-col gap-1.5 pt-0.5">
                      <a
                        href={app.href}
                        target="_blank"
                        rel="noreferrer"
                        title={app.href}
                        className="flex min-w-0 max-w-full items-center gap-1.5 font-mono text-[11px] text-indigo-400 hover:underline"
                      >
                        <span className="truncate">{app.href}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                      {app.githubUrl && (
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <a
                            href={app.githubUrl}
                            target="_blank"
                            rel="noreferrer"
                            title={app.githubUrl}
                            className="flex min-w-0 max-w-full items-center gap-1.5 font-mono text-[11px] text-slate-300 hover:text-white hover:underline"
                          >
                            <svg
                              className="h-3 w-3 shrink-0 fill-current text-slate-400"
                              viewBox="0 0 24 24"
                              aria-hidden="true"
                            >
                              <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                            </svg>
                            <span className="truncate">
                              {app.githubUrl.replace(
                                /^https?:\/\/(www\.)?github\.com\//i,
                                ""
                              )}
                            </span>
                          </a>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 text-[9px] font-bold text-slate-400">
                            {app.githubVisibility === "public" ? (
                              <>
                                <Globe className="h-2.5 w-2.5 text-emerald-400" />
                                Public
                              </>
                            ) : app.githubVisibility === "signed_in" ? (
                              <>
                                <Users className="h-2.5 w-2.5 text-sky-400" />
                                Signed-in
                              </>
                            ) : app.githubVisibility === "roles" ? (
                              <>
                                <Lock className="h-2.5 w-2.5 text-indigo-400" />
                                Roles ({app.githubAllowedRoles?.length || 0})
                              </>
                            ) : (
                              <>
                                <Lock className="h-2.5 w-2.5 text-amber-400" />
                                Admins only
                              </>
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {app.description && (
                  <p className="text-xs leading-relaxed text-slate-400">
                    {app.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800/80 pt-3">
                <button
                  type="button"
                  disabled={busySlug === app.slug}
                  onClick={() => void toggleLauncherPin(app)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-emerald-500 disabled:opacity-50"
                >
                  {app.showInLauncher ? (
                    <>
                      <PinOff className="h-3.5 w-3.5 text-amber-400" />
                      Unpin Launcher
                    </>
                  ) : (
                    <>
                      <Pin className="h-3.5 w-3.5 text-emerald-400" />
                      Pin to Launcher
                    </>
                  )}
                </button>
                <Link
                  href={`/studio/apps/${encodeURIComponent(app.slug)}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-indigo-500 hover:text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </Link>
                <button
                  type="button"
                  disabled={busySlug === app.slug}
                  onClick={() => void deleteApp(app)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
