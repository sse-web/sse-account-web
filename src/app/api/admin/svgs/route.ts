import { NextResponse } from "next/server";
import { z } from "zod";
import { getStrictAuthSession } from "@/lib/session";
import { getAuthCollections } from "@/lib/mongodb";
import { canAccessStudio } from "@/lib/roles";
import {
  invalidateSvgsCache,
  listSvgAssets,
  normalizeSvgSlug,
  sanitizeSvgMarkup,
} from "@/lib/svgs";
import { invalidateAppsCache } from "@/lib/ecosystem-apps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };
const pageTargetEnum = z.enum(["scopes", "badges", "roles", "apps", "oauth"]);

const createSvgSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().min(2).max(64).optional(),
  svg: z.string().trim().min(10).max(25_000),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional().default([]),
  excludedPages: z.array(pageTargetEnum).optional().default([]),
});

const patchSvgSchema = z.object({
  slug: z.string().trim().min(1),
  name: z.string().trim().min(2).max(60).optional(),
  svg: z.string().trim().min(10).max(25_000).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).optional(),
  excludedPages: z.array(pageTargetEnum).optional(),
});

export async function GET() {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canAccessStudio(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }
  const svgs = await listSvgAssets();
  return NextResponse.json({ svgs }, { status: 200, headers: NO_CACHE });
}

export async function POST(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canAccessStudio(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const body = await req.json().catch(() => null);
  const parsed = createSvgSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid SVG payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const cleanSvg = sanitizeSvgMarkup(parsed.data.svg);
  if (!cleanSvg) {
    return NextResponse.json(
      { error: "Provide valid <svg>...</svg> markup without scripts." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const slug = normalizeSvgSlug(parsed.data.slug || parsed.data.name);
  if (slug.length < 2) {
    return NextResponse.json(
      { error: "SVG slug must be at least 2 characters." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const { svgAssets } = await getAuthCollections();
  const existing = await svgAssets.findOne({ slug });
  if (existing) {
    return NextResponse.json(
      { error: `SVG "${slug}" already exists.` },
      { status: 409, headers: NO_CACHE }
    );
  }

  const now = new Date();
  await svgAssets.insertOne({
    slug,
    name: parsed.data.name,
    svg: cleanSvg,
    tags: Array.from(new Set(parsed.data.tags.map((t) => t.toLowerCase()))),
    excludedPages: Array.from(new Set(parsed.data.excludedPages)),
    createdAt: now,
    updatedAt: now,
  });

  invalidateSvgsCache();
  invalidateAppsCache();
  return NextResponse.json({ ok: true, slug }, { status: 201, headers: NO_CACHE });
}

export async function PATCH(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canAccessStudio(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSvgSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid SVG update." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const slug = normalizeSvgSlug(parsed.data.slug);
  const { svgAssets } = await getAuthCollections();
  const existing = await svgAssets.findOne({ slug });
  if (!existing) {
    return NextResponse.json({ error: "SVG not found." }, { status: 404, headers: NO_CACHE });
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.svg !== undefined) {
    const cleanSvg = sanitizeSvgMarkup(parsed.data.svg);
    if (!cleanSvg) {
      return NextResponse.json(
        { error: "Invalid <svg> markup." },
        { status: 400, headers: NO_CACHE }
      );
    }
    updates.svg = cleanSvg;
  }
  if (parsed.data.tags !== undefined) {
    updates.tags = Array.from(new Set(parsed.data.tags.map((t) => t.toLowerCase())));
  }
  if (parsed.data.excludedPages !== undefined) {
    updates.excludedPages = Array.from(new Set(parsed.data.excludedPages));
  }

  await svgAssets.updateOne({ slug }, { $set: updates });
  invalidateSvgsCache();
  invalidateAppsCache();
  return NextResponse.json({ ok: true, slug }, { status: 200, headers: NO_CACHE });
}

export async function DELETE(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canAccessStudio(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }
  const { searchParams } = new URL(req.url);
  const slug = normalizeSvgSlug(searchParams.get("slug") || "");
  if (!slug) {
    return NextResponse.json({ error: "slug is required." }, { status: 400, headers: NO_CACHE });
  }
  const { svgAssets } = await getAuthCollections();
  await svgAssets.deleteOne({ slug });
  invalidateSvgsCache();
  invalidateAppsCache();
  return NextResponse.json({ ok: true }, { status: 200, headers: NO_CACHE });
}
