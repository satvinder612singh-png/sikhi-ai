"use client";

import { DiscoveryLink as Link } from "@/components/discover/discovery-link";
import { ArrowRight } from "lucide-react";
import { CmsSection, CmsText } from "@/components/cms/editable-text";
import { SITE_GROUPS } from "@/lib/site-structure";

const muted = { color: "var(--theme-text-muted)" } as const;
// The learning places that work today, from the one shared list (lib/site-structure.ts). /learn itself is this page.
const startHere = SITE_GROUPS.find((g) => g.id === "learn")!.items.filter((i) => i.href !== "/learn");

/**
 * Learn: same calm layout as the homepage and Heritage. The "Start here" list always offers the learning tools that
 * are ready (Foundations, Gurmukhi, Dictionary, Games), so the page is useful even before any lesson is approved.
 * All wording is Founder-editable.
 */
export function LearnPageIntro() {
  return (
    <>
      <CmsSection sectionKey="learn.intro" label="Learn page introduction" defaultOrder={0}>
        <CmsText slotKey="learn.intro.eyebrow" label="Learn eyebrow" as="p" defaultText="Learning Academy" className="text-xs font-semibold uppercase tracking-[0.22em]" style={{ color: "var(--accent-text)" }} />
        <CmsText slotKey="learn.intro.title" label="Learn title" as="h1" defaultText="Learn" className="mt-4 font-serif text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl" />
        <CmsText
          slotKey="learn.intro.subtitle"
          label="Learn subtitle"
          as="p"
          defaultText="Explore Gurmukhi, compare terms in the dictionary, inspect curated exhibitions, and study reviewed lessons."
          className="mt-5 max-w-xl text-lg leading-relaxed"
          style={muted}
        />
      </CmsSection>

      <CmsSection sectionKey="learn.start" label="Start here" defaultOrder={1}>
        <CmsText slotKey="learn.start.title" label="Start here heading" as="h2" defaultText="Start here" className="font-serif text-2xl font-semibold" />
        <ul className="mt-3 divide-y border-y" style={{ borderColor: "var(--card-border)" }}>
          {startHere.map((i) => {
            const id = i.href.slice(1);
            return (
              <li key={i.href} style={{ borderColor: "var(--card-border)" }}>
                <Link href={i.href} className="group grid grid-cols-1 items-baseline gap-x-8 gap-y-1 rounded-lg py-4 transition-colors hover:bg-[rgb(var(--gold-rgb)/0.06)] focus-visible:outline focus-visible:outline-2 sm:grid-cols-[11rem_1fr_auto] sm:px-2">
                  <CmsText slotKey={`learn.start.${id}.title`} label={`${i.label} title`} as="h3" defaultText={i.label} className="font-serif text-xl font-semibold" />
                  <CmsText slotKey={`learn.start.${id}.body`} label={`${i.label} text`} as="p" defaultText={i.blurb} className="text-base leading-relaxed" style={muted} />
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
