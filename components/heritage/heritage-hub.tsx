"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CmsImage, CmsSection, CmsText } from "@/components/cms/editable-text";
import { SITE_GROUPS } from "@/lib/site-structure";

const heritage = SITE_GROUPS.find((g) => g.id === "research") ?? SITE_GROUPS[0];
const heritageItems = [
  ...heritage.items,
  {
    href: "/exhibitions",
    label: "Exhibitions",
    blurb: "Curated digital heritage exhibitions with attribution.",
  },
  {
    href: "/matriarchs",
    label: "The Spirit of Kaur",
    blurb: "Gratitude and recognition for the women of the Panth.",
  },
];
const muted = { color: "var(--theme-text-muted)" } as const;

/**
 * The one front door to the heritage pages. It only introduces and links them: each page keeps its own content,
 * and the list comes from lib/site-structure.ts, so a link is never written twice. Wording is editable (Content
 * mode); the section can be hidden or moved (Design mode).
 */
export function HeritageHub() {
  return (
    <>
      <CmsSection sectionKey="heritage.hero" label="Heritage introduction" defaultOrder={0}>
        <div className="grid items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <CmsText slotKey="heritage.hero.eyebrow" label="Heritage eyebrow" as="p" defaultText="Heritage" className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: "var(--accent-text)" }} />
            <CmsText slotKey="heritage.hero.title" label="Heritage title" as="h1" defaultText="History, people and sources" className="mt-4 font-serif text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl" />
            <CmsText slotKey="heritage.hero.body" label="Heritage text" as="p" defaultText="Eight places to explore the Panth's past: its history, the women who shaped it, and the books, manuscripts and sources behind both." className="mt-5 max-w-xl text-lg leading-relaxed" style={muted} />
          </div>
          <figure className="mx-auto w-full max-w-xs">
            <div className="overflow-hidden rounded-3xl border" style={{ borderColor: "var(--card-border)" }}>
              <CmsImage slotKey="heritage.hero.art" label="Heritage illustration" defaultSrc="/preview-art/lattice.svg" alt="Abstract gold geometric pattern" className="aspect-[4/3] w-full object-cover" />
            </div>
          </figure>
        </div>
      </CmsSection>

      <CmsSection sectionKey="heritage.list" label="Heritage pages" defaultOrder={1}>
        <ul className="divide-y border-y" style={{ borderColor: "var(--card-border)" }}>
          {heritageItems.map((i) => {
            const id = i.href.slice(1);
            return (
              <li key={i.href} style={{ borderColor: "var(--card-border)" }}>
                <Link href={i.href} className="group grid grid-cols-1 items-baseline gap-x-8 gap-y-1 rounded-lg py-5 transition-colors hover:bg-[rgb(var(--gold-rgb)/0.06)] focus-visible:outline focus-visible:outline-2 sm:grid-cols-[14rem_1fr_auto] sm:px-2">
                  <CmsText slotKey={`heritage.${id}.title`} label={`${i.label} title`} as="h2" defaultText={i.label} className="font-serif text-2xl font-semibold" />
                  <CmsText slotKey={`heritage.${id}.body`} label={`${i.label} text`} as="p" defaultText={i.blurb} className="text-base leading-relaxed" style={muted} />
                  <ArrowRight className="hidden h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none sm:block" aria-hidden="true" style={{ color: "var(--accent-text)" }} />
                </Link>
              </li>
            );
          })}
        </ul>
      </CmsSection>
    </>
  );
}
