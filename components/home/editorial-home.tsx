"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CmsImage, CmsSection, CmsText } from "@/components/cms/editable-text";

const PATHS = [
  { key: "learn", n: "01", href: "/learn", title: "Learn the basics", body: "Gentle lessons, flashcards and quizzes. Each is published only after a reviewer approves it.", cta: "Start learning" },
  { key: "gurbani", n: "02", href: "/granths", title: "Read Gurbani", body: "Sri Guru Granth Sahib Ji and other Granths in a calm, focused reader.", cta: "Open the reader" },
  { key: "kirtan", n: "03", href: "/granths", title: "Listen to Kirtan", body: "Raag-based Kirtan from the library, with a player that stays with you.", cta: "Listen now" },
] as const;

const JOURNEY = [
  { key: "basics", n: "I", title: "Basics", body: "Gurmukhi, greetings, the meaning of Sikhi." },
  { key: "nitnem", n: "II", title: "Nitnem", body: "The daily banis, read at a gentle pace." },
  { key: "granths", n: "III", title: "The Granths", body: "Read the Granths in a calm, focused reader." },
  { key: "history", n: "IV", title: "History", body: "Sources and stories, carefully cited." },
] as const;

const muted = { color: "var(--theme-text-muted)" } as const;
const accent = { color: "var(--accent-text)" } as const;

/**
 * The homepage's editorial opening: an asymmetric hero with an arched
 * illustration, a ruled numbered list of ways in, a learning journey and a
 * heritage band. Each part is its own CmsSection (hide / move / duplicate /
 * background in Design mode) and every word and image is an editable slot.
 * Artwork is original CC0; the Founder can replace it with licensed photos.
 */
