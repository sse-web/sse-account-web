import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/AuthContext";
import { AppShell } from "@/components/AppShell";
import { SvgRegistryProvider } from "@/components/SvgRegistryProvider";
import { GlobalNetworkMonitor } from "@/components/GlobalNetworkMonitor";
import { SITE_SETTINGS } from "@/lib/site-settings";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#070b14",
};

export const metadata: Metadata = {
  title: `${SITE_SETTINGS.siteName} — ${SITE_SETTINGS.tagline}`,
  description: SITE_SETTINGS.description,
};

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem("sse-accounts-nuxtui-theme-v1");if(!raw)return;var s=JSON.parse(raw);var m=s&&s.mode;var r=m==="light"||m==="dark"?m:(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");var d=document.documentElement;d.classList.remove("light","dark");d.classList.add(r);d.style.colorScheme=r;if(s&&s.radius)d.style.setProperty("--app-radius",s.radius);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="dark"
      suppressHydrationWarning
      data-primary={SITE_SETTINGS.defaultTheme.primary}
      data-neutral={SITE_SETTINGS.defaultTheme.neutral}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[#07090e] text-slate-100 antialiased">
        <GlobalNetworkMonitor />
        <AuthProvider>
          <SvgRegistryProvider>
            <AppShell>{children}</AppShell>
          </SvgRegistryProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
