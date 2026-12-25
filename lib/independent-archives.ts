/** Independent archives listed on the Sources page. */
export type IndependentArchive = { id: string; numeral: string; tag: string; name: string; description: string; links: { label: string; url: string }[] };

export const INDEPENDENT_ARCHIVES: IndependentArchive[] = [
  {
    numeral: "੧",
    tag: "CLASSICAL GRANTHS & EXEGESIS",
    id: "manglacharan",
    name: "Manglacharan",
    description:
      "Translations and scholarly commentary on classical Braj and Gurmukhi Sikh texts (such as Suraj Prakash, Panth Prakash, and Sarbloh Granth).",
    links: [
      { label: "Manglacharan.com ↗", url: "https://manglacharan.com" },
    ],
  },
  {
    numeral: "੨",
    tag: "SOVEREIGNTY & PHILOSOPHY",
    id: "bunga-azadi",
    name: "Bunga Azadi",
    description:
      "Deep-dive discussions on Sikh sovereignty, philosophy, colonial history, and Panthic literature.",
    links: [
      {
        label: "Bunga Azadi YouTube ↗",
        url: "https://www.youtube.com/@BungaAzadi",
      },
      {
        label: "Bunga Azadi Instagram ↗",
        url: "https://www.instagram.com/bungaazadi/",
      },
    ],
  },
  {
    numeral: "੩",
    tag: "VERIFIED HISTORICAL ARCHIVES",
    id: "never-forget-1984",
    name: "Never Forget 1984",
    description:
      "Verified historical archives documenting the June 1984 assault on Sri Harmandir Sahib, November 1984 pogroms, and Shaheed biographies.",
    links: [
      {
        label: "NeverForget84 (Wayback Archive) ↗",
        url: "https://web.archive.org/web/20160618115353/http://www.neverforget84.com/",
      },
      { label: "1984 Tribute ↗", url: "https://1984tribute.com/" },
      { label: "Ensaaf Documentation ↗", url: "https://ensaaf.org/" },
    ],
  },
  {
    numeral: "੪",
    tag: "KIRTAN, KATHA & POTHIS",
    id: "gurmat-veechar",
    name: "Gurmat Veechar",
    description:
      "Archive of Puratan Kirtan, classical Katha recordings, and downloadable Granth PDFs.",
    links: [
      {
        label: "GurmatVeechar.com ↗",
        url: "https://www.gurmatveechar.com",
      },
    ],
  },
];
