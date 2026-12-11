import { NextResponse } from "next/server";
import { getAuthCollections } from "@/lib/mongodb";
import { listAllScopes } from "@/lib/scopes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const clientId = (searchParams.get("client_id") || "").trim();

    const scopes = await listAllScopes({
      includeDisabled: false,
      includeAppUsage: true,
    });

    let clientAllowedScopes: string[] | null = null;
    if (clientId) {
      const { oauthClients } = await getAuthCollections();
      const clientDoc = await oauthClients.findOne(
        { $or: [{ clientId }, { client_id: clientId }] },
        { projection: { scopes: 1, scope: 1 } }
      );
      if (clientDoc) {
        if (Array.isArray(clientDoc.scopes)) {
          clientAllowedScopes = clientDoc.scopes.map(String).filter(Boolean);
        } else if (typeof clientDoc.scope === "string") {
          clientAllowedScopes = clientDoc.scope.split(/\s+/).filter(Boolean);
        }
      }
    }

    return NextResponse.json(
      {
        scopes,
        ...(clientId ? { clientId, clientAllowedScopes } : {}),
      },
      {
        status: 200,
        headers: CORS_HEADERS,
      }
    );
  } catch (err) {
    console.error("GET /api/scopes failed:", err);
    return NextResponse.json(
      { error: "Could not load OAuth scopes." },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
