/**
 * Deterministic, verified daily educational selectors for Learn Sikhi's welcoming
 * homepage and guest reading continuity. Zero AI calls and zero external APIs.
 */

export interface DailyGurbaniEntry {
  id: string;
  ang: number;
  raag: string;
  author: string;
  gurmukhi: string;
  translation: string;
  context: string;
}

export interface DailyHistoryEntry {
  id: string;
  dateLabel: string;
  title: string;
  summary: string;
  sourceAttribution: string;
  exploreHref: string;
}

export interface GuestReadingEntry {
  id: string;
  title: string;
  href: string;
  kind: "article" | "foundations" | "granth" | "sources";
  subtitle?: string;
  visitedAt: string;
}

export const GUEST_READING_STORAGE_KEY = "learnsikhi_guest_reading_v1";

export const CURATED_DAILY_GURBANI: DailyGurbaniEntry[] = [
  {
    id: "gurbani-ang-1",
    ang: 1,
    raag: "Japji Sahib",
    author: "Sri Guru Nanak Dev Ji",
    gurmukhi: "ਸੋਚੈ ਸੋਚਿ ਨ ਹੋਵਈ ਜੇ ਸੋਚੀ ਲਖ ਵਾਰ ॥",
    translation:
      "By outer ritual cleansing alone, inner purity is not attained—not even if one washes hundreds of thousands of times.",
    context: "Sri Guru Granth Sahib Ji • Ang 1 (Japji Sahib, Pauri 1)",
  },
  {
    id: "gurbani-ang-12",
    ang: 12,
    raag: "Aasaa (Sodar / Rehras)",
    author: "Sri Guru Arjan Dev Ji",
    gurmukhi: "ਭਈ ਪਰਾਪਤਿ ਮਾਨੁਖ ਦੇਹੁਰੀਆ ॥ ਗੋਬਿੰਦ ਮਿਲਣ ਕੀ ਇਹ ਤੇਰੀ ਬਰੀਆ ॥",
    translation:
      "This human life has been bestowed upon you; this is your opportunity to meet the Creator of the Universe.",
    context: "Sri Guru Granth Sahib Ji • Ang 12 (Raag Aasaa, Mahalla 5)",
  },
  {
    id: "gurbani-ang-262",
    ang: 262,
    raag: "Gauri Sukhmani",
    author: "Sri Guru Arjan Dev Ji",
    gurmukhi: "ਸੁਖਮਨੀ ਸੁਖ ਅੰਮ੍ਰਿਤ ਪ੍ਰਭ ਨਾਮੁ ॥ ਭਗਤ ਜਨਾ ਕੈ ਮਨਿ ਬਿਸ੍ਰਾਮ ॥",
    translation:
      "Sukhmani—the Jewel of Peace—is the Ambrosial Name of the Divine, abiding serenely within the hearts of devotees.",
    context: "Sri Guru Granth Sahib Ji • Ang 262 (Raag Gauri, Sukhmani Sahib)",
  },
  {
    id: "gurbani-ang-468",
    ang: 468,
    raag: "Aasaa (Asa Di Vaar)",
    author: "Sri Guru Nanak Dev Ji",
    gurmukhi: "ਸਚੁ ਤਾ ਪਰੁ ਜਾਣੀਐ ਜਾ ਰਿਦੈ ਸਚਾ ਹੋਇ ॥",
    translation:
      "Truth is truly known only when the One True Divine dwells within the heart.",
    context: "Sri Guru Granth Sahib Ji • Ang 468 (Raag Aasaa, Asa Di Vaar)",
  },
  {
    id: "gurbani-ang-722",
    ang: 722,
    raag: "Tilang",
    author: "Sri Guru Nanak Dev Ji",
    gurmukhi: "ਜੈਸੀ ਮੈ ਆਵੈ ਖਸਮ ਕੀ ਬਾਣੀ ਤੈਸੜਾ ਕਰੀ ਗਿਆਨੁ ਵੇ ਲਾਲੋ ॥",
    translation:
      "As the Word of the Forgiving Lord comes to me, so do I express it, O Lalo.",
    context: "Sri Guru Granth Sahib Ji • Ang 722 (Raag Tilang, Mahalla 1)",
  },
  {
    id: "gurbani-ang-819",
    ang: 819,
    raag: "Bilawal",
    author: "Sri Guru Arjan Dev Ji",
    gurmukhi: "ਤਾਤੀ ਵਾਉ ਨ ਲਗਈ ਪਾਰਬ੍ਰਹਮ ਸਰਣਾਈ ॥",
    translation:
      "Not even a scorching wind touches one who rests in the Sanctuary of the Transcendent Lord.",
    context: "Sri Guru Granth Sahib Ji • Ang 819 (Raag Bilawal)",
  },
  {
    id: "gurbani-ang-917",
    ang: 917,
    raag: "Ramkali Anand",
    author: "Sri Guru Amar Das Ji",
    gurmukhi: "ਅਨੰਦੁ ਭਇਆ ਮੇਰੀ ਮਾਏ ਸਤਿਗੁਰੂ ਮੈ ਪਾਇਆ ॥",
    translation:
      "Bliss has arisen, O my mother, for I have found the True Guru.",
    context: "Sri Guru Granth Sahib Ji • Ang 917 (Raag Ramkali, Anand Sahib)",
  },
];

