import { NextResponse } from "next/server";
import { getLauncherEcosystemApps } from "@/lib/ecosystem-apps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { launcherApps, allApps, availableTags, maxLauncherApps } =
    await getLauncherEcosystemApps();
  return NextResponse.json(
    {
      apps: allApps,
      launcherApps,
      availableTags,
      maxLauncherApps,
      totalApps: allApps.length,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
      },
    }
  );
}
