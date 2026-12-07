/**
 * Canonical Nitnem Bani catalogue and documented Maryada tradition presets,
 * backed strictly by verified Khalis Foundation BaniDB identifiers (`v2/banis`).
 * Documented textual variations across Panthic traditions are presented
 * descriptively rather than prescriptively.
 */

export type NitnemTimeSlot = "morning" | "evening" | "night" | "study";

export type NitnemTraditionId =
  | "sgpc"
  | "taksal"
  | "buddha_dal"
  | "all";

export interface NitnemTraditionMeta {
  id: NitnemTraditionId;
  label: string;
  labelPa: string;
  summary: string;
  scholarlyNote: string;
}

export const NITNEM_TRADITIONS: NitnemTraditionMeta[] = [
  {
    id: "sgpc",
    label: "SGPC / Sikh Rehat Maryada",
    labelPa: "ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ / ਸਿੱਖ ਰਹਿਤ ਮਰਯਾਦਾ",
    summary:
      "Standard five morning Banis (Japji, Jaap, Tav-Prasad Savaiye, Chaupai Sahib, Anand Sahib), Rehras Sahib, and Kirtan Sohila.",
    scholarlyNote:
      "Reflects BaniDB `existsSGPC` verse markings consistent with the 1945 Sikh Rehat Maryada consensus.",
  },
  {
    id: "taksal",
    label: "Damdami Taksal Tradition",
    labelPa: "ਦਮਦਮੀ ਟਕਸਾਲ ਪਰੰਪਰਾ",
    summary:
      "Expanded readings in Chaupai Sahib and Rehras Sahib transmitted in the Damdami Taksal sampradaya.",
    scholarlyNote:
      "Reflects BaniDB `existsTaksal` verse markings; different Sikh institutions maintain distinct traditional lengths without altering the Guru's Baani.",
  },
  {
    id: "buddha_dal",
    label: "Budha Dal / Nihang Maryada",
    labelPa: "ਬੁੱਢਾ ਦਲ / ਨਿਹੰਗ ਮਰਯਾਦਾ",
    summary:
      "Includes traditional Budha Dal passages within Rehras Sahib, Chaupai Sahib, and Shabad Hazare.",
    scholarlyNote:
      "Reflects BaniDB `existsBuddhaDal` verse markings preserved in puratan Dal Panth gutkas.",
  },
  {
    id: "all",
    label: "Complete BaniDB Text (All Verses)",
    labelPa: "ਸੰਪੂਰਨ ਬਾਣੀਡੀਬੀ ਪਾਠ",
    summary:
      "Displays every verse returned by the BaniDB archive without filtering by a specific sampradaya preset.",
    scholarlyNote:
      "Helpful for comparative textual study across published Nitnem gutkas.",
  },
];

export interface NitnemBaniEntry {
  baniId: number;
  slot: NitnemTimeSlot;
  titleEn: string;
  titlePa: string;
  authorEn: string;
  sourceRef: string;
  keywords: string[];
}

