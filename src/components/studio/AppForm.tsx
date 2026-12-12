"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Globe,
  Loader2,
  Lock,
  Save,
  Shield,
  Users,
} from "lucide-react";
import { ColorPickerField } from "@/components/ColorPickerField";
import { ScopeIcon } from "@/components/ScopeIcon";
import { AppTagCombobox } from "@/components/studio/AppTagCombobox";
import { SvgPickerCombobox } from "@/components/studio/SvgPickerCombobox";
import { SCOPE_ICON_OPTIONS } from "@/lib/scope-constants";
import type {
  AppGithubVisibility,
  AppTagSummary,
  SseEcosystemApp,
} from "@/lib/ecosystem-apps";

interface RoleOptionItem {
  slug: string;
  name: string;
  color: string;
}

const GITHUB_VISIBILITY_OPTIONS: Array<{
  value: AppGithubVisibility;
  label: string;
  hint: string;
}> = [
  {
    value: "admins",
    label: "Admins Only",
    hint: "Only Owner, Head, and Admin accounts can see the GitHub URL.",
  },
  {
    value: "roles",
    label: "Specific Roles",
    hint: "Admins plus users holding any of the selected roles below.",
  },
  {
    value: "signed_in",
    label: "Signed-In Users",
    hint: "Any logged-in SSE account holder can view the GitHub link.",
  },
  {
    value: "public",
    label: "Public (Anyone)",
    hint: "Visible to all visitors on /apps and the homepage.",
  },
];

const APP_SWATCHES = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#f97316",
  "#06b6d4",
  "#8b5cf6",
  "#ec4899",
  "#f43f5e",
  "#22c55e",
  "#3b82f6",
];

