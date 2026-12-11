import { NextResponse } from "next/server";
import { z } from "zod";
import { getStrictAuthSession } from "@/lib/session";
import { getAuthCollections } from "@/lib/mongodb";
import { canManageScopes } from "@/lib/roles";
import {
  ensureDefaultScopes,
  invalidateScopesCache,
  listAllScopes,
  normalizeScopeSlug,
} from "@/lib/scopes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

const categoryEnum = z.enum(["oidc", "identity", "discord", "apps"]);
const sensitivityEnum = z.enum(["standard", "sensitive"]);

const createScopeSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2, "Scope slug must be at least 2 characters.")
    .max(64),
  title: z
    .string()
    .trim()
    .min(2, "Scope title must be at least 2 characters.")
    .max(80),
  description: z
    .string()
    .trim()
    .min(4, "Consent screen description is required.")
    .max(260),
  category: categoryEnum.default("apps"),
  icon: z.string().trim().max(72).default("shield-check"),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code.")
    .default("#6366f1"),
  sensitivity: sensitivityEnum.default("standard"),
  claims: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  endpoints: z.array(z.string().trim().min(1).max(240)).max(50).default([]),
  usageExample: z.string().trim().max(400).default(""),
  enabled: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(1).max(999).optional().default(100),
});

const patchScopeSchema = z.object({
  slug: z.string().trim().min(1),
  title: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().min(4).max(260).optional(),
  category: categoryEnum.optional(),
  icon: z.string().trim().max(72).optional(),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  sensitivity: sensitivityEnum.optional(),
  claims: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  endpoints: z.array(z.string().trim().min(1).max(240)).max(50).optional(),
  usageExample: z.string().trim().max(400).optional(),
  enabled: z.boolean().optional(),
  sortOrder: z.number().int().min(1).max(999).optional(),
});

export async function GET() {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canManageScopes(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }
  const scopes = await listAllScopes({
    includeDisabled: true,
    includeAppUsage: true,
  });
  return NextResponse.json({ scopes }, { status: 200, headers: NO_CACHE });
}

export async function POST(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canManageScopes(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const body = await req.json().catch(() => null);
  const parsed = createScopeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid scope payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  await ensureDefaultScopes();
  const slug = normalizeScopeSlug(parsed.data.slug);
  if (!slug || slug.length < 2) {
    return NextResponse.json(
      { error: "Scope slug must use letters, numbers, :, _, -, or . (e.g. sse:tournaments)." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const { oauthScopes } = await getAuthCollections();
  const exists = await oauthScopes.findOne({ slug });
  if (exists) {
    return NextResponse.json(
      { error: `Scope "${slug}" already exists.` },
      { status: 409, headers: NO_CACHE }
    );
  }

  const now = new Date();
  await oauthScopes.insertOne({
    slug,
    title: parsed.data.title.trim(),
    description: parsed.data.description.trim(),
    category: parsed.data.category,
    icon: parsed.data.icon.trim() || "shield-check",
    color: parsed.data.color,
    sensitivity: parsed.data.sensitivity,
    claims: Array.from(new Set(parsed.data.claims)),
    endpoints: Array.from(new Set(parsed.data.endpoints)),
    usageExample: parsed.data.usageExample.trim(),
    enabled: parsed.data.enabled,
    isSystem: false,
    sortOrder: parsed.data.sortOrder,
    createdAt: now,
    updatedAt: now,
  });

  invalidateScopesCache();
  return NextResponse.json({ ok: true, slug }, { status: 201, headers: NO_CACHE });
}

export async function PATCH(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canManageScopes(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchScopeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  await ensureDefaultScopes();
  const slug = normalizeScopeSlug(parsed.data.slug);
  const { oauthScopes } = await getAuthCollections();
  const existing = await oauthScopes.findOne({ slug });
  if (!existing) {
    return NextResponse.json({ error: "Scope not found." }, { status: 404, headers: NO_CACHE });
  }

  if (slug === "openid" && parsed.data.enabled === false) {
    return NextResponse.json(
      { error: "The core `openid` scope cannot be disabled." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (parsed.data.title !== undefined) updates.title = parsed.data.title.trim();
  if (parsed.data.description !== undefined)
    updates.description = parsed.data.description.trim();
  if (parsed.data.category !== undefined) updates.category = parsed.data.category;
  if (parsed.data.icon !== undefined) updates.icon = parsed.data.icon.trim();
  if (parsed.data.color !== undefined) updates.color = parsed.data.color;
  if (parsed.data.sensitivity !== undefined)
    updates.sensitivity = parsed.data.sensitivity;
  if (parsed.data.claims !== undefined)
    updates.claims = Array.from(new Set(parsed.data.claims));
  if (parsed.data.endpoints !== undefined)
    updates.endpoints = Array.from(new Set(parsed.data.endpoints));
  if (parsed.data.usageExample !== undefined)
    updates.usageExample = parsed.data.usageExample.trim();
  if (parsed.data.enabled !== undefined) updates.enabled = parsed.data.enabled;
  if (parsed.data.sortOrder !== undefined) updates.sortOrder = parsed.data.sortOrder;

  await oauthScopes.updateOne({ slug }, { $set: updates });
  invalidateScopesCache();
  return NextResponse.json({ ok: true, slug }, { status: 200, headers: NO_CACHE });
}

export async function DELETE(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canManageScopes(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const { searchParams } = new URL(req.url);
  const slug = normalizeScopeSlug(searchParams.get("slug") || "");
  if (!slug) {
    return NextResponse.json({ error: "slug is required." }, { status: 400, headers: NO_CACHE });
  }

  await ensureDefaultScopes();
  const { oauthScopes } = await getAuthCollections();
  const existing = await oauthScopes.findOne({ slug });
  if (!existing) {
    return NextResponse.json({ error: "Scope not found." }, { status: 404, headers: NO_CACHE });
  }
  if (existing.isSystem) {
    return NextResponse.json(
      { error: "System scopes cannot be deleted (you can edit or disable non-core scopes)." },
      { status: 400, headers: NO_CACHE }
    );
  }

  await oauthScopes.deleteOne({ slug });
  invalidateScopesCache();
  return NextResponse.json({ ok: true }, { status: 200, headers: NO_CACHE });
}
