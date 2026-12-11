import { NextResponse } from "next/server";
import { listSvgAssets, type SvgPageTarget } from "@/lib/svgs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const page = (searchParams.get("page") || "").trim() as SvgPageTarget | "";
  const query = searchParams.get("q") || "";

  const svgs = await listSvgAssets({
    page: page || null,
    query: query || null,
  });

  return NextResponse.json(
    { svgs },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
      },
    }
  );
}
