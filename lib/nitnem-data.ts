/**
 * Independent Daily Nitnem Bani catalogue and documented textual variations.
 * Structured around five neutral time and personal study categories without
 * institutional authority claims or prescriptive compulsion.
 * External source links point strictly to verified human-readable Gurbani portals.
 */

export type NitnemTimeSlot =
  | "morning"
  | "evening"
  | "night"
  | "extended"
  | "personal";

export type NitnemTraditionId = "complete" | "comparative";

export interface NitnemStudyModeMeta {
  id: NitnemTraditionId;
  label: string;
  labelPa: string;
  summary: string;
  scholarlyNote: string;
}

export const NITNEM_STUDY_MODES: NitnemStudyModeMeta[] = [
  {
    id: "complete",
    label: "Complete Sanctuary View",
    labelPa: "ਸੰਪੂਰਨ ਪਾਠ ਦ੍ਰਿਸ਼",
    summary:
      "Presents each Bani cleanly with canonical Sri Guru Granth Sahib Ji and Sri Dasam Granth Sahib references.",
    scholarlyNote:
      "Daily Baani lengths and selections vary peacefully across historical Sikh sampradayas, Takhts, and personal households; no single recension is enforced as compulsory.",
  },
  {
    id: "comparative",
    label: "Comparative Recension & Manuscript Notes",
    labelPa: "ਇਤਿਹਾਸਕ ਭੇਦ ਤੇ ਖੋਜ ਨੋਟ",
    summary:
      "Highlights documented historical recension differences across early Puratan Birs, Damdami Taksal, Nihang Dals, and printed Gutkas.",
    scholarlyNote:
      "Canonical Gurbani text in Sri Guru Granth Sahib Ji remains distinct from later liturgical arrangements and scholarly commentary.",
  },
];

export interface PermittedBaniSource {
  label: string;
  url: string;
  note: string;
}

export interface NitnemBaniEntry {
  baniId: number;
  slot: Exclude<NitnemTimeSlot, "personal">;
  titleEn: string;
  titlePa: string;
  authorEn: string;
  authorPa: string;
  sourceRef: string;
  sourceRefPa: string;
  historicalVariationsEn: string;
  historicalVariationsPa: string;
  permittedSources: PermittedBaniSource[];
  keywords: string[];
}

