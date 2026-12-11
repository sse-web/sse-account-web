"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  Globe,
  Link2,
  Palette,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { CopyButton } from "@/components/CopyButton";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { SITE_SETTINGS } from "@/lib/site-settings";
import {
  BANNER_PRESETS,
  PROFILE_ACCENT_SWATCHES,
  type SectionVisibility,
} from "@/lib/account-features";
import {
  containsRestrictedSseTerm,
  validateSseBrandingFields,
  type SseBrandingRequestDTO,
} from "@/lib/sse-branding";

interface ConnectedAppRow {
  id: string;
  clientId: string;
  clientName: string;
  clientUri: string | null;
  scopes: string[];
  connectionType?: "trusted" | "authorized";
  createdAt: string | null;
}

const VISIBILITY_OPTIONS: Array<{ value: SectionVisibility; label: string }> = [
  { value: "public", label: "Public (Anyone)" },
  { value: "signed_in", label: "Signed-in SSE Users" },
  { value: "private", label: "Private (Only Me)" },
];

export default function AccountProfilePage() {
  const { user, refreshUser } = useAuth();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectedApps, setConnectedApps] = useState<ConnectedAppRow[]>([]);

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [bio, setBio] = useState("");
  const [image, setImage] = useState("");

  // 17:6 Profile Appearance
  const [bannerUrl, setBannerUrl] = useState("");
  const [bannerPreset, setBannerPreset] = useState("default");
  const [accentColor, setAccentColor] = useState("");

  // Per-Section Privacy
  const [privProfile, setPrivProfile] = useState<SectionVisibility>("public");
  const [privSocials, setPrivSocials] = useState<SectionVisibility>("public");
  const [privBadges, setPrivBadges] = useState<SectionVisibility>("public");

  const [origin, setOrigin] = useState("");

  // SSE Brand Permission Request State
  const [sseRequest, setSseRequest] = useState<SseBrandingRequestDTO | null>(null);
  const [showSseRequestForm, setShowSseRequestForm] = useState(false);
  const [reqName, setReqName] = useState("");
  const [reqUsername, setReqUsername] = useState("");
  const [reqBio, setReqBio] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [reqBusy, setReqBusy] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);
  const [reqSuccess, setReqSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setName(user.name || "");
    setUsername(user.username || "");
    setEmail(user.email || "");
    setBio(user.bio || "");
    setImage(user.image || "");

    setBannerUrl(user.appearance?.bannerUrl || "");
    setBannerPreset(user.appearance?.bannerPreset || "default");
    setAccentColor(user.appearance?.accentColor || "");

    setPrivProfile(user.privacy?.profile || (user.isPublicProfile ? "public" : "private"));
    setPrivSocials(user.privacy?.socials || (user.showPublicSocials ? "public" : "private"));
    setPrivBadges(user.privacy?.badges || (user.showPublicBadges ? "public" : "private"));

    if (typeof window !== "undefined") setOrigin(window.location.origin);

    fetch("/api/account/consents", {
      cache: "no-store",
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.consents) setConnectedApps(d.consents);
      })
      .catch(() => {});

    fetch("/api/account/sse-request", {
      cache: "no-store",
      credentials: "include",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && "latestRequest" in d) {
          setSseRequest(d.latestRequest || null);
        }
      })
      .catch(() => {});
  }, [user]);

  const canUseSse = Boolean(
    user?.canUseSseBranding || user?.isOwner || user?.isHead || user?.isEnvAdmin
  );
  const liveSseCheck = canUseSse
    ? { ok: true as const, blockedFields: [] as string[] }
    : validateSseBrandingFields({ name, username, bio });

  function openSseRequestPrefilled() {
    if (!reqName && containsRestrictedSseTerm(name)) setReqName(name.trim());
    if (!reqUsername && containsRestrictedSseTerm(username))
      setReqUsername(username.trim());
    if (!reqBio && containsRestrictedSseTerm(bio)) setReqBio(bio.trim());
    setShowSseRequestForm(true);
    setReqError(null);
    setReqSuccess(null);
    if (typeof document !== "undefined") {
      document
        .getElementById("sse-branding-request-card")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  async function submitSseBrandingRequest(e: React.FormEvent) {
    e.preventDefault();
    setReqBusy(true);
    setReqError(null);
    setReqSuccess(null);
    try {
      const res = await fetch("/api/account/sse-request", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestedName: reqName.trim(),
          requestedUsername: reqUsername.trim(),
          requestedBio: reqBio.trim(),
          reason: reqReason.trim(),
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setReqError(j.error || "Could not submit request to Owner.");
        return;
      }
      setSseRequest(j.request || null);
      setShowSseRequestForm(false);
      setReqReason("");
      setReqSuccess("Your request has been sent to the SSE Owner for review.");
    } catch {
      setReqError("Network error while sending request.");
    } finally {
      setReqBusy(false);
    }
  }

  async function cancelPendingSseRequest() {
    setReqBusy(true);
    setReqError(null);
    setReqSuccess(null);
    try {
      const res = await fetch("/api/account/sse-request", {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        setSseRequest(null);
        setReqSuccess("Pending request cancelled.");
      }
    } finally {
      setReqBusy(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canUseSse) {
      const check = validateSseBrandingFields({ name, username, bio });
      if (!check.ok) {
        setError(check.message);
        return;
      }
    }
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          username,
          email,
          bio,
          image,
          privacy: {
            profile: privProfile,
            socials: privSocials,
            badges: privBadges,
          },
          appearance: {
            bannerUrl: bannerUrl.trim() || "",
            bannerPreset,
            accentColor: accentColor.trim() || "",
          },
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Could not save profile.");
        return;
      }
      await refreshUser();
      setSaved(true);
      setTimeout(() => setSaved(false), 3500);
    } catch {
      setError("Network error while saving profile.");
    } finally {
      setSaving(false);
    }
  }

  if (!user) return null;

  const isDiscordLinked =
    Boolean(user.discordId) || user.linkedProviders.includes("discord");
  const isGitHubLinked =
    Boolean(user.githubId) || user.linkedProviders.includes("github");

  const activePreset =
    BANNER_PRESETS.find((p) => p.id === bannerPreset) || BANNER_PRESETS[0];
  const liveBannerStyle: React.CSSProperties = bannerUrl.trim()
    ? {
        backgroundImage: `url(${bannerUrl.trim()})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : activePreset.css
      ? { backgroundImage: activePreset.css }
      : {};

  return (
    <div className="space-y-6">
      {/* Live Profile Banner Card */}
      <section className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/70">
        <div
          className="sse-profile-banner relative z-0 aspect-[17/6] max-h-44 w-full border-b border-slate-800/80"
          style={liveBannerStyle}
        >
          {bannerUrl.trim() && (
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
          )}
        </div>

        <div className="relative z-10 px-5 pb-6 sm:px-6">
          <div className="-mt-11 flex items-end justify-between gap-4 sm:-mt-12">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={image}
                alt={name}
                className="h-20 w-20 shrink-0 rounded-2xl border-4 border-[#0c0f17] bg-slate-900 object-cover shadow-xl sm:h-24 sm:w-24"
                style={
                  accentColor
                    ? { boxShadow: `0 0 0 2px ${accentColor}` }
                    : undefined
                }
              />
            ) : (
              <div
                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border-4 border-[#0c0f17] bg-indigo-600 text-2xl font-extrabold text-white shadow-xl sm:h-24 sm:w-24"
                style={accentColor ? { backgroundColor: accentColor } : undefined}
              >
                <User className="h-9 w-9" />
              </div>
            )}

            <div className="hidden flex-wrap items-center justify-end gap-2 pb-1 sm:flex">
              {user.twoFactorEnabled ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  2-Step Protected
                </span>
              ) : (
                <Link
                  href="/account/security"
                  className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
                >
                  Enable 2-Step →
                </Link>
              )}

              {(user.roleDetails && user.roleDetails.length > 0
                ? user.roleDetails
                : [{ slug: user.role || "member", name: user.role || "Member", color: "#10b981" }]
              ).map((r) => (
                <span
                  key={r.slug}
                  className="rounded-full px-3 py-1 text-xs font-bold"
                  style={{
                    backgroundColor: `${r.color}22`,
                    color: r.color,
                    border: `1px solid ${r.color}55`,
                  }}
                >
                  {r.name}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-3.5 min-w-0">
            <h2 className="inline-flex max-w-full flex-wrap items-center gap-1.5 break-words text-xl font-extrabold leading-tight text-white sm:text-2xl">
              <span>{name || user.name}</span>
              <VerifiedBadge
                verification={user.verification}
                accountName={name || user.name}
                size="md"
              />
            </h2>
            <p className="mt-1 truncate text-xs text-slate-400">
              {user.username ? `@${user.username} · ` : ""}
              {email || user.email}
            </p>
          </div>

          {bio && (
            <p className="mt-4 max-w-2xl text-xs leading-relaxed text-slate-300">
              {bio}
            </p>
          )}

          {/* Public Profile URL Bar */}
          <div className="mt-4 flex flex-col justify-between gap-2.5 rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3 sm:flex-row sm:items-center">
            {user.username ? (
              <>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Public Profile URL &amp; Discord Card{" "}
                    {privProfile !== "public" && (
                      <span className="ml-1 text-amber-400">
                        ({privProfile === "signed_in" ? "Signed-In Only" : "Private"})
                      </span>
                    )}
                  </div>
                  <code className="block truncate font-mono text-xs text-indigo-300">
                    {origin ? `${origin}/u/${user.username}` : `/u/${user.username}`}
                  </code>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <CopyButton
                    value={origin ? `${origin}/u/${user.username}` : `/u/${user.username}`}
                    label="Copy URL"
                  />
                  <Link
                    href={`/u/${user.username}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    View Profile
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-400">
                Set an <strong className="text-white">{SITE_SETTINGS.brandPrefix} Username</strong>{" "}
                below to activate your public profile and dynamic Discord embed card at{" "}
                <code className="text-indigo-300">/u/your-username</code>.
              </div>
            )}
          </div>

          {/* 3 Quick-Stat Tiles */}
          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <Link
              href="/account/security"
              className="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 transition hover:border-indigo-500/60"
            >
              <div className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Security Score
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-xl font-extrabold text-indigo-400">
                  {user.securityScore}%
                </span>
                <span className="text-[11px] text-slate-400">
                  {user.passkeyCount > 0
                    ? `${user.passkeyCount} Passkey`
                    : user.twoFactorEnabled
                      ? "Strong"
                      : "Boost"}
                </span>
              </div>
            </Link>

            <Link
              href="/account/badges"
              className="min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 transition hover:border-indigo-500/60"
            >
              <div className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Badges Earned
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 whitespace-nowrap">
                <Award className="h-4 w-4 shrink-0 text-amber-400" />
                <span className="text-xl font-extrabold text-white">
                  {user.badges.length}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  / {user.allBadges.length} →
                </span>
              </div>
            </Link>

            <Link
              href="/account/apps"
              className="col-span-2 min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 transition hover:border-indigo-500/60 sm:col-span-1"
            >
              <div className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Connections
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="text-xl font-extrabold text-emerald-400">
                  {user.linkedAccounts.length + connectedApps.length}
                </span>
                <span className="text-[11px] text-slate-400">Active</span>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Connections Preview */}
      <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/60 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Link2 className="h-4 w-4 text-indigo-400" />
              <h3 className="text-base font-bold text-white">
                Your Connections &amp; Signed-In Apps
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Social sign-in accounts and {SITE_SETTINGS.brandPrefix} websites actively connected to your profile.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/account/security"
              className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-indigo-500"
            >
              Manage Socials
            </Link>
            <Link
              href="/account/apps"
              className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-indigo-500"
            >
              Manage Apps
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5865F2] text-white">
                <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
                  <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028z" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">Discord</div>
                <div className="truncate font-mono text-[11px] text-slate-400">
                  {isDiscordLinked
                    ? user.discordUsername
                      ? `@${user.discordUsername} · ${user.discordId}`
                      : `ID: ${user.discordId}`
                    : "Not connected"}
                </div>
              </div>
            </div>
            {isDiscordLinked ? (
              <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                Connected
              </span>
            ) : (
              <Link
                href="/account/security"
                className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white"
              >
                Link
              </Link>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-white">
                <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24">
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white">GitHub</div>
                <div className="truncate font-mono text-[11px] text-slate-400">
                  {isGitHubLinked
                    ? user.githubUsername
                      ? `@${user.githubUsername} · ${user.githubId}`
                      : `ID: ${user.githubId}`
                    : "Not connected"}
                </div>
              </div>
            </div>
            {isGitHubLinked ? (
              <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                Connected
              </span>
            ) : (
              <Link
                href="/account/security"
                className="shrink-0 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-white"
              >
                Link
              </Link>
            )}
          </div>
        </div>

        {connectedApps.length > 0 && (
          <div className="space-y-2 border-t border-slate-800/80 pt-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Signed-In {SITE_SETTINGS.brandPrefix} Websites ({connectedApps.length})
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {connectedApps.map((app) => (
                <div
                  key={app.clientId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Globe className="h-4 w-4 shrink-0 text-indigo-400" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {app.clientName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {app.connectionType === "trusted"
                          ? "Official 1st-Party App"
                          : "Authorized OAuth App"}
                      </div>
                    </div>
                  </div>
                  {app.clientUri && (
                    <a
                      href={app.clientUri}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-indigo-500 hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-300">
          <span>{error}</span>
          {!canUseSse && error.includes("SSE") && (
            <button
              type="button"
              onClick={openSseRequestPrefilled}
              className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500"
            >
              Request Owner Approval
            </button>
          )}
        </div>
      )}

      {/* Unified Profile, Banner & Privacy Form */}
      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. Personal Information */}
        <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/60 p-4 sm:p-6">
          <h3 className="text-base font-bold text-white">Personal Information</h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Display Name *
              </label>
              <input
                required
                minLength={2}
                maxLength={64}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {SITE_SETTINGS.brandPrefix} Username (optional)
              </label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={canUseSse ? "e.g. sseworld" : "e.g. yourname"}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Primary Email *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Avatar Image URL (1:1 optional)
              </label>
              <input
                value={image}
                onChange={(e) => setImage(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Short Bio (optional)
            </label>
            <textarea
              rows={3}
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Tell communities a little about yourself..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {!canUseSse && !liveSseCheck.ok && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  &ldquo;SSE&rdquo; is restricted in display names, usernames, and
                  bios without Owner permission.
                </span>
              </div>
              <button
                type="button"
                onClick={openSseRequestPrefilled}
                className="shrink-0 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500"
              >
                Request from Owner
              </button>
            </div>
          )}
        </section>


        {/* 2. Public Profile Banner (17:6) & Accent Colour */}
        <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/60 p-4 sm:p-6">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-indigo-400" />
            <h3 className="text-base font-bold text-white">
              Public Profile Banner (17:6) &amp; Accent
            </h3>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Custom 17:6 Banner Image URL (optional — overrides gradient preset)
            </label>
            <input
              value={bannerUrl}
              onChange={(e) => setBannerUrl(e.target.value)}
              placeholder="https://... (recommended 1700x600)"
              className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Built-In Banner Presets
            </label>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {BANNER_PRESETS.map((p) => {
                const active = bannerPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setBannerPreset(p.id)}
                    className={`overflow-hidden rounded-2xl border p-1.5 text-left transition ${
                      active
                        ? "border-indigo-500 ring-2 ring-indigo-500/40"
                        : "border-slate-800 hover:border-slate-700"
                    }`}
                  >
                    <div
                      className="sse-profile-banner h-10 w-full rounded-xl"
                      style={p.css ? { backgroundImage: p.css } : undefined}
                    />
                    <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] font-semibold text-slate-200">
                      <span>{p.label}</span>
                      {active && <Check className="h-3.5 w-3.5 text-indigo-400" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Profile Accent Highlight (also styles your Discord OG preview card)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAccentColor("")}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                  !accentColor
                    ? "border-indigo-500 bg-indigo-500/20 text-indigo-300"
                    : "border-slate-800 bg-slate-950 text-slate-400"
                }`}
              >
                Auto
              </button>
              {PROFILE_ACCENT_SWATCHES.map((sw) => (
                <button
                  key={sw}
                  type="button"
                  onClick={() => setAccentColor(sw)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                    accentColor.toLowerCase() === sw.toLowerCase()
                      ? "scale-110 border-white ring-2 ring-indigo-400"
                      : "border-slate-700"
                  }`}
                  style={{ backgroundColor: sw }}
                >
                  {accentColor.toLowerCase() === sw.toLowerCase() && (
                    <Check className="h-3.5 w-3.5 text-white" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Granular Per-Section Privacy Controls */}
        <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/60 p-4 sm:p-6">
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-indigo-400" />
            <h3 className="text-base font-bold text-white">
              Profile Privacy Controls
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Choose independently who can view your profile page, linked Discord / GitHub handles, and Achievements.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                {
                  label: "Overall Profile Page (/u/username)",
                  value: privProfile,
                  set: setPrivProfile,
                },
                {
                  label: "Linked Discord & GitHub",
                  value: privSocials,
                  set: setPrivSocials,
                },
                {
                  label: "Badges & Achievements Tab",
                  value: privBadges,
                  set: setPrivBadges,
                },
              ] as const
            ).map((row) => (
              <div
                key={row.label}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5"
              >
                <label className="text-xs font-semibold text-white">
                  {row.label}
                </label>
                <select
                  value={row.value}
                  onChange={(e) => row.set(e.target.value as SectionVisibility)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  {VISIBILITY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save All Profile Changes"}
            </button>

            {saved && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Profile &amp; privacy saved!
              </span>
            )}
          </div>
        </section>
      </form>

      {/* 5. SSE Brand Name & Handle Permission (Owner Approval Workflow) */}
      <section
        id="sse-branding-request-card"
        className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/60 p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-indigo-400" />
              <h3 className="text-base font-bold text-white">
                SSE Brand Name Permission
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Using &ldquo;SSE&rdquo; in display names, usernames, or bios is
              reserved for official accounts. Request approval from the Owner if
              you need SSE branding on your profile.
            </p>
          </div>

          {canUseSse ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Approved
            </span>
          ) : sseRequest?.status === "pending" ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-300">
              <Clock className="h-3.5 w-3.5" />
              Pending Owner Review
            </span>
          ) : (
            <button
              type="button"
              onClick={() =>
                showSseRequestForm
                  ? setShowSseRequestForm(false)
                  : openSseRequestPrefilled()
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Send className="h-3.5 w-3.5" />
              {showSseRequestForm ? "Close Form" : "Request SSE Permission"}
            </button>
          )}
        </div>

        {reqError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {reqError}
          </div>
        )}
        {reqSuccess && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            {reqSuccess}
          </div>
        )}

        {!canUseSse && sseRequest?.status === "pending" && (
          <div className="space-y-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-amber-200">
                Request Sent to Owner
              </span>
              <button
                type="button"
                disabled={reqBusy}
                onClick={() => void cancelPendingSseRequest()}
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
              >
                {reqBusy ? "Cancelling..." : "Cancel Request"}
              </button>
            </div>
            {sseRequest.requestedName && (
              <div className="text-slate-200">
                Requested Name: <strong>{sseRequest.requestedName}</strong>
              </div>
            )}
            {sseRequest.requestedUsername && (
              <div className="text-slate-200">
                Requested Username:{" "}
                <strong className="font-mono">
                  @{sseRequest.requestedUsername}
                </strong>
              </div>
            )}
            {sseRequest.requestedBio && (
              <div className="text-slate-200">
                Requested Bio: <span>{sseRequest.requestedBio}</span>
              </div>
            )}
            <div className="text-slate-300">Reason: {sseRequest.reason}</div>
          </div>
        )}

        {!canUseSse && sseRequest?.status === "rejected" && !showSseRequestForm && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div>
              <div className="font-bold">Previous request was declined</div>
              {sseRequest.reviewNote && (
                <p className="mt-0.5 text-rose-200/80">
                  Owner note: {sseRequest.reviewNote}
                </p>
              )}
            </div>
          </div>
        )}

        {!canUseSse &&
          sseRequest?.status !== "pending" &&
          showSseRequestForm && (
            <form
              onSubmit={submitSseBrandingRequest}
              className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-300">
                    Desired Display Name (optional)
                  </label>
                  <input
                    maxLength={64}
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}
                    placeholder="e.g. SSE Member"
                    className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-300">
                    Desired Username (optional)
                  </label>
                  <input
                    maxLength={32}
                    value={reqUsername}
                    onChange={(e) => setReqUsername(e.target.value)}
                    placeholder="e.g. sse_player"
                    className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  Desired Bio (optional)
                </label>
                <input
                  maxLength={240}
                  value={reqBio}
                  onChange={(e) => setReqBio(e.target.value)}
                  placeholder="Optional bio text containing SSE"
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  Why do you want to use SSE? *
                </label>
                <textarea
                  required
                  minLength={8}
                  maxLength={400}
                  rows={3}
                  value={reqReason}
                  onChange={(e) => setReqReason(e.target.value)}
                  placeholder="Explain your role, team, or reason for requesting SSE branding permission..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSseRequestForm(false)}
                  className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reqBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {reqBusy ? "Submitting..." : "Send Request to Owner"}
                </button>
              </div>
            </form>
          )}
      </section>
    </div>
  );
}
