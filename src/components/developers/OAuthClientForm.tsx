"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  KeyRound,
  Loader2,
  Save,
  ShieldCheck,
} from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { SITE_SETTINGS } from "@/lib/site-settings";
import {
  SYSTEM_DEFAULT_SCOPES,
  type OAuthScopeDefinition,
} from "@/lib/scope-constants";

interface OAuthClientRow {
  clientId: string;
  name?: string;
  uri?: string | null;
  icon?: string | null;
  description?: string | null;
  redirectUris?: string[];
  scopes?: string[];
  skipConsent?: boolean;
}

const FALLBACK_SCOPES = SYSTEM_DEFAULT_SCOPES.map((s) => ({
  id: s.slug,
  label: s.slug,
  title: s.title,
}));

export function OAuthClientForm({ editClientId }: { editClientId?: string }) {
  const router = useRouter();
  const isEdit = Boolean(editClientId);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [availableScopes, setAvailableScopes] = useState<
    Array<{ id: string; label: string; title: string }>
  >(FALLBACK_SCOPES);

  const [name, setName] = useState("");
  const [uri, setUri] = useState("");
  const [icon, setIcon] = useState("");
  const [description, setDescription] = useState("");
  const [redirectUris, setRedirectUris] = useState(
    "https://your-app.vercel.app/api/auth/callback/sse"
  );
  const [scopes, setScopes] = useState<string[]>([
    "openid",
    "profile",
    "email",
    "offline_access",
  ]);
  const [skipConsent, setSkipConsent] = useState(true);
  const [publicClient, setPublicClient] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCreds, setCreatedCreds] = useState<{
    name: string;
    client_id: string;
    client_secret?: string;
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch("/api/scopes", { cache: "no-store" }),
      editClientId
        ? fetch("/api/admin/oauth-clients", {
            cache: "no-store",
            credentials: "include",
          })
        : Promise.resolve(null),
    ])
      .then(async ([scRes, clRes]) => {
        if (scRes.ok) {
          const sj = (await scRes.json()) as { scopes?: OAuthScopeDefinition[] };
          if (Array.isArray(sj.scopes) && sj.scopes.length > 0) {
            setAvailableScopes(
              sj.scopes.map((s) => ({ id: s.slug, label: s.slug, title: s.title }))
            );
          }
        }
        if (editClientId && clRes && clRes.ok) {
          const cj = await clRes.json();
          const list = (cj.clients || []) as OAuthClientRow[];
          const found = list.find((c) => c.clientId === editClientId);
          if (!found) {
            setNotFound(true);
            return;
          }
          setName(found.name || "");
          setUri(found.uri || "");
          setIcon(found.icon || "");
          setDescription(found.description || "");
          setRedirectUris((found.redirectUris || []).join("\n"));
          setScopes(
            found.scopes && found.scopes.length > 0
              ? found.scopes
              : ["openid", "profile", "email"]
          );
          setSkipConsent(Boolean(found.skipConsent));
        }
      })
      .catch(() => setError("Could not load OAuth app details."))
      .finally(() => setLoading(false));
  }, [editClientId]);

  function toggleScope(id: string) {
    setScopes((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== id);
      }
      return [...prev, id];
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const uris = redirectUris
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (uris.length === 0) {
      setError("Enter at least one valid Redirect URI.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/oauth-clients", {
        method: isEdit ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? {
                clientId: editClientId,
                name: name.trim(),
                uri: uri.trim(),
                icon: icon.trim(),
                description: description.trim(),
                redirect_uris: uris,
                scopes,
                skip_consent: skipConsent,
              }
            : {
                name: name.trim(),
                uri: uri.trim(),
                icon: icon.trim(),
                description: description.trim(),
                redirect_uris: uris,
                scopes,
                skip_consent: skipConsent,
                public_client: publicClient,
              }
        ),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Could not save OAuth app.");
        return;
      }

      if (isEdit) {
        router.push("/developers/oauth");
        router.refresh();
      } else {
        setCreatedCreds({
          name: name.trim(),
          client_id: j.client?.client_id || j.client?.clientId || "",
          client_secret: j.client?.client_secret || j.client?.clientSecret,
        });
      }
    } catch {
      setError("Network error while saving OAuth app.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 py-8">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-slate-800/70" />
        <div className="h-96 animate-pulse rounded-3xl bg-slate-900/70" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <AlertTriangle className="mx-auto mb-3 h-9 w-9 text-amber-400" />
        <h2 className="text-lg font-extrabold text-white">OAuth App Not Found</h2>
        <Link
          href="/developers/oauth"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to OAuth Apps
        </Link>
      </div>
    );
  }

  if (createdCreds) {
    const prefix = SITE_SETTINGS.oauth.envPrefix;
    const envBlock = `${prefix}_CLIENT_ID=${createdCreds.client_id}${
      createdCreds.client_secret
        ? `\n${prefix}_CLIENT_SECRET=${createdCreds.client_secret}`
        : ""
    }`;

    return (
      <div className="mx-auto max-w-2xl space-y-5 rounded-3xl border border-emerald-500/45 bg-emerald-950/25 p-6">
        <div className="flex items-center gap-2.5 text-emerald-300">
          <ShieldCheck className="h-6 w-6" />
          <div>
            <h2 className="text-lg font-extrabold">
              Registered &ldquo;{createdCreds.name}&rdquo;
            </h2>
            <p className="text-xs text-slate-300">
              {createdCreds.client_secret
                ? "Copy your Client Secret now — it is hashed in MongoDB and will not be shown again."
                : "Public client: there is no secret. Copy your Client ID."}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/80 px-4 py-3">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase text-slate-500">
                Client ID
              </div>
              <div className="truncate font-mono text-xs text-white">
                {createdCreds.client_id}
              </div>
            </div>
            <CopyButton value={createdCreds.client_id} label="Copy" />
          </div>

          {createdCreds.client_secret && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/80 px-4 py-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  Client Secret (Shown Once)
                </div>
                <div className="truncate font-mono text-xs text-emerald-300">
                  {createdCreds.client_secret}
                </div>
              </div>
              <CopyButton value={createdCreds.client_secret} label="Copy" />
            </div>
          )}

          <div className="rounded-2xl border border-slate-800 bg-slate-950/90 p-3.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase text-slate-400">
                Ready-to-paste .env
              </span>
              <CopyButton value={envBlock} label="Copy .env" />
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] text-slate-300">
              {envBlock}
            </pre>
          </div>
        </div>

        <div className="flex justify-end">
          <Link
            href="/developers/oauth"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Done · Back to OAuth Apps
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/developers/oauth"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to OAuth / SSO Apps
        </Link>
        <h2 className="mt-1 text-xl font-extrabold text-white">
          {isEdit
            ? `Edit OAuth App · ${name || editClientId}`
            : `Register New ${SITE_SETTINGS.brandPrefix} OAuth App`}
        </h2>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-3xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Application Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. SSE RoleLogic"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Homepage URL
            </label>
            <input
              value={uri}
              onChange={(e) => setUri(e.target.value)}
              placeholder="https://sse-rolelogic.vercel.app"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              App Icon URL (optional)
            </label>
            <input
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              placeholder="https://.../icon.png"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Short Description (optional)
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Shown on SSE Accounts Homepage"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-300">
            Allowed Callback / Redirect URIs (one per line) *
          </label>
          <textarea
            required
            rows={3}
            value={redirectUris}
            onChange={(e) => setRedirectUris(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white"
          />
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-300">
              Allowed OAuth Scopes ({scopes.length} selected)
            </label>
            <Link
              href="/studio/scopes"
              className="text-[11px] font-semibold text-indigo-400 hover:underline"
            >
              Manage Scopes in Scope Studio →
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {availableScopes.map((s) => {
              const active = scopes.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  title={s.title}
                  onClick={() => toggleScope(s.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs transition ${
                    active
                      ? "border-indigo-500 bg-indigo-600/20 text-indigo-200"
                      : "border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
          <label className="flex items-center gap-2.5 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={skipConsent}
              onChange={(e) => setSkipConsent(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-indigo-500"
            />
            Trusted First-Party {SITE_SETTINGS.brandPrefix} Website (skip consent
            screen &amp; show Official 1st-Party badge)
          </label>
        </div>

        {!isEdit && (
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <input type="checkbox" checked={publicClient} onChange={(e) => setPublicClient(e.target.checked)} />
            Mobile or desktop app (public client, PKCE, no secret)
          </label>
        )}
        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <Link
            href="/developers/oauth"
            className="rounded-xl border border-slate-700 px-5 py-2.5 text-xs font-semibold text-slate-300 hover:text-white"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isEdit ? (
              <Save className="h-4 w-4" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            {isEdit ? "Save Changes" : "Create OAuth Client"}
          </button>
        </div>
      </form>
    </div>
  );
}
