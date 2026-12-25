"use client";

import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import { PageShell } from "@/components/layout/page-shell";
import { CmsSection, CmsText } from "@/components/cms/editable-text";
import { entry, useSiteLinks } from "@/components/cms/use-collection";
import { useVisualCms } from "@/components/cms/visual-cms-provider";

const card =
  "group flex h-full flex-col justify-between rounded-2xl border p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[var(--accent-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transform-none motion-reduce:transition-none";
const cardStyle = { borderColor: "var(--card-border)", background: "var(--card-bg)", color: "var(--text-primary)" } as const;

/**
 * Dedicated Explore page. Everything on it is Founder-editable:
 * - hero and the two featured cards are text slots (Content mode),
 * - section order/visibility use CMS sections (Design mode),
 * - the "All sections" list is built from lib/site-structure.ts, the same source as the section bar and Heritage page,
 * - published custom pages appear under "More to explore".
 */
export function ExploreHub() {
  const { pages } = useVisualCms(), { groups } = useSiteLinks();
  const customPages = Object.values(pages || {}).filter((p) => !p.hidden).sort((a, b) => a.title.localeCompare(b.title));

  return (
    <PageShell mainId="explore-main" className="space-y-10">
        <CmsSection sectionKey="explore.hero" label="Explore hero" defaultOrder={0}>
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--accent-text)" }}>
            <Compass className="h-4 w-4" aria-hidden="true" />
            <CmsText slotKey="explore.hero.eyebrow" label="Explore eyebrow" as="span" defaultText="Explore LearnSikhi" />
          </p>
          <CmsText slotKey="explore.hero.title" label="Explore title" as="h1" defaultText="Find your way around" className="mt-2 font-serif text-3xl font-bold tracking-tight sm:text-5xl" />
          <CmsText slotKey="explore.hero.subtitle" label="Explore subtitle" as="p" defaultText="Research, Sikh history, language, publications and collaboration, all in one place." className="mt-3 max-w-2xl text-sm leading-relaxed sm:text-base" style={{ color: "var(--theme-text-muted)" }} />
        </CmsSection>

        <CmsSection sectionKey="explore.featured" label="Explore featured cards (repeat the list below)" defaultOrder={1}>
          <h2 className="sr-only">Featured</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Link href="/learn" className={card} style={cardStyle}>
              <div>
                <CmsText slotKey="explore.featured.learn.title" label="Learn card title" as="h3" defaultText="Learn with quizzes and flashcards" className="font-serif text-xl font-semibold" />
                <CmsText slotKey="explore.featured.learn.body" label="Learn card text" as="p" defaultText="Questions, flashcards and guided pathways. Each is published only after review." className="mt-1 text-sm" style={{ color: "var(--theme-text-muted)" }} />
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold" style={{ color: "var(--accent-text)" }}>
                <CmsText slotKey="explore.featured.learn.cta" label="Learn card button" as="span" defaultText="Start learning" />
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
              </span>
            </Link>
            <Link href="/khoji" className={card} style={cardStyle}>
              <div>
                <CmsText slotKey="explore.featured.khoji.title" label="Khoji card title" as="h3" defaultText="Khoji: The Living History of Sikhi" className="font-serif text-xl font-semibold" />
                <CmsText slotKey="explore.featured.khoji.body" label="Khoji card text" as="p" defaultText="Explore connected people, places, texts and historical sources." className="mt-1 text-sm" style={{ color: "var(--theme-text-muted)" }} />
              </div>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold" style={{ color: "var(--accent-text)" }}>
                <CmsText slotKey="explore.featured.khoji.cta" label="Khoji card button" as="span" defaultText="Open Khoji" />
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
              </span>
            </Link>
          </div>
        </CmsSection>

        <CmsSection sectionKey="explore.all" label="Explore all sections" defaultOrder={2}>
          <CmsText slotKey="explore.all.heading" label="All sections heading" as="h2" defaultText="All sections" className="font-serif text-2xl font-semibold" />
          <div className="mt-4 space-y-8">
            {groups.filter((g) => g.items.length).map((g) => (
              <div key={g.id}>
                <h3 className="font-serif text-lg font-semibold">
                  <Link href={g.home} className="hover:underline">{g.title}</Link>
                </h3>
                <ul data-edit-list className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {g.items.map((n) => (
                    <li key={n.id} {...entry("links", n.id)}>
                      <Link href={n.href} className={card} style={cardStyle}>
                        <span className="font-semibold">{n.label}</span>
                        <span className="mt-1 block text-sm" style={{ color: "var(--theme-text-muted)" }}>{n.blurb}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </CmsSection>

        {customPages.length > 0 && (
          <CmsSection sectionKey="explore.more" label="Explore more pages" defaultOrder={3}>
            <CmsText slotKey="explore.more.heading" label="More pages heading" as="h2" defaultText="More to explore" className="font-serif text-2xl font-semibold" />
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {customPages.map((p) => (
                <li key={p.slug}>
                  <Link href={`/p/${p.slug}`} className={card} style={cardStyle}>
                    <span className="font-semibold">{p.title}</span>
                    {p.description && <span className="mt-1 block text-sm" style={{ color: "var(--theme-text-muted)" }}>{p.description}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </CmsSection>
        )}
    </PageShell>
  );
}
