"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Code2,
  LayoutGrid,
  SlidersHorizontal,
  Sparkles,
  Tag,
} from "lucide-react";

export default function StudioOverviewPage() {
  const [roleCount, setRoleCount] = useState<number | null>(null);
  const [badgeCount, setBadgeCount] = useState<number | null>(null);
  const [scopeCount, setScopeCount] = useState<number | null>(null);
  const [activeScopeCount, setActiveScopeCount] = useState<number>(0);
  const [svgCount, setSvgCount] = useState<number | null>(null);
  const [appCount, setAppCount] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/admin/roles", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.roles)) setRoleCount(d.roles.length);
      })
      .catch(() => {});

    fetch("/api/admin/badges", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.badges)) setBadgeCount(d.badges.length);
      })
      .catch(() => {});

    fetch("/api/admin/scopes", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.scopes)) {
          setScopeCount(d.scopes.length);
          setActiveScopeCount(
            d.scopes.filter((s: { enabled?: boolean }) => s.enabled !== false)
              .length
          );
        }
      })
      .catch(() => {});

    fetch("/api/admin/svgs", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.svgs)) setSvgCount(d.svgs.length);
      })
      .catch(() => {});

    fetch("/api/admin/studio-apps", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.apps)) setAppCount(d.apps.length);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      {/* Live Studio Counters */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Tag className="h-3.5 w-3.5" />
            Roles
          </div>
          <div className="mt-2 text-2xl font-black text-white">
            {roleCount === null ? "—" : roleCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">System &amp; custom RBAC</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-violet-300">
            <Award className="h-3.5 w-3.5" />
            Badges
          </div>
          <div className="mt-2 text-2xl font-black text-white">
            {badgeCount === null ? "—" : badgeCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Profile achievements</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Scopes
          </div>
          <div className="mt-2 text-2xl font-black text-white">
            {scopeCount === null ? "—" : scopeCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">{activeScopeCount} active</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            SVGs
          </div>
          <div className="mt-2 text-2xl font-black text-white">
            {svgCount === null ? "—" : svgCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Database icon assets</p>
        </div>

        <div className="col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:col-span-1">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-indigo-300">
            <LayoutGrid className="h-3.5 w-3.5" />
            Apps
          </div>
          <div className="mt-2 text-2xl font-black text-white">
            {appCount === null ? "—" : appCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">Launcher &amp; directory</p>
        </div>
      </div>

      {/* Studio Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Link
          href="/studio/roles"
          className="group flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-amber-500/60"
        >
          <div className="space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
              <Tag className="h-5 w-5" />
            </div>
            <h2 className="text-base font-extrabold text-white group-hover:text-amber-300">
              Roles Studio
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              Define custom RBAC roles, colours, priority hierarchy, and
              ecosystem permission flags shared via OIDC.
            </p>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
            Open Roles Studio
            <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/studio/badges"
          className="group flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-violet-500/60"
        >
          <div className="space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-400">
              <Award className="h-5 w-5" />
            </div>
            <h2 className="text-base font-extrabold text-white group-hover:text-violet-300">
              Badges Studio
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              Design GitHub/Discord-style achievement badges, custom SVG icons,
              rarities, and tiers displayed on `/u/[username]` cards.
            </p>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-violet-400">
            Open Badges Studio
            <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/studio/scopes"
          className="group flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-emerald-500/60"
        >
          <div className="space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <h2 className="text-base font-extrabold text-white group-hover:text-emerald-300">
              Scope Studio
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              Create, document, and manage OAuth 2.1 / OIDC scopes live — synced
              straight into Better Auth, OAuth Apps, and Consent screens.
            </p>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
            Open Scope Studio
            <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/studio/svgs"
          className="group flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-cyan-500/60"
        >
          <div className="space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <h2 className="text-base font-extrabold text-white group-hover:text-cyan-300">
              SVG Studio
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              Upload or paste sanitized SVG icons into MongoDB with page
              exclusions and instant search across Scopes, Badges, and Apps.
            </p>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-cyan-400">
            Open SVG Studio
            <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </div>
        </Link>

        <Link
          href="/studio/apps"
          className="group flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900/70 p-6 transition hover:border-indigo-500/60"
        >
          <div className="space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400">
              <LayoutGrid className="h-5 w-5" />
            </div>
            <h2 className="text-base font-extrabold text-white group-hover:text-indigo-300">
              Apps Studio
            </h2>
            <p className="text-xs leading-relaxed text-slate-400">
              Add official SSE websites, pin up to 6 apps in the App Launcher,
              and list every extra website automatically on `/account/apps`.
            </p>
          </div>
          <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-indigo-400">
            Open Apps Studio
            <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </div>
        </Link>
      </div>

      {/* Quick Cross-Links */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-800 bg-slate-900/70 p-5 text-xs">
        <div className="flex items-center gap-2.5 text-slate-300">
          <BookOpen className="h-4 w-4 text-emerald-400" />
          <span>
            Want to share scope documentation with developers or inspect usage?
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/scopes"
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 font-bold text-emerald-300 hover:bg-emerald-500/20"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Public Scopes Reference
          </Link>
          <Link
            href="/developers/oauth"
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3.5 py-2 font-bold text-indigo-300 hover:bg-indigo-500/20"
          >
            <Code2 className="h-3.5 w-3.5" />
            Developers → OAuth Apps
          </Link>
        </div>
      </div>
    </div>
  );
}
