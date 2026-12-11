"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Lock, Mail, User } from "lucide-react";
import { signIn, signUp } from "@/lib/auth-client";
import { useAuth } from "@/components/AuthContext";
import { SITE_SETTINGS } from "@/lib/site-settings";
import { TurnstileWidget } from "@/components/TurnstileWidget";
import { containsRestrictedSseTerm } from "@/lib/sse-branding";

function SignUpInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, providers, loading: authLoading } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState<"email" | "discord" | "github" | null>(
    null
  );
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const handleCaptchaToken = useCallback((t: string | null) => setCaptchaToken(t), []);
  const isAddingAccount = searchParams.get("addAccount") === "1";

  const hasOAuthFlow = Boolean(
    searchParams.get("client_id") ||
      searchParams.get("sig") ||
      searchParams.get("oauth_query")
  );
  const queryStr = searchParams.toString();
  const callbackURL = hasOAuthFlow ? `/oauth/consent?${queryStr}` : "/account";

  useEffect(() => {
    if (!authLoading && user && !hasOAuthFlow && !isAddingAccount) {
      router.replace("/account");
    }
  }, [authLoading, user, hasOAuthFlow, isAddingAccount, router]);

  const nameHasRestrictedSse = containsRestrictedSseTerm(name);

  async function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    setLoading("email");
    setError(null);
    try {
      if (containsRestrictedSseTerm(name)) {
        setError(
          '"SSE" is reserved for official SSE accounts. Please create your account with another display name first, then request SSE permission from the Owner in Account Settings.'
        );
        setLoading(null);
        return;
      }
      if (providers.turnstileSiteKey && !captchaToken) {
        setError("Please complete the human verification check first.");
        setLoading(null);
        return;
      }
      const res = await signUp.email(
        {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        },
        captchaToken
          ? { headers: { "x-captcha-response": captchaToken } }
          : undefined
      );
      if (res?.error) {
        setError(res.error.message || "Could not create account.");
        setLoading(null);
        return;
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = res?.data as any;
      if (data?.redirect && data?.url) {
        window.location.assign(data.url);
        return;
      }

      window.location.assign(callbackURL);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
      setLoading(null);
    }
  }

  async function handleSocialSignUp(provider: "discord" | "github") {
    if (!providers[provider]) {
      setError(
        `${provider === "github" ? "GitHub" : "Discord"} sign-up is not configured yet.`
      );
      return;
    }
    setLoading(provider);
    setError(null);
    try {
      const origin = window.location.origin;
      const res = await signIn.social({
        provider,
        callbackURL: callbackURL.startsWith("http")
          ? callbackURL
          : `${origin}${callbackURL}`,
        errorCallbackURL: `${origin}/sign-up`,
      });
      if (res?.error) {
        setError(
          res.error.message ||
            `Could not start ${provider === "github" ? "GitHub" : "Discord"} signup.`
        );
        setLoading(null);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start social signup."
      );
      setLoading(null);
    }
  }

  if (!authLoading && user && !hasOAuthFlow && !isAddingAccount) {
    return (
      <div className="py-20 text-center text-sm text-slate-400">
        Already signed in — opening your account...
      </div>
    );
  }

  return (
    <div className="mx-auto mt-2 max-w-md sm:mt-8">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5 shadow-2xl sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-lg font-extrabold text-white shadow-lg shadow-indigo-500/25">
            {SITE_SETTINGS.shortName}
          </div>
          <h1 className="text-2xl font-bold text-white">
            Create {SITE_SETTINGS.brandPrefix} Profile
          </h1>
          <p className="mt-1.5 text-xs text-slate-400">
            One account for every {SITE_SETTINGS.brandPrefix} website. Link
            Discord or GitHub anytime from Security.
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleCreateAccount} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Display Name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                required
                autoComplete="name"
                minLength={2}
                maxLength={64}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className={`w-full rounded-xl border bg-slate-950 py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none ${
                  nameHasRestrictedSse
                    ? "border-amber-500/70 focus:border-amber-400"
                    : "border-slate-800 focus:border-indigo-500"
                }`}
              />
            </div>
            {nameHasRestrictedSse && (
              <p className="mt-1.5 text-[11px] leading-relaxed text-amber-300">
                &ldquo;SSE&rdquo; is reserved for official accounts. Choose another
                name to sign up, then request SSE permission from the Owner inside
                Account Settings.
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Password (min. 8 characters)
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Choose a strong password"
                className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <TurnstileWidget
            siteKey={providers.turnstileSiteKey}
            onToken={handleCaptchaToken}
          />

          <button
            type="submit"
            disabled={loading !== null}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {loading === "email" && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            Create Account
          </button>
        </form>

        {(SITE_SETTINGS.features.enableDiscordOAuth ||
          SITE_SETTINGS.features.enableGitHubOAuth) && (
          <>
            <div className="my-5 flex items-center gap-3 text-[11px] text-slate-500">
              <div className="h-px flex-1 bg-slate-800" />
              <span>OR</span>
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            <div className="space-y-2.5">
              {SITE_SETTINGS.features.enableDiscordOAuth && (
                <button
                  type="button"
                  disabled={loading !== null}
                  onClick={() => handleSocialSignUp("discord")}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#5865F2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4752C4] disabled:opacity-60"
                >
                  {loading === "discord" && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Sign up with Discord
                </button>
              )}

              {SITE_SETTINGS.features.enableGitHubOAuth && (
                <button
                  type="button"
                  disabled={loading !== null}
                  onClick={() => handleSocialSignUp("github")}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:border-indigo-500 hover:bg-slate-700 disabled:opacity-60"
                >
                  {loading === "github" && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Sign up with GitHub
                </button>
              )}
            </div>
          </>
        )}

        <p className="mt-5 text-center text-xs text-slate-400">
          Already have an account?{" "}
          <Link
            href={queryStr ? `/sign-in?${queryStr}` : "/sign-in"}
            className="font-semibold text-indigo-400 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-slate-400">Loading...</div>
      }
    >
      <SignUpInner />
    </Suspense>
  );
}
