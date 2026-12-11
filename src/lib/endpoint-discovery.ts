import { getSseEcosystemApps } from "./ecosystem-apps";
import {
  AVAILABLE_API_ENDPOINTS,
  type HttpMethod,
} from "./scope-constants";

export interface DiscoveredApiEndpoint {
  method: HttpMethod;
  path: string;
  service: string;
  baseUrl: string | null;
  description: string;
  protected: boolean;
  source: "live" | "builtin";
}

export interface EndpointSourceStatus {
  service: string;
  baseUrl: string | null;
  endpointUrl: string | null;
  ok: boolean;
  count: number;
  source: "live" | "builtin";
  error?: string;
}

export interface DiscoveredEndpointsPayload {
  endpoints: DiscoveredApiEndpoint[];
  services: string[];
  sources: EndpointSourceStatus[];
  fetchedAt: string;
}

const VALID_METHODS = new Set<HttpMethod>([
  "GET",
  "POST",
  "PATCH",
  "PUT",
  "DELETE",
]);

export const SSE_ACCOUNTS_OWN_ENDPOINTS: Array<{
  method: HttpMethod;
  path: string;
  description: string;
  protected: boolean;
}> = [
  { method: "GET", path: "/api/auth/oauth2/userinfo", description: "Fetch OIDC profile, roles, badges & linked social claims.", protected: true },
  { method: "POST", path: "/api/auth/oauth2/token", description: "Exchange OAuth authorization code or refresh_token for access token.", protected: false },
  { method: "GET", path: "/api/sso/discord/guilds", description: "Fetch user's linked Discord servers via central SSO bridge.", protected: true },
  { method: "GET", path: "/api/me", description: "Return active SSE Accounts session user context.", protected: true },
  { method: "GET", path: "/api/account/profile", description: "Read current account profile, banner, and privacy settings.", protected: true },
  { method: "PATCH", path: "/api/account/profile", description: "Update display name, username, bio, avatar, banner, or privacy.", protected: true },
  { method: "GET", path: "/api/account/sse-request", description: "Check SSE brand-name permission status and latest Owner approval request.", protected: true },
  { method: "POST", path: "/api/account/sse-request", description: "Submit a request to the Owner to use reserved SSE branding in profile fields.", protected: true },
  { method: "GET", path: "/api/account/badges", description: "List earned badges and pinned profile highlights.", protected: true },
  { method: "PATCH", path: "/api/account/badges", description: "Update pinned highlight badges on public profile.", protected: true },
  { method: "GET", path: "/api/account/consents", description: "List connected OAuth websites and granted scopes.", protected: true },
  { method: "DELETE", path: "/api/account/consents", description: "Revoke a connected OAuth app and invalidate its tokens.", protected: true },
  { method: "GET", path: "/api/account/sessions", description: "List active browser and mobile sessions.", protected: true },
  { method: "DELETE", path: "/api/account/sessions", description: "Revoke one or all other active sessions.", protected: true },
  { method: "GET", path: "/api/account/activity", description: "Read recent account security activity logs.", protected: true },
  { method: "GET", path: "/api/account/export", description: "Export full SSE Account JSON data archive.", protected: true },
  { method: "POST", path: "/api/account/delete", description: "Schedule 14-day deletion, cancel deletion, or immediately delete account.", protected: true },
  { method: "POST", path: "/api/email", description: "Send branded app emails using Client ID & Secret.", protected: true },
  { method: "GET", path: "/api/apps", description: "List Studio ecosystem apps and the 6 pinned Launcher apps.", protected: false },
  { method: "GET", path: "/api/svgs", description: "List reusable SVG Studio icons filtered by page exclusions and search query.", protected: false },
  { method: "GET", path: "/api/scopes", description: "List active OAuth scopes, claims, endpoints, and client allowlist.", protected: false },
  { method: "GET", path: "/api/endpoints", description: "List SSE Accounts API URLs and HTTP methods.", protected: false },
  { method: "GET", path: "/api/discovered-endpoints", description: "Live aggregated API endpoints across all connected SSE apps.", protected: false },
  { method: "GET", path: "/api/health", description: "Health and MongoDB connectivity check.", protected: false },
];

function getOwnOrigin(): string {
  const raw = (
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    ""
  ).trim();
  if (!raw) return "https://sse-account.vercel.app";
  return (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).replace(/\/+$/, "");
}

function normalizePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let path = raw.trim();
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return null;
    }
  }
  const qIdx = path.indexOf("?");
  if (qIdx >= 0) path = path.slice(0, qIdx);
  if (!path.startsWith("/")) path = `/${path}`;
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

declare global {
  // eslint-disable-next-line no-var
  var _sseDiscoveredEndpointsCache:
    | { payload: DiscoveredEndpointsPayload; expiresAt: number }
    | undefined;
}

const CACHE_TTL_MS = 30_000;

