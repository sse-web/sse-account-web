import { NextResponse } from "next/server";
import type { Document, Filter } from "mongodb";
import { z } from "zod";
import { getAuthSession, getStrictAuthSession } from "@/lib/session";
import { getAuthCollections, userDocMatch, userIdFilter } from "@/lib/mongodb";
import { BANNER_PRESETS } from "@/lib/account-features";
import { validateSseBrandingFields } from "@/lib/sse-branding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const visibilityEnum = z.enum(["public", "signed_in", "private"]);

const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(64),
  username: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9._-]{3,32}$/,
      "Username must be 3–32 letters, numbers, ., _, or -."
    )
    .optional()
    .or(z.literal("")),
  email: z.string().trim().email("Enter a valid email address."),
  bio: z.string().trim().max(240).optional().or(z.literal("")),
  image: z
    .string()
    .trim()
    .url("Avatar must be a valid URL.")
    .optional()
    .or(z.literal("")),
  isPublicProfile: z.boolean().optional(),
  showPublicSocials: z.boolean().optional(),
  showPublicBadges: z.boolean().optional(),
  privacy: z
    .object({
      profile: visibilityEnum,
      socials: visibilityEnum,
      badges: visibilityEnum,
    })
    .optional(),
  appearance: z
    .object({
      bannerUrl: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || /^https?:\/\/.+/i.test(v),
          "Banner image URL must start with http:// or https://"
        )
        .optional()
        .nullable(),
      bannerPreset: z.string().trim().max(32).optional(),
      accentColor: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || /^#[0-9a-fA-F]{6}$/.test(v),
          "Accent color must be a 6-digit hex code."
        )
        .optional()
        .nullable(),
    })
    .optional(),
});

export async function GET() {
  const ctx = await getAuthSession();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(
    { user: ctx },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(req: Request) {
  const ctx = await getStrictAuthSession();
  if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile data." },
      { status: 400 }
    );
  }

  const {
    name,
    username,
    email,
    bio,
    image,
    isPublicProfile,
    showPublicSocials,
    showPublicBadges,
    privacy,
    appearance,
  } = parsed.data;
  const cleanEmail = email.toLowerCase();
  const cleanUsername = username ? username.toLowerCase() : null;

  if (!ctx.canUseSseBranding) {
    const brandCheck = validateSseBrandingFields({
      name,
      username: cleanUsername,
      bio: bio || null,
    });
    if (!brandCheck.ok) {
      return NextResponse.json(
        {
          error: brandCheck.message,
          code: "SSE_BRANDING_RESTRICTED",
          blockedFields: brandCheck.blockedFields,
        },
        { status: 403 }
      );
    }
  }

  const { users } = await getAuthCollections();

  if (cleanEmail !== ctx.email.toLowerCase()) {
    const taken = await users.findOne({
      email: cleanEmail,
      _id: { $nin: userIdFilter(ctx.userId).$in },
      id: { $ne: ctx.userId },
    } as unknown as Filter<Document>);
    if (taken) {
      return NextResponse.json(
        {
          error:
            "That email address is already registered to another SSE account.",
        },
        { status: 409 }
      );
    }
  }

  if (cleanUsername && cleanUsername !== (ctx.username || "").toLowerCase()) {
    const taken = await users.findOne({
      username: cleanUsername,
      _id: { $nin: userIdFilter(ctx.userId).$in },
      id: { $ne: ctx.userId },
    } as unknown as Filter<Document>);
    if (taken) {
      return NextResponse.json(
        { error: "That username is already taken." },
        { status: 409 }
      );
    }
  }

  const updates: Record<string, unknown> = {
    name,
    username: cleanUsername,
    email: cleanEmail,
    ...(cleanEmail !== ctx.email.toLowerCase() ? { emailVerified: false } : {}),
    bio: bio || null,
    image: image || null,
    updatedAt: new Date(),
  };

  if (privacy) {
    updates.privacy = privacy;
    updates.isPublicProfile = privacy.profile !== "private";
    updates.showPublicSocials = privacy.socials !== "private";
    updates.showPublicBadges = privacy.badges !== "private";
  } else {
    if (isPublicProfile !== undefined) updates.isPublicProfile = isPublicProfile;
    if (showPublicSocials !== undefined)
      updates.showPublicSocials = showPublicSocials;
    if (showPublicBadges !== undefined) {
      updates.showPublicBadges = showPublicBadges;
      updates["privacy.badges"] = showPublicBadges ? "public" : "private";
    }
  }

  if (appearance) {
    const preset = BANNER_PRESETS.some((p) => p.id === appearance.bannerPreset)
      ? appearance.bannerPreset
      : "default";
    updates.appearance = {
      bannerUrl: appearance.bannerUrl ? appearance.bannerUrl.trim() : null,
      bannerPreset: preset,
      accentColor: appearance.accentColor ? appearance.accentColor.trim() : null,
    };
  }

  await users.updateOne(
    userDocMatch(ctx.userId) as unknown as Filter<Document>,
    { $set: updates }
  );

  return NextResponse.json({ ok: true });
}
