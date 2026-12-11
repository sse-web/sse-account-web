import type { NextRequest } from "next/server";
import { getLiveAuthHandler } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  await getMongoClient();
  const handler = await getLiveAuthHandler();
  return handler.GET(req);
}

export async function POST(req: NextRequest) {
  await getMongoClient();
  const handler = await getLiveAuthHandler();
  return handler.POST(req);
}
