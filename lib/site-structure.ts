/**
 * The single source of truth for how the site is grouped. The section bar under the header, the Heritage and
 * Publications pages and the navigation defaults all read from here, so a link is written once, not copied.
 * Existing addresses are unchanged; nothing is duplicated: each page keeps its own content.
 */
export type SiteGroupId = "learn" | "heritage" | "gurbani" | "sangat" | "publications";
export type SiteGroupItem = { href: string; label: string; blurb: string };
export type SiteGroup = {
  id: SiteGroupId; label: string; home: string; title: string; items: SiteGroupItem[];
  /** Where the bar under the header would only repeat what the page already shows, it is not drawn. */
  bar?: "always" | "not-on-home" | "never";
};

export const SITE_GROUPS: SiteGroup[] = [
  {
    id: "learn", label: "Learn", home: "/learn", title: "Learning Academy",
    items: [
      { href: "/learn", label: "Lessons & quizzes", blurb: "Lessons, flashcards and quizzes. Each is published only after a reviewer approves it." },
      { href: "/khoji", label: "Khoji", blurb: "The living history of Sikhi: people, places and events, with their sources." },
      { href: "/foundations", label: "Foundations", blurb: "Who is a Sikh, and the foundations of Sikhi, step by step." },
      { href: "/gurmukhi", label: "Gurmukhi", blurb: "The alphabet, vowel signs, tracing and reading." },
      { href: "/dictionary", label: "Dictionary", blurb: "Gurbani vocabulary with its references." },
      { href: "/games", label: "Games", blurb: "Practice through play." },
    ],
  },
  {
    id: "heritage", label: "Heritage", home: "/heritage", title: "Heritage", bar: "not-on-home",
    items: [
      { href: "/history", label: "History", blurb: "A timeline of people, places and events, with the sources behind them." },
      { href: "/matriarchs", label: "The Spirit of Kaur", blurb: "Gratitude and recognition for the women of the Panth." },
      { href: "/library", label: "Library", blurb: "A catalogue of books, manuscripts and archives." },
      { href: "/sources", label: "Sources", blurb: "The scriptural and historical sources the site draws on." },
      { href: "/exhibitions", label: "Exhibitions", blurb: "Curated digital exhibitions." },
      { href: "/knowledge-graph", label: "Connections", blurb: "How people, places, events and texts connect." },
      { href: "/digitisation", label: "Manuscripts", blurb: "Transcribe and annotate historical manuscripts." },
      { href: "/research", label: "Research", blurb: "Your research dashboard and collections." },
    ],
  },
  {
    id: "gurbani", label: "Gurbani", home: "/granths", title: "Gurbani",
    items: [
      { href: "/granths", label: "Read & listen", blurb: "The Granths and Kirtan." },
      { href: "/nitnem", label: "Nitnem", blurb: "Daily banis." },
    ],
  },
  {
    id: "sangat", label: "Sangat", home: "/sangat", title: "Sangat",
    items: [
      { href: "/sangat", label: "Community", blurb: "Conversation and shared art." },
      { href: "/circles", label: "Study circles", blurb: "Small moderated groups." },
      { href: "/qna", label: "Questions & answers", blurb: "Ask the Sangat." },
      { href: "/news", label: "News & events", blurb: "Samagams, camps and community news." },
    ],
  },
  {
    id: "publications", label: "Publications", home: "/publications", title: "Publications", bar: "never",
    items: [
      { href: "/publications", label: "Articles", blurb: "Essays, research and book notes." },
      { href: "/studio", label: "Write", blurb: "Write and publish." },
    ],
  },
];

export function groupForPath(pathname: string | null | undefined): SiteGroup | null {
  const p = (pathname || "").split("?")[0].replace(/\/$/, "") || "/";
  for (const g of SITE_GROUPS) {
    if (g.items.some((i) => p === i.href || p.startsWith(i.href + "/"))) return g;
  }
  if (p.startsWith("/granths")) return SITE_GROUPS.find((g) => g.id === "gurbani") || null;
  return null;
}

// Old address -> the group it belongs to is derived from the list above; /write is the same page as /studio.
export const CANONICAL_STUDIO_PATH = "/studio";
