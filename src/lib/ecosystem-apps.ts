import type { Document } from "mongodb";
import { getAuthCollections, serializeDoc } from "./mongodb";
import { listSvgAssets } from "./svgs";

export type EcosystemIconKind = "vault" | "tournament" | "nexus" | "store" | "app";

export type AppGithubVisibility = "admins" | "roles" | "signed_in" | "public";

export const MAX_LAUNCHER_APPS = 6;

export interface AppTagSummary {
  name: string;
  count: number;
}

export interface SseEcosystemApp {
  id: string;
  slug: string;
  clientId: string;
  name: string;
  href: string;
  domain: string;
  githubUrl: string | null;
  githubVisibility: AppGithubVisibility;
  githubAllowedRoles: string[];
  description: string;
  badge: string;
  icon: string | null;
  iconSvg: string | null;
  svgSlug: string | null;
  iconKind: EcosystemIconKind;
  accent: string;
  showInLauncher: boolean;
  enabled: boolean;
  sortOrder: number;
}

export function normalizeAppSlug(input: string): string {
  return (input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function normalizeAppTag(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/\s+/g, " ").slice(0, 32);
}

const VALID_GITHUB_VISIBILITIES = new Set<AppGithubVisibility>([
  "admins",
  "roles",
  "signed_in",
  "public",
]);

export function normalizeGithubVisibility(raw: unknown): AppGithubVisibility {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return VALID_GITHUB_VISIBILITIES.has(s as AppGithubVisibility)
    ? (s as AppGithubVisibility)
    : "admins";
}

export function normalizeGithubAllowedRoles(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const slug = String(item || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .slice(0, 48);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push(slug);
  }
  return out;
}

export interface AppGithubViewer {
  userId?: string | null;
  role?: string | null;
  roles?: string[];
  isAdmin?: boolean;
  isOwner?: boolean;
  isHead?: boolean;
}

/**
 * Server-side visibility gate for an app's GitHub repository URL.
 * Defaults to `"admins"` (only Owner / Head / Admins can see it) unless
 * configured otherwise in Apps Studio.
 */
export function canViewerSeeAppGithubUrl(
  app: Pick<SseEcosystemApp, "githubUrl" | "githubVisibility" | "githubAllowedRoles">,
  viewer: AppGithubViewer | null | undefined
): boolean {
  if (!app.githubUrl) return false;
  if (app.githubVisibility === "public") return true;
  if (!viewer || !viewer.userId) return false;
  if (viewer.isOwner || viewer.isHead || viewer.isAdmin) return true;
  if (app.githubVisibility === "signed_in") return true;

  if (app.githubVisibility === "roles") {
    const allowed = new Set(
      (app.githubAllowedRoles || []).map((r) => r.trim().toLowerCase())
    );
    if (allowed.size === 0) return false;
    const viewerRoles = new Set<string>();
    if (viewer.role) viewerRoles.add(viewer.role.trim().toLowerCase());
    for (const r of viewer.roles || []) {
      if (r) viewerRoles.add(r.trim().toLowerCase());
    }
    for (const r of viewerRoles) {
      if (allowed.has(r)) return true;
    }
  }

  return false;
}

export function filterAppForViewer(
  app: SseEcosystemApp,
  viewer: AppGithubViewer | null | undefined
): SseEcosystemApp {
  if (canViewerSeeAppGithubUrl(app, viewer)) return app;
  if (!app.githubUrl) return app;
  return {
    ...app,
    githubUrl: null,
  };
}

/**
 * Scans all app records and returns a deduplicated (case-insensitive) list of
 * all existing tags/badges with usage counts, sorted by popularity then A-Z.
 */
export function collectAppTagsFromApps(
  apps: Array<{ badge?: string | null; tags?: string[] | null }>
): AppTagSummary[] {
  const byKey = new Map<
    string,
    { labelCounts: Map<string, number>; total: number }
  >();

  const record = (rawTag: unknown) => {
    const clean = normalizeAppTag(rawTag);
    if (!clean) return;
    const key = clean.toLowerCase();
    let entry = byKey.get(key);
    if (!entry) {
      entry = { labelCounts: new Map<string, number>(), total: 0 };
      byKey.set(key, entry);
    }
    entry.total += 1;
    entry.labelCounts.set(clean, (entry.labelCounts.get(clean) || 0) + 1);
  };

  for (const app of apps) {
    const seenInApp = new Set<string>();
    const addOnce = (rawTag: unknown) => {
      const clean = normalizeAppTag(rawTag);
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seenInApp.has(key)) return;
      seenInApp.add(key);
      record(clean);
    };

    if (app.badge) addOnce(app.badge);
    if (Array.isArray(app.tags)) {
      for (const t of app.tags) addOnce(t);
    }
  }

  const out: AppTagSummary[] = [];
  for (const entry of byKey.values()) {
    let bestLabel = "";
    let bestFreq = -1;
    for (const [lbl, freq] of entry.labelCounts.entries()) {
      if (freq > bestFreq) {
        bestFreq = freq;
        bestLabel = lbl;
      }
    }
    if (bestLabel) {
      out.push({ name: bestLabel, count: entry.total });
    }
  }

  return out.sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name)
  );
}

function normalizeUrl(raw: string): { href: string; domain: string } | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return {
      href: u.toString().replace(/\/+$/, ""),
      domain: u.hostname.toLowerCase(),
    };
  } catch {
    return null;
  }
}

