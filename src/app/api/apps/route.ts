import { NextResponse } from "next/server";
import {
  filterAppForViewer,
  getLauncherEcosystemApps,
} from "@/lib/ecosystem-apps";
import { getAuthSession } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const [{ launcherApps, allApps, availableTags, maxLauncherApps }, viewer] =
    await Promise.all([
      getLauncherEcosystemApps(),
      getAuthSession().catch(() => null),
    ]);

  const safeApps = allApps.map((app) => filterAppForViewer(app, viewer));
  const safeLauncherApps = launcherApps.map((app) =>
    filterAppForViewer(app, viewer)
  );

  return NextResponse.json(
    {
      apps: safeApps,
      launcherApps: safeLauncherApps,
      availableTags,
      maxLauncherApps,
      totalApps: safeApps.length,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "private, no-store",
        Vary: "Cookie",
      },
    }
  );
}
