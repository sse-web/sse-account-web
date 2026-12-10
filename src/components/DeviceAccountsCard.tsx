"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Loader2,
  LogOut,
  Plus,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import {
  listDeviceAccounts,
  signOutAllDeviceAccounts,
  signOutSingleDeviceAccount,
  switchDeviceAccount,
  type DeviceAccountGroup,
} from "@/lib/multi-session-client";

export function DeviceAccountsCard() {
  const { user, clearUser } = useAuth();
  const [accounts, setAccounts] = useState<DeviceAccountGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listDeviceAccounts(user.userId);
      setAccounts(list);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!user) return null;

  async function handleSwitch(acc: DeviceAccountGroup) {
    if (acc.isActive || busyKey) return;
    setBusyKey(`switch:${acc.userId}`);
    setError(null);
    try {
      const res = await switchDeviceAccount(acc.primaryToken);
      if (!res.ok) {
        setError(res.error || "Could not switch account.");
        return;
      }
      window.location.reload();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSingleSignOut(acc: DeviceAccountGroup) {
    if (!user || busyKey) return;
    setBusyKey(`logout:${acc.userId}`);
    setError(null);
    try {
      const res = await signOutSingleDeviceAccount({
        targetUserId: acc.userId,
        activeUserId: user.userId,
      });
      if (res.status === "error") {
        setError(res.error);
        return;
      }
      if (res.status === "signed_out_all") {
        clearUser();
        window.location.assign("/");
        return;
      }
      if (res.status === "switched") {
        window.location.reload();
        return;
      }
      await load();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSignOutAll() {
    if (busyKey) return;
    setBusyKey("logout:all");
    try {
      await signOutAllDeviceAccounts();
    } finally {
      clearUser();
      window.location.assign("/");
    }
  }

  return (
    <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/60 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-400" />
            <h2 className="text-base font-bold text-white">
              Signed-In Accounts on This Browser ({accounts.length})
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            When 2 or more accounts are signed in, OAuth logins automatically
            ask which account to authorize. You can sign out any single account
            or sign out of all accounts at once.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/sign-in?addAccount=1"
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-3 py-1.5 text-xs font-semibold text-indigo-300 hover:bg-indigo-500/20"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Account
          </Link>
          {accounts.length > 1 && (
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => void handleSignOutAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
            >
              {busyKey === "logout:all" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              Sign Out All Accounts
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-5 text-center text-xs text-slate-400">
          Loading signed-in accounts...
        </div>
      ) : accounts.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
          Signed in as <strong className="text-white">{user.name}</strong>.
        </div>
      ) : (
        <div className="divide-y divide-slate-800/80 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/60">
          {accounts.map((acc) => {
            const displayName = acc.username || acc.name;
            const isSwitching = busyKey === `switch:${acc.userId}`;
            const isLoggingOut = busyKey === `logout:${acc.userId}`;
            return (
              <div
                key={acc.userId}
                className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {acc.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={acc.image}
                      alt={displayName}
                      className="h-9 w-9 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-extrabold text-white">
                      {displayName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-xs font-bold text-white">
                        {displayName}
                      </span>
                      {acc.isActive && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Active
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">
                      {acc.email}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {!acc.isActive && (
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleSwitch(acc)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-indigo-500 hover:text-white disabled:opacity-50"
                    >
                      {isSwitching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ArrowLeftRight className="h-3.5 w-3.5 text-indigo-400" />
                      )}
                      Switch
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleSingleSignOut(acc)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    {isLoggingOut ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LogOut className="h-3.5 w-3.5" />
                    )}
                    Sign Out
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