export function normalizeGitHubRepoUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Support shorthand "owner/repo"
  if (/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return `https://github.com/${trimmed.replace(/\.git$/i, "")}`;
  }

  try {
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : trimmed.toLowerCase().startsWith("github.com/") ||
          trimmed.toLowerCase().startsWith("www.github.com/")
        ? `https://${trimmed}`
        : trimmed;
    const u = new URL(withProto);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname || !u.hostname.includes(".")) return null;
    return u.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function inferIconKind(name: string, domain: string): EcosystemIconKind {
  const hay = `${name} ${domain}`.toLowerCase();
  if (hay.includes("vault") || hay.includes("pass")) return "vault";
  if (hay.includes("tournament") || hay.includes("bracket") || hay.includes("arena")) return "tournament";
  if (hay.includes("nexus") || hay.includes("hub") || hay.includes("bot")) return "nexus";
  if (hay.includes("store") || hay.includes("shop")) return "store";
  return "app";
}

function serializeAppDoc(doc: Document): SseEcosystemApp | null {
  const parsed = normalizeUrl(String(doc.href || doc.url || ""));
  if (!parsed) return null;
  const slug = String(doc.slug || doc._id || "");
  const name = String(doc.name || parsed.domain).trim();
  return serializeDoc({
    id: String(doc._id || slug),
    slug,
    clientId: slug,
    name,
    href: parsed.href,
    domain: parsed.domain,
    githubUrl: normalizeGitHubRepoUrl(
      doc.githubUrl ?? doc.githubRepoUrl ?? doc.repoUrl
    ),
    githubVisibility: normalizeGithubVisibility(doc.githubVisibility),
    githubAllowedRoles: normalizeGithubAllowedRoles(doc.githubAllowedRoles),
    description:
      typeof doc.description === "string" && doc.description.trim()
        ? doc.description.trim()
        : `Official SSE website (${parsed.domain}).`,
    badge: normalizeAppTag(doc.badge) || "SSE App",
    icon:
      typeof doc.icon === "string" && /^https?:\/\/.+/i.test(doc.icon.trim())
        ? doc.icon.trim()
        : null,
    iconSvg: null,
    svgSlug:
      typeof doc.svgSlug === "string" && doc.svgSlug.trim()
        ? doc.svgSlug.trim()
        : null,
    iconKind: (doc.iconKind as EcosystemIconKind) || inferIconKind(name, parsed.domain),
    accent: String(doc.accent || "#6366f1"),
    showInLauncher: doc.showInLauncher !== false,
    enabled: doc.enabled !== false,
    sortOrder: Number(doc.sortOrder ?? 100),
  });
}

let appsIndexPromise: Promise<void> | null = null;
const cachedAppsMap = new Map<
  string,
  { data: SseEcosystemApp[]; expiresAt: number }
>();
const APPS_CACHE_TTL_MS = 60_000;

export function invalidateAppsCache(): void {
  cachedAppsMap.clear();
}

async function ensureAppsIndex(): Promise<void> {
  if (!appsIndexPromise) {
    appsIndexPromise = (async () => {
      const { studioApps } = await getAuthCollections();
      await studioApps
        .createIndex(
          { slug: 1 },
          { name: "studio_apps_slug_unique", unique: true }
        )
        .catch(() => {});
    })().catch(() => {
      appsIndexPromise = null;
    });
  }
  await appsIndexPromise;
}

export async function getSseEcosystemApps(opts?: {
  includeDisabled?: boolean;
}): Promise<SseEcosystemApp[]> {
  const key = opts?.includeDisabled ? "all" : "enabled";
  const hit = cachedAppsMap.get(key);
  if (hit && Date.now() < hit.expiresAt) {
    return hit.data;
  }

  try {
    await ensureAppsIndex();
    const { studioApps } = await getAuthCollections();
    const filter = opts?.includeDisabled ? {} : { enabled: { $ne: false } };
    const [docs, svgAssets] = await Promise.all([
      studioApps.find(filter).sort({ sortOrder: 1, createdAt: 1 }).toArray(),
      listSvgAssets({ page: "apps" }).catch(() => []),
    ]);

    const svgLookup = new Map<string, string>();
    for (const asset of svgAssets) {
      if (asset.slug && asset.svg) {
        svgLookup.set(asset.slug, asset.svg);
        svgLookup.set(`svg:${asset.slug}`, asset.svg);
      }
    }

    const data = docs
      .map(serializeAppDoc)
      .filter((a): a is SseEcosystemApp => a !== null)
      .map((app) => ({
        ...app,
        iconSvg: app.svgSlug ? svgLookup.get(app.svgSlug) ?? null : null,
      }));
    cachedAppsMap.set(key, { data, expiresAt: Date.now() + APPS_CACHE_TTL_MS });
    return data;
  } catch {
    return [];
  }
}

export async function getLauncherEcosystemApps(): Promise<{
  launcherApps: SseEcosystemApp[];
  allApps: SseEcosystemApp[];
  availableTags: AppTagSummary[];
  maxLauncherApps: number;
}> {
  const allApps = await getSseEcosystemApps();
  const launcherApps = allApps
    .filter((a) => a.showInLauncher)
    .slice(0, MAX_LAUNCHER_APPS);
  const availableTags = collectAppTagsFromApps(allApps);
  return {
    launcherApps,
    allApps,
    availableTags,
    maxLauncherApps: MAX_LAUNCHER_APPS,
  };
}
