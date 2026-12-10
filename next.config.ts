import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "better-auth",
    "@better-auth/core",
    "@better-auth/mongo-adapter",
    "@better-auth/oauth-provider",
    "@better-auth/passkey",
    "@better-auth/utils",
    "better-call",
    "mongodb",
  ],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn.discordapp.com" },
      { protocol: "https", hostname: "media.discordapp.net" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
    ],
  },
};

export default nextConfig;