export const NITNEM_BANIS: NitnemBaniEntry[] = [
  // Morning (Amritvela)
  {
    baniId: 2,
    slot: "morning",
    titleEn: "Japji Sahib",
    titlePa: "ਜਪੁਜੀ ਸਾਹਿਬ",
    authorEn: "Guru Nanak Dev Ji",
    sourceRef: "Sri Guru Granth Sahib Ji · Ang 1–8",
    keywords: ["japji", "mool mantar", "amritvela"],
  },
  {
    baniId: 4,
    slot: "morning",
    titleEn: "Jaap Sahib",
    titlePa: "ਜਾਪੁ ਸਾਹਿਬ",
    authorEn: "Guru Gobind Singh Ji",
    sourceRef: "Sri Dasam Granth Sahib Ji",
    keywords: ["jaap", "chhappai", "dasam"],
  },
  {
    baniId: 6,
    slot: "morning",
    titleEn: "Tav-Prasad Savaiye (Sraavag Sudh)",
    titlePa: "ਤ੍ਵ ਪ੍ਰਸਾਦਿ ਸਵੱਯੇ",
    authorEn: "Guru Gobind Singh Ji",
    sourceRef: "Akal Ustat · Sri Dasam Granth",
    keywords: ["savaiye", "tav prasad"],
  },
  {
    baniId: 9,
    slot: "morning",
    titleEn: "Benti Chaupai Sahib",
    titlePa: "ਬੇਨਤੀ ਚੌਪਈ ਸਾਹਿਬ",
    authorEn: "Guru Gobind Singh Ji",
    sourceRef: "Charitropakhyan (Kabiyo Bach Benti)",
    keywords: ["chaupai", "hamri karo haath dai rachha"],
  },
  {
    baniId: 10,
    slot: "morning",
    titleEn: "Anand Sahib",
    titlePa: "ਅਨੰਦੁ ਸਾਹਿਬ",
    authorEn: "Guru Amar Das Ji",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Ramkali, Ang 917–922",
    keywords: ["anand", "ramkali", "bliss"],
  },

  // Evening (Sandhya)
  {
    baniId: 21,
    slot: "evening",
    titleEn: "Rehras Sahib",
    titlePa: "ਰਹਰਾਸਿ ਸਾਹਿਬ",
    authorEn: "Guru Nanak Dev Ji, Guru Ram Das Ji, Guru Arjan Dev Ji & Guru Gobind Singh Ji",
    sourceRef: "Sri Guru Granth Sahib Ji (Ang 8–12) & Sri Dasam Granth",
    keywords: ["rehras", "so dar", "evening"],
  },

  // Night (Sohila)
  {
    baniId: 23,
    slot: "night",
    titleEn: "Kirtan Sohila Sahib",
    titlePa: "ਸੋਹਿਲਾ ਸਾਹਿਬ",
    authorEn: "Guru Nanak Dev Ji, Guru Ram Das Ji & Guru Arjan Dev Ji",
    sourceRef: "Sri Guru Granth Sahib Ji · Ang 12–13",
    keywords: ["sohila", "kirtan sohila", "night"],
  },

  // Contemplative Study Additions
  {
    baniId: 3,
    slot: "study",
    titleEn: "Shabad Hazare",
    titlePa: "ਸ਼ਬਦ ਹਜ਼ਾਰੇ",
    authorEn: "Guru Nanak Dev Ji & Guru Arjan Dev Ji",
    sourceRef: "Sri Guru Granth Sahib Ji",
    keywords: ["shabad hazare", "mera man lochai"],
  },
  {
    baniId: 31,
    slot: "study",
    titleEn: "Sukhmani Sahib",
    titlePa: "ਸੁਖਮਨੀ ਸਾਹਿਬ",
    authorEn: "Guru Arjan Dev Ji",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Gauri, Ang 262–296",
    keywords: ["sukhmani", "ashtpadi", "gauri"],
  },
  {
    baniId: 36,
    slot: "study",
    titleEn: "Dukh Bhanjani Sahib",
    titlePa: "ਦੁਖ ਭੰਜਨੀ ਸਾਹਿਬ",
    authorEn: "Guru Arjan Dev Ji",
    sourceRef: "Sri Guru Granth Sahib Ji",
    keywords: ["dukh bhanjani"],
  },
];

export const NITNEM_TIME_SLOTS: {
  id: NitnemTimeSlot;
  labelEn: string;
  labelPa: string;
}[] = [
  { id: "morning", labelEn: "Morning (Amritvela)", labelPa: "ਅੰਮ੍ਰਿਤਵੇਲਾ" },
  { id: "evening", labelEn: "Evening (Rehras)", labelPa: "ਸੰਧਿਆ" },
  { id: "night", labelEn: "Night (Sohila)", labelPa: "ਰਾਤ" },
  { id: "study", labelEn: "Study Banis", labelPa: "ਅਧਿਐਨ ਬਾਣੀਆਂ" },
];
