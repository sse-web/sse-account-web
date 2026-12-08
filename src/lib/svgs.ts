import type { Document } from "mongodb";
import { getAuthCollections, serializeDoc } from "./mongodb";

export type SvgPageTarget = "scopes" | "badges" | "roles" | "apps" | "oauth";

export const SVG_PAGE_TARGETS: Array<{
  value: SvgPageTarget;
  label: string;
  description: string;
}> = [
  {
    value: "scopes",
    label: "Scope Studio & Scopes",
    description: "Hide from OAuth scope icon pickers and scope pages.",
  },
  {
    value: "badges",
    label: "Badges Studio & Profiles",
    description: "Hide from achievement badge pickers and badge cards.",
  },
  {
    value: "roles",
    label: "Roles Studio",
    description: "Hide from role icon selectors.",
  },
  {
    value: "apps",
    label: "Apps Studio & Launcher",
    description: "Hide from Studio Apps and the App Launcher.",
  },
  {
    value: "oauth",
    label: "OAuth Consent Screen",
    description: "Hide from OAuth consent screen selectors.",
  },
];

export interface SvgAssetDefinition {
  id: string;
  slug: string;
  name: string;
  svg: string;
  tags: string[];
  excludedPages: SvgPageTarget[];
  createdAt: string | null;
  updatedAt: string | null;
}

const VALID_PAGE_TARGETS = new Set<SvgPageTarget>(
  SVG_PAGE_TARGETS.map((p) => p.value)
);

export function normalizeSvgSlug(input: string): string {
  return (input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

/**
 * Sanitizes uploaded or pasted SVG markup to strip scripts, foreignObject,
 * and inline event handlers while normalizing width/height for responsive rendering.
 */
export function sanitizeSvgMarkup(raw: string): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed || !/<svg[\s>]/i.test(trimmed) || !/<\/svg>/i.test(trimmed)) {
    return null;
  }

  let cleaned = trimmed
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, "")
    .trim();

  if (!/^<svg[\s>]/i.test(cleaned) || !/<\/svg>$/i.test(cleaned)) {
    return null;
  }

  cleaned = cleaned.replace(/<svg([^>]*)>/i, (_match, attrs: string) => {
    const withoutDims = attrs
      .replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, "")
      .trim();
    return `<svg ${withoutDims} width="100%" height="100%">`;
  });

  return cleaned;
}

function serializeSvgDoc(doc: Document): SvgAssetDefinition {
  const rawExcluded = Array.isArray(doc.excludedPages)
    ? doc.excludedPages.map(String)
    : [];
  const excludedPages = rawExcluded.filter((p): p is SvgPageTarget =>
    VALID_PAGE_TARGETS.has(p as SvgPageTarget)
  );

  return serializeDoc({
    id: String(doc._id),
    slug: String(doc.slug || ""),
    name: String(doc.name || doc.slug || "SVG Icon"),
    svg: String(doc.svg || ""),
    tags: Array.isArray(doc.tags) ? doc.tags.map(String).filter(Boolean) : [],
    excludedPages,
    createdAt: doc.createdAt
      ? new Date(doc.createdAt as string | Date).toISOString()
      : null,
    updatedAt: doc.updatedAt
      ? new Date(doc.updatedAt as string | Date).toISOString()
      : null,
  });
}

let svgIndexReady = false;

async function ensureSvgIndexes(): Promise<void> {
  if (svgIndexReady) return;
  const { svgAssets } = await getAuthCollections();
  await svgAssets
    .createIndex({ slug: 1 }, { name: "svg_assets_slug_unique", unique: true })
    .catch(() => {});
  svgIndexReady = true;
}

export async function listSvgAssets(opts?: {
  page?: SvgPageTarget | null;
  query?: string | null;
}): Promise<SvgAssetDefinition[]> {
  await ensureSvgIndexes();
  const { svgAssets } = await getAuthCollections();
  const docs = await svgAssets.find({}).sort({ name: 1, slug: 1 }).toArray();
  let items = docs.map(serializeSvgDoc);

  if (opts?.page && VALID_PAGE_TARGETS.has(opts.page)) {
    items = items.filter((item) => !item.excludedPages.includes(opts.page!));
  }

  const q = (opts?.query || "").trim().toLowerCase();
  if (q) {
    items = items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
    );
  }

  return items;
}
