"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Database,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldAlert,
  X,
} from "lucide-react";
import { ColorPickerField } from "@/components/ColorPickerField";
import { ScopeIcon } from "@/components/ScopeIcon";
import { SvgPickerCombobox } from "@/components/studio/SvgPickerCombobox";
import {
  AVAILABLE_API_ENDPOINTS,
  AVAILABLE_OIDC_CLAIMS,
  SCOPE_CATEGORY_META,
  SCOPE_COLOR_SWATCHES,
  SCOPE_ICON_OPTIONS,
  type OAuthScopeDefinition,
  type ScopeCategory,
  type ScopeSensitivity,
} from "@/lib/scope-constants";
import type {
  DiscoveredApiEndpoint,
  EndpointSourceStatus,
} from "@/lib/endpoint-discovery";

function methodColorClass(method: string): string {
  switch (method.toUpperCase()) {
    case "GET":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "POST":
      return "bg-indigo-500/15 text-indigo-300 border-indigo-500/30";
    case "PATCH":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    case "PUT":
      return "bg-cyan-500/15 text-cyan-300 border-cyan-500/30";
    case "DELETE":
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    default:
      return "bg-slate-800 text-slate-300 border-slate-700";
  }
}

function typeBadgeClass(dt: string): string {
  switch (dt) {
    case "string[]":
      return "bg-violet-500/15 text-violet-300";
    case "boolean":
      return "bg-amber-500/15 text-amber-300";
    case "number":
      return "bg-cyan-500/15 text-cyan-300";
    case "object":
      return "bg-pink-500/15 text-pink-300";
    default:
      return "bg-emerald-500/15 text-emerald-300";
  }
}

