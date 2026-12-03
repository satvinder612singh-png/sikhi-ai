import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter, Noto_Sans_Gurmukhi } from "next/font/google";
import { AuthProvider } from "@/components/auth-provider";
import { AmbientBackground } from "@/components/ambient-background";
import { SiteAppearanceProvider } from "@/components/site-appearance-provider";
import { SikhiIconDefs } from "@/components/sikhi-icons";
import { KirtanAudioProvider } from "@/components/kirtan-audio-context";
import { KirtanPlayerProvider } from "@/components/kirtan-player";
import { PageTransitionShell } from "@/components/page-transition-shell";
import { SangatSocialProvider } from "@/components/social/sangat-social-provider";
import { SangatMemberRail } from "@/components/sangat/sangat-member-rail";
import { SevaConcierge } from "@/components/seva-concierge";
import { WelcomeOnboardingModal } from "@/components/social/welcome-onboarding-modal";
import { isFirebaseConfigured } from "@/lib/firebase/client";
import "./globals.css";

const serif = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-serif",
  display: "swap",
});
const sans = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});
const gurmukhi = Noto_Sans_Gurmukhi({
  subsets: ["gurmukhi"],
  variable: "--font-gurmukhi",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Learn Sikhi — SikhStacks, SikhInterest & Gurmat Study",
    template: "%s | Learn Sikhi",
  },
  description:
    "A safe space for Sikhs and scholars to share knowledge, sources, books, and work together.",
  applicationName: "Learn Sikhi",
};

export const viewport: Viewport = {
  themeColor: "#0F1115",
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var valid = { ivory: 1, parchment: 1, indigo: 1, emerald: 1, sapphire: 1, obsidian: 1 };
    var darkSet = { indigo: 1, emerald: 1, sapphire: 1, obsidian: 1 };
    var userTheme = window.localStorage.getItem("learn_sikhi_theme_v2");
    var siteDefault = "ivory";
    var cachedSite = window.localStorage.getItem("learnsikhi_site_appearance_sync_v1");
    if (cachedSite) {
      var parsed = JSON.parse(cachedSite);
      var d = parsed && parsed.data;
      if (d) {
        if (d.default_theme && valid[d.default_theme]) siteDefault = d.default_theme;
        if (d.featured_accent) document.documentElement.setAttribute("data-featured-accent", d.featured_accent);
        if (d.card_surface_style) document.documentElement.setAttribute("data-card-surface", d.card_surface_style);
        if (d.font_scale) document.documentElement.setAttribute("data-font-scale", d.font_scale);
        if (d.page_transition) document.documentElement.setAttribute("data-page-transition", d.page_transition);
        if (d.background_effect) document.documentElement.setAttribute("data-bg-effect", d.background_effect);
      }
    }
    var theme = (userTheme && valid[userTheme]) ? userTheme : siteDefault;
    var root = document.documentElement;
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-site-default-theme", siteDefault);
    var isDark = Boolean(darkSet[theme]);
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
    var userBg = window.localStorage.getItem("learn_sikhi_bg_effect_v1");
    if (userBg) root.setAttribute("data-bg-effect", userBg);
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
      className={`${serif.variable} ${sans.variable} ${gurmukhi.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        style={{
          backgroundColor: "var(--bg-primary)",
          color: "var(--text-primary)",
        }}
        className="min-h-screen antialiased selection:bg-[#C59B27]/20 overflow-x-clip"
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100000] focus:rounded-lg focus:bg-[#0A0A0A] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-amber-300 focus:border focus:border-amber-400"
        >
          Skip to main content
        </a>
        <AuthProvider initialUser={null} configured={isFirebaseConfigured}>
          <SangatSocialProvider>
            <SiteAppearanceProvider />
            <AmbientBackground />
            <SikhiIconDefs />
            <KirtanAudioProvider>
              <KirtanPlayerProvider>
                <div id="main-content" tabIndex={-1} className="outline-none overflow-x-clip max-w-full">
                  <PageTransitionShell>{children}</PageTransitionShell>
                </div>
                <SangatMemberRail />
                <SevaConcierge />
                <WelcomeOnboardingModal />
              </KirtanPlayerProvider>
            </KirtanAudioProvider>
          </SangatSocialProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
