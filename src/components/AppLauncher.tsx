"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  LayoutGrid,
} from "lucide-react";
import { SITE_SETTINGS } from "@/lib/site-settings";
import { ScopeIcon } from "@/components/ScopeIcon";
import type { SseEcosystemApp } from "@/lib/ecosystem-apps";

interface LauncherAppsCache {
  pinned: SseEcosystemApp[];
  totalApps: number;
  expiresAt: number;
}

const LAUNCHER_CACHE_TTL_MS = 60_000;
let sharedAppsCache: LauncherAppsCache | null = null;
let sharedAppsInflight: Promise<LauncherAppsCache | null> | null = null;

async function fetchLauncherAppsShared(): Promise<LauncherAppsCache | null> {
  if (sharedAppsCache && Date.now() < sharedAppsCache.expiresAt) {
    return sharedAppsCache;
  }
  if (sharedAppsInflight) {
    return sharedAppsInflight;
  }

  sharedAppsInflight = (async () => {
    try {
      const res = await fetch("/api/apps");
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
      sharedAppsInflight = null;
    }
  })();

  return sharedAppsInflight;
}

export function AppLauncher({ align = "right" }: { align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const [launcherApps, setLauncherApps] = useState<SseEcosystemApp[]>(
    () => sharedAppsCache?.pinned ?? []
  );
  const [totalApps, setTotalApps] = useState<number>(
    () => sharedAppsCache?.totalApps ?? 0
  );
  const [loaded, setLoaded] = useState<boolean>(() => Boolean(sharedAppsCache));
  const rootRef = useRef<HTMLDivElement>(null);

  const loadApps = useCallback(async () => {
    try {
      const data = await fetchLauncherAppsShared();
      if (data) {
        setLauncherApps(data.pinned);
        setTotalApps(data.totalApps);
      }
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadApps();
    function onOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, loadApps]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="SSE App Launcher"
        title="SSE Ecosystem Apps"
        className={`inline-flex items-center justify-center rounded-xl border p-2 text-xs font-semibold transition active:scale-95 ${
          open
            ? "border-indigo-500 bg-indigo-600/20 text-indigo-300"
            : "border-slate-800 bg-slate-900/90 text-slate-300 hover:border-indigo-500/60 hover:text-white"
        }`}
      >
        <LayoutGrid className="h-4 w-4" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/35 lg:hidden"
            onClick={() => setOpen(false)}
          />
          <div
            className={`animate-sheet-up fixed right-3 top-[calc(var(--sse-header-height)+0.5rem)] z-50 w-[min(18.5rem,calc(100vw-1.5rem))] rounded-2xl border border-slate-700/90 bg-[#0b1120] p-3 shadow-2xl lg:absolute lg:top-11 lg:w-72 ${
              align === "right"
                ? "lg:right-0 lg:left-auto"
                : "lg:left-0 lg:right-auto"
            }`}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {SITE_SETTINGS.brandPrefix} Ecosystem
              </span>
              <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[9px] font-bold text-indigo-300">
                {launcherApps.length}/6 Pinned
              </span>
            </div>

            {launcherApps.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {launcherApps.slice(0, 6).map((app) => (
                  <a
                    key={app.slug}
                    href={app.href}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setOpen(false)}
                  >
                    <div className="flex flex-col items-start gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-left transition hover:border-indigo-500/60 hover:bg-slate-900">
                      <div className="flex w-full items-center justify-between">
                        {app.icon ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={app.icon}
                            alt={app.name}
                            className="h-8 w-8 rounded-lg object-cover"
                          />
                        ) : (
                          <span
                            className="flex h-8 w-8 items-center justify-center rounded-lg"
                            style={{
                              backgroundColor: `${app.accent}22`,
                              color: app.accent,
                            }}
                          >
                            <ScopeIcon
                              icon={app.svgSlug || "globe"}
                              className="h-4 w-4"
                            />
                          </span>
                        )}
                        <ExternalLink className="h-3 w-3 text-slate-500" />
                      </div>
                      <div className="w-full min-w-0">
                        <div className="truncate text-xs font-bold text-white">
                          {app.name}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {app.badge}
                        </div>
                      </div>
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              loaded && (
                <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-3 text-[11px] text-slate-400">
                  Add up to 6 featured websites in{" "}
                  <strong className="text-slate-200">Studio → Apps</strong> to
                  show them here.
                </div>
              )
            )}

            {/* More Apps Redirect -> /apps */}
            <div className="mt-2.5 border-t border-slate-800/80 pt-2.5">
              <Link
                href="/apps"
                onClick={() => setOpen(false)}
                className="flex w-full items-center justify-between rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-2 text-xs font-bold text-indigo-300 transition hover:bg-indigo-500/20 hover:text-white"
              >
                <span className="inline-flex items-center gap-1.5">
                  <LayoutGrid className="h-3.5 w-3.5" />
                  More Apps{totalApps > 6 ? ` (${totalApps})` : ""}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
