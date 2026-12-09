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
      "Opens Sri Guru Granth Sahib Ji, with the Mool Mantar, 38 Pauris and a concluding Salok. Japji Sahib is widely read at Amritvela.",
    historicalVariationsPa:
      "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਦੇ ਆਰੰਭ ਵਿੱਚ ਮੂਲ ਮੰਤਰ, ੩੮ ਪਉੜੀਆਂ ਅਤੇ ਅੰਤਿਮ ਸਲੋਕ ਸਮੇਤ ਦਰਜ ਹੈ।",
    permittedSources: [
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
    keywords: ["japji sahib", "japujee saahib", "japji"],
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
      "199 Chhands in diverse Sanskrit-Persian-Braj meters praising Nirankar's attributes. For manuscript comparisons, cite the particular copy used.",
    historicalVariationsPa:
      "੧੯੯ ਛੰਦਾਂ ਦੀ ਰਚਨਾ। ਹੱਥ-ਲਿਖਤ ਬੀੜਾਂ ਦੀ ਤੁਲਨਾ ਕਰਦਿਆਂ ਵਰਤੀ ਗਈ ਬੀੜ ਦਾ ਹਵਾਲਾ ਦਿਓ।",
    permittedSources: [
      {
        label: "SikhiToTheMax Sundar Gutka",
        url: "https://www.sikhitothemax.org/sundar-gutka/jaap-saahib",
        note: "Gurmukhi text & bilingual meanings",
      },
      {
        label: "SearchGurbani Baani Reader",
        url: "https://www.searchgurbani.com/baanis/jaap-sahib",
        note: "Annotated multi-script Baani view",
      },
    ],
    keywords: ["jaap sahib", "jaap saahib"],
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
        label: "SearchGurbani Baani Reader",
        url: "https://www.searchgurbani.com/baanis/tvai-prasadh-savaiye",
        note: "Full text & Punjabi commentary",
      },
    ],
    keywords: ["tav prasad savaiye", "tvai prasadh savaiye", "tav prasad"],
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
        label: "SearchGurbani Baani Reader",
        url: "https://www.searchgurbani.com/baanis/chaupai-sahib",
        note: "Full verse display & meanings",
      },
    ],
    keywords: ["chaupai sahib", "benti chaupai", "chaupai"],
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
    keywords: ["anand sahib", "anaand sahib"],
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
    keywords: ["rehras sahib", "rehraas sahib", "rehras", "rehraas", "raharaas"],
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
      "Five canonical Shabads placed consecutively on Ang 12–13 of Sri Guru Granth Sahib Ji in Raag Gauri Deepaki, Asa, Dhanasari, and Gauri Purbi. Some practices precede the composition with Rakhiya De Shabad.",
    historicalVariationsPa:
      "ਅੰਗ ੧੨–੧੩ ਉੱਤੇ ਦਰਜ ਪੰਜ ਸ਼ਬਦ (ਰਾਗ ਗਉੜੀ ਦੀਪਕੀ, ਆਸਾ, ਧਨਾਸਰੀ, ਗਉੜੀ ਪੂਰਬੀ); ਕੁਝ ਪਰੰਪਰਾਵਾਂ ਵਿੱਚ ਇਸ ਤੋਂ ਪਹਿਲਾਂ ਰੱਖਿਆ ਦੇ ਸ਼ਬਦ ਵੀ ਪੜ੍ਹੇ ਜਾਂਦੇ ਹਨ।",
    permittedSources: [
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
    keywords: ["sohila sahib", "kirtan sohila", "sohila"],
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
      "24 Pauris with accompanying Saloks by Guru Nanak Dev Ji and Guru Angad Dev Ji. In traditional morning kirtan, the Vaar may be sung with Raag Asa Chhants of Guru Ram Das Ji.",
    historicalVariationsPa:
      "੨੪ ਪਉੜੀਆਂ ਅਤੇ ਨਾਲ ਦਰਜ ਸਲੋਕ (ਅੰਗ ੪੬੨–੪੭੫)। ਪ੍ਰਭਾਤੀ ਕੀਰਤਨ ਵਿੱਚ ਇਸ ਵਾਰ ਦੇ ਨਾਲ ਗੁਰੂ ਰਾਮਦਾਸ ਜੀ ਦੇ ਰਾਗ ਆਸਾ ਦੇ ਛੰਤ ਵੀ ਗਾਏ ਜਾਂਦੇ ਹਨ।",
    permittedSources: [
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
    keywords: ["asa di vaar", "asa ki vaar", "aasaa dhee vaar", "asa di var", "asa ki var"],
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
        label: "SearchGurbani Shabad Hazare",
        url: "https://www.searchgurbani.com/baanis/shabad-hazare",
        note: "Annotated multi-translation view",
      },
    ],
    keywords: ["shabad hazare", "shabad hazaare", "shabad hazarey"],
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
      "24 Ashtpadis, each preceded by a Salok, in Raag Gauri. Sikh tradition associates the composition with Ramsar Sarovar in Amritsar.",
    historicalVariationsPa:
      "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ ਵੱਲੋਂ ਰਾਮਸਰ ਸਰੋਵਰ, ਅੰਮ੍ਰਿਤਸਰ ਵਿਖੇ ਰਾਗ ਗਉੜੀ ਵਿੱਚ ਉਚਾਰਿਤ ੨੪ ਅਸ਼ਟਪਦੀਆਂ ਅਤੇ ਸਲੋਕ।",
    permittedSources: [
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
    keywords: ["sukhmani sahib", "sukhamanee saahib", "sukhmani"],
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
        label: "SearchGurbani Dukh Bhanjani",
        url: "https://www.searchgurbani.com/baanis/dukh-bhanjani-sahib",
        note: "Gurmukhi & English study view",
      },
    ],
    keywords: ["dukh bhanjani sahib", "dukh bhanjani"],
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
      "57 Saloks by Guru Tegh Bahadur Ji, near the close of Sri Guru Granth Sahib Ji. Mundavani follows in the printed sequence.",
    historicalVariationsPa:
      "ਗੁਰੂ ਤੇਗ਼ ਬਹਾਦਰ ਜੀ ਦੇ ੫੭ ਸਲੋਕ (ਅੰਗ ੧੪੨੬–੧੪੨੯)। ਛਾਪੇ ਵਾਲੇ ਸਰੂਪ ਵਿੱਚ ਇਸ ਤੋਂ ਬਾਅਦ ਮੁੰਦਾਵਣੀ ਆਉਂਦੀ ਹੈ।",
    permittedSources: [
      {
        label: "SriGranth Ang 1426 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=1426",
        note: "Original SGGS closing Salok Ang",
      },
    ],
    keywords: ["salok mahalla 9", "salok mahalaa 9", "salok mehl 9", "salok mahala 9"],
  },
  {
    baniId: 24,
    slot: "evening",
    titleEn: "Ardas",
    titlePa: "ਅਰਦਾਸਿ",
    authorEn: "Guru Gobind Singh Ji & Sikh Panthic Tradition",
    authorPa: "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ ਅਤੇ ਪੰਥਕ ਪਰੰਪਰਾ",
    sourceRef: "Damdami Taksal Sundar Gutka · pp. 156–162",
    sourceRefPa: "ਦਮਦਮੀ ਟਕਸਾਲ ਸੁੰਦਰ ਗੁਟਕਾ · ਪੰਨਾ ੧੫੬–੧੬੨",
    historicalVariationsEn:
      "Opens with 'Tu Thakur Tum Peh Ardas' and Guru Gobind Singh Ji's Chandi Di Vaar invocation, followed by remembrance of Sikh Gurus, martyrs, and closing Dohra. Sundar Gutka editions mark situational invocation points (*).",
    historicalVariationsPa:
      "'ਤੂ ਠਾਕੁਰੁ ਤੁਮ ਪਹਿ ਅਰਦਾਸਿ', 'ਪ੍ਰਿਥਮ ਭਗੌਤੀ' ਅਤੇ ਸਿੱਖ ਇਤਿਹਾਸਕ ਅਰਦਾਸ, ਦਮਦਮੀ ਟਕਸਾਲ ਸੁੰਦਰ ਗੁਟਕਾ (ਪੰਨੇ ੧੫੬–੧੬੨) ਅਨੁਸਾਰ।",
    permittedSources: [
      {
        label: "SearchGurbani Ardas",
        url: "https://www.searchgurbani.com/baanis/ardas",
        note: "Bilingual Panthic prayer view",
      },
    ],
    keywords: ["ardas", "ardas sahib", "bhagauti"],
  },
  {
    baniId: 22,
    slot: "evening",
    titleEn: "Aarti (Dhanasari SGGS)",
    titlePa: "ਆਰਤੀ",
    authorEn: "Guru Nanak Dev Ji, Bhagat Ravidas Ji, Bhagat Sain Ji, Bhagat Kabir Ji & Bhagat Dhanna Ji",
    authorPa: "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਅਤੇ ਭਗਤ ਸਾਹਿਬਾਨ",
    sourceRef: "Sri Guru Granth Sahib Ji · Dhanasari (Sundar Gutka pp. 163–168)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਧਨਾਸਰੀ (ਪੰਨੇ ੧੬੩–੧੬੮)",
    historicalVariationsEn:
      "Canonical Sri Guru Granth Sahib Ji Aarti compilation opening with 'Gagan Mein Thaal Rav Chand Deepak Banai'. Some Hazur Sahib & Nihang gutkas append Dasam/Sarbloh Aarta verses alongside these Shabads.",
    historicalVariationsPa:
      "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਦੇ 'ਗਗਨ ਮੈ ਥਾਲੁ' ਅਤੇ ਭਗਤ ਬਾਣੀ ਸ਼ਬਦਾਂ ਸਮੇਤ ਆਰਤੀ ਸੰਗ੍ਰਹਿ।",
    permittedSources: [
      {
        label: "SriGranth Ang 13 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=13",
        note: "Canonical Sohila / Aarti Ang 13",
      },
    ],
    keywords: ["aarti", "gagan mein thaal"],
  },
  {
    baniId: 1001,
    slot: "night",
    titleEn: "Rakhiya De Shabad",
    titlePa: "ਰੱਖਿਆ ਦੇ ਸ਼ਬਦ",
    authorEn: "Guru Arjan Dev Ji",
    authorPa: "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Sundar Gutka pp. 169–171",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਪੰਨੇ ੧੬੯–੧੭੧",
    historicalVariationsEn:
      "Protective Shabads compiled in Damdami Taksal & classical Sundar Gutkas prior to Kirtan Sohila at night rest.",
    historicalVariationsPa:
      "ਰਾਤ ਦੇ ਨਿਤਨੇਮ (ਕੀਰਤਨ ਸੋਹਿਲਾ) ਤੋਂ ਪਹਿਲਾਂ ਪੜ੍ਹੇ ਜਾਣ ਵਾਲੇ ਰੱਖਿਆ ਦੇ ਸ਼ਬਦ।",
    permittedSources: [],
    keywords: ["rakhiya de shabad", "rakhya de shabad"],
  },
  {
    baniId: 27,
    slot: "extended",
    titleEn: "Barah Maha Majh",
    titlePa: "ਬਾਰਹ ਮਾਹਾ ਮਾਂਝ",
    authorEn: "Guru Arjan Dev Ji",
    authorPa: "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Majh, Ang 133–136 (Sundar Gutka pp. 101–110)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਮਾਝ, ਅੰਗ ੧੩੩–੧੩੬",
    historicalVariationsEn:
      "Twelve months (Chet through Phagun) devotional composition in Raag Majh read traditionally on Sangrand (the start of each Nanakshahi/solar month).",
    historicalVariationsPa:
      "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ ਰਚਿਤ ਬਾਰਹ ਮਾਹਾ ਮਾਂਝ (ਅੰਗ ੧੩੩–੧੩੬), ਸੰਗਰਾਂਦ ਅਤੇ ਨਿਤ-ਅਧਿਐਨ ਲਈ।",
    permittedSources: [
      {
        label: "SriGranth Ang 133 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=133",
        note: "Canonical Raag Majh Ang 133",
      },
    ],
    keywords: ["barah maha", "barah maha majh", "sangrand"],
  },
  {
    baniId: 5,
    slot: "extended",
    titleEn: "Shabad Hazare Patshahi 10",
    titlePa: "ਸ਼ਬਦ ਹਜ਼ਾਰੇ ਪਾਤਸ਼ਾਹੀ ੧੦",
    authorEn: "Guru Gobind Singh Ji",
    authorPa: "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ",
    sourceRef: "Sri Dasam Granth Sahib · Sundar Gutka pp. 111–119",
    sourceRefPa: "ਸ੍ਰੀ ਦਸਮ ਗ੍ਰੰਥ ਸਾਹਿਬ · ਪੰਨੇ ੧੧੧–੧੧੯",
    historicalVariationsEn:
      "Collection of hymns in Ramkali, Sorath, Kalyan, Tilang, Bilawal, Devgandhari & Khayal (including 'Mittar Pyare Nu Haal Muridan Da Kehna').",
    historicalVariationsPa:
      "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ ਦੇ ਵੱਖ-ਵੱਖ ਰਾਗਾਂ ਵਿੱਚ ਸ਼ਬਦ ('ਮਿਤ੍ਰ ਪਿਆਰੇ ਨੂੰ ਹਾਲੁ ਮੁਰੀਦਾਂ ਦਾ ਕਹਿਣਾ' ਸਮੇਤ)।",
    permittedSources: [
      {
        label: "SearchGurbani Shabad Hazare 10",
        url: "https://www.searchgurbani.com/baanis/shabad-hazare-paatishahi-10",
        note: "Annotated Dasam Bani text",
      },
    ],
    keywords: ["shabad hazare 10", "mittar pyare nu", "mitr pyare"],
  },
  {
    baniId: 7,
    slot: "extended",
    titleEn: "Savaiye (Deenan Ki Pritpal)",
    titlePa: "ਸਵੱਯੇ ਦੀਨਨ",
    authorEn: "Guru Gobind Singh Ji",
    authorPa: "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ",
    sourceRef: "Akal Ustat · Sri Dasam Granth (Sundar Gutka pp. 120–123)",
    sourceRefPa: "ਅਕਾਲ ਉਸਤਤਿ · ਸ੍ਰੀ ਦਸਮ ਗ੍ਰੰਥ (ਪੰਨੇ ੧੨੦–੧੨੩)",
    historicalVariationsEn:
      "Deenan Ki Pritpal Kare Nita Pratpan Praanpal Karega — read in Damdami Taksal and Nihang Singh morning/extended Nitnem compilations.",
    historicalVariationsPa:
      "'ਦੀਨਨ ਕੀ ਪ੍ਰਿਤਪਾਲ ਕਰੇ' ਸਵੱਯੇ, ਸੁੰਦਰ ਗੁਟਕਾ (ਪੰਨੇ ੧੨੦–੧੨੩)।",
    permittedSources: [],
    keywords: ["savaiye deenan", "deenan ki pritpal"],
  },
  {
    baniId: 33,
    slot: "extended",
    titleEn: "Bavan Akhri",
    titlePa: "ਬਾਵਨ ਅਖਰੀ",
    authorEn: "Guru Arjan Dev Ji",
    authorPa: "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Gauri, Ang 250–262 (pp. 177–211)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਗਉੜੀ, ਅੰਗ ੨੫੦–੨੬੨",
    historicalVariationsEn:
      "55 Pauris with opening Saloks structured as an acrostic on the Gurmukhi/Devanagari syllabary, preceding Sukhmani Sahib in Raag Gauri.",
    historicalVariationsPa:
      "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ ਰਚਿਤ ੫੫ ਪਉੜੀਆਂ ਅਤੇ ਸਲੋਕ (ਅੰਗ ੨੫੦–੨੬੨)।",
    permittedSources: [
      {
        label: "SriGranth Ang 250 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=250",
        note: "Canonical Raag Gauri Ang 250",
      },
    ],
    keywords: ["bavan akhri", "bawan akhri"],
  },
  {
    baniId: 35,
    slot: "extended",
    titleEn: "Dakhni Oankar",
    titlePa: "ਦਖਣੀ ਓਅੰਕਾਰੁ",
    authorEn: "Guru Nanak Dev Ji",
    authorPa: "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Ramkali, Ang 929–938 (pp. 362–384)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਰਾਮਕਲੀ, ਅੰਗ ੯੨੯–੯੩੮",
    historicalVariationsEn:
      "54 stanzas in Raag Ramkali Mahalla 1 Dakhni Oankar, preceding Sidh Gosht.",
    historicalVariationsPa:
      "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਰਚਿਤ ਦਖਣੀ ਓਅੰਕਾਰੁ (੫੪ ਪਦੇ, ਅੰਗ ੯੨੯–੯੩੮)।",
    permittedSources: [
      {
        label: "SriGranth Ang 929 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=929",
        note: "Canonical Raag Ramkali Ang 929",
      },
    ],
    keywords: ["dakhni oankar", "oankar"],
  },
  {
    baniId: 34,
    slot: "extended",
    titleEn: "Sidh Gosht",
    titlePa: "ਸਿਧ ਗੋਸਟਿ",
    authorEn: "Guru Nanak Dev Ji",
    authorPa: "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Ramkali, Ang 938–946 (pp. 385–409)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਰਾਮਕਲੀ, ਅੰਗ ੯੩੮–੯੪੬",
    historicalVariationsEn:
      "73 stanzas recording Guru Nanak Dev Ji's spiritual dialogue with Siddha yogis on Grihasth, Shabad Guru, and inner detachment.",
    historicalVariationsPa:
      "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਅਤੇ ਸਿੱਧਾਂ ਦਰਮਿਆਨ ਅਧਿਆਤਮਿਕ ਸੰਵਾਦ (੭੩ ਪਦੇ, ਅੰਗ ੯੩੮–੯੪੬)।",
    permittedSources: [
      {
        label: "SriGranth Ang 938 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=938",
        note: "Canonical Raag Ramkali Ang 938",
      },
    ],
    keywords: ["sidh gosht", "sidh gost"],
  },
  {
    baniId: 101,
    slot: "extended",
    titleEn: "Ramkali Ki Vaar (Rai Balwand & Satta)",
    titlePa: "ਰਾਮਕਲੀ ਕੀ ਵਾਰ",
    authorEn: "Bhai Satta Ji & Bhai Balwand Ji",
    authorPa: "ਭਾਈ ਸੱਤਾ ਜੀ ਅਤੇ ਭਾਈ ਬਲਵੰਡ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Ang 966–968 (Sundar Gutka pp. 410–416)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਅੰਗ ੯੬੬–੯੬੮",
    historicalVariationsEn:
      "8 Pauris celebrating the unbroken Light of Guruship from Guru Nanak Dev Ji through Guru Arjan Dev Ji.",
    historicalVariationsPa:
      "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਤੋਂ ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ ਤੱਕ ਗੁਰ-ਜੋਤਿ ਦੀ ਮਹਿਮਾ (ਅੰਗ ੯੬੬–੯੬੮)।",
    permittedSources: [
      {
        label: "SriGranth Ang 966 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=966",
        note: "Canonical Ramkali Ki Vaar Ang 966",
      },
    ],
    keywords: ["ramkali ki vaar", "balwand", "satta"],
  },
  {
    baniId: 104,
    slot: "extended",
    titleEn: "Basant Ki Vaar",
    titlePa: "ਬਸੰਤ ਕੀ ਵਾਰ",
    authorEn: "Guru Arjan Dev Ji",
    authorPa: "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Basant, Ang 1193 (pp. 417–418)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਬਸੰਤ, ਅੰਗ ੧੧੯੩",
    historicalVariationsEn:
      "3 concise Pauris in Raag Basant Mahalla 5 ('Har Ka Naam Dhyaye Kai Hohu Harial Bhai').",
    historicalVariationsPa:
      "ਗੁਰੂ ਅਰਜਨ ਦੇਵ ਜੀ ਦੀ ਬਸੰਤ ਕੀ ਵਾਰ (੩ ਪਉੜੀਆਂ, ਅੰਗ ੧੧੯੩)।",
    permittedSources: [
      {
        label: "SriGranth Ang 1193 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=1193",
        note: "Canonical Raag Basant Ang 1193",
      },
    ],
    keywords: ["basant ki vaar"],
  },
  {
    baniId: 1002,
    slot: "extended",
    titleEn: "Barah Maha Tukhari",
    titlePa: "ਬਾਰਹ ਮਾਹਾ ਤੁਖਾਰੀ",
    authorEn: "Guru Nanak Dev Ji",
    authorPa: "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Tukhari, Ang 1107–1110 (pp. 419–427)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਤੁਖਾਰੀ, ਅੰਗ ੧੧੦੭–੧੧੧੦",
    historicalVariationsEn:
      "Guru Nanak Dev Ji's classical seasonal composition in Raag Tukhari Chhant (17 stanzas).",
    historicalVariationsPa:
      "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਰਚਿਤ ਤੁਖਾਰੀ ਬਾਰਹ ਮਾਹਾ (ਅੰਗ ੧੧੦੭–੧੧੧੦)।",
    permittedSources: [
      {
        label: "SriGranth Ang 1107 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=1107",
        note: "Canonical Raag Tukhari Ang 1107",
      },
    ],
    keywords: ["barah maha tukhari", "tukhari"],
  },
  {
    baniId: 11,
    slot: "extended",
    titleEn: "Laavan (Anand Karaj)",
    titlePa: "ਲਾਵਾਂ",
    authorEn: "Guru Ram Das Ji",
    authorPa: "ਗੁਰੂ ਰਾਮਦਾਸ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Raag Suhi, Ang 773–774 (pp. 428–430)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਰਾਗੁ ਸੂਹੀ, ਅੰਗ ੭੭੩–੭੭੪",
    historicalVariationsEn:
      "Four hymns in Raag Suhi Chhant Mahalla 4 describing the four stages of the soul's union with Waheguru.",
    historicalVariationsPa:
      "ਗੁਰੂ ਰਾਮਦਾਸ ਜੀ ਰਚਿਤ ਰਾਗ ਸੂਹੀ ਵਿੱਚ ਚਾਰ ਲਾਵਾਂ (ਅੰਗ ੭੭੩–੭੭੪)।",
    permittedSources: [
      {
        label: "SriGranth Ang 773 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=773",
        note: "Canonical Raag Suhi Ang 773",
      },
    ],
    keywords: ["laavan", "lavan"],
  },
  {
    baniId: 13,
    slot: "extended",
    titleEn: "Chandi Di Vaar",
    titlePa: "ਚੰਡੀ ਦੀ ਵਾਰ",
    authorEn: "Guru Gobind Singh Ji",
    authorPa: "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ",
    sourceRef: "Sri Dasam Granth Sahib · Sundar Gutka pp. 441–470",
    sourceRefPa: "ਸ੍ਰੀ ਦਸਮ ਗ੍ਰੰਥ ਸਾਹਿਬ · ਪੰਨੇ ੪੪੧–੪੭੦",
    historicalVariationsEn:
      "55 Pauris in Punjabi martial Vaar meter ('Pritham Bhagauti Simar Kai Gur Nanak Layi Dhyaye').",
    historicalVariationsPa:
      "ਗੁਰੂ ਗੋਬਿੰਦ ਸਿੰਘ ਜੀ ਰਚਿਤ ੫੫ ਪਉੜੀਆਂ ਦੀ ਬੀਰ-ਰਸੀ ਵਾਰ (ਪੰਨੇ ੪੪੧–੪੭੦)।",
    permittedSources: [
      {
        label: "SearchGurbani Chandi Di Vaar",
        url: "https://www.searchgurbani.com/baanis/chandi-di-vaar",
        note: "Complete 55-Pauri text",
      },
    ],
    keywords: ["chandi di vaar", "var sri bhagauti"],
  },
  {
    baniId: 38,
    slot: "extended",
    titleEn: "Raag Mala",
    titlePa: "ਰਾਗ ਮਾਲਾ",
    authorEn: "Sri Guru Granth Sahib Ji Closing Index",
    authorPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ",
    sourceRef: "Sri Guru Granth Sahib Ji · Ang 1429–1430 (Sundar Gutka pp. 471–474)",
    sourceRefPa: "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ · ਅੰਗ ੧੪੨੯–੧੪੩੦",
    historicalVariationsEn:
      "Traditional classical Raag classification index closing the Damdama Sahib recension of Sri Guru Granth Sahib Ji on Ang 1429–1430.",
    historicalVariationsPa:
      "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਦੇ ਅੰਤ (ਅੰਗ ੧੪੨੯–੧੪੩੦) ਉੱਤੇ ਦਰਜ ਰਾਗ ਮਾਲਾ; ਇਸ ਬਾਰੇ ਇਤਿਹਾਸਕ ਵਿਦਵਾਨਾਂ ਵਿੱਚ ਚਰਚਾ ਦਰਜ ਹੈ।",
    permittedSources: [
      {
        label: "SriGranth Ang 1429 (SGGS)",
        url: "https://www.srigranth.org/servlet/gurbani.gurbani?Action=Page&Param=1429",
        note: "Canonical Ang 1429–1430 view",
      },
    ],
    keywords: ["raag mala", "ragmala"],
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
