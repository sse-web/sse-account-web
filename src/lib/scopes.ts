import type { Document } from "mongodb";
import { getAuthCollections, serializeDoc } from "./mongodb";
import {
  SYSTEM_DEFAULT_SCOPES,
  type OAuthScopeDefinition,
  type ScopeCategory,
  type ScopeSensitivity,
} from "./scope-constants";

export * from "./scope-constants";

const VALID_CATEGORIES = new Set<ScopeCategory>([
  "oidc",
  "identity",
  "discord",
  "apps",
]);

export function normalizeScopeSlug(input: string): string {
  return (input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9:._-]+/g, "_")
    .replace(/^[:._-]+|[:._-]+$/g, "")
    .slice(0, 64);
}

let defaultScopesSeedPromise: Promise<void> | null = null;
let cachedActiveSlugs: { slugs: string[]; expiresAt: number } | null = null;
const cachedScopeLists = new Map<
  string,
  { data: OAuthScopeDefinition[]; expiresAt: number }
>();
const SCOPES_CACHE_TTL_MS = 60_000;

export function invalidateScopesCache(): void {
  cachedActiveSlugs = null;
  cachedScopeLists.clear();
}

export async function ensureDefaultScopes(): Promise<void> {
  if (!defaultScopesSeedPromise) {
    defaultScopesSeedPromise = (async () => {
      const { oauthScopes } = await getAuthCollections();
      const now = new Date();
      await oauthScopes.bulkWrite(
        SYSTEM_DEFAULT_SCOPES.map((def) => ({
          updateOne: {
            filter: { slug: def.slug },
            update: {
              $setOnInsert: {
                slug: def.slug,
                title: def.title,
                description: def.description,
                category: def.category,
                icon: def.icon,
                color: def.color,
                sensitivity: def.sensitivity,
                claims: def.claims,
                endpoints: def.endpoints,
                usageExample: def.usageExample,
                enabled: def.enabled,
                isSystem: true,
                sortOrder: def.sortOrder,
                createdAt: now,
                updatedAt: now,
              },
            },
            upsert: true,
          },
        })),
        { ordered: false }
      );
      await oauthScopes
        .createIndex(
          { slug: 1 },
          { name: "oauth_scopes_slug_unique", unique: true }
        )
        .catch(() => {});
    })().catch((err) => {
      defaultScopesSeedPromise = null;
      throw err;
    });
  }
  await defaultScopesSeedPromise;
}

function serializeScopeDoc(doc: Document): OAuthScopeDefinition {
  const cat = String(doc.category || "apps") as ScopeCategory;
  const category: ScopeCategory = VALID_CATEGORIES.has(cat) ? cat : "apps";
  const sensitivity: ScopeSensitivity =
    doc.sensitivity === "sensitive" ? "sensitive" : "standard";

  return serializeDoc({
    id: String(doc._id),
    slug: String(doc.slug || ""),
    title: String(doc.title || doc.slug || "Scope"),
    description: String(doc.description || ""),
    category,
    icon: String(doc.icon || "shield-check"),
    color: String(doc.color || "#6366f1"),
    sensitivity,
    claims: Array.isArray(doc.claims) ? doc.claims.map(String).filter(Boolean) : [],
    endpoints: Array.isArray(doc.endpoints)
      ? doc.endpoints.map(String).filter(Boolean)
      : [],
    usageExample: String(doc.usageExample || ""),
    enabled: doc.enabled !== false,
    isSystem: Boolean(doc.isSystem),
    sortOrder: Number(doc.sortOrder ?? 100),
    createdAt: doc.createdAt
      ? new Date(doc.createdAt as string | Date).toISOString()
      : null,
    updatedAt: doc.updatedAt
      ? new Date(doc.updatedAt as string | Date).toISOString()
      : null,
  });
}

export async function listAllScopes(opts?: {
  includeDisabled?: boolean;
  includeAppUsage?: boolean;
}): Promise<OAuthScopeDefinition[]> {
  const cacheKey = `${opts?.includeDisabled ? "1" : "0"}:${opts?.includeAppUsage ? "1" : "0"}`;
  const hit = cachedScopeLists.get(cacheKey);
  if (hit && Date.now() < hit.expiresAt) {
    return hit.data;
  }

  await ensureDefaultScopes();
  const { oauthScopes, oauthClients } = await getAuthCollections();

  const filter = opts?.includeDisabled ? {} : { enabled: { $ne: false } };
  const docs = await oauthScopes
    .find(filter)
    .sort({ sortOrder: 1, isSystem: -1, slug: 1 })
    .toArray();

  const scopes = docs.map(serializeScopeDoc);

  if (opts?.includeAppUsage) {
    const clients = await oauthClients
      .find({})
      .project({ name: 1, uri: 1, scopes: 1, skipConsent: 1 })
      .toArray();

    const usageMap = new Map<
      string,
      { count: number; apps: Array<{ name: string; href: string | null }> }
    >();

    for (const c of clients) {
      const cScopes: string[] = Array.isArray(c.scopes)
        ? c.scopes.map(String)
        : typeof c.scopes === "string"
          ? c.scopes.split(/\s+/).filter(Boolean)
          : [];
      const isPublicFirstParty = Boolean(c.skipConsent);
      const appName = String(c.name || "SSE App");
      const appHref =
        typeof c.uri === "string" && /^https?:\/\//i.test(c.uri.trim())
          ? c.uri.trim()
          : null;

      for (const s of cScopes) {
        const key = s.trim();
        if (!key) continue;
        const entry = usageMap.get(key) || { count: 0, apps: [] };
        entry.count += 1;
        if (isPublicFirstParty && !entry.apps.some((a) => a.name === appName)) {
          entry.apps.push({ name: appName, href: appHref });
        }
        usageMap.set(key, entry);
      }
    }

    for (const sc of scopes) {
      const usageHit = usageMap.get(sc.slug);
      sc.usedByCount = usageHit?.count || 0;
      sc.usedByApps = usageHit?.apps || [];
    }
  }

  cachedScopeLists.set(cacheKey, {
    data: scopes,
    expiresAt: Date.now() + SCOPES_CACHE_TTL_MS,
  });
  return scopes;
}

/**
 * Returns active scope slugs from MongoDB (always ensuring `openid` is included).
 * Cached in-memory for 60s and cleared immediately whenever Scope Studio saves changes.
 */
export async function getActiveScopeSlugs(): Promise<string[]> {
  if (cachedActiveSlugs && Date.now() < cachedActiveSlugs.expiresAt) {
    return cachedActiveSlugs.slugs;
  }

  try {
    const scopes = await listAllScopes({ includeDisabled: false });
    const set = new Set<string>(["openid"]);
    for (const s of scopes) {
      if (s.slug) set.add(s.slug);
    }
    const slugs = Array.from(set);
    cachedActiveSlugs = { slugs, expiresAt: Date.now() + SCOPES_CACHE_TTL_MS };
    return slugs;
  } catch {
    return SYSTEM_DEFAULT_SCOPES.map((s) => s.slug);
  }
}