export function ScopeForm({ editSlug }: { editSlug?: string }) {
  const router = useRouter();
  const isEdit = Boolean(editSlug);

  const [loading, setLoading] = useState(isEdit);
  const [notFound, setNotFound] = useState(false);
  const [isSystem, setIsSystem] = useState(false);

  const [slug, setSlug] = useState("sse:");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ScopeCategory>("apps");
  const [icon, setIcon] = useState("sparkles");
  const [color, setColor] = useState("#6366f1");
  const [sensitivity, setSensitivity] = useState<ScopeSensitivity>("standard");
  const [claims, setClaims] = useState<string[]>(["sub"]);
  const [endpoints, setEndpoints] = useState<string[]>([]);
  const [usageExample, setUsageExample] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [sortOrder, setSortOrder] = useState(100);

  // Claim picker controls
  const [claimSearch, setClaimSearch] = useState("");
  const [customClaim, setCustomClaim] = useState("");

  // Endpoint picker controls (dynamically populated via /api/discovered-endpoints)
  const [liveEndpoints, setLiveEndpoints] = useState<DiscoveredApiEndpoint[]>(
    () =>
      AVAILABLE_API_ENDPOINTS.map((e) => ({
        ...e,
        baseUrl: null,
        protected: true,
        source: "builtin" as const,
      }))
  );
  const [endpointSources, setEndpointSources] = useState<EndpointSourceStatus[]>([]);
  const [refreshingEndpoints, setRefreshingEndpoints] = useState(false);
  const [epTab, setEpTab] = useState<"discovered" | "custom">("discovered");
  const [epSearch, setEpSearch] = useState("");
  const [epServiceFilter, setEpServiceFilter] = useState<string>("all");
  const [customBulkText, setCustomBulkText] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadDiscoveredEndpoints(forceRefresh = false) {
    setRefreshingEndpoints(true);
    try {
      const res = await fetch(
        forceRefresh ? "/api/discovered-endpoints?refresh=1" : "/api/discovered-endpoints",
        { cache: "no-store" }
      );
      if (res.ok) {
        const j = (await res.json()) as {
          endpoints?: DiscoveredApiEndpoint[];
          sources?: EndpointSourceStatus[];
        };
        if (Array.isArray(j.endpoints) && j.endpoints.length > 0) {
          setLiveEndpoints(j.endpoints);
        }
        if (Array.isArray(j.sources)) {
          setEndpointSources(j.sources);
        }
      }
    } catch {
      /* keep built-in fallback */
    } finally {
      setRefreshingEndpoints(false);
    }
  }

  useEffect(() => {
    void loadDiscoveredEndpoints(false);
  }, []);

  useEffect(() => {
    if (!editSlug) return;
    setLoading(true);
    fetch("/api/admin/scopes", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = (d?.scopes || []) as OAuthScopeDefinition[];
        const target = list.find(
          (s) => s.slug.toLowerCase() === editSlug.toLowerCase()
        );
        if (!target) {
          setNotFound(true);
          return;
        }
        setSlug(target.slug);
        setTitle(target.title);
        setDescription(target.description);
        setCategory(target.category);
        setIcon(target.icon);
        setColor(target.color);
        setSensitivity(target.sensitivity);
        setClaims(target.claims || []);
        setEndpoints(target.endpoints || []);
        setUsageExample(target.usageExample || "");
        setEnabled(target.enabled);
        setSortOrder(target.sortOrder);
        setIsSystem(target.isSystem);
      })
      .catch(() => setError("Could not load scope details."))
      .finally(() => setLoading(false));
  }, [editSlug]);

  function toggleClaim(key: string) {
    setClaims((prev) =>
      prev.includes(key) ? prev.filter((c) => c !== key) : [...prev, key]
    );
  }

  function addCustomClaim() {
    const clean = customClaim.trim().replace(/\s+/g, "_");
    if (!clean) return;
    if (!claims.includes(clean)) {
      setClaims((prev) => [...prev, clean]);
    }
    setCustomClaim("");
  }

  function toggleEndpoint(entry: string) {
    setEndpoints((prev) =>
      prev.includes(entry) ? prev.filter((e) => e !== entry) : [...prev, entry]
    );
  }

  function parseCustomEndpointsInput(raw: string): string[] {
    const validMethods = new Set(["GET", "POST", "PATCH", "PUT", "DELETE"]);
    const lines = raw
      .split(/[\r\n,;]+/)
      .map((l) => l.trim())
      .filter(Boolean);

    const parsed: string[] = [];
    for (const line of lines) {
      const parts = line.split(/\s+/).filter(Boolean);
      if (parts.length === 0) continue;

      let method = "GET";
      let target = "";
      if (validMethods.has(parts[0].toUpperCase()) && parts.length >= 2) {
        method = parts[0].toUpperCase();
        target = parts.slice(1).join(" ").trim();
      } else {
        target = line;
      }
      if (!target) continue;

      const normalizedTarget = /^https?:\/\//i.test(target)
        ? target
        : target.startsWith("/")
          ? target
          : `/${target}`;
      const entry = `${method} ${normalizedTarget}`;
      if (!parsed.includes(entry)) {
        parsed.push(entry);
      }
    }
    return parsed;
  }

  const parsedCustomPreview = useMemo(
    () => parseCustomEndpointsInput(customBulkText),
    [customBulkText]
  );

  function addBulkCustomEndpoints() {
    if (parsedCustomPreview.length === 0) return;
    setEndpoints((prev) =>
      Array.from(new Set([...prev, ...parsedCustomPreview]))
    );
    setCustomBulkText("");
  }

  const filteredClaims = useMemo(() => {
    const q = claimSearch.trim().toLowerCase();
    if (!q) return AVAILABLE_OIDC_CLAIMS;
    return AVAILABLE_OIDC_CLAIMS.filter(
      (c) =>
        c.key.toLowerCase().includes(q) ||
        c.dataType.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
    );
  }, [claimSearch]);

  const servicesList = useMemo(
    () => Array.from(new Set(liveEndpoints.map((e) => e.service))),
    [liveEndpoints]
  );

  const filteredEndpoints = useMemo(() => {
    const q = epSearch.trim().toLowerCase();
    return liveEndpoints.filter((ep) => {
      if (epServiceFilter !== "all" && ep.service !== epServiceFilter) return false;
      if (!q) return true;
      return (
        ep.method.toLowerCase().includes(q) ||
        ep.path.toLowerCase().includes(q) ||
        ep.service.toLowerCase().includes(q) ||
        ep.description.toLowerCase().includes(q)
      );
    });
  }, [liveEndpoints, epSearch, epServiceFilter]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/scopes", {
        method: isEdit ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: (editSlug || slug).trim(),
          title: title.trim(),
          description: description.trim(),
          category,
          icon,
          color,
          sensitivity,
          claims,
          endpoints: Array.from(
            new Set([...endpoints, ...parseCustomEndpointsInput(customBulkText)])
          ),
          usageExample: usageExample.trim(),
          enabled,
          sortOrder: Number(sortOrder) || 100,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Could not save scope.");
        return;
      }
      router.push("/studio/scopes");
      router.refresh();
    } catch {
      setError("Network error while saving scope.");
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
        <h2 className="text-lg font-extrabold text-white">Scope Not Found</h2>
        <p className="mt-1 text-xs text-slate-400">
          Could not find an OAuth scope with slug <code>{editSlug}</code>.
        </p>
        <Link
          href="/studio/scopes"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Scope Studio
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/studio/scopes"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Scope Studio
          </Link>
          <h2 className="mt-1 text-xl font-extrabold text-white">
            {isEdit ? `Edit Scope · ${slug}` : "Create Custom OAuth Scope"}
          </h2>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        {/* Main Form Column */}
        <div className="space-y-5 lg:col-span-8">
          {/* 1. Core Identity */}
          <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-extrabold text-white">
              1. Scope Identity &amp; Consent Copy
            </h3>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Scope Slug *
                </label>
                <input
                  required
                  disabled={isEdit}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="e.g. sse:rolelogic:rules"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Display Title (Shown on Consent) *
                </label>
                <input
                  required
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Manage Conditional Rules"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Consent Screen Description *
              </label>
              <textarea
                required
                rows={2}
                maxLength={260}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain clearly what this scope allows an app to read or manage."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ScopeCategory)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white"
                >
                  {(Object.keys(SCOPE_CATEGORY_META) as ScopeCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {SCOPE_CATEGORY_META[k].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Sensitivity Level
                </label>
                <select
                  value={sensitivity}
                  onChange={(e) =>
                    setSensitivity(e.target.value as ScopeSensitivity)
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white"
                >
                  <option value="standard">Standard</option>
                  <option value="sensitive">Sensitive (Highlighted)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Sort Order
                </label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Developer Usage Notes (Shown on /scopes Reference)
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={usageExample}
                onChange={(e) => setUsageExample(e.target.value)}
                placeholder="Describe when apps should request this scope."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
              />
            </div>

            {slug !== "openid" && (
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-emerald-500"
                />
                Active (advertised in OIDC discovery &amp; selectable in OAuth Apps)
              </label>
            )}
          </section>

          {/* 2. Appearance (Icon + Universal Colour Picker) */}
          <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-extrabold text-white">
              2. Icon &amp; Accent Colour
            </h3>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-300">
                Icon (Search SVG Studio &amp; Built-In Icons)
              </label>
              <SvgPickerCombobox
                page="scopes"
                value={icon}
                onChange={setIcon}
                builtinOptions={SCOPE_ICON_OPTIONS}
                builtinKind="scope"
                placeholder="Search SVG Studio or built-in scope icons..."
              />
            </div>

            <ColorPickerField
              label="Accent Colour"
              value={color}
              onChange={setColor}
              presets={SCOPE_COLOR_SWATCHES}
            />
          </section>

          {/* 3. Available OIDC Claims & Data Types Picker */}
          <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-extrabold text-white">
                  3. Available OIDC Claims &amp; Data Types ({claims.length} selected)
                </h3>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  value={claimSearch}
                  onChange={(e) => setClaimSearch(e.target.value)}
                  placeholder="Filter claims or types..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white"
                />
              </div>
            </div>

            {/* Selected Claims Pills */}
            {claims.length > 0 && (
              <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
                {claims.map((cl) => (
                  <span
                    key={cl}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-1 font-mono text-[11px] font-semibold text-emerald-300"
                  >
                    {cl}
                    <button
                      type="button"
                      onClick={() => toggleClaim(cl)}
                      className="rounded hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Checkable Catalog showing every Claim + Data Type + Description */}
            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredClaims.map((item) => {
                const checked = claims.includes(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => toggleClaim(item.key)}
                    className={`flex items-start justify-between gap-2.5 rounded-2xl border p-3 text-left transition ${
                      checked
                        ? "border-emerald-500/60 bg-emerald-500/10"
                        : "border-slate-800 bg-slate-950/70 hover:border-indigo-500/50"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <code className="font-mono text-xs font-bold text-white">
                          {item.key}
                        </code>
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${typeBadgeClass(
                            item.dataType
                          )}`}
                        >
                          {item.dataType}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-slate-400">
                        {item.description}
                      </p>
                      <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                        {item.group}
                      </div>
                    </div>
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        checked
                          ? "border-emerald-400 bg-emerald-500 text-zinc-950"
                          : "border-slate-700"
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Add Custom Claim */}
            <div className="flex gap-2">
              <input
                value={customClaim}
                onChange={(e) => setCustomClaim(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomClaim();
                  }
                }}
                placeholder="Add custom claim key (e.g. tournament_tier)..."
                className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
              />
              <button
                type="button"
                onClick={addCustomClaim}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:border-indigo-500"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Claim
              </button>
            </div>
          </section>

          {/* 4. Selectable API Endpoints (2 Tabs: Discovered Catalog & Custom Direct Box) */}
          <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-cyan-400" />
                <h3 className="text-sm font-extrabold text-white">
                  4. Unlocked API Endpoints &amp; HTTP Methods ({endpoints.length} selected)
                </h3>
              </div>

              {/* Endpoint Mode Tabs */}
              <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => setEpTab("discovered")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    epTab === "discovered"
                      ? "bg-indigo-600 text-white shadow"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Discovered APIs
                </button>
                <button
                  type="button"
                  onClick={() => setEpTab("custom")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    epTab === "custom"
                      ? "bg-indigo-600 text-white shadow"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Custom Input
                </button>
              </div>
            </div>

            {/* Selected Endpoints Chips (shared across both tabs) */}
            {endpoints.length > 0 && (
              <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
                {endpoints.map((ep) => {
                  const [m, ...rest] = ep.split(" ");
                  const path = rest.join(" ");
                  return (
                    <span
                      key={ep}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-200"
                    >
                      {path ? (
                        <>
                          <span
                            className={`rounded border px-1 py-0.5 text-[9px] font-extrabold ${methodColorClass(
                              m
                            )}`}
                          >
                            {m}
                          </span>
                          <span className="break-all">{path}</span>
                        </>
                      ) : (
                        <span className="break-all">{ep}</span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleEndpoint(ep)}
                        className="shrink-0 text-slate-400 hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {epTab === "discovered" ? (
              <div className="space-y-4">
                <div className="flex w-full flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={refreshingEndpoints}
                    onClick={() => void loadDiscoveredEndpoints(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-[11px] font-semibold text-cyan-300 hover:border-cyan-500 disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${refreshingEndpoints ? "animate-spin" : ""}`}
                    />
                    Refresh Live APIs
                  </button>
                  <div className="relative flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                    <input
                      value={epSearch}
                      onChange={(e) => setEpSearch(e.target.value)}
                      placeholder="Filter endpoint or method..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white"
                    />
                  </div>
                </div>

                {/* Live Endpoint Discovery Sources Banner */}
                {endpointSources.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-slate-500">
                      Live API Sources:
                    </span>
                    {endpointSources.map((src) => (
                      <span
                        key={`${src.service}-${src.endpointUrl || "builtin"}`}
                        title={src.error ? `${src.endpointUrl}: ${src.error}` : src.endpointUrl || ""}
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${
                          src.ok
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                            : "border-slate-800 bg-slate-950 text-slate-500"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            src.ok ? "bg-emerald-400" : "bg-slate-600"
                          }`}
                        />
                        {src.service}
                        {src.ok ? ` (${src.count} live)` : " (fallback)"}
                      </span>
                    ))}
                  </div>
                )}

                {/* Service Filter Pills */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEpServiceFilter("all")}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      epServiceFilter === "all"
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    All Apps
                  </button>
                  {servicesList.map((svc) => (
                    <button
                      key={svc}
                      type="button"
                      onClick={() => setEpServiceFilter(svc)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        epServiceFilter === svc
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
                      }`}
                    >
                      {svc}
                    </button>
                  ))}
                </div>

                {/* Checkable Endpoints List */}
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {filteredEndpoints.map((ep) => {
                    const entry = `${ep.method} ${ep.path}`;
                    const checked = endpoints.includes(entry);
                    return (
                      <button
                        key={`${ep.service}-${entry}`}
                        type="button"
                        onClick={() => toggleEndpoint(entry)}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left transition ${
                          checked
                            ? "border-cyan-500/60 bg-cyan-500/10"
                            : "border-slate-800 bg-slate-950/70 hover:border-indigo-500/50"
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${methodColorClass(
                                ep.method
                              )}`}
                            >
                              {ep.method}
                            </span>
                            <code className="break-all font-mono text-xs font-semibold text-white">
                              {ep.path}
                            </code>
                            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[9px] font-semibold text-slate-300">
                              {ep.service}
                            </span>
                            {ep.source === "live" && (
                              <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                                Live
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {ep.description}
                          </p>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? "border-cyan-400 bg-cyan-500 text-zinc-950"
                              : "border-slate-700"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">
                  Enter one or more endpoints directly in the box below (one per
                  line or comma-separated) using{" "}
                  <code className="rounded bg-slate-950 px-1.5 py-0.5 text-cyan-300">
                    METHOD /path
                  </code>{" "}
                  or full{" "}
                  <code className="rounded bg-slate-950 px-1.5 py-0.5 text-cyan-300">
                    METHOD https://...
                  </code>
                  . Lines without a method default to <code className="text-emerald-300">GET</code>.
                </p>

                <textarea
                  rows={6}
                  value={customBulkText}
                  onChange={(e) => setCustomBulkText(e.target.value)}
                  placeholder={"GET /api/vault/items\nPOST /api/vault/items\nPATCH https://sse-vault.vercel.app/api/items\nDELETE /api/vault/items"}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950 px-3.5 py-3 font-mono text-xs text-white placeholder:text-slate-600"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    {parsedCustomPreview.length > 0
                      ? `${parsedCustomPreview.length} endpoint${parsedCustomPreview.length === 1 ? "" : "s"} detected (auto-included on save)`
                      : "Supported methods: GET, POST, PATCH, PUT, DELETE"}
                  </span>
                  <button
                    type="button"
                    disabled={parsedCustomPreview.length === 0}
                    onClick={addBulkCustomEndpoints}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-indigo-500 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add to Selected ({parsedCustomPreview.length})
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Bottom Save Bar */}
          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <Link
              href="/studio/scopes"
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
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isEdit ? "Save Scope Changes" : "Create Scope"}
            </button>
          </div>
        </div>

        {/* Sticky Live Consent Preview Sidebar */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="sticky top-6 space-y-3 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Live Consent Screen Preview
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
              <div className="flex items-start gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${color}22`, color }}
                >
                  <ScopeIcon icon={icon} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-extrabold text-white">
                      {title || "Scope Display Title"}
                    </span>
                    {sensitivity === "sensitive" && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                        <ShieldAlert className="h-2.5 w-2.5" />
                        Sensitive
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {description ||
                      "This description appears to users when an app requests this permission."}
                  </p>
                  <code className="mt-2 inline-block break-all rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-indigo-300">
                    {slug || "sse:example"}
                  </code>
                </div>
              </div>

              {claims.length > 0 && (
                <div className="border-t border-slate-800/80 pt-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Claims ({claims.length})
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {claims.map((c) => (
                      <span
                        key={c}
                        className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {endpoints.length > 0 && (
                <div className="border-t border-slate-800/80 pt-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Endpoints ({endpoints.length})
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {endpoints.slice(0, 5).map((e) => (
                      <div
                        key={e}
                        className="truncate font-mono text-[10px] text-cyan-300"
                      >
                        {e}
                      </div>
                    ))}
                    {endpoints.length > 5 && (
                      <div className="text-[10px] text-slate-500">
                        +{endpoints.length - 5} more
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {isSystem && (
              <div className="flex items-start gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>
                  System scope slug is protected, while title, description,
                  claims, endpoints, icon, and colour can be customized anytime.
                </span>
              </div>
            )}
          </div>
        </aside>
      </form>
    </div>
  );
}
