import { NextResponse } from "next/server";
import { getLauncherEcosystemApps } from "@/lib/ecosystem-apps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { launcherApps, allApps, maxLauncherApps } =
    await getLauncherEcosystemApps();
  return NextResponse.json(
    {
      apps: allApps,
      launcherApps,
      maxLauncherApps,
      totalApps: allApps.length,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
