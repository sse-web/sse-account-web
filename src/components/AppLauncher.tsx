"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowUpRight,
  LayoutGrid,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { SITE_SETTINGS } from "@/lib/site-settings";
import { ScopeIcon } from "@/components/ScopeIcon";
import { useAuth } from "@/components/AuthContext";
import type { SseEcosystemApp } from "@/lib/ecosystem-apps";

interface LauncherAppsCache {
  pinned: SseEcosystemApp[];
  totalApps: number;
  expiresAt: number;
}

const LAUNCHER_CACHE_TTL_MS = 60_000;
let sharedAppsCache: LauncherAppsCache | null = null;
let sharedAppsInflight: Promise<LauncherAppsCache | null> | null = null;
let sharedAppsSeq = 0;

async function fetchLauncherAppsShared(
  forceFresh = false
): Promise<LauncherAppsCache | null> {
  if (!forceFresh && sharedAppsCache && Date.now() < sharedAppsCache.expiresAt) {
    return sharedAppsCache;
  }
  if (!forceFresh && sharedAppsInflight) {
    return sharedAppsInflight;
  }

  const seq = ++sharedAppsSeq;
  const run = (async () => {
    try {
      const res = await fetch(
        forceFresh ? "/api/apps?fresh=1" : "/api/apps",
        forceFresh ? { cache: "no-store" } : undefined
      );
      if (!res.ok) return sharedAppsCache;
      const j = (await res.json()) as {
        apps?: SseEcosystemApp[];
        launcherApps?: SseEcosystemApp[];
        totalApps?: number;
      };
      const pinned = Array.isArray(j.launcherApps)
        ? j.launcherApps.slice(0, 6)
        : Array.isArray(j.apps)
          ? j.apps.slice(0, 6)
          : [];
      const totalApps =
        typeof j.totalApps === "number"
          ? j.totalApps
          : Array.isArray(j.apps)
            ? j.apps.length
            : pinned.length;
      sharedAppsCache = {
        pinned,
        totalApps,
        expiresAt: Date.now() + LAUNCHER_CACHE_TTL_MS,
      };
      return sharedAppsCache;
    } catch {
      return sharedAppsCache;
    } finally {
      if (sharedAppsSeq === seq) {
        sharedAppsInflight = null;
      }
    }
  })();

  sharedAppsInflight = run;
  return run;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "APP";
}

function AppTileIcon({ app }: { app: SseEcosystemApp }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (app.iconSvg) {
    return (
      <div
        className="flex h-10 w-10 items-center justify-center rounded-xl p-2 shadow-sm transition-transform duration-150 group-hover:scale-105 [&>svg]:h-full [&>svg]:w-full"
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
      <div
        className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl p-1.5 shadow-sm transition-transform duration-150 group-hover:scale-105"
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
          className="h-full w-full rounded-lg object-contain"
        />
      </div>
    );
  }

  if (app.svgSlug) {
    return (
      <div
        className="flex h-10 w-10 items-center justify-center rounded-xl shadow-sm transition-transform duration-150 group-hover:scale-105"
        style={{
          backgroundColor: `${app.accent}1a`,
          color: app.accent,
          border: `1px solid ${app.accent}3d`,
        }}
      >
        <ScopeIcon icon={app.svgSlug} className="h-5 w-5" />
      </div>
    );
  }

  return (
    <div
      className="flex h-10 w-10 items-center justify-center rounded-xl text-xs font-extrabold tracking-tight shadow-sm transition-transform duration-150 group-hover:scale-105"
      style={{
        backgroundColor: `${app.accent}1c`,
        color: app.accent,
        border: `1px solid ${app.accent}3f`,
      }}
    >
      {getInitials(app.name)}
    </div>
  );
}

