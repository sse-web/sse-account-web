import { NextResponse } from "next/server";
import { z } from "zod";
import { getStrictAuthSession } from "@/lib/session";
import { getAuthCollections } from "@/lib/mongodb";
import { canAccessStudio, listAllRoles } from "@/lib/roles";
import {
  collectAppTagsFromApps,
  getSseEcosystemApps,
  invalidateAppsCache,
  MAX_LAUNCHER_APPS,
  normalizeAppSlug,
  normalizeAppTag,
  normalizeGithubAllowedRoles,
  normalizeGithubVisibility,
  normalizeGitHubRepoUrl,
} from "@/lib/ecosystem-apps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE = { "Cache-Control": "no-store" };

const createAppSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().min(2).max(64).optional(),
  href: z.string().trim().url("Enter a valid http(s):// website URL."),
  githubUrl: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => v === "" || Boolean(normalizeGitHubRepoUrl(v)),
      "Enter a valid GitHub repository URL (e.g. https://github.com/owner/repo or owner/repo)."
    )
    .optional()
    .or(z.literal("")),
  githubVisibility: z
    .enum(["admins", "roles", "signed_in", "public"])
    .optional()
    .default("admins"),
  githubAllowedRoles: z
    .array(z.string().trim().min(1).max(48))
    .max(25)
    .optional()
    .default([]),
  badge: z.string().trim().max(32).optional().default("SSE App"),
  description: z.string().trim().max(240).optional().default(""),
  icon: z.string().trim().url().optional().or(z.literal("")),
  svgSlug: z.string().trim().max(72).optional().or(z.literal("")),
  accent: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional()
    .default("#6366f1"),
  showInLauncher: z.boolean().optional().default(true),
  enabled: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(1).max(999).optional().default(100),
});

const patchAppSchema = createAppSchema.partial().extend({
  slug: z.string().trim().min(1),
});

export async function GET() {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canAccessStudio(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }
  const [apps, allRoles] = await Promise.all([
    getSseEcosystemApps({ includeDisabled: true }),
    listAllRoles().catch(() => []),
  ]);
  const availableTags = collectAppTagsFromApps(apps);
  const availableRoles = allRoles.map((r) => ({
    slug: r.slug,
    name: r.name,
    color: r.color,
  }));
  return NextResponse.json(
    { apps, availableTags, availableRoles, maxLauncherApps: MAX_LAUNCHER_APPS },
    { status: 200, headers: NO_CACHE }
  );
}

export async function POST(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canAccessStudio(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const body = await req.json().catch(() => null);
  const parsed = createAppSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid app payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const { studioApps } = await getAuthCollections();
  const slug = normalizeAppSlug(parsed.data.slug || parsed.data.name);
  if (slug.length < 2) {
    return NextResponse.json(
      { error: "App slug must be at least 2 characters." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const exists = await studioApps.findOne({ slug });
  if (exists) {
    return NextResponse.json(
      { error: `App "${slug}" already exists.` },
      { status: 409, headers: NO_CACHE }
    );
  }

  let showInLauncher = Boolean(parsed.data.showInLauncher);
  if (showInLauncher) {
    const pinnedCount = await studioApps.countDocuments({
      enabled: { $ne: false },
      showInLauncher: { $ne: false },
    });
    if (pinnedCount >= MAX_LAUNCHER_APPS) {
      showInLauncher = false;
    }
  }

  const now = new Date();
  await studioApps.insertOne({
    slug,
    name: parsed.data.name,
    href: parsed.data.href.replace(/\/+$/, ""),
    githubUrl: normalizeGitHubRepoUrl(parsed.data.githubUrl),
    githubVisibility: normalizeGithubVisibility(parsed.data.githubVisibility),
    githubAllowedRoles: normalizeGithubAllowedRoles(
      parsed.data.githubAllowedRoles
    ),
    badge: normalizeAppTag(parsed.data.badge) || "SSE App",
    description: parsed.data.description || "",
    icon: parsed.data.icon || null,
    svgSlug: parsed.data.svgSlug || null,
    accent: parsed.data.accent,
    showInLauncher,
    enabled: parsed.data.enabled,
    sortOrder: parsed.data.sortOrder,
    createdAt: now,
    updatedAt: now,
  });

  invalidateAppsCache();
  return NextResponse.json(
    {
      ok: true,
      slug,
      launcherCapped: parsed.data.showInLauncher && !showInLauncher,
    },
    { status: 201, headers: NO_CACHE }
  );
}

export async function PATCH(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canAccessStudio(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchAppSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400, headers: NO_CACHE }
    );
  }

  const { studioApps } = await getAuthCollections();
  const slug = normalizeAppSlug(parsed.data.slug);
  const existing = await studioApps.findOne({ slug });
  if (!existing) {
    return NextResponse.json({ error: "App not found." }, { status: 404, headers: NO_CACHE });
  }

  if (parsed.data.showInLauncher === true && existing.showInLauncher !== true) {
    const pinnedCount = await studioApps.countDocuments({
      slug: { $ne: slug },
      enabled: { $ne: false },
      showInLauncher: { $ne: false },
    });
    if (pinnedCount >= MAX_LAUNCHER_APPS) {
      return NextResponse.json(
        {
          error: `Only ${MAX_LAUNCHER_APPS} apps can be shown in the App Launcher. Unpin one first — extra apps still appear on /apps.`,
        },
        { status: 400, headers: NO_CACHE }
      );
    }
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.href !== undefined) updates.href = parsed.data.href.replace(/\/+$/, "");
  if (parsed.data.githubUrl !== undefined) {
    updates.githubUrl = normalizeGitHubRepoUrl(parsed.data.githubUrl);
  }
  if (parsed.data.githubVisibility !== undefined) {
    updates.githubVisibility = normalizeGithubVisibility(
      parsed.data.githubVisibility
    );
  }
  if (parsed.data.githubAllowedRoles !== undefined) {
    updates.githubAllowedRoles = normalizeGithubAllowedRoles(
      parsed.data.githubAllowedRoles
    );
  }
  if (parsed.data.badge !== undefined) {
    updates.badge = normalizeAppTag(parsed.data.badge) || "SSE App";
  }
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;
  if (parsed.data.icon !== undefined) updates.icon = parsed.data.icon || null;
  if (parsed.data.svgSlug !== undefined) updates.svgSlug = parsed.data.svgSlug || null;
  if (parsed.data.accent !== undefined) updates.accent = parsed.data.accent;
  if (parsed.data.showInLauncher !== undefined) updates.showInLauncher = parsed.data.showInLauncher;
  if (parsed.data.enabled !== undefined) updates.enabled = parsed.data.enabled;
  if (parsed.data.sortOrder !== undefined) updates.sortOrder = parsed.data.sortOrder;

  await studioApps.updateOne({ slug }, { $set: updates });
  invalidateAppsCache();
  return NextResponse.json({ ok: true, slug }, { status: 200, headers: NO_CACHE });
}

export async function DELETE(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx || !canAccessStudio(ctx)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_CACHE });
  }
  const { searchParams } = new URL(req.url);
  const slug = normalizeAppSlug(searchParams.get("slug") || "");
  if (!slug) {
    return NextResponse.json({ error: "slug is required." }, { status: 400, headers: NO_CACHE });
  }
  const { studioApps } = await getAuthCollections();
  await studioApps.deleteOne({ slug });
  invalidateAppsCache();
  return NextResponse.json({ ok: true }, { status: 200, headers: NO_CACHE });
}
