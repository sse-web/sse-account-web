import type { Document } from "mongodb";
import { getAuthCollections, serializeDoc } from "./mongodb";
import {
  SVG_PAGE_TARGETS,
  type SvgAssetDefinition,
  type SvgPageTarget,
} from "./svg-constants";

export * from "./svg-constants";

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

let svgIndexPromise: Promise<void> | null = null;
let cachedSvgs: { data: SvgAssetDefinition[]; expiresAt: number } | null = null;
const SVGS_CACHE_TTL_MS = 60_000;

export function invalidateSvgsCache(): void {
  cachedSvgs = null;
}

async function ensureSvgIndexes(): Promise<void> {
  if (!svgIndexPromise) {
    svgIndexPromise = (async () => {
      const { svgAssets } = await getAuthCollections();
      await svgAssets
        .createIndex(
          { slug: 1 },
          { name: "svg_assets_slug_unique", unique: true }
        )
        .catch(() => {});
    })().catch(() => {
      svgIndexPromise = null;
    });
  }
  await svgIndexPromise;
}

async function loadAllSvgAssetsCached(): Promise<SvgAssetDefinition[]> {
  if (cachedSvgs && Date.now() < cachedSvgs.expiresAt) {
    return cachedSvgs.data;
  }
  await ensureSvgIndexes();
  const { svgAssets } = await getAuthCollections();
  const docs = await svgAssets.find({}).sort({ name: 1, slug: 1 }).toArray();
  const data = docs.map(serializeSvgDoc);
  cachedSvgs = { data, expiresAt: Date.now() + SVGS_CACHE_TTL_MS };
  return data;
}

export async function listSvgAssets(opts?: {
  page?: SvgPageTarget | null;
  query?: string | null;
}): Promise<SvgAssetDefinition[]> {
  let items = await loadAllSvgAssetsCached();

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