async function fetchRemoteAppEndpoints(app: {
  name: string;
  href: string;
}): Promise<{
  status: EndpointSourceStatus;
  endpoints: DiscoveredApiEndpoint[];
}> {
  const baseUrl = app.href.replace(/\/+$/, "");
  const endpointUrl = `${baseUrl}/api/endpoints`;
  try {
    const res = await fetch(endpointUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) {
      return {
        status: {
          service: app.name,
          baseUrl,
          endpointUrl,
          ok: false,
          count: 0,
          source: "live",
          error: `HTTP ${res.status}`,
        },
        endpoints: [],
      };
    }

    const json = (await res.json()) as {
      service?: unknown;
      endpoints?: unknown;
      routes?: unknown;
    };

    const serviceName =
      typeof json.service === "string" && json.service.trim()
        ? json.service.trim()
        : app.name;

    const out: DiscoveredApiEndpoint[] = [];
    const seen = new Set<string>();

    const pushEp = (
      rawMethod: unknown,
      rawPath: unknown,
      rawDesc: unknown,
      rawProtected: unknown
    ) => {
      const method = String(rawMethod || "").trim().toUpperCase() as HttpMethod;
      if (!VALID_METHODS.has(method)) return;
      const path = normalizePath(rawPath);
      if (!path) return;
      const key = `${method} ${path}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({
        method,
        path,
        service: serviceName,
        baseUrl,
        description:
          typeof rawDesc === "string" && rawDesc.trim()
            ? rawDesc.trim()
            : `${method} ${path} on ${serviceName}`,
        protected: rawProtected !== false,
        source: "live",
      });
    };

    if (Array.isArray(json.endpoints)) {
      for (const item of json.endpoints as Array<Record<string, unknown>>) {
        if (!item || typeof item !== "object") continue;
        if (Array.isArray(item.methods)) {
          for (const m of item.methods) {
            pushEp(m, item.path, item.description, item.protected);
          }
        } else {
          pushEp(item.method, item.path, item.description, item.protected);
        }
      }
    } else if (Array.isArray(json.routes)) {
      for (const item of json.routes as Array<Record<string, unknown>>) {
        if (!item || typeof item !== "object") continue;
        if (Array.isArray(item.methods)) {
          for (const m of item.methods) {
            pushEp(m, item.path, item.description, item.protected);
          }
        }
      }
    }

    return {
      status: {
        service: serviceName,
        baseUrl,
        endpointUrl,
        ok: out.length > 0,
        count: out.length,
        source: "live",
        ...(out.length === 0 ? { error: "Empty endpoint list" } : {}),
      },
      endpoints: out,
    };
  } catch (err) {
    return {
      status: {
        service: app.name,
        baseUrl,
        endpointUrl,
        ok: false,
        count: 0,
        source: "live",
        error: err instanceof Error ? err.message : "Unreachable",
      },
      endpoints: [],
    };
  }
}

export async function discoverEcosystemEndpoints(opts?: {
  forceRefresh?: boolean;
}): Promise<DiscoveredEndpointsPayload> {
  const cached = globalThis._sseDiscoveredEndpointsCache;
  if (!opts?.forceRefresh && cached && Date.now() < cached.expiresAt) {
    return cached.payload;
  }

  const ownOrigin = getOwnOrigin();
  const apps = await getSseEcosystemApps();
  const remoteResults = await Promise.all(
    apps.map((app) => fetchRemoteAppEndpoints({ name: app.name, href: app.href }))
  );

  const endpoints: DiscoveredApiEndpoint[] = [];
  const sources: EndpointSourceStatus[] = [];
  const dedup = new Set<string>();
  const liveServiceNames = new Set<string>(["sse accounts"]);

  // 1. SSE Accounts' own endpoints (always live)
  for (const ep of SSE_ACCOUNTS_OWN_ENDPOINTS) {
    const k = `sse accounts|${ep.method}|${ep.path}`;
    if (dedup.has(k)) continue;
    dedup.add(k);
    endpoints.push({
      method: ep.method,
      path: ep.path,
      service: "SSE Accounts",
      baseUrl: ownOrigin,
      description: ep.description,
      protected: ep.protected,
      source: "live",
    });
  }
  sources.push({
    service: "SSE Accounts",
    baseUrl: ownOrigin,
    endpointUrl: `${ownOrigin}/api/endpoints`,
    ok: true,
    count: SSE_ACCOUNTS_OWN_ENDPOINTS.length,
    source: "live",
  });

  // 2. Live discovered endpoints from registered first-party apps (e.g. SSE Vault)
  for (const res of remoteResults) {
    sources.push(res.status);
    if (res.status.ok && res.endpoints.length > 0) {
      liveServiceNames.add(res.status.service.toLowerCase());
      for (const ep of res.endpoints) {
        const k = `${ep.service.toLowerCase()}|${ep.method}|${ep.path}`;
        if (dedup.has(k)) continue;
        dedup.add(k);
        endpoints.push(ep);
      }
    }
  }

  // 3. Built-in fallback catalog for any service not yet exposing live /api/endpoints
  for (const fb of AVAILABLE_API_ENDPOINTS) {
    const svcLower = fb.service.toLowerCase();
    if (liveServiceNames.has(svcLower)) continue;
    const k = `${svcLower}|${fb.method}|${fb.path}`;
    if (dedup.has(k)) continue;
    dedup.add(k);
    endpoints.push({
      method: fb.method,
      path: fb.path,
      service: fb.service,
      baseUrl: null,
      description: fb.description,
      protected: true,
      source: "builtin",
    });
  }

  const services = Array.from(new Set(endpoints.map((e) => e.service)));

  const payload: DiscoveredEndpointsPayload = {
    endpoints,
    services,
    sources,
    fetchedAt: new Date().toISOString(),
  };

  globalThis._sseDiscoveredEndpointsCache = {
    payload,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  return payload;
}