export const NITNEM_BANIS: NitnemBaniEntry[] = [
  // 1. Morning Nitnem
  {
    baniId: 2,
    slot: "morning",
    titleEn: "Japji Sahib",
    titlePa: "ਜਪੁਜੀ ਸਾਹਿਬ",
    authorEn: "Guru Nanak Dev Ji",
    authorPa: "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Ang 1–8",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਅੰਗ ੧–੮",
    historicalVariationsEn:
      "Opens Sri Guru Granth Sahib Ji identically across Kartarpur (1604) and Damdama (1706) recensions (Mool Mantar, 38 Pauris, and concluding Salok 'Pavan Guru Pani Pita'). Recited universally at Amritvela.",
    historicalVariationsPa:
      "ਕਰਤਾਰਪੁਰੀ (੧੬੦੪) ਅਤੇ ਦਮਦਮੀ (੧੭੦੬) ਬੀੜਾਂ ਵਿੱਚ ਇਕਸਾਰ ਰੂਪ ਵਿੱਚ ਦਰਜ (ਮੂਲ ਮੰਤਰ, ੩੮ ਪਉੜੀਆਂ ਅਤੇ ਅੰਤਿਮ ਸਲੋਕ)।",
    permittedSources: [
      {
        label: "SikhiToTheMax Sundar Gutka",
        url: "https://www.sikhitothemax.org/sundar-gutka/japji-sahib",
        note: "Full Gurmukhi, transliteration & English translation",
      },
      {
        label: "SriGranth Ang 1 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=1",
        note: "Ang-by-Ang Prof. Sahib Singh & Manmohan Singh views",
      },
      {
        label: "SearchGurbani Baani Reader",
        url: "https://www.searchgurbani.com/baanis/japji-sahib",
        note: "Line-by-line Unicode Gurmukhi & teeka",
      },
    ],
    keywords: ["japji", "mool mantar", "amritvela"],
  },
  {
    baniId: 4,
    slot: "morning",
    titleEn: "Jaap Sahib",
    titlePa: "ਜਾਪੁ ਸਾਹਿਬ",
    authorEn: "Guru Gobind Singh Ji",
    authorPa: "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ",
    sourceRef: "Sri Dasam Granth Sahib · Verses 1–199",
    sourceRefPa: "ਸ੍ਰੀ ਦਸਮ ਗ੍ਰੰਥ ਸਾਹਿਬ · ਛੰਦ ੧–੧੯੯",
    historicalVariationsEn:
      "199 Chhands in diverse Sanskrit-Persian-Braj meters praising Nirankar's attributes. Consistent across 18th-century Anandpur and Patna manuscripts (such as the Bhai Mani Singh and Motibagh Birs).",
    historicalVariationsPa:
      "੧੯੯ ਛੰਦਾਂ ਦੀ ਰਚਨਾ; ਭਾਈ ਮਨੀ ਸਿੰਘ ਅਤੇ ਮੋਤੀਬਾਗ਼ ਸਮੇਤ ਪੁਰਾਤਨ ਦਸਮ ਗ੍ਰੰਥ ਬੀੜਾਂ ਵਿੱਚ ਮਿਲਦੀ ਹੈ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Sundar Gutka",
        url: "https://www.sikhitothemax.org/sundar-gutka/jaap-sahib",
        note: "Gurmukhi text & bilingual meanings",
      },
      {
        label: "SearchGurbani Baani Reader",
        url: "https://www.searchgurbani.com/baanis/jaap-sahib",
        note: "Annotated multi-script Baani view",
      },
    ],
    keywords: ["jaap", "chhappai", "dasam"],
  },
  {
    baniId: 6,
    slot: "morning",
    titleEn: "Tav-Prasad Savaiye (Sraavag Sudh)",
    titlePa: "ਤ੍ਵ ਪ੍ਰਸਾਦਿ ਸਵੱਯੇ (ਸ੍ਰਾਵਗ ਸੁੱਧ)",
    authorEn: "Guru Gobind Singh Ji",
    authorPa: "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ",
    sourceRef: "Akal Ustat · Sri Dasam Granth (Chhands 21–30)",
    sourceRefPa: "ਅਕਾਲ ਉਸਤਤਿ · ਸ੍ਰੀ ਦਸਮ ਗ੍ਰੰਥ (ਛੰਦ ੨੧–੩੦)",
    historicalVariationsEn:
      "Ten Savaiye ('Sraavag Sudh Samooh Sidhan Ke...') extracted from Akal Ustat. Some Nihang and Hazur Sahib gutkas also include the companion 'Deenan Ki Pritpal Kare' Savaiye alongside morning readings.",
    historicalVariationsPa:
      "ਅਕਾਲ ਉਸਤਤਿ ਦੇ ੧੦ ਸਵੱਯੇ; ਕੁਝ ਨਿਹੰਗ ਅਤੇ ਹਜ਼ੂਰ ਸਾਹਿਬ ਗੁਟਕਿਆਂ ਵਿੱਚ 'ਦੀਨਨ ਕੀ ਪ੍ਰਿਤਪਾਲ ਕਰੇ' ਸਵੱਯੇ ਵੀ ਨਾਲ ਪੜ੍ਹੇ ਜਾਂਦੇ ਹਨ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Sundar Gutka",
        url: "https://www.sikhitothemax.org/sundar-gutka/tav-prasad-savaiye",
        note: "Ten Savaiye with English translation",
      },
      {
        label: "SearchGurbani Baani Reader",
        url: "https://www.searchgurbani.com/baanis/tvai-prasadh-savaiye",
        note: "Full text & Punjabi commentary",
      },
    ],
    keywords: ["savaiye", "tav prasad"],
  },
  {
    baniId: 9,
    slot: "morning",
    titleEn: "Benti Chaupai Sahib",
    titlePa: "ਬੇਨਤੀ ਚੌਪਈ ਸਾਹਿਬ",
    authorEn: "Guru Gobind Singh Ji",
    authorPa: "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ",
    sourceRef: "Charitropakhyan (Charitar 405) · Sri Dasam Granth",
    sourceRefPa: "ਚਰਿਤ੍ਰੋਪਾਖਿਆਨ · ਸ੍ਰੀ ਦਸਮ ਗ੍ਰੰਥ",
    historicalVariationsEn:
      "Recited at varying lengths across Sikh lineages: 25 padas ('Hamri Karo Haath Dai Rachha' through 'Dusht Dokh Te Leho Bachai'), 27–29 padas adding 'Kripa Kari Ham Par Jagmata', or extended 405th-charitar stanzas through Arril ('Sunai Gung Jo Yahi Subhasa') in Taksal/Hazur Sahib practices.",
    historicalVariationsPa:
      "ਵੱਖ-ਵੱਖ ਪਰੰਪਰਾਵਾਂ ਵਿੱਚ ੨੫, ੨੭/੨੯, ਜਾਂ ਅੜਿੱਲ ਸਮੇਤ ਪੂਰਨ ਛੰਦਾਂ ਤੱਕ ਪਾਠ ਪ੍ਰਚਲਿਤ ਹੈ; ਕੋਈ ਇੱਕ ਮਾਤਰਾ ਸਰਬ-ਸੰਮਤੀ ਨਾਲ ਲਾਜ਼ਮੀ ਨਹੀਂ ਮੰਨੀ ਗਈ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Sundar Gutka",
        url: "https://www.sikhitothemax.org/sundar-gutka/chaupai-sahib",
        note: "Standard Gurmukhi & translation view",
      },
      {
        label: "SearchGurbani Baani Reader",
        url: "https://www.searchgurbani.com/baanis/chaupai-sahib",
        note: "Full verse display & meanings",
      },
    ],
    keywords: ["chaupai", "hamri karo haath dai rachha"],
  },
  {
    baniId: 10,
    slot: "morning",
    titleEn: "Anand Sahib",
    titlePa: "ਅਨੰਦੁ ਸਾਹਿਬ",
    authorEn: "Guru Amar Das Ji",
    authorPa: "ਗੁਰੂ ਅਮਰਦਾਸ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Ramkali, Ang 917–922",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਰਾਮਕਲੀ, ਅੰਗ ੯੧੭–੯੨੨",
    historicalVariationsEn:
      "40 Pauris composed in Raag Ramkali by Guru Amar Das Ji. Complete 40 Pauris are read during morning Nitnem, while 6 Pauris (1–5 and 40) frequently conclude congregational Ardas and Kirtan diwans.",
    historicalVariationsPa:
      "ਗੁਰੂ ਅਮਰਦਾਸ ਜੀ ਰਚਿਤ ੪੦ ਪਉੜੀਆਂ (ਅੰਗ ੯੧੭–੯੨੨); ਨਿਤਨੇਮ ਵਿੱਚ ਪੂਰੀਆਂ ੪੦ ਪਉੜੀਆਂ ਅਤੇ ਸਮਾਪਤੀ ਸਮੇਂ ੬ ਪਉੜੀਆਂ ਦਾ ਪ੍ਰਚਲਨ ਮਿਲਦਾ ਹੈ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Sundar Gutka",
        url: "https://www.sikhitothemax.org/sundar-gutka/anand-sahib",
        note: "All 40 Pauris with translation",
      },
      {
        label: "SriGranth Ang 917 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=917",
        note: "Original SGGS Ramkali Anand Ang",
      },
      {
        label: "SearchGurbani Baani Reader",
        url: "https://www.searchgurbani.com/baanis/anand-sahib",
        note: "Complete Ramkali Ki Baani reader",
      },
    ],
    keywords: ["anand", "ramkali", "bliss"],
  },

  // 2. Evening Nitnem
  {
    baniId: 21,
    slot: "evening",
    titleEn: "Rehras Sahib",
    titlePa: "ਰਹਰਾਸਿ ਸਾਹਿਬ",
    authorEn:
      "Guru Nanak Dev Ji, Guru Ram Das Ji, Guru Arjan Dev Ji & Guru Gobind Singh Ji",
    authorPa:
      "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ, ਗੁਰੂ ਰਾਮਦਾਸ ਜੀ, ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ ਅਤੇ ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji (Ang 8–12) & Sri Dasam Granth",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ (ਅੰਗ ੮–੧੨) ਅਤੇ ਸ੍ਰੀ ਦਸਮ ਗ੍ਰੰਥ",
    historicalVariationsEn:
      "Evolved historically from Guru Nanak Dev Ji's Kartarpur Sodar-Rehras liturgy (9 core SGGS hymns on Ang 8–12) with 18th/20th-century Gutka variations regarding Chaupai length, Mundavani, Ramkali 'Rakh Leho Ham Te Bigri', and Hajare/Chhand additions in Taksal and Nihang gutkas.",
    historicalVariationsPa:
      "ਕਰਤਾਰਪੁਰ ਕਾਲ ਦੇ ਸੋਦਰੁ-ਰਹਰਾਸਿ ੯ ਸ਼ਬਦਾਂ (ਅੰਗ ੮–੧੨) ਤੋਂ ਵਿਕਸਿਤ; ਚੌਪਈ, ਮੁੰਦਾਵਣੀ ਅਤੇ ਛੰਦਾਂ ਦੇ ਜੋੜਾਂ ਬਾਰੇ ਪੁਰਾਤਨ ਗੁਟਕਿਆਂ ਤੇ ਸੰਪਰਦਾਵਾਂ ਵਿੱਚ ਭਿੰਨਤਾਵਾਂ ਦਰਜ ਹਨ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Sundar Gutka",
        url: "https://www.sikhitothemax.org/sundar-gutka/rehras-sahib",
        note: "Full evening Sandhya anthology",
      },
      {
        label: "SriGranth Ang 8 (Sodar)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=8",
        note: "Canonical SGGS Sodar opening",
      },
      {
        label: "SearchGurbani Rehras Sahib",
        url: "https://www.searchgurbani.com/baanis/rehraas-sahib",
        note: "Verse-by-verse Gurmukhi & English",
      },
    ],
    keywords: ["rehras", "so dar", "evening"],
  },

  // 3. Night Nitnem
  {
    baniId: 23,
    slot: "night",
    titleEn: "Kirtan Sohila Sahib",
    titlePa: "ਕੀਰਤਨ ਸੋਹਿਲਾ ਸਾਹਿਬ",
    authorEn: "Guru Nanak Dev Ji, Guru Ram Das Ji & Guru Arjan Dev Ji",
    authorPa: "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ, ਗੁਰੂ ਰਾਮਦਾਸ ਜੀ ਅਤੇ ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Ang 12–13",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਅੰਗ ੧੨–੧੩",
    historicalVariationsEn:
      "Five canonical Shabads placed consecutively on Ang 12–13 of Sri Guru Granth Sahib Ji in Raag Gauri Deepaki, Asa, Dhanasari, and Gauri Purbi. Uniform across historical manuscripts; some traditional lineages precede it with Rakhiya De Shabad.",
    historicalVariationsPa:
      "ਅੰਗ ੧੨–੧੩ ਉੱਤੇ ਦਰਜ ਪੰਜ ਸ਼ਬਦ (ਰਾਗ ਗਉੜੀ ਦੀਪਕੀ, ਆਸਾ, ਧਨਾਸਰੀ, ਗਉੜੀ ਪੂਰਬੀ); ਕੁਝ ਪਰੰਪਰਾਵਾਂ ਵਿੱਚ ਇਸ ਤੋਂ ਪਹਿਲਾਂ ਰੱਖਿਆ ਦੇ ਸ਼ਬਦ ਵੀ ਪੜ੍ਹੇ ਜਾਂਦੇ ਹਨ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Sundar Gutka",
        url: "https://www.sikhitothemax.org/sundar-gutka/sohila-sahib",
        note: "Complete 5-Shabad night Baani",
      },
      {
        label: "SriGranth Ang 12 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=12",
        note: "Original SGGS Sohila section",
      },
      {
        label: "SearchGurbani Sohila Reader",
        url: "https://www.searchgurbani.com/baanis/kirtan-sohila",
        note: "Gurmukhi, transliteration & meaning",
      },
    ],
    keywords: ["sohila", "kirtan sohila", "night"],
  },

  // 4. Extended Daily Baanis
  {
    baniId: 90,
    slot: "extended",
    titleEn: "Asa Di Vaar",
    titlePa: "ਆਸਾ ਦੀ ਵਾਰ",
    authorEn: "Guru Nanak Dev Ji & Guru Angad Dev Ji",
    authorPa: "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਅਤੇ ਗੁਰੂ ਅੰਗਦ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Asa, Ang 462–475",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਆਸਾ, ਅੰਗ ੪੬੨–੪੭੫",
    historicalVariationsEn:
      "24 Pauris with accompanying Saloks by Guru Nanak Dev Ji and Guru Angad Dev Ji sung before dawn at Sri Harmandir Sahib and Gurdwaras since Guru Arjan Dev Ji's era, traditionally accompanied in kirtan by Guru Ram Das Ji's 24 Chhants in Raag Asa.",
    historicalVariationsPa:
      "੨੪ ਪਉੜੀਆਂ ਅਤੇ ੫੯ ਸਲੋਕ (ਅੰਗ ੪੬੨–੪੭੫); ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ ਦੇ ਸਮੇਂ ਤੋਂ ਪ੍ਰਭਾਤ ਕੀਰਤਨ ਵਿੱਚ ਗੁਰੂ ਰਾਮਦਾਸ ਜੀ ਦੇ ੨੪ ਛੰਤਾਂ ਸਮੇਤ ਗਾਉਣ ਦੀ ਮਰਯਾਦਾ ਰਹੀ ਹੈ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Asa Di Vaar",
        url: "https://www.sikhitothemax.org/sundar-gutka/asa-ki-vaar",
        note: "Complete 24-Pauri Asa Di Vaar",
      },
      {
        label: "SriGranth Ang 462 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=462",
        note: "Canonical Raag Asa opening Ang",
      },
      {
        label: "SearchGurbani Asa Ki Vaar",
        url: "https://www.searchgurbani.com/baanis/asa-ki-vaar",
        note: "Bilingual Gurmukhi & English study",
      },
    ],
    keywords: ["asa", "asa di vaar", "bhagat"],
  },
  {
    baniId: 3,
    slot: "extended",
    titleEn: "Shabad Hazare",
    titlePa: "ਸ਼ਬਦ ਹਜ਼ਾਰੇ",
    authorEn: "Guru Nanak Dev Ji & Guru Arjan Dev Ji",
    authorPa: "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਅਤੇ ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Ang 96–97, 661, 721, 728, 795",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਅੰਗ ੯੬–੯੭, ੬੬੧, ੭੨੧, ੭੨੮, ੭੯੫",
    historicalVariationsEn:
      "Anthology of 7 deeply devotional Shabads compiled in Sundar Gutkas, opening with Guru Arjan Dev Ji's letters ('Mera Man Lochai Gur Darshan Taee', Ang 96–97) alongside Shabads by Guru Nanak Dev Ji in Tilang, Dhanasari, Suhi, and Bilawal.",
    historicalVariationsPa:
      "ਛੇ ਵੈਰਾਗਮਈ ਸ਼ਬਦ ('ਮੇਰਾ ਮਨੁ ਲੋਚੈ ਗੁਰ ਦਰਸਨ ਤਾਈ' ਸਮੇਤ) ਜੋ ਪ੍ਰੇਮ-ਭਗਤੀ ਦੇ ਰੋਜ਼ਾਨਾ ਪਾਠ ਵਜੋਂ ਪ੍ਰਸਿੱਧ ਹਨ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Shabad Hazare",
        url: "https://www.sikhitothemax.org/sundar-gutka/shabad-hazare",
        note: "Full 6 Shabads with meanings",
      },
      {
        label: "SearchGurbani Shabad Hazare",
        url: "https://www.searchgurbani.com/baanis/shabad-hazare",
        note: "Annotated multi-translation view",
      },
    ],
    keywords: ["shabad hazare", "mera man lochai"],
  },
  {
    baniId: 31,
    slot: "extended",
    titleEn: "Sukhmani Sahib",
    titlePa: "ਸੁਖਮਨੀ ਸਾਹਿਬ",
    authorEn: "Guru Arjan Dev Ji",
    authorPa: "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Gauri, Ang 262–296",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਗਉੜੀ, ਅੰਗ ੨੬੨–੨੯੬",
    historicalVariationsEn:
      "24 Ashtpadis (each preceded by a Salok) composed at Ramsar Sarovar, Amritsar in Raag Gauri. Uniformly preserved across canonical SGGS manuscripts.",
    historicalVariationsPa:
      "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ ਵੱਲੋਂ ਰਾਮਸਰ ਸਰੋਵਰ, ਅੰਮ੍ਰਿਤਸਰ ਵਿਖੇ ਰਾਗ ਗਉੜੀ ਵਿੱਚ ਉਚਾਰਿਤ ੨੪ ਅਸ਼ਟਪਦੀਆਂ ਅਤੇ ਸਲੋਕ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Sukhmani Sahib",
        url: "https://www.sikhitothemax.org/sundar-gutka/sukhmani-sahib",
        note: "All 24 Ashtpadis with teeka",
      },
      {
        label: "SriGranth Ang 262 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=262",
        note: "Canonical Ang 262–296 pages",
      },
      {
        label: "SearchGurbani Sukhmani Sahib",
        url: "https://www.searchgurbani.com/baanis/sukhmani-sahib",
        note: "Ashtpadi study reader",
      },
    ],
    keywords: ["sukhmani", "ashtpadi", "gauri"],
  },
  {
    baniId: 36,
    slot: "extended",
    titleEn: "Dukh Bhanjani Sahib",
    titlePa: "ਦੁਖ ਭੰਜਨੀ ਸਾਹਿਬ",
    authorEn: "Guru Arjan Dev Ji (Selected SGGS Shabads)",
    authorPa: "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ (ਚੁਣੇ ਹੋਏ ਸ਼ਬਦ)",
    sourceRef: "Sri Guru Granth Sahib Ji · Selected Raag Shabads (Ang 191–825)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਚੁਣੇ ਹੋਏ ਸ਼ਬਦ",
    historicalVariationsEn:
      "Anthology of Shabads compiled in devotional Gutka collections focusing on healing, surrender, and freedom from suffering through Naam Simran; arrangement differs subtly between Gutka printings.",
    historicalVariationsPa:
      "ਨਾਮ ਸਿਮਰਨ ਅਤੇ ਆਤਮਿਕ ਅਰੋਗਤਾ ਨਾਲ ਸੰਬੰਧਿਤ ਗੁਰਬਾਣੀ ਸ਼ਬਦਾਂ ਦਾ ਗੁਟਕਾ ਸੰਗ੍ਰਹਿ; ਵੱਖ-ਵੱਖ ਗੁਟਕਿਆਂ ਵਿੱਚ ਸ਼ਬਦ-ਕ੍ਰਮ ਵਿੱਚ ਹਲਕੇ ਭੇਦ ਮਿਲਦੇ ਹਨ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Dukh Bhanjani",
        url: "https://www.sikhitothemax.org/sundar-gutka/dukh-bhanjani-sahib",
        note: "Complete anthology with translation",
      },
      {
        label: "SearchGurbani Dukh Bhanjani",
        url: "https://www.searchgurbani.com/baanis/dukh-bhanjani-sahib",
        note: "Gurmukhi & English study view",
      },
    ],
    keywords: ["dukh bhanjani"],
  },
  {
    baniId: 30,
    slot: "extended",
    titleEn: "Salok Mahalla 9",
    titlePa: "ਸਲੋਕ ਮਹਲਾ ੯",
    authorEn: "Guru Tegh Bahadur Ji",
    authorPa: "ਗੁਰੂ ਤੇਗ਼ ਬਹਾਦਰ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Ang 1426–1429",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਅੰਗ ੧੪੨੬–੧੪੨੯",
    historicalVariationsEn:
      "57 concluding Saloks (coupled with Guru Arjan Dev Ji's Salok 'Dora/Mundavani' placement context on Ang 1429) added to the Damdama Sahib recension of Sri Guru Granth Sahib Ji in 1706 CE.",
    historicalVariationsPa:
      "੧੭੦੬ ਈ. ਵਿੱਚ ਦਮਦਮਾ ਸਾਹਿਬ ਬੀੜ ਵਿੱਚ ਦਰਜ ੫੭ ਸਲੋਕ (ਅੰਗ ੧੪੨੬–੧੪੨੯), ਅਕਾਲ ਅਧੀਨ ਨਿਰਭੈ ਜੀਵਨ-ਦਰਸ਼ਨ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Salok Mahalla 9",
        url: "https://www.sikhitothemax.org/sundar-gutka/salok-mahalla-9",
        note: "All 57 Saloks with translation",
      },
      {
        label: "SriGranth Ang 1426 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=1426",
        note: "Original SGGS closing Salok Ang",
      },
    ],
    keywords: ["salok", "mahalla 9", "tegh bahadur", "bhog"],
  },
];