export function EditorialHome() {
  return (
    <>
      <CmsSection sectionKey="home.begin" label="Welcome hero" defaultOrder={0}>
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
          <div>
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="h-px w-10" style={{ background: "var(--accent-text)" }} />
              <CmsText slotKey="home.begin.eyebrow" label="Begin eyebrow" as="p" defaultText="Welcome to LearnSikhi" className="text-xs font-semibold uppercase tracking-[0.22em]" style={accent} />
            </div>
            <CmsText
              slotKey="home.begin.title"
              label="Begin title"
              as="h1"
              defaultText="Where would you like to begin?"
              className="mt-5 font-serif text-5xl font-semibold leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl"
            />
            <CmsText
              slotKey="home.begin.subtitle"
              label="Begin subtitle"
              as="p"
              defaultText="A calm place to learn, read and listen. No account needed. Take it at your own pace."
              className="mt-6 max-w-xl text-lg leading-relaxed sm:text-xl"
              style={muted}
            />
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href="/learn"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full px-6 text-sm font-bold shadow-sm transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ background: "var(--accent-primary)", color: "var(--cta-text)" }}
              >
                <CmsText slotKey="home.begin.primary" label="Primary button" as="span" defaultText="Start learning" />
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/explore" className="text-sm font-semibold underline underline-offset-4" style={accent}>
                <CmsText slotKey="home.begin.more.cta" label="Browse link" as="span" defaultText="Browse everything" />
              </Link>
            </div>
          </div>

          <figure className="relative mx-auto w-full max-w-xs sm:max-w-sm">
            <div
              className="relative overflow-hidden"
              style={{ borderRadius: "999px 999px 1.25rem 1.25rem", border: "1px solid var(--card-border)", padding: "10px", background: "var(--card-bg)" }}
            >
              <div className="overflow-hidden" style={{ borderRadius: "999px 999px 0.9rem 0.9rem" }}>
                <CmsImage slotKey="home.begin.art" label="Hero illustration" defaultSrc="/preview-art/sunrise.svg" alt="Abstract illustration of the sun rising over still water" className="aspect-[4/5] w-full object-cover" />
              </div>
            </div>
            <figcaption className="mt-3 text-center text-[11px] uppercase tracking-[0.2em]" style={muted}>
              <CmsText slotKey="home.begin.art.caption" label="Illustration caption" as="span" defaultText="Original illustration" />
            </figcaption>
          </figure>
        </div>
      </CmsSection>

      <CmsSection sectionKey="home.paths" label="Ways in (numbered list)" defaultOrder={1}>
        <div className="flex items-end justify-between gap-4 border-b pb-3" style={{ borderColor: "var(--card-border)" }}>
          <CmsText slotKey="home.paths.title" label="Ways in heading" as="h2" defaultText="Three ways in" className="font-serif text-2xl font-semibold sm:text-3xl" />
          <CmsText slotKey="home.begin.more" label="Browse text" as="p" defaultText="Not sure yet?" className="text-sm" style={muted} />
        </div>
        <ol className="divide-y" style={{ borderColor: "var(--card-border)" }}>
          {PATHS.map(({ key, n, href, title, body, cta }) => (
            <li key={key} style={{ borderColor: "var(--card-border)" }}>
              <Link
                href={href}
                className="group grid grid-cols-[3rem_1fr] items-baseline gap-x-4 gap-y-2 rounded-lg py-6 transition-colors hover:bg-[rgb(var(--gold-rgb)/0.06)] focus-visible:outline focus-visible:outline-2 sm:grid-cols-[5rem_1.1fr_1.4fr_auto] sm:gap-x-8 sm:px-2"
              >
                <span aria-hidden="true" className="font-serif text-3xl tabular-nums sm:text-5xl" style={{ color: "rgb(var(--gold-rgb) / 0.7)" }}>{n}</span>
                <CmsText slotKey={`home.begin.${key}.title`} label={`${title} title`} as="h3" defaultText={title} className="font-serif text-2xl font-semibold sm:text-3xl" />
                <CmsText slotKey={`home.begin.${key}.body`} label={`${title} text`} as="p" defaultText={body} className="col-start-2 text-base leading-relaxed sm:col-start-auto" style={muted} />
                <span className="col-start-2 inline-flex items-center gap-1 text-sm font-semibold sm:col-start-auto" style={accent}>
                  <CmsText slotKey={`home.begin.${key}.cta`} label={`${title} button`} as="span" defaultText={cta} />
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </CmsSection>

      <CmsSection sectionKey="home.journey" label="Learning journey (also on Learn)" defaultOrder={2}>
        <CmsText slotKey="home.journey.eyebrow" label="Journey eyebrow" as="p" defaultText="A path to follow" className="text-xs font-semibold uppercase tracking-[0.22em]" style={accent} />
        <CmsText slotKey="home.journey.title" label="Journey title" as="h2" defaultText="From first steps to deeper study" className="mt-2 max-w-2xl font-serif text-3xl font-semibold sm:text-4xl" />
        <ol className="relative mt-10 grid gap-8 sm:grid-cols-4 sm:gap-6">
          <span aria-hidden="true" className="absolute left-5 top-5 hidden h-px w-[calc(100%-2.5rem)] sm:block" style={{ background: "var(--card-border)" }} />
          {JOURNEY.map(({ key, n, title, body }) => (
            <li key={key} className="relative flex gap-4 sm:block">
              <span
                aria-hidden="true"
                className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-serif text-sm font-semibold"
                style={{ background: "var(--accent-primary)", color: "var(--cta-text)" }}
              >
                {n}
              </span>
              <div className="sm:mt-5">
                <CmsText slotKey={`home.journey.${key}.title`} label={`${title} step title`} as="h3" defaultText={title} className="font-serif text-xl font-semibold" />
                <CmsText slotKey={`home.journey.${key}.body`} label={`${title} step text`} as="p" defaultText={body} className="mt-1 text-sm leading-relaxed" style={muted} />
              </div>
            </li>
          ))}
        </ol>
      </CmsSection>

      <CmsSection sectionKey="home.heritage" label="Heritage band" defaultOrder={3}>
        <div className="grid overflow-hidden rounded-3xl md:grid-cols-2" style={{ background: "var(--bg-tertiary)", border: "1px solid var(--card-border)" }}>
          <div className="aspect-[16/10] md:aspect-auto md:min-h-[320px]">
            <CmsImage slotKey="home.heritage.art" label="Heritage band image" defaultSrc="/preview-art/river.svg" alt="Abstract illustration of a river winding through a landscape" className="h-full w-full object-cover" />
          </div>
          <div className="flex flex-col justify-center p-8 sm:p-12">
            <CmsText slotKey="home.heritage.title" label="Heritage title" as="h2" defaultText="Reviewed material is kept apart" className="font-serif text-3xl font-semibold sm:text-4xl" />
            <CmsText slotKey="home.heritage.body" label="Heritage text" as="p" defaultText="Lessons and quizzes are published only after a reviewer approves them. Gurbani text is never written or translated by AI. Anything not yet reviewed is not presented as reviewed." className="mt-4 text-base leading-relaxed sm:text-lg" style={muted} />
            <Link href="/explore" className="mt-6 inline-flex items-center gap-1 text-sm font-semibold underline underline-offset-4" style={accent}>
              <CmsText slotKey="home.heritage.cta" label="Heritage link" as="span" defaultText="See what is here" />
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </CmsSection>
    </>
  );
}