export function AppForm({ editSlug }: { editSlug?: string }) {
  const router = useRouter();
  const isEdit = Boolean(editSlug);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [pinnedCount, setPinnedCount] = useState(0);
  const [maxLauncherApps, setMaxLauncherApps] = useState(6);
  const [wasPinned, setWasPinned] = useState(false);
  const [availableTags, setAvailableTags] = useState<AppTagSummary[]>([]);
  const [availableRoles, setAvailableRoles] = useState<RoleOptionItem[]>([]);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [href, setHref] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [githubVisibility, setGithubVisibility] =
    useState<AppGithubVisibility>("admins");
  const [githubAllowedRoles, setGithubAllowedRoles] = useState<string[]>([]);
  const [badge, setBadge] = useState("SSE App");
  const [description, setDescription] = useState("");
  const [svgSlug, setSvgSlug] = useState("globe");
  const [icon, setIcon] = useState("");
  const [accent, setAccent] = useState("#6366f1");
  const [sortOrder, setSortOrder] = useState(100);
  const [showInLauncher, setShowInLauncher] = useState(true);
  const [enabled, setEnabled] = useState(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch("/api/admin/studio-apps", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = (d?.apps || []) as SseEcosystemApp[];
        const max = Number(d?.maxLauncherApps || 6);
        setMaxLauncherApps(max);
        const currentPinned = list.filter(
          (a) => a.enabled && a.showInLauncher
        ).length;
        setPinnedCount(currentPinned);

        if (Array.isArray(d?.availableRoles)) {
          setAvailableRoles(d.availableRoles as RoleOptionItem[]);
        }

        if (Array.isArray(d?.availableTags)) {
          setAvailableTags(d.availableTags as AppTagSummary[]);
        } else {
          const tagMap = new Map<string, AppTagSummary>();
          for (const item of list) {
            const clean = (item.badge || "").trim();
            if (!clean) continue;
            const key = clean.toLowerCase();
            const existing = tagMap.get(key);
            if (existing) existing.count += 1;
            else tagMap.set(key, { name: clean, count: 1 });
          }
          setAvailableTags(
            Array.from(tagMap.values()).sort(
              (a, b) => b.count - a.count || a.name.localeCompare(b.name)
            )
          );
        }

        if (editSlug) {
          const found = list.find(
            (a) => a.slug.toLowerCase() === editSlug.toLowerCase()
          );
          if (!found) {
            setNotFound(true);
            return;
          }
          setName(found.name);
          setSlug(found.slug);
          setHref(found.href);
          setGithubUrl(found.githubUrl || "");
          setGithubVisibility(found.githubVisibility || "admins");
          setGithubAllowedRoles(found.githubAllowedRoles || []);
          setBadge(found.badge || "SSE App");
          setDescription(found.description || "");
          setSvgSlug(found.svgSlug || "globe");
          setIcon(found.icon || "");
          setAccent(found.accent || "#6366f1");
          setSortOrder(found.sortOrder ?? 100);
          setShowInLauncher(Boolean(found.showInLauncher));
          setWasPinned(Boolean(found.showInLauncher && found.enabled));
          setEnabled(Boolean(found.enabled));
        } else if (currentPinned >= max) {
          setShowInLauncher(false);
        }
      })
      .catch(() => setError("Could not load Apps Studio metadata."))
      .finally(() => setLoading(false));
  }, [editSlug]);

  const launcherFull = !wasPinned && pinnedCount >= maxLauncherApps;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/studio-apps", {
        method: isEdit ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? {
                slug: editSlug,
                name: name.trim(),
                href: href.trim(),
                githubUrl: githubUrl.trim(),
                githubVisibility,
                githubAllowedRoles:
                  githubVisibility === "roles" ? githubAllowedRoles : [],
                badge: badge.trim(),
                description: description.trim(),
                svgSlug: svgSlug.trim(),
                icon: icon.trim(),
                accent,
                sortOrder: Number(sortOrder) || 100,
                showInLauncher,
                enabled,
              }
            : {
                name: name.trim(),
                slug: slug.trim() || undefined,
                href: href.trim(),
                githubUrl: githubUrl.trim(),
                githubVisibility,
                githubAllowedRoles:
                  githubVisibility === "roles" ? githubAllowedRoles : [],
                badge: badge.trim(),
                description: description.trim(),
                svgSlug: svgSlug.trim(),
                icon: icon.trim(),
                accent,
                sortOrder: Number(sortOrder) || 100,
                showInLauncher,
                enabled,
              }
        ),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Could not save app.");
        return;
      }
      router.push("/studio/apps");
      router.refresh();
    } catch {
      setError("Network error while saving app.");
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
        <h2 className="text-lg font-extrabold text-white">App Not Found</h2>
        <Link
          href="/studio/apps"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Apps Studio
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/studio/apps"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Apps Studio
        </Link>
        <h2 className="mt-1 text-xl font-extrabold text-white">
          {isEdit ? `Edit App · ${name || slug}` : "Add Ecosystem App"}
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
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <div className="space-y-5 lg:col-span-8">
          <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-extrabold text-white">
              1. Website Identity &amp; URL
            </h3>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  App Name *
                </label>
                <input
                  required
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. SSE Tournament"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Slug {isEdit ? "(locked)" : "(auto if blank)"}
                </label>
                <input
                  disabled={isEdit}
                  maxLength={64}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="e.g. sse-tournament"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Website URL *
                </label>
                <input
                  required
                  type="url"
                  value={href}
                  onChange={(e) => setHref(e.target.value)}
                  placeholder="https://sse-tournament.vercel.app"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Short Tag / Category
                </label>
                <AppTagCombobox
                  value={badge}
                  onChange={setBadge}
                  options={availableTags}
                  onCreateTag={(newTag) => {
                    setAvailableTags((prev) => {
                      if (
                        prev.some(
                          (t) => t.name.toLowerCase() === newTag.toLowerCase()
                        )
                      ) {
                        return prev;
                      }
                      return [...prev, { name: newTag, count: 0 }];
                    });
                  }}
                  placeholder="Search tags or type a new one..."
                />
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/55 p-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  GitHub Repository URL (optional)
                </label>
                <input
                  maxLength={300}
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/sse-web/sse-gitbox (or owner/repo)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white placeholder:font-sans placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-300">
                    Who can view this GitHub URL?
                  </label>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Enforced server-side
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {GITHUB_VISIBILITY_OPTIONS.map((opt) => {
                    const active = githubVisibility === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setGithubVisibility(opt.value)}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-bold transition ${
                          active
                            ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                            : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-white"
                        }`}
                      >
                        {opt.value === "admins" && (
                          <Shield className="h-3.5 w-3.5 shrink-0" />
                        )}
                        {opt.value === "roles" && (
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                        )}
                        {opt.value === "signed_in" && (
                          <Users className="h-3.5 w-3.5 shrink-0" />
                        )}
                        {opt.value === "public" && (
                          <Globe className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <p className="text-[11px] text-slate-400">
                  {
                    GITHUB_VISIBILITY_OPTIONS.find(
                      (o) => o.value === githubVisibility
                    )?.hint
                  }
                </p>

                {githubVisibility === "roles" && (
                  <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
                    <div className="text-[11px] font-semibold text-slate-300">
                      Allowed Roles (Admins &amp; Head are always allowed):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableRoles
                        .filter((r) => r.slug !== "head" && r.slug !== "admin")
                        .map((role) => {
                          const selected = githubAllowedRoles.includes(
                            role.slug
                          );
                          return (
                            <button
                              key={role.slug}
                              type="button"
                              onClick={() =>
                                setGithubAllowedRoles((prev) =>
                                  prev.includes(role.slug)
                                    ? prev.filter((s) => s !== role.slug)
                                    : [...prev, role.slug]
                                )
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                                selected
                                  ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                                  : "border-slate-800 bg-slate-900 text-slate-400 hover:text-white"
                              }`}
                            >
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: role.color }}
                              />
                              <span>{role.name}</span>
                              {selected && (
                                <Check className="h-3 w-3 text-indigo-400" />
                              )}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Description
              </label>
              <textarea
                rows={2}
                maxLength={240}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Shown on /apps and the homepage directory."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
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
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Custom Image Icon URL (optional)
                </label>
                <input
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  placeholder="https://.../icon.png (overrides SVG)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
                />
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-extrabold text-white">
              2. SVG Icon, Accent &amp; Launcher Placement
            </h3>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-300">
                App Icon (Search SVG Studio &amp; Built-In Icons)
              </label>
              <SvgPickerCombobox
                page="apps"
                value={svgSlug}
                onChange={setSvgSlug}
                builtinOptions={SCOPE_ICON_OPTIONS}
                builtinKind="scope"
                placeholder="Search SVG Studio or built-in app icons..."
              />
            </div>

            <ColorPickerField
              label="Accent Colour"
              value={accent}
              onChange={setAccent}
              presets={APP_SWATCHES}
            />

            <div className="space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <label className="flex items-start gap-2.5 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={showInLauncher}
                  disabled={launcherFull && !showInLauncher}
                  onChange={(e) => setShowInLauncher(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-500 disabled:opacity-50"
                />
                <span>
                  <strong className="text-white">
                    Pin in App Launcher ({pinnedCount}/{maxLauncherApps} slots used)
                  </strong>
                  <span className="mt-0.5 block text-[11px] text-slate-400">
                    {launcherFull
                      ? `All ${maxLauncherApps} Launcher slots are full. This app will still appear on /apps via the "More Apps" button.`
                      : `Up to ${maxLauncherApps} apps appear in the Launcher popup, followed by "More Apps" linking to /apps.`}
                  </span>
                </span>
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-indigo-500"
                />
                Active (visible in Launcher and /apps)
              </label>
            </div>
          </section>

          <div className="flex flex-wrap justify-end gap-2.5">
            <Link
              href="/studio/apps"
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
              {isEdit ? "Save App Changes" : "Add App"}
            </button>
          </div>
        </div>

        <aside className="lg:col-span-4">
          <div className="sticky top-6 space-y-3 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Launcher Tile Preview
            </div>
            <div className="mx-auto flex w-28 flex-col items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/90 p-3 text-center">
              {icon.trim() ? (
                <span
                  className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl p-1.5"
                  style={{
                    backgroundColor: `${accent}16`,
                    border: `1px solid ${accent}35`,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={icon}
                    alt={name || "Preview"}
                    className="h-full w-full rounded-lg object-contain"
                  />
                </span>
              ) : (
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: `${accent}1a`,
                    color: accent,
                    border: `1px solid ${accent}3d`,
                  }}
                >
                  <ScopeIcon icon={svgSlug || "globe"} className="h-5 w-5" />
                </span>
              )}
              <div className="w-full truncate text-[11px] font-bold text-white">
                {name || "App Name"}
              </div>
              <div className="max-w-full truncate rounded bg-slate-900 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-slate-400">
                {badge || "SSE App"}
              </div>
            </div>
            {githubUrl.trim() && (
              <div className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[11px] font-semibold text-slate-300">
                <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
                <span className="truncate">
                  GitHub ·{" "}
                  {githubVisibility === "public"
                    ? "Public"
                    : githubVisibility === "signed_in"
                      ? "Signed-in"
                      : githubVisibility === "roles"
                        ? `Roles (${githubAllowedRoles.length})`
                        : "Admins Only"}
                </span>
              </div>
            )}
          </div>
        </aside>
      </form>
    </div>
  );
}
