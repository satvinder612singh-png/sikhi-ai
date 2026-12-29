import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { AuthProvider } from "@/components/auth-provider";
import { AmbientBackground } from "@/components/ambient-background";
import { SiteAppearanceProvider } from "@/components/site-appearance-provider";
import { VisualCmsProvider } from "@/components/cms/visual-cms-provider";
import { SikhiIconDefs } from "@/components/sikhi-icons";
import { KirtanAudioProvider } from "@/components/kirtan-audio-context";
import { KirtanPlayerProvider } from "@/components/kirtan-player";
import { PageTransitionShell } from "@/components/page-transition-shell";
import { SiteMotion } from "@/components/site-motion";
import { SiteOpening } from "@/components/site-opening";
import { SangatSocialProvider } from "@/components/social/sangat-social-provider";
import { DeferredShellWidgets } from "@/components/deferred-shell-widgets";
import { LocaleProvider } from "@/components/locale-provider";
import { isFirebaseConfigured } from "@/lib/firebase/client";
import { SITE_URL } from "@/lib/site-url";
import "./globals.css";
import "./motion.css";
import "./reading-fonts.css";
import { Highlighter } from "@/components/reading/highlighter";
import { LOOK_SCRIPT } from "@/lib/reading-look";

// Const names become the @font-face family names; keep them distinct from CSS generic keywords.
const cormorantGaramond = localFont({
  src: [
    {
      path: "./fonts/cormorant-garamond-latin-500.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "./fonts/cormorant-garamond-latin-600.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "./fonts/cormorant-garamond-latin-700.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-serif",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});
const interVariable = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-sans",
  display: "swap",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
});
const notoSansGurmukhi = localFont({
  src: "./fonts/noto-sans-gurmukhi-gurmukhi-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-gurmukhi",
  display: "swap",
  fallback: ["Noto Sans Gurmukhi", "Raavi", "sans-serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "./" },
  title: {
    default: "Learn Sikhi — SikhStacks, SikhInterest & Gurmat Study",
    template: "%s | Learn Sikhi",
  },
  description:
    "A safe space for Sikhs and scholars to share knowledge, sources, books, and work together.",
  applicationName: "Learn Sikhi",
  appleWebApp: { capable: true, title: "LearnSikhi", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  // Lets the page fill the screen of a phone app. globals.css then keeps the content clear of the camera and the bars.
  viewportFit: "cover",
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var valid = { ivory: "ivory", parchment: "ivory", sapphire: "sapphire", obsidian: "obsidian", indigo: "obsidian", emerald: "obsidian" };
    var userTheme = window.localStorage.getItem("learn_sikhi_theme_v2");
    var siteDefault = "ivory";
    var cachedSite = window.localStorage.getItem("learnsikhi_site_appearance_sync_v1");
    if (cachedSite) {
      var parsed = JSON.parse(cachedSite);
      var d = parsed && parsed.data;
      if (d) {
        if (d.default_theme && valid[d.default_theme]) siteDefault = valid[d.default_theme];
        if (d.featured_accent) document.documentElement.setAttribute("data-featured-accent", d.featured_accent);
        if (d.card_surface_style) document.documentElement.setAttribute("data-card-surface", d.card_surface_style);
        if (d.font_scale) document.documentElement.setAttribute("data-font-scale", d.font_scale);
        if (d.page_transition) document.documentElement.setAttribute("data-page-transition", d.page_transition);
        if (d.background_effect) document.documentElement.setAttribute("data-bg-effect", d.background_effect);
      }
    }
    var theme = (userTheme && valid[userTheme]) || siteDefault;
    var root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-site-default-theme", siteDefault);
    var isDark = theme !== "ivory";
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
    root.style.colorScheme = isDark ? "only dark" : "only light";
    var bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.setAttribute("content", theme === "ivory" ? "#ffffff" : theme === "sapphire" ? "#0a1120" : "#000000");
    var userFontScale = window.localStorage.getItem("learn_sikhi_font_scale_v1");
    if (userFontScale) root.setAttribute("data-font-scale", userFontScale);
    var userGurmukhiScale = window.localStorage.getItem("learn_sikhi_gurmukhi_scale_v1");
    if (userGurmukhiScale) root.setAttribute("data-gurmukhi-scale", userGurmukhiScale);
    var userReducedMotion = window.localStorage.getItem("learn_sikhi_reduced_motion_v1");
    if (userReducedMotion === "true") root.setAttribute("data-reduced-motion", "true");
    var userLocale = window.localStorage.getItem("learn_sikhi_locale_v1");
    if (userLocale === "pa" || userLocale === "en") {
      root.setAttribute("lang", userLocale);
      root.setAttribute("dir", "ltr");
      root.setAttribute("data-locale", userLocale);
    }
  } catch (e) {}
  ${LOOK_SCRIPT}
  try {
    var html = document.documentElement, p = window.location.pathname;
    var still = html.getAttribute("data-reduced-motion") === "true" || html.getAttribute("data-page-transition") === "none" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!still && window.top === window.self && document.visibilityState === "visible" && !window.location.hash && !/^\\/(admin|studio|login|auth|workspace|write)(\\/|$)/.test(p) && !window.sessionStorage.getItem("ls_opening_v1")) {
      window.sessionStorage.setItem("ls_opening_v1", "1");
      html.setAttribute("data-opening", "play");
      window.setTimeout(function () { html.removeAttribute("data-opening"); }, 7000);
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="ivory"
      suppressHydrationWarning
      className={`${cormorantGaramond.variable} ${interVariable.variable} ${notoSansGurmukhi.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        style={{
          backgroundColor: "var(--bg-primary)",
          color: "var(--text-primary)",
        }}
        className="min-h-screen antialiased selection:bg-gold/20 overflow-x-clip"
      >
        <SiteOpening />
        <SiteMotion />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100000] focus:rounded-lg focus:bg-[#0A0A0A] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-amber-300 focus:border focus:border-amber-400"
        >
          Skip to main content
        </a>
        <AuthProvider initialUser={null} configured={isFirebaseConfigured}>
          <LocaleProvider>
          <SangatSocialProvider>
            <VisualCmsProvider>
            <SiteAppearanceProvider />
            <Highlighter />
            <AmbientBackground />
            <SikhiIconDefs />
            <KirtanAudioProvider>
              <KirtanPlayerProvider>
                <div id="main-content" tabIndex={-1} className="outline-none overflow-x-clip max-w-full">
                  <PageTransitionShell>{children}</PageTransitionShell>
                </div>
                <DeferredShellWidgets />
              </KirtanPlayerProvider>
            </KirtanAudioProvider>
            </VisualCmsProvider>
          </SangatSocialProvider>
          </LocaleProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
