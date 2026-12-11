import { NextResponse } from "next/server";
import { SSE_ACCOUNTS_OWN_ENDPOINTS } from "@/lib/endpoint-discovery";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  const baseUrl = (
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    "https://sse-account.vercel.app"
  ).replace(/\/+$/, "");

  return NextResponse.json(
    {
      ok: true,
      service: "SSE Accounts",
      version: "3.7.0",
      baseUrl,
      totalEndpoints: SSE_ACCOUNTS_OWN_ENDPOINTS.length,
      endpoints: SSE_ACCOUNTS_OWN_ENDPOINTS.map((ep) => ({
        ...ep,
        service: "SSE Accounts",
      })),
    },
    { status: 200, headers: CORS_HEADERS }
  );
}