export const NITNEM_TIME_SLOTS: {
  id: NitnemTimeSlot;
  labelEn: string;
  labelPa: string;
  subtitleEn: string;
  subtitlePa: string;
}[] = [
  {
    id: "morning",
    labelEn: "Morning Nitnem",
    labelPa: "ਅੰਮ੍ਰਿਤਵੇਲਾ ਨਿਤਨੇਮ",
    subtitleEn: "Amritvela foundational compositions across SGGS & Dasam Bani",
    subtitlePa: "ਅੰਮ੍ਰਿਤਵੇਲੇ ਦੀਆਂ ਪ੍ਰਮੁੱਖ ਬਾਣੀਆਂ",
  },
  {
    id: "evening",
    labelEn: "Evening Nitnem",
    labelPa: "ਸੰਧਿਆ ਨਿਤਨੇਮ",
    subtitleEn: "Sandhya Rehras Sahib (Kartarpur Sodar core & historical variations)",
    subtitlePa: "ਰਹਰਾਸਿ ਸਾਹਿਬ ਅਤੇ ਇਤਿਹਾਸਕ ਪਾਠ ਭੇਦ",
  },
  {
    id: "night",
    labelEn: "Night Nitnem",
    labelPa: "ਰਾਤ ਦਾ ਨਿਤਨੇਮ",
    subtitleEn: "Kirtan Sohila Sahib (Ang 12–13) prior to rest",
    subtitlePa: "ਸੌਣ ਤੋਂ ਪਹਿਲਾਂ ਕੀਰਤਨ ਸੋਹਿਲਾ (ਅੰਗ ੧੨–੧੩)",
  },
  {
    id: "extended",
    labelEn: "Extended Daily Baanis",
    labelPa: "ਵਿਸਥਾਰਤ ਰੋਜ਼ਾਨਾ ਬਾਣੀਆਂ",
    subtitleEn: "Asa Di Vaar, Sukhmani Sahib, Shabad Hazare & Salok Mahalla 9",
    subtitlePa: "ਆਸਾ ਦੀ ਵਾਰ, ਸੁਖਮਨੀ ਸਾਹਿਬ, ਸ਼ਬਦ ਹਜ਼ਾਰੇ ਅਤੇ ਸਲੋਕ ਮਹਲਾ ੯",
  },
  {
    id: "personal",
    labelEn: "Personal Nitnem",
    labelPa: "ਨਿੱਜੀ ਨਿਤਨੇਮ",
    subtitleEn: "Your private Baani sets, reading history & local reminders",
    subtitlePa: "ਤੁਹਾਡੇ ਨਿੱਜੀ ਸੰਗ੍ਰਹਿ, ਪਾਠ ਇਤਿਹਾਸ ਅਤੇ ਯਾਦ-ਦਹਾਨੀ",
  },
];