export function AppLauncher({ align = "right" }: { align?: "left" | "right" }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [launcherApps, setLauncherApps] = useState<SseEcosystemApp[]>(
    () => sharedAppsCache?.pinned ?? []
  );
  const [totalApps, setTotalApps] = useState<number>(
    () => sharedAppsCache?.totalApps ?? 0
  );
  const [loaded, setLoaded] = useState<boolean>(() => Boolean(sharedAppsCache));
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const loadApps = useCallback(async (forceFresh = false) => {
    setLoading(true);
    try {
      const data = await fetchLauncherAppsShared(forceFresh);
      if (data) {
        setLauncherApps(data.pinned);
        setTotalApps(data.totalApps);
      }
    } finally {
      setLoaded(true);
      setLoading(false);
    }
  }, []);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = Math.min(324, window.innerWidth - 24);
    const preferredLeft = align === "left" ? rect.left : rect.right - width;
    const left = Math.max(
      12,
      Math.min(preferredLeft, window.innerWidth - width - 12)
    );
    const top = Math.min(rect.bottom + 8, window.innerHeight - 160);
    setCoords({ top, left, width });
  }, [align]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    void loadApps(false);

    function onOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition, loadApps]);

  const currentHost =
    typeof window !== "undefined"
      ? window.location.hostname.replace(/^www\./i, "").toLowerCase()
      : "";

  const perms = user?.permissions || [];
  const canAccessStudio = Boolean(
    user?.isAdmin ||
      perms.includes("*") ||
      perms.includes("roles:manage") ||
      perms.includes("scopes:manage") ||
      perms.includes("oauth:manage")
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open SSE App Launcher"
        aria-expanded={open}
        title="SSE Apps"
        className={`inline-flex h-8.5 w-8.5 shrink-0 cursor-pointer items-center justify-center rounded-xl border text-xs font-semibold transition active:scale-95 ${
          open
            ? "border-indigo-500 bg-indigo-600/20 text-indigo-300 ring-2 ring-indigo-400/25"
            : "border-slate-800 bg-slate-900/90 text-slate-300 hover:border-indigo-500/60 hover:bg-slate-800/80 hover:text-white"
        }`}
      >
        <LayoutGrid className="h-4 w-4" />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[1190] bg-black/35 backdrop-blur-[1px] lg:hidden"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={panelRef}
              style={{
                position: "fixed",
                top: coords.top,
                left: coords.left,
                width: coords.width,
              }}
              className="animate-popover-in sse-popover-shadow z-[1200] overflow-hidden rounded-2xl border border-slate-700/90 bg-[#0b1120] text-slate-100"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-800/90 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold tracking-tight text-white">
                    {SITE_SETTINGS.brandPrefix} Apps
                  </span>
                  {loaded && (
                    <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-300">
                      {launcherApps.length}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void loadApps(true)}
                  title="Refresh apps"
                  className="inline-flex cursor-pointer items-center justify-center rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-indigo-300 disabled:opacity-45"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                  />
                </button>
              </div>

              {/* 3-Column App Grid (Up to 6 Pinned Studio Apps) */}
              <div className="p-3">
                {loading && launcherApps.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs font-semibold text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                    Loading apps...
                  </div>
                ) : launcherApps.length === 0 ? (
                  <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-6 text-center text-xs text-slate-400">
                    No launcher apps configured yet.
                    {canAccessStudio && (
                      <div className="mt-2">
                        <Link
                          href="/studio/apps"
                          onClick={() => setOpen(false)}
                          className="font-semibold text-indigo-300 hover:underline"
                        >
                          Add apps in Studio →
                        </Link>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {launcherApps.slice(0, 6).map((app) => {
                      const cleanDomain = app.domain
                        .replace(/^www\./i, "")
                        .toLowerCase();
                      const isCurrent =
                        Boolean(currentHost) && cleanDomain === currentHost;

                      return (
                        <a
                          key={app.slug}
                          href={app.href}
                          target={isCurrent ? undefined : "_blank"}
                          rel={isCurrent ? undefined : "noopener noreferrer"}
                          title={app.description || app.name}
                          onClick={() => setOpen(false)}
                          className={`group relative flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center no-underline transition duration-150 hover:-translate-y-0.5 ${
                            isCurrent
                              ? "border-indigo-500/50 bg-indigo-500/15"
                              : "border-transparent hover:border-slate-700/80 hover:bg-slate-900/90"
                          }`}
                        >
                          <AppTileIcon app={app} />
                          <span className="w-full truncate text-[11px] font-bold text-white transition-colors group-hover:text-indigo-300">
                            {app.name}
                          </span>
                          {isCurrent ? (
                            <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wide text-indigo-300">
                              Here
                            </span>
                          ) : app.badge ? (
                            <span className="max-w-full truncate rounded bg-slate-950/80 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-slate-400">
                              {app.badge}
                            </span>
                          ) : null}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Footer: More Apps -> /apps Directory */}
              <div className="border-t border-slate-800/90 bg-slate-950/60 p-2.5">
                <Link
                  href="/apps"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/90 py-2 text-xs font-bold text-white no-underline transition hover:border-indigo-500/60 hover:bg-indigo-500/10 hover:text-indigo-300"
                >
                  <span>More Apps</span>
                  {totalApps > launcherApps.length ? (
                    <span className="font-mono text-[10px] text-slate-400">
                      ({totalApps})
                    </span>
                  ) : null}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <div className="mt-1.5 flex items-center justify-center">
                  {canAccessStudio ? (
                    <Link
                      href="/studio/apps"
                      onClick={() => setOpen(false)}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 no-underline transition hover:text-indigo-300"
                    >
                      <SlidersHorizontal className="h-2.5 w-2.5" />
                      <span>Manage in Apps Studio</span>
                    </Link>
                  ) : (
                    <span className="text-[10px] font-medium text-slate-500">
                      Powered by {SITE_SETTINGS.siteName}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
}
