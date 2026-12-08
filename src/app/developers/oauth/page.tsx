"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  ShieldOff,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { SITE_SETTINGS } from "@/lib/site-settings";

interface OAuthClientRow {
  clientId: string;
  name?: string;
  uri?: string | null;
  icon?: string | null;
  description?: string | null;
  redirectUris?: string[];
  scopes?: string[];
  skipConsent?: boolean;
  public?: boolean;
  authorizedUserCount?: number;
}

export default function DevelopersOAuthListPage() {
  const [clients, setClients] = useState<OAuthClientRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyClient, setBusyClient] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [secretBanner, setSecretBanner] = useState<{
    title: string;
    client_id: string;
    client_secret: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/oauth-clients", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const j = await res.json();
        setClients(j.clients || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function rotateSecret(c: OAuthClientRow) {
    if (
      !confirm(
        `Generate a new Client Secret for "${c.name || c.clientId}"? The old secret will stop working immediately.`
      )
    ) {
      return;
    }
    setBusyClient(c.clientId);
    setError(null);
    try {
      const res = await fetch("/api/admin/oauth-clients", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: c.clientId, rotate_secret: true }),
      });
      const j = await res.json();
      if (res.ok && j.client_secret) {
        setSecretBanner({
          title: `New Secret for ${c.name || c.clientId}`,
          client_id: c.clientId,
          client_secret: j.client_secret,
        });
      } else {
        setError(j.error || "Could not rotate secret.");
      }
    } finally {
      setBusyClient(null);
    }
  }

  async function revokeConsents(c: OAuthClientRow) {
    if (
      !confirm(
        `Revoke all user consents for "${c.name || c.clientId}"? Users will re-authorize on next sign-in.`
      )
    ) {
      return;
    }
    setBusyClient(c.clientId);
    try {
      const res = await fetch("/api/admin/oauth-clients", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: c.clientId, revoke_all_consents: true }),
      });
      if (res.ok) {
        setToast(`Cleared saved consents for "${c.name || c.clientId}".`);
        window.setTimeout(() => setToast(null), 3000);
        await load();
      }
    } finally {
      setBusyClient(null);
    }
  }

  async function deleteClient(c: OAuthClientRow) {
    if (
      !confirm(
        `Permanently delete "${c.name || c.clientId}"? External logins using it will stop working immediately.`
      )
    ) {
      return;
    }
    setBusyClient(c.clientId);
    try {
      const res = await fetch(
        `/api/admin/oauth-clients?clientId=${encodeURIComponent(c.clientId)}`,
        { method: "DELETE", credentials: "include" }
      );
      if (res.ok) {
        setToast(`Deleted "${c.name || c.clientId}".`);
        window.setTimeout(() => setToast(null), 3000);
        await load();
      }
    } finally {
      setBusyClient(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-white">
            <Globe className="h-5 w-5 text-indigo-400" />
            OAuth / SSO Apps ({clients.length})
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Manage registered {SITE_SETTINGS.brandPrefix} websites, allowed
            scopes, and client secrets.
          </p>
        </div>

        <Link
          href="/developers/oauth/new"
          className="inline-flex items-center gap-1.5 self-start rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 sm:self-center"
        >
          <Plus className="h-4 w-4" />
          Register New OAuth App
        </Link>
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

      {secretBanner && (
        <div className="space-y-3 rounded-3xl border border-emerald-500/50 bg-emerald-950/30 p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-sm font-extrabold text-emerald-300">
                {secretBanner.title}
              </div>
              <p className="text-xs text-slate-300">
                Copy this secret now — it will never be shown again.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSecretBanner(null)}
              className="rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5">
            <code className="truncate font-mono text-xs text-emerald-300">
              {secretBanner.client_secret}
            </code>
            <CopyButton value={secretBanner.client_secret} label="Copy" />
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <div className="h-36 animate-pulse rounded-3xl bg-slate-900/70" />
          <div className="h-36 animate-pulse rounded-3xl bg-slate-900/70" />
        </div>
      ) : clients.length === 0 ? (
        <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-10 text-center">
          <Globe className="mx-auto mb-3 h-10 w-10 text-indigo-400" />
          <div className="text-sm font-extrabold text-white">
            No OAuth Apps Registered Yet
          </div>
          <Link
            href="/developers/oauth/new"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            Register First OAuth App
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {clients.map((c) => {
            return (
              <div
                key={c.clientId}
                className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Globe className="h-4 w-4 shrink-0 text-indigo-400" />
                    <h3 className="text-base font-extrabold text-white">
                      {c.name || c.clientId}
                    </h3>
                    {c.skipConsent && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        Trusted 1st-Party
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
                      <Users className="h-3 w-3 text-indigo-400" />
                      {c.authorizedUserCount ?? 0} linked
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <code className="break-all rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-300">
                      {c.clientId}
                    </code>
                    <CopyButton value={c.clientId} label="" />
                    {c.uri && (
                      <a
                        href={c.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:underline"
                      >
                        {c.uri}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  {c.description && (
                    <p className="text-xs text-slate-400">{c.description}</p>
                  )}

                  {Array.isArray(c.scopes) && c.scopes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {c.scopes.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-indigo-300"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Dedicated Clean Footer Action Bar */}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800/80 pt-3">
                  <Link
                    href={`/developers/oauth/${encodeURIComponent(c.clientId)}/edit`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-indigo-500 hover:text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </Link>
                  {!c.public && (
                    <button
                      type="button"
                      disabled={busyClient === c.clientId}
                      onClick={() => void rotateSecret(c)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      New Secret
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyClient === c.clientId}
                    onClick={() => void revokeConsents(c)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-amber-500"
                  >
                    <ShieldOff className="h-3.5 w-3.5" />
                    Clear Consents
                  </button>
                  <button
                    type="button"
                    disabled={busyClient === c.clientId}
                    onClick={() => void deleteClient(c)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
