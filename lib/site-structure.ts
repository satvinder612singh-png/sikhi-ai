/**
 * The single source of truth for how the site is grouped around four research-first pillars:
 * Research, Education, Publishing, and Collaboration.
 */
export type SiteGroupId = "research" | "learn" | "publications" | "sangat";
export type SiteGroupItem = { href: string; label: string; blurb: string };
export type SiteGroup = {
  id: SiteGroupId;
  label: string;
  home: string;
  title: string;
  items: SiteGroupItem[];
  /** Where the bar under the header would only repeat what the page already shows, it is not drawn. */
  bar?: "always" | "not-on-home" | "never";
};

export const SITE_GROUPS: SiteGroup[] = [
  {
    id: "research",
    label: "Research",
    home: "/khoji",
    title: "Research",
    items: [
      {
        href: "/khoji",
        label: "Khoji",
        blurb: "The living history of Sikhi: people, places and events, with their sources.",
      },
      {
        href: "/research",
        label: "Research Studio",
        blurb: "Collections, citations, comparisons and scholarly review tools.",
      },
      {
        href: "/sources",
        label: "Sources",
        blurb: "Primary texts, archival records and historical references.",
      },
      {
        href: "/history",
        label: "History",
        blurb: "Chronological eras, milestones, and historiographical context.",
      },
      {
        href: "/knowledge-graph",
        label: "Connections",
        blurb: "How people, places, events and texts connect.",
      },
      {
        href: "/digitisation",
        label: "Manuscripts",
        blurb: "Inspect, transcribe and annotate historical manuscripts.",
      },
      {
        href: "/library",
        label: "Catalogue",
        blurb: "Reference catalogue of books, manuscripts and archives.",
      },
    ],
  },
  {
    id: "learn",
    label: "Education",
    home: "/learn",
    title: "Education",
    items: [
      {
        href: "/learn",
        label: "Lessons & study",
        blurb: "Reviewed lessons, flashcards and quizzes.",
      },
      {
        href: "/dictionary",
        label: "Dictionary",
        blurb: "Bilingual vocabulary with lexicographical comparisons.",
      },
      {
        href: "/gurmukhi",
        label: "Gurmukhi",
        blurb: "The alphabet, vowel signs, tracing and reading.",
      },
      {
        href: "/exhibitions",
        label: "Exhibitions",
        blurb: "Curated digital heritage exhibitions with attribution.",
      },
    ],
  },
  {
    id: "publications",
    label: "Publishing",
    home: "/sikhstacks",
    title: "Publishing",
    bar: "never",
    items: [
      {
        href: "/sikhstacks",
        label: "SikhStacks",
        blurb: "Essays, scholarly research notes and publications.",
      },
      {
        href: "/sikhinterest",
        label: "SikhInterest",
        blurb: "Attributed art, heritage imagery and curated boards.",
      },
      {
        href: "/studio",
        label: "Write",
        blurb: "Draft, cite and publish research essays.",
      },
    ],
  },
  {
    id: "sangat",
    label: "Collaboration",
    home: "/sangat",
    title: "Collaboration",
    items: [
      {
        href: "/sangat",
        label: "Sangat",
        blurb: "Community conversation and collaborative inquiry.",
      },
      {
        href: "/qna",
        label: "Questions & answers",
        blurb: "Human-led questions backed by credible sources.",
      },
      {
        href: "/circles",
        label: "Study circles",
        blurb: "Small moderated research and reading groups.",
      },
    ],
  },
];

/** The links under each menu item as one list, so the Founder can rename, move, hide or add to them. */
export type SiteLink = SiteGroupItem & { id: string; group: string; labelPa?: string };
export const SITE_LINKS: SiteLink[] = SITE_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, id: i.href.slice(1).replace(/[^a-z0-9]+/g, "-"), group: g.id })));
/** The groups with the links they should show now. */
export const groupsWith = (links: SiteLink[]): (Omit<SiteGroup, "items"> & { items: SiteLink[] })[] => SITE_GROUPS.map((g) => ({ ...g, items: links.filter((l) => l.group === g.id) }));

/** The group a page belongs to. A page keeps its group when its link is hidden; an added link brings its page along. */
export function groupForPath(pathname: string | null | undefined, links: SiteLink[] = []): SiteGroup | null {
  const p = (pathname || "").split("?")[0].replace(/\/$/, "") || "/";
  for (const g of SITE_GROUPS) {
    if (g.items.some((i) => p === i.href || p.startsWith(i.href + "/"))) return g;
  }
  const added = links.find((l) => l.href !== "/" && (p === l.href || p.startsWith(l.href + "/")));
  return SITE_GROUPS.find((g) => g.id === added?.group) ?? null;
}

// /write is the same page as /studio.
export const CANONICAL_STUDIO_PATH = "/studio";
