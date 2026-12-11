import { NextRequest } from "next/server";
import { getLiveAuthHandler } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Supports both RFC 6749 `client_secret_basic` and `client_secret_post` on `/oauth2/token`:
 * if an external SSE site sends `client_id` + `client_secret` in the form body without an
 * Authorization header (or sends `client_id` redundantly alongside a Basic header), normalize
 * the request cleanly before handing it to Better Auth's strict OAuth 2.1 provider.
 */
async function normalizeTokenRequest(req: NextRequest): Promise<NextRequest> {
  if (!req.nextUrl.pathname.endsWith("/oauth2/token")) return req;

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("application/x-www-form-urlencoded")) return req;

  const rawBody = await req.text();
  const params = new URLSearchParams(rawBody);
  const existingAuth = req.headers.get("authorization");

  // Case 1: Caller sent Basic header AND duplicated client_id/client_secret in form body
  if (existingAuth && existingAuth.toLowerCase().startsWith("basic ")) {
    if (!params.has("client_id") && !params.has("client_secret")) {
      return new NextRequest(req.url, {
        method: req.method,
        headers: req.headers,
        body: rawBody,
      });
    }
    params.delete("client_id");
    params.delete("client_secret");
    const nextHeaders = new Headers(req.headers);
    nextHeaders.delete("content-length");
    return new NextRequest(req.url, {
      method: req.method,
      headers: nextHeaders,
      body: params.toString(),
    });
  }

  // Case 2: Caller sent client_id + client_secret in POST body without Basic header
  const clientId = params.get("client_id");
  const clientSecret = params.get("client_secret");
  if (!existingAuth && clientId && clientSecret) {
    params.delete("client_id");
    params.delete("client_secret");
    const basic = Buffer.from(
      `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`,
      "utf8"
    ).toString("base64");
    const nextHeaders = new Headers(req.headers);
    nextHeaders.set("authorization", `Basic ${basic}`);
    nextHeaders.delete("content-length");
    return new NextRequest(req.url, {
      method: req.method,
      headers: nextHeaders,
      body: params.toString(),
    });
  }

  return new NextRequest(req.url, {
    method: req.method,
    headers: req.headers,
    body: rawBody,
  });
}

export async function GET(req: NextRequest) {
  await getMongoClient();
  const handler = await getLiveAuthHandler();
  return handler.GET(req);
}

export async function POST(req: NextRequest) {
  await getMongoClient();
  const handler = await getLiveAuthHandler();
  const normalized = await normalizeTokenRequest(req);
  return handler.POST(normalized);
}
