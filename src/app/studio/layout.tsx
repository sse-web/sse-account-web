"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  Award,
  BookOpen,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  LogIn,
  Palette,
  SlidersHorizontal,
  Sparkles,
  Tag,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { SITE_SETTINGS } from "@/lib/site-settings";

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="space-y-4 py-8">
        <div className="h-10 w-64 animate-pulse rounded-xl bg-slate-800/70" />
        <div className="h-12 animate-pulse rounded-2xl bg-slate-900/60" />
        <div className="h-48 animate-pulse rounded-3xl bg-slate-900/60" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <Palette className="mx-auto mb-3 h-9 w-9 text-indigo-400" />
        <h1 className="text-xl font-bold text-white">Studio Sign-In Required</h1>
        <p className="mt-2 text-xs text-slate-400">
          Sign in with an authorised {SITE_SETTINGS.brandPrefix} admin account
          to manage Roles, Badges, and OAuth Scopes.
        </p>
        <Link
          href={`/sign-in?next=${encodeURIComponent(pathname || "/studio")}`}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          <LogIn className="h-4 w-4" />
          Sign In
        </Link>
      </div>
    );
  }

  const perms = user.permissions || [];
  const canManageRoles = Boolean(
    user.isAdmin || perms.includes("*") || perms.includes("roles:manage")
  );
  const canManageScopes = Boolean(
    user.isAdmin ||
      perms.includes("*") ||
      perms.includes("scopes:manage") ||
      perms.includes("oauth:manage")
  );
  const canAccess = Boolean(canManageRoles || canManageScopes);

  if (!canAccess) {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <Lock className="mx-auto mb-3 h-9 w-9 text-rose-400" />
        <h1 className="text-xl font-bold text-white">Studio Access Required</h1>
        <p className="mt-2 text-xs text-slate-400">
          Your account does not have Roles, Badges, or Scope Studio permissions.
        </p>
        <Link
          href="/account"
          className="mt-5 inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-xs font-semibold text-white hover:border-indigo-500"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {SITE_SETTINGS.siteName}
        </Link>
      </div>
    );
  }

  const tabs = [
    { href: "/studio", label: "Overview", icon: LayoutDashboard, exact: true },
    ...(canManageRoles
      ? [
          {
            href: "/studio/roles",
            label: "Roles Studio",
            icon: Tag,
            exact: false,
          },
          {
            href: "/studio/badges",
            label: "Badges Studio",
            icon: Award,
            exact: false,
          },
        ]
      : []),
    ...(canManageScopes
      ? [
          {
            href: "/studio/scopes",
            label: "Scope Studio",
            icon: SlidersHorizontal,
            exact: false,
          },
        ]
      : []),
    {
      href: "/studio/svgs",
      label: "SVG Studio",
      icon: Sparkles,
      exact: false,
    },
    {
      href: "/studio/apps",
      label: "Apps Studio",
      icon: LayoutGrid,
      exact: false,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-violet-300">
            <Palette className="h-3 w-3" />
            {SITE_SETTINGS.brandPrefix} Identity Studio
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold text-white">
            Roles, Badges, Scopes, SVG &amp; Apps Studio
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Central studio for SSE roles, achievement badges, OAuth 2.1 scopes,
            reusable SVG vectors, and ecosystem launcher apps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/scopes"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-emerald-500/60 hover:text-white"
          >
            <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
            Scopes Reference
          </Link>
          <Link
            href="/account"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-indigo-500/60 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-indigo-400" />
            Back to {SITE_SETTINGS.siteName}
          </Link>
        </div>
      </div>

      <nav className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/70 p-1.5 sm:gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = t.exact
            ? pathname === t.href
            : pathname.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition sm:gap-2 sm:px-4 ${
                active
                  ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/25"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </Link>
          );
        })}
      </nav>

      <div>{children}</div>
    </div>
  );
}
