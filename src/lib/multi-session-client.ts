"use client";

import { authClient, signOut } from "@/lib/auth-client";

export interface RawDeviceSessionItem {
  session: {
    id?: string;
    token: string;
    userId: string;
    expiresAt?: string | Date;
  };
  user: {
    id: string;
    name?: string | null;
    username?: string | null;
    email?: string | null;
    image?: string | null;
  };
}

export interface DeviceAccountGroup {
  userId: string;
  name: string;
  username: string | null;
  email: string;
  image: string | null;
  primaryToken: string;
  tokens: string[];
  isActive: boolean;
}

interface MultiSessionApi {
  listDeviceSessions?: () => Promise<{
    data?: RawDeviceSessionItem[] | null;
    error?: { message?: string } | null;
  }>;
  setActive?: (input: { sessionToken: string }) => Promise<{
    data?: unknown;
    error?: { message?: string } | null;
  }>;
  revoke?: (input: { sessionToken: string }) => Promise<{
    data?: unknown;
    error?: { message?: string } | null;
  }>;
}

function getMultiSessionApi(): MultiSessionApi | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ms = (authClient as any).multiSession as MultiSessionApi | undefined;
  return ms || null;
}

export async function fetchRawDeviceSessions(): Promise<RawDeviceSessionItem[]> {
  const ms = getMultiSessionApi();
  if (!ms?.listDeviceSessions) return [];
  try {
    const res = await ms.listDeviceSessions();
    if (!Array.isArray(res?.data)) return [];
    return res.data.filter(
      (item): item is RawDeviceSessionItem =>
        Boolean(item?.session?.token && item?.user?.id)
    );
  } catch {
    return [];
  }
}

/**
 * Returns deduplicated accounts signed in on this browser, with the currently
 * active account pinned first.
 */
export async function listDeviceAccounts(
  activeUserId?: string | null
): Promise<DeviceAccountGroup[]> {
  const raw = await fetchRawDeviceSessions();
  const map = new Map<string, DeviceAccountGroup>();

  for (const item of raw) {
    const uid = item.user.id;
    const token = item.session.token;
    const existing = map.get(uid);
    if (existing) {
      if (!existing.tokens.includes(token)) {
        existing.tokens.push(token);
      }
      continue;
    }

    const email = (item.user.email || "").trim();
    const username =
      typeof item.user.username === "string" && item.user.username.trim()
        ? item.user.username.trim()
        : null;
    const name =
      (item.user.name || "").trim() || username || email || "SSE Account";

    map.set(uid, {
      userId: uid,
      name,
      username,
      email,
      image: item.user.image || null,
      primaryToken: token,
      tokens: [token],
      isActive: Boolean(activeUserId && uid === activeUserId),
    });
  }

  const accounts = Array.from(map.values());
  accounts.sort((a, b) => {
    if (a.isActive && !b.isActive) return -1;
    if (!a.isActive && b.isActive) return 1;
    return a.name.localeCompare(b.name);
  });
  return accounts;
}

export async function switchDeviceAccount(
  sessionToken: string
): Promise<{ ok: boolean; error?: string }> {
  const ms = getMultiSessionApi();
  if (!ms?.setActive) {
    return { ok: false, error: "Multi-session switching is unavailable." };
  }
  const res = await ms.setActive({ sessionToken });
  if (res?.error) {
    return {
      ok: false,
      error: res.error.message || "Could not switch active account.",
    };
  }
  return { ok: true };
}

export type SingleSignOutResult =
  | { status: "switched"; nextAccountName: string }
  | { status: "revoked_other" }
  | { status: "signed_out_all" }
  | { status: "error"; error: string };

/**
 * Signs out a SINGLE account from this browser without logging out other
 * signed-in accounts.
 * - If signing out the currently active account while other accounts exist,
 *   promotes the next valid account FIRST via `setActive`, then revokes all
 *   device session tokens belonging to the logged-out account.
 * - If signing out the last remaining account, performs a full `signOut()`.
 */
export async function signOutSingleDeviceAccount(params: {
  targetUserId: string;
  activeUserId: string | null;
}): Promise<SingleSignOutResult> {
  const ms = getMultiSessionApi();
  const accounts = await listDeviceAccounts(params.activeUserId);

  const target = accounts.find((a) => a.userId === params.targetUserId);
  const remaining = accounts.filter((a) => a.userId !== params.targetUserId);

  if (!ms?.revoke || !target || remaining.length === 0) {
    try {
      await signOut();
    } catch {
      // ignore network errors on fallback signOut
    }
    return { status: "signed_out_all" };
  }

  const isTargetActive =
    params.activeUserId !== null && params.targetUserId === params.activeUserId;

  try {
    // When logging out the currently active account, promote the next account FIRST
    // so Better Auth's active session cookie remains valid for the revoke call.
    if (isTargetActive) {
      const nextAccount = remaining[0];
      const sw = await switchDeviceAccount(nextAccount.primaryToken);
      if (!sw.ok) {
        return {
          status: "error",
          error: sw.error || "Could not switch to another signed-in account.",
        };
      }
      for (const tok of target.tokens) {
        await ms.revoke({ sessionToken: tok }).catch(() => {});
      }
      return {
        status: "switched",
        nextAccountName: nextAccount.username || nextAccount.name,
      };
    }

    // Logging out a background (non-active) account: simply revoke its token(s).
    for (const tok of target.tokens) {
      const rev = await ms.revoke({ sessionToken: tok });
      if (rev?.error) {
        return {
          status: "error",
          error: rev.error.message || "Could not sign out that account.",
        };
      }
    }
    return { status: "revoked_other" };
  } catch (err) {
    return {
      status: "error",
      error: err instanceof Error ? err.message : "Could not sign out account.",
    };
  }
}

/**
 * Signs out ALL accounts currently signed in on this browser.
 */
export async function signOutAllDeviceAccounts(): Promise<void> {
  try {
    await signOut();
  } catch {
    // ignore errors and clear client state anyway
  }
}
