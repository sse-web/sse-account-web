import { NextResponse } from "next/server";
import { getAuthSession } from "@/lib/session";
import {
  getConfiguredSocialProviders,
  isTurnstileConfigured,
} from "@/lib/auth";
import { isEmailProviderConfigured } from "@/lib/mailer";
import { SITE_SETTINGS } from "@/lib/site-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET() {
  const providers = {
    ...getConfiguredSocialProviders(),
    emailOtp: isEmailProviderConfigured(),
    passkey: SITE_SETTINGS.features.enablePasskeys,
    turnstileSiteKey: isTurnstileConfigured()
      ? (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim()
      : null,
  };
  try {
    const user = await getAuthSession();
    if (!user) {
      return NextResponse.json(
        { authenticated: false, user: null, providers },
        { status: 200, headers: NO_CACHE_HEADERS }
      );
    }
    return NextResponse.json(
      { authenticated: true, user, providers },
      { status: 200, headers: NO_CACHE_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/me failed:", err);
    return NextResponse.json(
      { error: "Session verification temporarily unavailable.", providers },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
