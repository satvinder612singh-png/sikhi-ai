"use client";

import Link from "next/link";
import { ArrowRight, BookOpen, GraduationCap, Music } from "lucide-react";
import { CmsSection, CmsText } from "@/components/cms/editable-text";

const PATHS = [
  {
    key: "learn",
    href: "/learn",
    Icon: GraduationCap,
    title: "Learn the basics",
    body: "Gentle lessons, flashcards and quizzes. Each is published only after a reviewer approves it.",
    cta: "Start learning",
  },
  {
    key: "gurbani",
    href: "/granths",
    Icon: BookOpen,
    title: "Read Gurbani",
    body: "Sri Guru Granth Sahib Ji and other Granths in a calm, focused reader.",
    cta: "Open the reader",
  },
  {
    key: "kirtan",
    href: "/granths",
    Icon: Music,
    title: "Listen to Kirtan",
    body: "Raag-based Kirtan from the library, with a player that stays with you.",
    cta: "Listen now",
  },
] as const;

/**
 * "Where would you like to begin?" — the first thing a visitor sees.
 * Every word is a Founder-editable slot (Content mode); the section can be
 * hidden or reordered (Design mode). Motion uses the shared `cms-reveal`
 * class, which the Founder's Animation setting and reduced-motion respect.
 */
export function HomeBegin() {
  return (
    <CmsSection sectionKey="home.begin" label="Where would you like to begin?" defaultOrder={0}>
      <div className="mx-auto max-w-5xl text-center">
        <CmsText
          slotKey="home.begin.eyebrow"
          label="Begin eyebrow"
          as="p"
          defaultText="Welcome to LearnSikhi"
          className="text-xs font-semibold uppercase tracking-[0.18em]"
          style={{ color: "var(--accent-text)" }}
        />
        <CmsText
          slotKey="home.begin.title"
          label="Begin title"
          as="h1"
          defaultText="Where would you like to begin?"
          className="mt-3 font-serif text-4xl font-semibold tracking-tight sm:text-5xl"
        />
        <CmsText
          slotKey="home.begin.subtitle"
          label="Begin subtitle"
          as="p"
          defaultText="A calm place to learn, read and listen. No account needed. Take it at your own pace."
          className="mx-auto mt-3 max-w-2xl text-base leading-relaxed sm:text-lg"
          style={{ color: "var(--theme-text-muted)" }}
        />
      </div>

      <ul className="mx-auto mt-8 grid max-w-5xl gap-4 sm:grid-cols-3">
        {PATHS.map(({ key, href, Icon, title, body, cta }, i) => (
          <li key={key} className="cms-reveal" style={{ animationDelay: `${i * 70}ms` }}>
            <Link
              href={href}
              className="cms-controlled-card group flex h-full flex-col justify-between rounded-2xl border p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ borderColor: "var(--card-border)", background: "var(--card-bg)", color: "var(--text-primary)" }}
            >
              <div>
                <span
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ background: "rgb(var(--gold-rgb) / 0.12)", color: "var(--accent-text)" }}
                  aria-hidden="true"
                >
                  <Icon className="h-5 w-5" />
                </span>
                <CmsText slotKey={`home.begin.${key}.title`} label={`${title} title`} as="h2" defaultText={title} className="mt-4 font-serif text-2xl font-semibold" />
                <CmsText slotKey={`home.begin.${key}.body`} label={`${title} text`} as="p" defaultText={body} className="mt-1.5 text-sm leading-relaxed" style={{ color: "var(--theme-text-muted)" }} />
              </div>
              <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold" style={{ color: "var(--accent-text)" }}>
                <CmsText slotKey={`home.begin.${key}.cta`} label={`${title} button`} as="span" defaultText={cta} />
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-6 text-center text-sm" style={{ color: "var(--theme-text-muted)" }}>
        <CmsText slotKey="home.begin.more" label="Browse text" as="span" defaultText="Not sure yet?" />{" "}
        <Link href="/explore" className="font-semibold underline underline-offset-4" style={{ color: "var(--accent-text)" }}>
          <CmsText slotKey="home.begin.more.cta" label="Browse link" as="span" defaultText="Browse everything" />
        </Link>
      </p>
    </CmsSection>
  );
}
