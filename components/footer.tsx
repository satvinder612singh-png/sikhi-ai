"use client";

import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { useLanguage } from "@/components/language-provider";

export function Footer() {
  const { dict } = useLanguage();

  const corePages = [
    { href: "/", label: dict.footer.homeLabel },
    { href: "/foundations", label: dict.nav.foundations },
    { href: "/granths", label: dict.nav.granths },
    { href: "/matriarchs", label: dict.nav.matriarchs },
    { href: "/games", label: dict.nav.games },
    { href: "/news", label: dict.nav.news },
  ];

  return (
    <footer
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-primary)",
      }}
      className="border-t px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="grid gap-10 md:grid-cols-[1.8fr_1fr]">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-3.5 rounded-2xl px-3.5 py-2.5 brand-glass-pill backdrop-blur-md">
              <BrandLogo size="md" adaptiveBackdrop={true} />
              <div>
                <p className="brand-wordmark font-serif text-2xl sm:text-3xl font-bold leading-tight">
                  Learn
                  <span style={{ color: "var(--accent-text, var(--accent-primary))" }}>
                    Sikhi
                  </span>
                </p>
                <p
                  style={{ color: "var(--accent-text, var(--accent-primary))" }}
                  className="text-xs font-semibold uppercase tracking-[0.2em]"
                >
                  {dict.footer.tagline}
                </p>
              </div>
            </div>

            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="max-w-lg text-sm sm:text-base leading-relaxed"
            >
              {dict.footer.description}
            </p>
          </div>

          <nav aria-label={dict.footer.exploreHeading}>
            <h2
              style={{ color: "var(--accent-text, var(--accent-primary))" }}
              className="text-xs font-bold uppercase tracking-[0.2em]"
            >
              {dict.footer.exploreHeading}
            </h2>
            <ul className="mt-4 space-y-2.5">
              {corePages.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    style={{ color: "var(--theme-text-muted)" }}
                    className="rounded px-1 -mx-1 text-sm font-medium transition hover:opacity-100 hover:underline focus-visible:underline"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--theme-text-muted)",
          }}
          className="border-t pt-6 text-center text-xs"
        >
          <p>{dict.footer.copyright}</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
