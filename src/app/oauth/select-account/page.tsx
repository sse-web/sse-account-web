"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Globe,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useAuth } from "@/components/AuthContext";
import { SITE_SETTINGS } from "@/lib/site-settings";
import {
  listDeviceAccounts,
  switchDeviceAccount,
  type DeviceAccountGroup,
} from "@/lib/multi-session-client";

interface ResolvedClientMeta {
  name: string | null;
  uri: string | null;
  domain: string | null;
  icon: string | null;
  trusted: boolean;
}

function SelectAccountInner() {
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const clientId = searchParams.get("client_id") || "";
  const hasSignedQuery = Boolean(
    clientId || searchParams.get("sig") || searchParams.get("oauth_query")
  );

  const [clientMeta, setClientMeta] = useState<ResolvedClientMeta | null>(null);
  const [loadingClient, setLoadingClient] = useState(Boolean(clientId));
  const [accounts, setAccounts] = useState<DeviceAccountGroup[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load requesting OAuth application metadata (name, icon, domain, trusted badge)
  useEffect(() => {
    if (!clientId) {
      setLoadingClient(false);
      return;
    }
    let cancelled = false;
    setLoadingClient(true);

    async function loadClient() {
      try {
        const res = await fetch(
          `/api/oauth/client-info?client_id=${encodeURIComponent(clientId)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && (data?.name || data?.domain || data?.icon)) {
            setClientMeta({
              name: data.name || null,
              uri: data.uri || null,
              domain: data.domain || null,
              icon: data.icon || null,
              trusted: Boolean(data.trusted),
            });
            return;
          }
        }
      } catch {
        // fallback below
      }

      try {
        const res = await fetch(
          `/api/auth/oauth2/public-client?client_id=${encodeURIComponent(clientId)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = await res.json();
          const name = data?.name || data?.client_name || null;
          const uri = data?.uri || data?.client_uri || null;
          const icon = data?.icon || data?.logo_uri || null;
          let domain: string | null = null;
          if (typeof uri === "string" && uri) {
            try {
              domain = new URL(uri).hostname;
            } catch {
              domain = null;
            }
          }
          if (!cancelled && (name || domain || icon)) {
            setClientMeta({ name, uri, domain, icon, trusted: false });
          }
        }
      } catch {
        // leave default fallback label
      }
    }

    loadClient().finally(() => {
      if (!cancelled) setLoadingClient(false);
    });

    return () => {
      cancelled = true;
    };
  }, [clientId]);

  // Load all signed-in accounts on this browser
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    setLoadingAccounts(true);

    listDeviceAccounts(user?.userId || null)
      .then((list) => {
        if (cancelled) return;
        if (list.length > 0) {
          setAccounts(list);
        } else if (user) {
          setAccounts([
            {
              userId: user.userId,
              name: user.name,
              username: user.username,
              email: user.email,
              image: user.image,
              primaryToken: "",
              tokens: [],
              isActive: true,
            },
          ]);
        } else {
          setAccounts([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAccounts(false);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  async function handleChooseAccount(account: DeviceAccountGroup) {
    if (busyUserId) return;
    setBusyUserId(account.userId);
    setError(null);

    try {
      // 1. Switch active Better Auth session first if user picked a non-active account
      if (!account.isActive && account.primaryToken) {
        const sw = await switchDeviceAccount(account.primaryToken);
        if (!sw.ok) {
          setError(sw.error || "Could not switch to the selected account.");
          setBusyUserId(null);
          return;
        }
      }

      // 2. Resume OAuth 2.1 authorization flow via Better Auth `/oauth2/continue`.
      //    When `res.data.redirect` is true, `oauthProviderClient()` already initiates
      //    navigation to `res.data.url`. Avoid calling `window.location.assign` immediately
      //    on top of it so mobile Custom Tabs do not fire duplicate hits to the client callback.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const oauth2 = (authClient as any).oauth2;
      if (!oauth2?.continue) {
        throw new Error("OAuth Provider client plugin is not initialized.");
      }

      const res = await oauth2.continue({ selected: true });
      if (res?.error) {
        setError(
          res.error.message ||
            "Could not continue authorization for the selected account."
        );
        setBusyUserId(null);
        return;
      }

      const nextUrl = res?.data?.url || res?.url;
      const clientAutoRedirected = Boolean(res?.data?.redirect && res?.data?.url);

      if (typeof nextUrl === "string" && nextUrl) {
        if (!clientAutoRedirected) {
          window.location.replace(nextUrl);
        } else {
          window.setTimeout(() => {
            if (window.location.pathname.startsWith("/oauth/select-account")) {
              window.location.replace(nextUrl);
            }
          }, 700);
        }
        return;
      }

      // Fallback if response did not return a URL
      const rawSearch =
        typeof window !== "undefined" ? window.location.search : "";
      window.location.replace(`/oauth/consent${rawSearch}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not continue OAuth sign-in."
      );
      setBusyUserId(null);
    }
  }

  function handleUseDifferentAccount() {
    // Keep the exact signed OAuth query string untouched so Better Auth's HMAC `sig` stays valid.
    const rawSearch =
      typeof window !== "undefined" ? window.location.search : "";
    window.location.assign(`/sign-in${rawSearch}`);
  }

  if (!hasSignedQuery) {
    return (
      <div className="mx-auto mt-12 max-w-md rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-center shadow-xl">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-white">Invalid OAuth Request</h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          This account chooser can only be opened through an application&apos;s
          &ldquo;Sign in with {SITE_SETTINGS.brandPrefix}&rdquo; login link.
        </p>
        <Link
          href="/account"
          className="mt-5 inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          Back to {SITE_SETTINGS.siteName}
        </Link>
      </div>
    );
  }

  const displayAppName =
    clientMeta?.name ||
    clientMeta?.domain ||
    `${SITE_SETTINGS.brandPrefix} Connected App`;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-md flex-col justify-between px-1 py-6 sm:py-10">
      <div className="space-y-6">
        {/* Top App Identity + Heading (GitHub-style clean chooser) */}
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-900 shadow-lg">
            {clientMeta?.icon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clientMeta.icon}
                alt={displayAppName}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-indigo-500 to-violet-600 text-sm font-extrabold text-white">
                {loadingClient ? (
                  <Globe className="h-6 w-6 animate-pulse" />
                ) : (
                  SITE_SETTINGS.shortName
                )}
              </span>
            )}
          </div>

          {loadingClient ? (
            <div className="h-8 w-64 animate-pulse rounded-xl bg-slate-800/80" />
          ) : (
            <h1 className="text-2xl font-medium tracking-tight text-white sm:text-[26px]">
              Select user to authorize{" "}
              <span className="font-extrabold">{displayAppName}</span>
            </h1>
          )}

          {(clientMeta?.domain || clientMeta?.trusted) && (
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs">
              {clientMeta?.domain && (
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-900/80 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
                  <Lock className="h-3 w-3 text-emerald-400" />
                  {clientMeta.domain}
                </span>
              )}
              {clientMeta?.trusted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  Official {SITE_SETTINGS.brandPrefix} App
                </span>
              )}
            </div>
          )}
        </div>

        {/* Error Alert */}
        {error && (
          <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Accounts Selection Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75 shadow-2xl">
          {loadingAccounts ? (
            <div className="space-y-3 p-4">
              <div className="h-14 animate-pulse rounded-xl bg-slate-800/70" />
              <div className="h-14 animate-pulse rounded-xl bg-slate-800/60" />
            </div>
          ) : accounts.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No active {SITE_SETTINGS.brandPrefix} accounts found on this
              browser. Use the button below to sign in.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/90">
              {accounts.map((acc) => {
                const primaryLabel = acc.username || acc.name;
                const secondaryLabel =
                  acc.username && acc.name !== acc.username
                    ? acc.name
                    : acc.email;
                const isBusy = busyUserId === acc.userId;

                return (
                  <div
                    key={acc.userId}
                    className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      {acc.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={acc.image}
                          alt={primaryLabel}
                          className="h-10 w-10 shrink-0 rounded-full border border-slate-700/80 object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-extrabold text-white">
                          {primaryLabel.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div className="min-w-0 leading-tight">
                        {acc.isActive && (
                          <div className="text-[11px] font-medium text-slate-400">
                            Signed in as
                          </div>
                        )}
                        <div className="truncate text-sm font-bold text-white">
                          {primaryLabel}
                        </div>
                        {secondaryLabel && secondaryLabel !== primaryLabel && (
                          <div className="mt-0.5 truncate text-[11px] text-slate-400">
                            {secondaryLabel}
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busyUserId !== null}
                      onClick={() => void handleChooseAccount(acc)}
                      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition disabled:opacity-50 ${
                        acc.isActive
                          ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-500"
                          : "border border-slate-700 bg-slate-800/90 text-slate-100 hover:border-indigo-500 hover:bg-slate-800"
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : acc.isActive ? (
                        "Continue"
                      ) : (
                        "Select"
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Use a different account */}
        <button
          type="button"
          disabled={busyUserId !== null}
          onClick={handleUseDifferentAccount}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3.5 text-sm font-semibold text-slate-100 transition hover:border-indigo-500/70 hover:bg-slate-900 disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4 text-indigo-400" />
          Use a different account
        </button>
      </div>

      {/* Clean Minimal Footer */}
      <footer className="mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-slate-800/70 pt-5 text-xs text-slate-500">
        <Link href="/terms" className="hover:text-slate-300">
          Terms
        </Link>
        <Link href="/privacy" className="hover:text-slate-300">
          Privacy
        </Link>
        <Link href="/account/security" className="hover:text-slate-300">
          Manage Accounts
        </Link>
        <Link href="/" className="hover:text-slate-300">
          {SITE_SETTINGS.siteName}
        </Link>
      </footer>
    </div>
  );
}

export default function OAuthSelectAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="py-24 text-center text-sm text-slate-400">
          Loading accounts...
        </div>
      }
    >
      <SelectAccountInner />
    </Suspense>
  );
}
