"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  Code2,
  Eye,
  FileText,
  Globe,
  Home,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Monitor,
  Moon,
  Palette,
  QrCode,
  Scale,
  Search,
  Shield,
  SlidersHorizontal,
  ShieldAlert,
  Sparkles,
  Sun,
  Tag,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { useAuth } from "@/components/AuthContext";
import { SITE_SETTINGS } from "@/lib/site-settings";
import { AppLauncher } from "@/components/AppLauncher";

const ThemeCustomizer = dynamic(
  () => import("@/components/ThemeCustomizer").then((m) => m.ThemeCustomizer),
  { ssr: false }
);
const AccountSwitcher = dynamic(
  () => import("@/components/AccountSwitcher").then((m) => m.AccountSwitcher),
  { ssr: false }
);
import {
  DEFAULT_THEME_STATE,
  PRIMARY_COLORS,
  THEME_PRESETS,
  ThemeState,
  applyThemeToDocument,
  loadSavedTheme,
  saveThemeState,
} from "@/lib/theme-config";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading: authLoading, refreshUser, clearUser } = useAuth();
  const [dockOpen, setDockOpen] = useState(false);
  const [bannerBusy, setBannerBusy] = useState(false);

  const isFocusedAuthFlow =
    pathname.startsWith("/oauth/consent") ||
    pathname.startsWith("/oauth/select-account") ||
    pathname.startsWith("/two-factor") ||
    pathname.startsWith("/forgot-password");
  const isDevelopersArea = pathname.startsWith("/developers");
  const isStudioArea = pathname.startsWith("/studio");
  const isIsolatedPortal = isDevelopersArea || isStudioArea;

  const [quickFilter, setQuickFilter] = useState("");
  const [theme, setTheme] = useState<ThemeState>({
    ...DEFAULT_THEME_STATE,
    ...SITE_SETTINGS.defaultTheme,
  });

  useEffect(() => {
    const initial = loadSavedTheme();
    setTheme(initial);
    applyThemeToDocument(initial);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function handleSystemChange() {
      const latest = loadSavedTheme();
      if (latest.mode === "system") {
        applyThemeToDocument(latest);
      }
    }
    media.addEventListener("change", handleSystemChange);
    return () => media.removeEventListener("change", handleSystemChange);
  }, []);

  function updateTheme(next: ThemeState) {
    setTheme(next);
    saveThemeState(next);
    applyThemeToDocument(next);
  }

  useEffect(() => {
    setDockOpen(false);
    setQuickFilter("");
  }, [pathname]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setDockOpen((v) => !v);
      }
      if (e.key === "Escape") {
        setDockOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleSignOut() {
    setDockOpen(false);
    try {
      await signOut();
    } finally {
      clearUser();
      window.location.assign("/");
    }
  }

  async function stopImpersonation() {
    setBannerBusy(true);
    try {
      await fetch("/api/admin/impersonate", {
        method: "DELETE",
        credentials: "include",
      });
      await refreshUser();
      window.location.assign("/admin/users");
    } finally {
      setBannerBusy(false);
    }
  }

  async function cancelScheduledDeletion() {
    setBannerBusy(true);
    try {
      await fetch("/api/account/delete", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "cancel" }),
      });
      await refreshUser();
    } finally {
      setBannerBusy(false);
    }
  }

  const perms = user?.permissions || [];
  const canManageOAuth = Boolean(
    user?.isAdmin || perms.includes("*") || perms.includes("oauth:manage")
  );
  const canManageEmails = Boolean(
    user?.isAdmin ||
      perms.includes("*") ||
      perms.includes("email:manage") ||
      perms.includes("oauth:manage")
  );
  const canManageRoles = Boolean(
    user?.isAdmin || perms.includes("*") || perms.includes("roles:manage")
  );
  const canManageUsers = Boolean(
    user?.isAdmin || perms.includes("*") || perms.includes("users:manage")
  );
  const canManageScopes = Boolean(
    user?.isAdmin ||
      perms.includes("*") ||
      perms.includes("scopes:manage") ||
      perms.includes("oauth:manage")
  );
  const canAccessDevelopers = Boolean(
    canManageOAuth || canManageEmails || perms.includes("developer:access")
  );
  const canAccessStudio = Boolean(canManageRoles || canManageScopes);

  const developerPortalLinks = [
    { href: "/developers", label: "Overview", icon: LayoutDashboard, exact: true },
    ...(canManageOAuth
      ? [
          {
            href: "/developers/oauth",
            label: "OAuth / SSO Apps",
            icon: Globe,
            exact: false,
          },
        ]
      : []),
    ...(canManageEmails
      ? [
          {
            href: "/developers/emails",
            label: "Email API",
            icon: Mail,
            exact: false,
          },
        ]
      : []),
    {
      href: "/scopes",
      label: "Scopes Reference",
      icon: BookOpen,
      exact: false,
    },
  ];

  const studioPortalLinks = [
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
    {
      href: "/scopes",
      label: "Scopes Reference",
      icon: BookOpen,
      exact: false,
    },
  ];

  const primaryLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/apps", label: "Apps", icon: LayoutGrid },
    ...(user
      ? [
          {
            href: "/account",
            label: `${SITE_SETTINGS.brandPrefix} Profile`,
            icon: User,
          },
          {
            href: "/account/badges",
            label: "Badges",
            icon: Award,
          },
          {
            href: "/account/security",
            label: "Security & Links",
            icon: KeyRound,
          },
          { href: "/account/apps", label: "Connected Apps", icon: Globe },
          { href: "/device", label: "Device Login", icon: QrCode },
        ]
      : authLoading
        ? []
        : [
            { href: "/sign-in", label: "Sign In", icon: LogIn },
            ...(SITE_SETTINGS.features.enablePublicSignUp
              ? [{ href: "/sign-up", label: "Create Account", icon: UserPlus }]
              : []),
            { href: "/device", label: "Device Login", icon: QrCode },
          ]),
  ];

  const adminLinks = [
    ...(canManageUsers
      ? [{ href: "/admin/users", label: "Registered Users", icon: Users }]
      : []),
  ];

  const legalLinks = [
    { href: "/privacy", label: "Privacy Policy", icon: Scale },
    { href: "/terms", label: "Terms of Service", icon: FileText },
  ];

  const q = quickFilter.trim().toLowerCase();
  const filteredDevLinks = q
    ? developerPortalLinks.filter((l) => l.label.toLowerCase().includes(q))
    : developerPortalLinks;
  const filteredStudioLinks = q
    ? studioPortalLinks.filter((l) => l.label.toLowerCase().includes(q))
    : studioPortalLinks;
  const filteredPrimary = q
    ? primaryLinks.filter((l) => l.label.toLowerCase().includes(q))
    : primaryLinks;
  const filteredAdmin = q
    ? adminLinks.filter((l) => l.label.toLowerCase().includes(q))
    : adminLinks;

  const activePrimaryColor =
    PRIMARY_COLORS.find((c) => c.id === theme.primary) || PRIMARY_COLORS[6];
  const activePresetLabel =
    THEME_PRESETS.find((p) => p.id === theme.preset)?.label || "Custom";

  function renderNavLink(
    href: string,
    label: string,
    Icon: typeof Home,
    exact = false,
    staggerIdx = 0
  ) {
    const active = exact
      ? pathname === href
      : pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
    return (
      <Link
        key={href}
        href={href}
        style={{ animationDelay: `${Math.min(staggerIdx * 28, 280)}ms` }}
        className={`animate-menu-item flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium transition ${
          active
            ? "border-indigo-500/35 bg-indigo-600/20 font-semibold text-indigo-300"
            : "border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-white"
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{label}</span>
      </Link>
    );
  }

  // Show full Suspension Screen if account is banned (and not being impersonated by an admin)
  const isSuspendedUser = Boolean(
    user?.ban?.banned && !user?.impersonation?.active
  );

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#07090e] text-slate-100 lg:flex">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden border-slate-800/80 bg-[#0a0d14] lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-[17rem] lg:flex-col lg:border-r lg:border-slate-800/80 lg:bg-[#0a0d14]">
        <div className="flex h-16 items-center justify-between gap-2 border-b border-slate-800/80 px-3">
          <Link
            href={isDevelopersArea ? "/developers" : isStudioArea ? "/studio" : "/"}
            className="flex min-w-0 items-center gap-2.5"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-xs font-extrabold text-white shadow-lg shadow-indigo-500/25">
              {isDevelopersArea ? (
                <Code2 className="h-4 w-4" />
              ) : isStudioArea ? (
                <Palette className="h-4 w-4" />
              ) : (
                SITE_SETTINGS.shortName
              )}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-bold text-white">
                {isDevelopersArea
                  ? `${SITE_SETTINGS.brandPrefix} Developers`
                  : isStudioArea
                    ? `${SITE_SETTINGS.brandPrefix} Studio`
                    : SITE_SETTINGS.siteName}
              </div>
              <div className="truncate text-[11px] text-slate-400">
                {isDevelopersArea
                  ? "OAuth SSO & Email API"
                  : isStudioArea
                    ? "Roles, Badges & Scopes"
                    : SITE_SETTINGS.tagline}
              </div>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            <AppLauncher align="left" />
            <ThemeCustomizer theme={theme} onChange={updateTheme} align="left" />
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              value={quickFilter}
              onChange={(e) => setQuickFilter(e.target.value)}
              placeholder={
                isDevelopersArea
                  ? "Filter developer tools..."
                  : "Quick jump (Ctrl+K)..."
              }
              className="w-full rounded-xl border border-slate-800 bg-slate-950/90 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {isIsolatedPortal ? (
            <div className="space-y-4">
              <Link
                href="/account"
                className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-indigo-500/60 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-indigo-400" />
                Back to {SITE_SETTINGS.siteName}
              </Link>

              <div>
                <div className="flex items-center justify-between px-3 pb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {isDevelopersArea ? "Developers" : "Identity Studio"}
                  </span>
                  <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold text-indigo-300">
                    {isDevelopersArea ? "API" : "STUDIO"}
                  </span>
                </div>
                <nav className="space-y-1">
                  {(isDevelopersArea ? filteredDevLinks : filteredStudioLinks).map(
                    (l, i) => renderNavLink(l.href, l.label, l.icon, l.exact, i)
                  )}
                </nav>
              </div>
            </div>
          ) : (
            <>
              <div>
                <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Account
                </div>
                <nav className="space-y-1">
                  {filteredPrimary.map((l, i) =>
                    renderNavLink(
                      l.href,
                      l.label,
                      l.icon,
                      l.href === "/" || l.href === "/account",
                      i
                    )
                  )}
                  {authLoading && (
                    <div className="space-y-1.5 px-1 pt-1">
                      <div className="h-8 animate-pulse rounded-xl bg-slate-800/70" />
                      <div className="h-8 animate-pulse rounded-xl bg-slate-800/50" />
                    </div>
                  )}
                </nav>
              </div>

              {filteredAdmin.length > 0 && (
                <div>
                  <div className="flex items-center justify-between px-3 pb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Identity Admin
                    </span>
                    <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] font-bold text-indigo-300">
                      {user?.isAdmin
                        ? "ADMIN"
                        : (user?.role || "STAFF").toUpperCase()}
                    </span>
                  </div>
                  <nav className="space-y-1">
                    {filteredAdmin.map((l, i) =>
                      renderNavLink(l.href, l.label, l.icon, false, i)
                    )}
                  </nav>
                </div>
              )}

              {(canAccessStudio || canAccessDevelopers || !q || "scopes".includes(q)) && (
                <div>
                  <div className="flex items-center justify-between px-3 pb-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Platform
                    </span>
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                      SSE
                    </span>
                  </div>
                  <nav className="space-y-1">
                    {canAccessStudio &&
                      (!q ||
                        "studio".includes(q) ||
                        "roles".includes(q) ||
                        "badges".includes(q) ||
                        "scopes".includes(q)) &&
                      renderNavLink("/studio", "Studio", Palette, false, 0)}
                    {canAccessDevelopers &&
                      (!q ||
                        "developers".includes(q) ||
                        "oauth".includes(q) ||
                        "email".includes(q)) &&
                      renderNavLink("/developers", "Developers", Code2, false, 1)}
                    {(!q || "scopes".includes(q) || "docs".includes(q)) &&
                      renderNavLink("/scopes", "Scopes Reference", BookOpen, false, 2)}
                  </nav>
                </div>
              )}
            </>
          )}
        </div>

        <div className="space-y-3 border-t border-slate-800/80 p-3">
          {!isIsolatedPortal && (
            <div className="flex items-center justify-center gap-3 text-[11px] text-slate-500">
              <Link href="/privacy" className="hover:text-slate-300">
                Privacy
              </Link>
              <span>·</span>
              <Link href="/terms" className="hover:text-slate-300">
                Terms
              </Link>
            </div>
          )}

          {authLoading ? (
            <div className="h-11 animate-pulse rounded-xl bg-slate-800/70" />
          ) : user ? (
            <AccountSwitcher />
          ) : (
            <Link
              href="/sign-in"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <LogIn className="h-4 w-4" />
              Sign In
            </Link>
          )}
        </div>
      </aside>

      {/* Fixed Mobile Top Header */}
      <header className="sse-mobile-header flex items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0a0d14]/90 backdrop-blur-md lg:hidden">
        <Link
          href={isDevelopersArea ? "/developers" : isStudioArea ? "/studio" : "/"}
          className="flex min-w-0 items-center gap-2.5"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-[11px] font-extrabold text-white shadow-md shadow-indigo-500/25">
            {isDevelopersArea ? (
              <Code2 className="h-4 w-4" />
            ) : isStudioArea ? (
              <Palette className="h-4 w-4" />
            ) : (
              SITE_SETTINGS.shortName
            )}
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-extrabold tracking-tight text-white">
              {isDevelopersArea
                ? `${SITE_SETTINGS.brandPrefix} Developers`
                : isStudioArea
                  ? `${SITE_SETTINGS.brandPrefix} Studio`
                  : SITE_SETTINGS.siteName}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-slate-400">
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: activePrimaryColor.c500 }}
              />
              <span className="truncate">
                {isDevelopersArea
                  ? "OAuth SSO & Email API"
                  : isStudioArea
                    ? "Roles, Badges & Scopes"
                    : user
                      ? user.name
                      : activePresetLabel}
              </span>
            </div>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5">
          <AppLauncher align="right" />
          <ThemeCustomizer theme={theme} onChange={updateTheme} align="right" />

          <button
            type="button"
            onClick={() =>
              updateTheme({
                ...theme,
                mode: theme.mode === "light" ? "dark" : "light",
              })
            }
            aria-label="Toggle Dark or Light Mode"
            title={theme.mode === "light" ? "Switch to Dark Mode" : "Switch to Light Mode"}
            className="inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 transition hover:border-indigo-500/60 hover:bg-slate-800/80 active:scale-95"
          >
            {theme.mode === "light" ? (
              <Moon className="h-4 w-4 text-indigo-400" />
            ) : (
              <Sun className="h-4 w-4 text-amber-400" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Wrapper */}
      <div className="sse-main-shell flex min-w-0 flex-1 flex-col lg:pl-[17rem]">
        {/* Safe Admin Impersonation Banner */}
        {user?.impersonation?.active && (
          <div className="border-b border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-200">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Admin Support View: Impersonating{" "}
                  <strong className="text-white">{user.name}</strong> ({user.email})
                  as {user.impersonation.adminName}.
                </span>
              </div>
              <button
                type="button"
                disabled={bannerBusy}
                onClick={() => void stopImpersonation()}
                className="rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {bannerBusy ? "Exiting..." : "Stop Impersonating"}
              </button>
            </div>
          </div>
        )}

        {/* Scheduled Deletion Warning Banner */}
        {user?.scheduledDeletion && !isSuspendedUser && (
          <div className="border-b border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>
                  This account is scheduled for permanent deletion on{" "}
                  <strong className="text-white">
                    {new Date(user.scheduledDeletion.deleteAfter).toLocaleDateString()}
                  </strong>
                  .
                </span>
              </div>
              <button
                type="button"
                disabled={bannerBusy}
                onClick={() => void cancelScheduledDeletion()}
                className="rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {bannerBusy ? "Restoring..." : "Cancel Deletion"}
              </button>
            </div>
          </div>
        )}

        <main
          className={`mx-auto w-full max-w-5xl flex-1 pt-5 sm:px-6 lg:px-8 lg:pt-8 ${
            isFocusedAuthFlow ? "sse-main-content-compact" : "sse-main-content"
          }`}
        >
          {isSuspendedUser ? (
            <div className="mx-auto mt-12 max-w-md rounded-3xl border border-rose-500/40 bg-slate-900/80 p-8 text-center shadow-2xl">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
                <ShieldAlert className="h-7 w-7" />
              </div>
              <h1 className="text-xl font-extrabold text-white">
                Account Suspended
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                {user?.ban?.reason ||
                  "Your SSE account has been suspended by an administrator."}
              </p>
              {user?.ban?.expiresAt && (
                <p className="mt-2 font-mono text-[11px] text-amber-300">
                  Suspension lifts:{" "}
                  {new Date(user.ban.expiresAt).toLocaleString()}
                </p>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-rose-500"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Animated Mobile Sheet */}
      {dockOpen && (
        <div className="animate-backdrop-in fixed inset-0 z-50 flex flex-col justify-end bg-black/75 backdrop-blur-sm lg:hidden">
          <div
            className="flex-1"
            onClick={() => setDockOpen(false)}
            aria-hidden="true"
          />
          <div className="animate-sheet-up sse-mobile-sheet overflow-y-auto rounded-t-3xl border-t border-slate-800 bg-[#0b0e16] pt-4 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-700" />

            <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-[10px] font-extrabold text-white">
                  {isDevelopersArea ? (
                    <Code2 className="h-3.5 w-3.5" />
                  ) : isStudioArea ? (
                    <Palette className="h-3.5 w-3.5" />
                  ) : (
                    SITE_SETTINGS.shortName
                  )}
                </div>
                <div>
                  <div className="text-xs font-extrabold text-white">
                    {isDevelopersArea
                      ? `${SITE_SETTINGS.brandPrefix} Developers`
                      : isStudioArea
                        ? `${SITE_SETTINGS.brandPrefix} Studio`
                        : SITE_SETTINGS.siteName}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {activePresetLabel} · {activePrimaryColor.label}
                  </div>
                </div>
              </div>

              <div className="flex items-center rounded-xl border border-slate-800 bg-slate-900 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => updateTheme({ ...theme, mode: "light" })}
                  className={`rounded-lg p-1.5 transition ${
                    theme.mode === "light"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400"
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => updateTheme({ ...theme, mode: "dark" })}
                  className={`rounded-lg p-1.5 transition ${
                    theme.mode === "dark"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400"
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => updateTheme({ ...theme, mode: "system" })}
                  className={`rounded-lg p-1.5 transition ${
                    theme.mode === "system"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400"
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {isIsolatedPortal ? (
              <div className="space-y-3">
                <Link
                  href="/account"
                  className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:border-indigo-500"
                >
                  <ArrowLeft className="h-4 w-4 text-indigo-400" />
                  Back to {SITE_SETTINGS.siteName}
                </Link>

                <div>
                  <div className="flex items-center gap-1.5 px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {isDevelopersArea ? (
                      <Code2 className="h-3 w-3 text-indigo-400" />
                    ) : (
                      <Palette className="h-3 w-3 text-violet-400" />
                    )}
                    {isDevelopersArea ? "Developers" : "Identity Studio"}
                  </div>
                  <div className="space-y-1">
                    {(isDevelopersArea
                      ? filteredDevLinks
                      : filteredStudioLinks
                    ).map((l, i) =>
                      renderNavLink(l.href, l.label, l.icon, l.exact, i)
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="mb-4">
                  {authLoading ? (
                    <div className="h-12 animate-pulse rounded-2xl bg-slate-900/70" />
                  ) : user ? (
                    <AccountSwitcher
                      compact
                      onActionDone={() => setDockOpen(false)}
                    />
                  ) : (
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
                      <div className="text-xs text-slate-300">
                        Sign in to {SITE_SETTINGS.siteName}
                      </div>
                      <Link
                        href="/sign-in"
                        className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        Sign In
                      </Link>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  {filteredPrimary.map((l, i) =>
                    renderNavLink(
                      l.href,
                      l.label,
                      l.icon,
                      l.href === "/" || l.href === "/account",
                      i
                    )
                  )}
                </div>

                {filteredAdmin.length > 0 && (
                  <div className="mt-4 border-t border-slate-800/80 pt-4">
                    <div className="flex items-center gap-1.5 px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <Shield className="h-3 w-3 text-indigo-400" />
                      Identity Admin
                    </div>
                    <div className="space-y-1">
                      {filteredAdmin.map((l, i) =>
                        renderNavLink(
                          l.href,
                          l.label,
                          l.icon,
                          false,
                          i + filteredPrimary.length
                        )
                      )}
                    </div>
                  </div>
                )}

                <div className="mt-4 border-t border-slate-800/80 pt-4">
                  <div className="flex items-center gap-1.5 px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <Code2 className="h-3 w-3 text-emerald-400" />
                    Platform
                  </div>
                  <div className="space-y-1">
                    {canAccessStudio &&
                      renderNavLink("/studio", "Studio", Palette, false, 0)}
                    {canAccessDevelopers &&
                      renderNavLink("/developers", "Developers", Code2, false, 1)}
                    {renderNavLink("/scopes", "Scopes Reference", BookOpen, false, 2)}
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-slate-800/80 pt-3">
                  {legalLinks.map((l, i) =>
                    renderNavLink(l.href, l.label, l.icon, true, i)
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Mobile Floating Dock */}
      {!isFocusedAuthFlow && (
        <div className="sse-mobile-dock fixed left-1/2 z-[60] -translate-x-1/2 lg:hidden">
          <div className="flex items-center rounded-2xl border border-slate-700/80 bg-[#111520]/95 p-1.5 shadow-[0_10px_35px_rgba(0,0,0,0.65)] backdrop-blur-md">
            {dockOpen ? (
              <div className="flex items-center gap-2 px-2">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  autoFocus
                  value={quickFilter}
                  onChange={(e) => setQuickFilter(e.target.value)}
                  placeholder="Find page..."
                  className="w-40 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setDockOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800/80 active:scale-95"
              >
                <Search className="h-3.5 w-3.5 text-indigo-400" />
                <span>Find</span>
              </button>
            )}

            <div className="mx-1 h-5 w-px bg-slate-700/80" />

            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800/80 active:scale-95"
            >
              <span
                className={`inline-flex transition-transform duration-300 ${
                  dockOpen ? "rotate-90" : "rotate-0"
                }`}
              >
                {dockOpen ? (
                  <X className="h-4 w-4 text-rose-400" />
                ) : (
                  <Menu className="h-4 w-4 text-indigo-400" />
                )}
              </span>
              <span>Menu</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
