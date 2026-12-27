"use client";

import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { CmsText } from "@/components/cms/editable-text";
import { CmsEditPill } from "@/components/cms/edit-pill";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { discoveryHref } from "@/lib/discovery-links";
import { useHiddenPages } from "@/components/cms/hidden-pages";
import { isClosedHref } from "@/lib/page-visibility";

export function Footer() {
  const { navigation } = useVisualCms(), closed = useHiddenPages();
  const cmsFooterLinks = navigation
    .filter(
      (item) =>
        item.visible &&
        (item.location === "footer" || item.location === "both") &&
        !isClosedHref(item.href, closed)
    )
    .sort((a, b) => a.order - b.order)
    .map((item) => ({
      href: discoveryHref(item.href),
      label: item.sub && item.id === "home" ? `${item.label} — ${item.sub}` : item.label,
    }));
  const footerPages = cmsFooterLinks; // CMS list only: no hardcoded fallback

  return (
    <footer
      data-site-part="footer"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-primary)",
      }}
      className="border-t px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-7xl space-y-10 min-w-0">
        <div className="grid gap-10 md:grid-cols-[1.8fr_1fr] min-w-0">
          <div className="space-y-4 min-w-0">
            <div className="inline-flex flex-wrap max-w-full items-center gap-3.5 rounded-2xl px-3.5 py-2.5 brand-glass-pill">
              <BrandLogo size="md" adaptiveBackdrop={true} />
              <div>
                <p className="brand-wordmark font-serif text-2xl sm:text-3xl font-bold leading-tight">
                  Learn
                  <span style={{ color: "var(--accent-text, var(--accent-primary))" }}>
                    Sikhi
                  </span>
                </p>
                <CmsText
                  slotKey="global.footer.tagline"
                  label="Footer Tagline"
                  as="p"
                  defaultText="Knowledge • Scholarship • Community"
                  style={{ color: "var(--accent-text, var(--accent-primary))" }}
                  className="text-xs font-semibold uppercase tracking-[0.2em]"
                />
              </div>
            </div>

            <CmsText
              slotKey="global.footer.description"
              label="Footer Description"
              as="p"
              defaultText="A safe space for Sikhs and scholars to share knowledge, sources, books, and work together."
              style={{ color: "var(--theme-text-muted)" }}
              className="max-w-lg text-sm sm:text-base leading-relaxed"
            />
          </div>

          <nav data-edit-menu aria-label="Explore Learn Sikhi">
            <CmsText
              slotKey="global.footer.exploreHeading"
              label="Footer Links Heading"
              as="h2"
              defaultText="Explore Learn Sikhi"
              style={{ color: "var(--accent-text, var(--accent-primary))" }}
              className="text-xs font-bold uppercase tracking-[0.2em]"
            />
            <CmsEditPill label="Edit footer links" target={{ mode: "management", tab: "navigation" }} className="mt-3" />
            <ul className="mt-4 space-y-2.5">
              {footerPages.map((l) => (
                <li key={`${l.href}-${l.label}`}>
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
          <CmsText
            slotKey="global.footer.copyright"
            label="Footer Copyright"
            as="p"
            defaultText="© 2026 Learn Sikhi. Built for lifelong learning and Sangat collaboration."
          />
          <p className="mt-2">
            <Link href="/privacy" className="underline">Privacy</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
