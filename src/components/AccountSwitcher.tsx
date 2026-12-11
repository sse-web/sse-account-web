"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronUp,
  Loader2,
  LogOut,
  Plus,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import {
  listDeviceAccounts,
  signOutAllDeviceAccounts,
  signOutSingleDeviceAccount,
  switchDeviceAccount,
  type DeviceAccountGroup,
} from "@/lib/multi-session-client";

export function AccountSwitcher({
  onActionDone,
  compact = false,
}: {
  onActionDone?: () => void;
  compact?: boolean;
}) {
  const { user, clearUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [accounts, setAccounts] = useState<DeviceAccountGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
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
  }, [open]);

  async function loadAccounts() {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listDeviceAccounts(user.userId);
      setAccounts(list);
    } finally {
      setLoading(false);
    }
  }

  function toggleMenu() {
    const next = !open;
    setOpen(next);
    if (next) void loadAccounts();
  }

  async function handleSwitchAccount(account: DeviceAccountGroup) {
    if (account.isActive || busyKey) return;
    setBusyKey(`switch:${account.userId}`);
    setError(null);
    try {
      const res = await switchDeviceAccount(account.primaryToken);
      if (!res.ok) {
        setError(res.error || "Could not switch account.");
        return;
      }
      setOpen(false);
      onActionDone?.();
      window.location.reload();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSingleSignOut(targetUserId: string) {
    if (!user || busyKey) return;
    setBusyKey(`logout:${targetUserId}`);
    setError(null);
    try {
      const res = await signOutSingleDeviceAccount({
        targetUserId,
        activeUserId: user.userId,
      });

      if (res.status === "error") {
        setError(res.error);
        return;
      }

      if (res.status === "signed_out_all") {
        setOpen(false);
        onActionDone?.();
        clearUser();
        window.location.assign("/");
        return;
      }

      if (res.status === "switched") {
        setOpen(false);
        onActionDone?.();
        window.location.reload();
        return;
      }

      // Signed out a background account: refresh the switcher list cleanly
      await loadAccounts();
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSignOutAll() {
    if (busyKey) return;
    setBusyKey("logout:all");
    setOpen(false);
    onActionDone?.();
    try {
      await signOutAllDeviceAccounts();
    } finally {
      clearUser();
      window.location.assign("/");
    }
  }

  if (!user) return null;

  const hasMultiple = accounts.length > 1;
  const activeLabel = user.username ? `@${user.username}` : user.name;

  return (
    <div ref={rootRef} className="relative w-full">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-2">
        <button
          type="button"
          onClick={toggleMenu}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          {user.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.image}
              alt={user.name}
              className="h-8 w-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-xs font-semibold text-white">
              <span className="truncate">{user.name}</span>
              <VerifiedBadge
                verification={user.verification}
                accountName={user.name}
                size="sm"
                interactive={false}
              />
            </div>
            <div className="truncate text-[10px] text-slate-400">
              {user.username ? `@${user.username}` : user.email}
            </div>
          </div>
          <ChevronUp
            className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        {!compact && (
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() => void handleSingleSignOut(user.userId)}
            title={`Sign out ${activeLabel} only`}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300 disabled:opacity-50"
          >
            {busyKey === `logout:${user.userId}` ? (
              <Loader2 className="h-4 w-4 animate-spin text-rose-400" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {open && (
        <div
          className={`animate-popover-in sse-popover-shadow z-50 w-full rounded-2xl border border-slate-700/90 bg-[#0b1120] p-2 ${
            compact ? "mt-2" : "absolute bottom-full left-0 mb-2"
          }`}
        >
          <div className="flex items-center justify-between px-2 py-1">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Users className="h-3 w-3 text-indigo-400" />
              Signed-In Accounts {accounts.length > 0 ? `(${accounts.length})` : ""}
            </span>
            {loading && <Loader2 className="h-3 w-3 animate-spin text-slate-400" />}
          </div>

          {error && (
            <div className="mx-1 mt-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
              {error}
            </div>
          )}

          <div className="mt-1 max-h-56 space-y-1 overflow-y-auto">
            {accounts.length <= 1 ? (
              <div className="rounded-xl bg-slate-950/70 px-2.5 py-2 text-[11px] text-slate-400">
                Signed in as <strong className="text-white">{user.name}</strong>.
                Add another account below to switch or pick accounts during OAuth
                sign-in.
              </div>
            ) : (
              accounts.map((item) => {
                const label = item.username || item.name;
                const isSwitching = busyKey === `switch:${item.userId}`;
                const isLoggingOut = busyKey === `logout:${item.userId}`;
                return (
                  <div
                    key={item.userId}
                    className={`flex items-center justify-between gap-1.5 rounded-xl border px-2 py-1.5 transition ${
                      item.isActive
                        ? "border-indigo-500/35 bg-indigo-600/20 text-white"
                        : "border-transparent text-slate-300 hover:bg-slate-800/80 hover:text-white"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={item.isActive || busyKey !== null}
                      onClick={() => void handleSwitchAccount(item)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs disabled:cursor-default"
                    >
                      {item.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.image}
                          alt={label}
                          className="h-6 w-6 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                          {label.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="truncate font-semibold">{label}</span>
                          {item.isActive && (
                            <Check className="h-3 w-3 shrink-0 text-emerald-400" />
                          )}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {item.email}
                        </div>
                      </div>
                      {isSwitching && (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-400" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() => void handleSingleSignOut(item.userId)}
                      title={`Sign out ${label} only`}
                      className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-50"
                    >
                      {isLoggingOut ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-400" />
                      ) : (
                        <LogOut className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-2 space-y-1 border-t border-slate-800 pt-2">
            <Link
              href="/sign-in?addAccount=1"
              onClick={() => {
                setOpen(false);
                onActionDone?.();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-indigo-300 transition hover:bg-slate-800/80"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Another SSE Account
            </Link>

            {hasMultiple ? (
              <>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleSingleSignOut(user.userId)}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Sign out {activeLabel}</span>
                </button>
                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleSignOutAll()}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-rose-300 transition hover:bg-rose-500/10 disabled:opacity-50"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span>Sign out of all accounts ({accounts.length})</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => void handleSignOutAll()}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/10 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