export const CURATED_SIKH_HISTORY_HIGHLIGHTS: DailyHistoryEntry[] = [
  {
    id: "hist-1604-pothi",
    dateLabel: "1604 CE (Bhadon 1, 1661 BK)",
    title: "First Installation of the Adi Granth at Sri Harmandir Sahib",
    summary:
      "Compiled by Guru Arjan Dev Ji and scribed by Bhai Gurdas Ji (Kartarpur Pothi Tradition), installed with Baba Buddha Ji appointed the first Granthi.",
    sourceAttribution: "Kartarpur Bir Colophon • Mahan Kosh (Bhai Kahn Singh Nabha)",
    exploreHref: "/granths",
  },
  {
    id: "hist-1699-vaisakhi",
    dateLabel: "1699 CE (Vaisakhi, Anandpur Sahib)",
    title: "Inauguration of the Khalsa & the Five Beloved Ones (Panj Pyare)",
    summary:
      "Guru Gobind Singh Ji established the Order of the Khalsa at Takht Sri Kesgarh Sahib, uniting courage, egalitarian seva, and Amrit initiation.",
    sourceAttribution: "Sri Gur Sobha (Kavi Sainapati, c. 1711) • Encyclopaedia of Sikhism",
    exploreHref: "/foundations",
  },
  {
    id: "hist-1539-kartarpur",
    dateLabel: "c. 1521–1539 CE (Kartarpur Sahib)",
    title: "Establishment of the Kartarpur Model: Naam, Kirat & Langar",
    summary:
      "Guru Nanak Dev Ji settled at Kartarpur on the banks of the Ravi, institutionalising collective kirtan, honest agriculture, and equality in Pangat.",
    sourceAttribution: "Puratan Janamsakhi • Bhai Gurdas Ji Vaars (Vaar 1, Pauri 38)",
    exploreHref: "/foundations",
  },
  {
    id: "hist-1708-nanded",
    dateLabel: "1708 CE (Nanded, Maharashtra)",
    title: "Bestowal of Eternal Guruship upon Sri Guru Granth Sahib Ji",
    summary:
      "After compiling the Damdami Bir including the Bani of Guru Tegh Bahadur Ji, Guru Gobind Singh Ji conferred eternal Spiritual Sovereignty on the Granth.",
    sourceAttribution: "Sainapati, Sri Gur Sobha • Bhat Vahis (Talauda Pargana Jind)",
    exploreHref: "/sources",
  },
  {
    id: "hist-mai-bhago",
    dateLabel: "1705 CE (Muktsar / Khidrane Di Dhab)",
    title: "Mai Bhago Leads the Chali Mukte at Khidrane Di Dhab",
    summary:
      "Mata Bhag Kaur rallied Sikhs from Majha back into steadfast commitment and fought heroically at the Battle of Muktsar alongside Guru Gobind Singh Ji.",
    sourceAttribution: "Encyclopaedia of Sikhism • Panthic Matriarchs Archive",
    exploreHref: "/matriarchs",
  },
  {
    id: "hist-1675-sisganj",
    dateLabel: "1675 CE (Chandni Chowk, Delhi)",
    title: "Martyrdom of Guru Tegh Bahadur Ji for Freedom of Conscience",
    summary:
      "Alongside Bhai Mati Das Ji, Bhai Sati Das Ji, and Bhai Dayala Ji, Guru Tegh Bahadur Ji gave his life defending Kashmiri Pandits' freedom of worship.",
    sourceAttribution: "Bhat Vahis • Sri Guru Granth Sahib Ji (Salok Mahalla 9)",
    exploreHref: "/foundations",
  },
  {
    id: "hist-mata-khivi",
    dateLabel: "16th Century CE (Khadur Sahib)",
    title: "Mata Khivi Ji Stewarding the Sacred Institution of Langar",
    summary:
      "Honoured directly within Sri Guru Granth Sahib Ji (Ang 967) by Balwand and Satta Ji for generous daily hospitality in Guru Angad Dev Ji's Darbar.",
    sourceAttribution: "Sri Guru Granth Sahib Ji • Ang 967 (Var Ramkali, Rai Balwand)",
    exploreHref: "/matriarchs",
  },
];

export function getDayOfYearIndex(date: Date): number {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const current = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  );
  return Math.max(0, Math.floor((current - start) / 86_400_000));
}

export function getDailyGurbani(date = new Date()): DailyGurbaniEntry {
  const idx = getDayOfYearIndex(date) % CURATED_DAILY_GURBANI.length;
  return CURATED_DAILY_GURBANI[idx] || CURATED_DAILY_GURBANI[0];
}

export function getDailyHistory(date = new Date()): DailyHistoryEntry {
  const idx = getDayOfYearIndex(date) % CURATED_SIKH_HISTORY_HIGHLIGHTS.length;
  return (
    CURATED_SIKH_HISTORY_HIGHLIGHTS[idx] || CURATED_SIKH_HISTORY_HIGHLIGHTS[0]
  );
}

export function readGuestReadingHistory(): GuestReadingEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_READING_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is GuestReadingEntry =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as GuestReadingEntry).title === "string" &&
          typeof (item as GuestReadingEntry).href === "string"
      )
      .slice(0, 8);
  } catch {
    return [];
  }
}

export function appendGuestReadingHistory(
  entry: Omit<GuestReadingEntry, "visitedAt">
): GuestReadingEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const prev = readGuestReadingHistory().filter((item) => item.href !== entry.href);
    const next: GuestReadingEntry[] = [
      { ...entry, visitedAt: new Date().toISOString() },
      ...prev,
    ].slice(0, 8);
    window.localStorage.setItem(GUEST_READING_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function clearGuestReadingHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GUEST_READING_STORAGE_KEY);
  } catch {
    // Ignore storage quota / private mode failures
  }
}
