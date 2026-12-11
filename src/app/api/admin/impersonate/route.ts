import { after, NextResponse } from "next/server";
import type { Document, Filter } from "mongodb";
import { z } from "zod";
import { getStrictRealAuthSession } from "@/lib/session";
import { getAuthCollections, logSecurityEvent, userDocMatch } from "@/lib/mongodb";
import {
  IMPERSONATION_COOKIE,
  createImpersonationToken,
} from "@/lib/server-features";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const startSchema = z.object({
  userId: z.string().trim().min(1),
});

export async function POST(req: Request) {
  const realAdmin = await getStrictRealAuthSession();
  if (!realAdmin || !realAdmin.isAdmin) {
    return NextResponse.json(
      { error: "Only SSE Admins and Heads can impersonate users." },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = startSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "userId is required." }, { status: 400 });
  }

  const { users } = await getAuthCollections();
  const target = await users.findOne(
    userDocMatch(parsed.data.userId) as unknown as Filter<Document>
  );
  if (!target) {
    return NextResponse.json({ error: "Target user not found." }, { status: 404 });
  }

  const targetId = String(target.id || target._id);
  if (targetId === realAdmin.userId) {
    return NextResponse.json(
      { error: "You are already signed in as this account." },
      { status: 400 }
    );
  }

  const token = createImpersonationToken(realAdmin.userId, targetId);
  const isProd = process.env.NODE_ENV === "production";

  after(() =>
    logSecurityEvent({
      userId: targetId,
      action: "admin_impersonation_started",
      title: "Support Impersonation Session",
      detail: `Admin ${realAdmin.name} (${realAdmin.email}) opened a support preview session.`,
      status: "warning",
    })
  );

  const res = NextResponse.json({
    ok: true,
    target: { id: targetId, name: String(target.name || "User") },
  });
  res.cookies.set(IMPERSONATION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 60 * 60 * 2,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(IMPERSONATION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
