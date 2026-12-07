/**
 * Learn Sikhi study glosses and reading references. Dictionary source leads
 * require edition-level editorial review before being quoted or attributed as definitions.
 */

export interface GurbaniOccurrenceRef {
  ang: number;
}

export interface GurbaniDictionaryEntry {
  id: string;
  gurmukhi: string;
  normalizedGurmukhi: string;
  transliteration: string;
  ipaPronunciation: string;
  partOfSpeech: string;
  grammaticalForm: string;
  englishShort: string;
  punjabiShort: string;
  contextualGurbaniMeaning: string;
  scholarlyNotes: {
    sourceTitle: string;
    author: string;
  }[];
  occurrences: GurbaniOccurrenceRef[];
}

/**
 * Learn Sikhi study glosses and reading references. Dictionary source leads
 * require edition-level editorial review before being quoted or attributed as definitions.
 */
export function normalizeGurmukhiLookupToken(raw: string): string {
  return raw
    .replace(/[॥।,;:.?!'"()\[\]0-9੦-੯]/g, "")
    .trim();
}

export function stripTerminalMatraForStem(word: string): string {
  return normalizeGurmukhiLookupToken(word).replace(/[\u0A3F\u0A41\u0A42\u0A47]$/u, "");
}

export const GURBANI_DICTIONARY_ENTRIES: GurbaniDictionaryEntry[] = [
  {
    id: "dict-ik-oankaar",
    gurmukhi: "ੴ",
    normalizedGurmukhi: "ੴ",
    transliteration: "Ik Oankaar",
    ipaPronunciation: "ɪk oəŋkɑɾ",
    partOfSpeech: "Theological Compound",
    grammaticalForm: "Numeral 1 + Oora with open-end Kar (ੴ)",
    englishShort: "One Universal Creative Being",
    punjabiShort: "ਇੱਕ ਅਕਾਲ ਪੁਰਖ ਜੋ ਸਭ ਥਾਂ ਵਿਆਪਕ ਹੈ",
    contextualGurbaniMeaning:
      "Opens the Mool Mantar of Sri Guru Granth Sahib Ji (Ang 1), grounding every Sikh composition in radical oneness beyond sectarian or idolatrous plurality.",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [{ ang: 1 }],
  },
  {
    id: "dict-sat",
    gurmukhi: "ਸਤਿ",
    normalizedGurmukhi: "ਸਤਿ",
    transliteration: "Sat(i)",
    ipaPronunciation: "sət̪",
    partOfSpeech: "Noun / Adjective",
    grammaticalForm: "Singular nominative masculine with Sihari (ਤ ਨੂੰ ਸਿਹਾਰੀ)",
    englishShort: "Eternal Existence, Truth, Ever-Present Reality",
    punjabiShort: "ਸਦਾ ਹੋਂਦ ਵਾਲਾ, ਅਟੱਲ ਸੱਚ",
    contextualGurbaniMeaning:
      "In 'Sat Naam', it conveys that the Divine reality is eternally existent rather than merely spoken factual truthfulness.",
    scholarlyNotes: [
      {
        sourceTitle: "Gurbani Viyakaran",
        author: "Prof. Sahib Singh",
      },
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [{ ang: 1 }],
  },
  {
    id: "dict-naam",
    gurmukhi: "ਨਾਮੁ",
    normalizedGurmukhi: "ਨਾਮੁ",
    transliteration: "Naam(u)",
    ipaPronunciation: "nɑm",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Nominative singular ending with Aunkar (ਮੁ)",
    englishShort: "Divine Immanent Essence, Realised Presence",
    punjabiShort: "ਪ੍ਰਭੂ ਦੀ ਹੋਂਦ, ਗੁਣ ਅਤੇ ਯਾਦ",
    contextualGurbaniMeaning:
      "More than a mere verbal syllable, 'Naam' denotes living attunement with divine truth and creation.",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [],
  },
  {
    id: "dict-hukam",
    gurmukhi: "ਹੁਕਮੁ",
    normalizedGurmukhi: "ਹੁਕਮੁ",
    transliteration: "Hukam(u)",
    ipaPronunciation: "hʊkəm",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Arabic loan-stem adapted in Gurbani with Aunkar (ਮੁ) for singular nominative; 'ਹੁਕਮੀ' = instrumental/possessive",
    englishShort: "Cosmic Order, Divine Will, Ordinance",
    punjabiShort: "ਰੱਬੀ ਨਿਯਮ, ਰਜ਼ਾ, ਕਾਇਨਾਤੀ ਵਿਧਾਨ",
    contextualGurbaniMeaning:
      "Knowing and aligning one's ego ('haumai') with Hukam dissolves alienation (Japji Sahib Pauri 1–2).",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [{ ang: 1 }],
  },
  {
    id: "dict-rajai",
    gurmukhi: "ਰਜਾਈ",
    normalizedGurmukhi: "ਰਜਾਈ",
    transliteration: "Rajaaee",
    ipaPronunciation: "ɾəd͡ʒɑi",
    partOfSpeech: "Noun / Attribute",
    grammaticalForm: "Possessive / relational form of 'Raza' (ਰਜ਼ਾ)",
    englishShort: "Owner of Divine Pleasure/Will; Living in Acceptance",
    punjabiShort: "ਰਜ਼ਾ ਦਾ ਮਾਲਕ ਪ੍ਰਭੂ / ਭਾਣੇ ਵਾਲਾ",
    contextualGurbaniMeaning:
      "Paired with 'Hukam(i)' in Pauri 1 to teach loving alignment rather than fearful submission.",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [{ ang: 1 }],
  },
  {
    id: "dict-nadar",
    gurmukhi: "ਨਦਰਿ",
    normalizedGurmukhi: "ਨਦਰਿ",
    transliteration: "Nadar(i)",
    ipaPronunciation: "nəd̪əɾ",
    partOfSpeech: "Noun (Feminine Singular)",
    grammaticalForm: "Feminine noun ending with short Sihari (ਰਿ)",
    englishShort: "Gracious Glance, Compassionate Bestowal",
    punjabiShort: "ਮਿਹਰ ਦੀ ਨਿਗ੍ਹਾ, ਕਿਰਪਾ ਦ੍ਰਿਸ਼ਟੀ",
    contextualGurbaniMeaning:
      "Balances human effort ('Karam') with unearned grace ('Nadar') in Japji Sahib Pauri 4 & 38.",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [{ ang: 2 }],
  },
  {
    id: "dict-gurprasad",
    gurmukhi: "ਗੁਰਪ੍ਰਸਾਦਿ",
    normalizedGurmukhi: "ਗੁਰਪ੍ਰਸਾਦਿ",
    transliteration: "Gur Prasaad(i)",
    ipaPronunciation: "ɡʊɾ pɾəsɑd̪",
    partOfSpeech: "Compound Noun",
    grammaticalForm: "Genitive-locative Sihari ending: 'ਗੁਰ (ਦੇ) ਪ੍ਰਸਾਦਿ (ਨਾਲ)'",
    englishShort: "By the Guru's Grace",
    punjabiShort: "ਸਤਿਗੁਰੂ ਦੀ ਕਿਰਪਾ (ਬਖ਼ਸ਼ਿਸ਼) ਨਾਲ",
    contextualGurbaniMeaning:
      "Concludes the Mool Mantar, clarifying how the Formless One becomes realised by the seeker.",
    scholarlyNotes: [
      {
        sourceTitle: "Gurbani Viyakaran",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [{ ang: 1 }],
  },
  {
    id: "dict-nirbhau",
    gurmukhi: "ਨਿਰਭਉ",
    normalizedGurmukhi: "ਨਿਰਭਉ",
    transliteration: "Nirbhau",
    ipaPronunciation: "nɪɾbʰəʊ",
    partOfSpeech: "Compound Adjective",
    grammaticalForm: "Prefix 'ਨਿਰ' (without) + 'ਭਉ' (fear, masculine)",
    englishShort: "Fearless, Beyond Fear",
    punjabiShort: "ਡਰ ਤੋਂ ਰਹਿਤ",
    contextualGurbaniMeaning:
      "Core moral foundation of Sant-Sipahi courage articulated in Guru Tegh Bahadur Ji's Saloks as well.",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [{ ang: 1 }],
  },
  {
    id: "dict-nirvair",
    gurmukhi: "ਨਿਰਵੈਰੁ",
    normalizedGurmukhi: "ਨਿਰਵੈਰੁ",
    transliteration: "Nirvair(u)",
    ipaPronunciation: "nɪɾʋæɾ",
    partOfSpeech: "Compound Adjective",
    grammaticalForm: "Prefix 'ਨਿਰ' (free from) + 'ਵੈਰੁ' (animosity, Aunkar masculine)",
    englishShort: "Without Enmity or Hatred",
    punjabiShort: "ਕਿਸੇ ਨਾਲ ਵੈਰ ਜਾਂ ਵਿਰੋਧ ਤੋਂ ਰਹਿਤ",
    contextualGurbaniMeaning:
      "Pairs strength ('Nirbhau') with compassion ('Nirvair'), separating fearless justice from hatred.",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [{ ang: 1299 }],
  },
  {
    id: "dict-akaal",
    gurmukhi: "ਅਕਾਲ",
    normalizedGurmukhi: "ਅਕਾਲ",
    transliteration: "Akaal",
    ipaPronunciation: "əkɑl",
    partOfSpeech: "Adjective / Noun",
    grammaticalForm: "Negative prefix 'ਅ' + 'ਕਾਲ' (time/death)",
    englishShort: "Timeless, Deathless, Beyond Chronological Decay",
    punjabiShort: "ਕਾਲ (ਸਮੇਂ ਅਤੇ ਮੌਤ) ਤੋਂ ਪਰੇ",
    contextualGurbaniMeaning:
      "Asserts that the Eternal One is never bound by birth-and-death cycles ('Akaal Moorat').",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [{ ang: 1 }],
  },
  {
    id: "dict-haumai",
    gurmukhi: "ਹਉਮੈ",
    normalizedGurmukhi: "ਹਉਮੈ",
    transliteration: "Haumai",
    ipaPronunciation: "ɦəʊmæ",
    partOfSpeech: "Noun (Feminine)",
    grammaticalForm: "Compound of 'ਹਉ' (I) + 'ਮੈ' (me / mine)",
    englishShort: "Ego-Centredness, Self-Conceit, Separate 'I-ness'",
    punjabiShort: "ਮੈਂ-ਮੇਰੀ ਦਾ ਭਰਮ, ਅਹੰਕਾਰ",
    contextualGurbaniMeaning:
      "Described in Asa Di Vaar (Ang 466) as both a deep spiritual malady ('diragh rog') and paradoxically containing its own remedy when surrendered into Hukam.",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [{ ang: 466 }],
  },
  {
    id: "dict-shabad",
    gurmukhi: "ਸਬਦੁ",
    normalizedGurmukhi: "ਸਬਦੁ",
    transliteration: "Shabad(u)",
    ipaPronunciation: "ʃəbəd̪",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Masculine singular nominative with Aunkar (ਦੁ)",
    englishShort: "The Guru's Word, Revealed Sound/Wisdom",
    punjabiShort: "ਗੁਰੂ ਦਾ ਉਪਦੇਸ਼, ਅਨਾਹਦ ਨਾਦ, ਗੁਰਬਾਣੀ",
    contextualGurbaniMeaning:
      "In Japji Sahib Pauri 38 & Sidh Gosht, the Shabad serves as the spiritual mint and true Guru uniting consciousness with Truth.",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [{ ang: 8 }],
  },
  {
    id: "dict-seva",
    gurmukhi: "ਸੇਵਾ",
    normalizedGurmukhi: "ਸੇਵਾ",
    transliteration: "Sevaa",
    ipaPronunciation: "seʋɑ",
    partOfSpeech: "Noun (Feminine)",
    grammaticalForm: "Invariable feminine singular stem",
    englishShort: "Selfless Service, Devotional Labour without Expectation",
    punjabiShort: "ਨਿਸ਼ਕਾਮ ਭਲਾਈ, ਖਿਦਮਤ, ਟਹਿਲ",
    contextualGurbaniMeaning:
      "Gurbani teaches authentic Seva is rendered without arrogance or transactional expectation ('Vich dunia sev kamaiai').",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [],
  },
  {
    id: "dict-simran",
    gurmukhi: "ਸਿਮਰਨੁ",
    normalizedGurmukhi: "ਸਿਮਰਨੁ",
    transliteration: "Simran(u)",
    ipaPronunciation: "sɪmɾən",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Nominal stem from 'smarana' (remembrance) with Aunkar",
    englishShort: "Loving Remembrance, Mindful Contemplation",
    punjabiShort: "ਪ੍ਰਭੂ ਦੀ ਸਹਿਜ ਯਾਦ ਅਤੇ ਚੇਤਨਾ",
    contextualGurbaniMeaning:
      "Integrates inner awareness with everyday ethical conduct across household and public life.",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [],
  },
  {
    id: "dict-anand",
    gurmukhi: "ਅਨੰਦੁ",
    normalizedGurmukhi: "ਅਨੰਦੁ",
    transliteration: "Anand(u)",
    ipaPronunciation: "ənənd̪",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Masculine singular with Aunkar (ਦੁ)",
    englishShort: "Equipoised Spiritual Bliss, Unshakable Joy",
    punjabiShort: "ਆਤਮਿਕ ਖੇੜਾ, ਸਹਿਜ ਅਵਸਥਾ",
    contextualGurbaniMeaning:
      "Recited daily in Morning Nitnem and at joyous Panthic gatherings.",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [{ ang: 917 }],
  },
  {
    id: "dict-sangat",
    gurmukhi: "ਸੰਗਤਿ",
    normalizedGurmukhi: "ਸੰਗਤਿ",
    transliteration: "Sangat(i)",
    ipaPronunciation: "səŋɡət̪",
    partOfSpeech: "Noun (Feminine Singular)",
    grammaticalForm: "Feminine singular noun with Sihari (ਤਿ)",
    englishShort: "Sacred Fellowship, Ethical Community of Seekers",
    punjabiShort: "ਸਾਧ-ਸੰਗਤ, ਸਤਿਸੰਗੀ ਭਾਈਚਾਰਾ",
    contextualGurbaniMeaning:
      "Sangat is where ego is refined through shared Kirtan, Vichaar, and mutual Seva.",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [{ ang: 1299 }],
  },
  {
    id: "dict-santokh",
    gurmukhi: "ਸੰਤੋਖੁ",
    normalizedGurmukhi: "ਸੰਤੋਖੁ",
    transliteration: "Santokh(u)",
    ipaPronunciation: "sənt̪okʰ",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Masculine singular noun with Aunkar (ਖੁ)",
    englishShort: "Contentment, Inner Sufficiency, Peace from Greed",
    punjabiShort: "ਸਬਰ, ਤ੍ਰਿਸ਼ਨਾ ਤੋਂ ਮੁਕਤੀ",
    contextualGurbaniMeaning:
      "In Japji Sahib Pauri 16 & Pauri 38, 'Santokh' acts as the moral anchor balancing honest effort with contentment.",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [],
  },
  {
    id: "dict-daya",
    gurmukhi: "ਦਇਆ",
    normalizedGurmukhi: "ਦਇਆ",
    transliteration: "Dayaa",
    ipaPronunciation: "d̪əiɑ",
    partOfSpeech: "Noun (Feminine)",
    grammaticalForm: "Feminine singular stem",
    englishShort: "Active Compassion, Mercy Toward All Life",
    punjabiShort: "ਦਯਾ, ਹਮਦਰਦੀ, ਜੀਵ ਦਇਆ",
    contextualGurbaniMeaning:
      "Compassion without justice weakens; justice without compassion hardens. Gurbani pairs Daya with Santokh and Bibek.",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [{ ang: 3 }],
  },
  {
    id: "dict-vichaar",
    gurmukhi: "ਵੀਚਾਰੁ",
    normalizedGurmukhi: "ਵੀਚਾਰੁ",
    transliteration: "Vichaar(u)",
    ipaPronunciation: "ʋit͡ʃɑɾ",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Masculine singular noun with Aunkar (ਰੁ)",
    englishShort: "Reflective Contemplation, Discriminating Inquiry",
    punjabiShort: "ਡੂੰਘੀ ਸੋਚ, ਗੁਰਮਤਿ ਚਿੰਤਨ",
    contextualGurbaniMeaning:
      "Appears in Asa Di Vaar and Japji Sahib to distinguish mechanical reading from transformative contemplation.",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [{ ang: 356 }],
  },
  {
    id: "dict-sach",
    gurmukhi: "ਸਚੁ",
    normalizedGurmukhi: "ਸਚੁ",
    transliteration: "Sach(u)",
    ipaPronunciation: "sət͡ʃ",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Masculine singular with Aunkar (ਚੁ)",
    englishShort: "Truth, Eternal Verity, Truthful Living",
    punjabiShort: "ਸੱਚ, ਅਟੱਲ ਹਕੀਕਤ, ਸਚਿਆਰ ਜੀਵਨ",
    contextualGurbaniMeaning:
      "Connects spiritual truth directly to ethical action: Truth is highest, yet higher still is truthful living (Ang 62).",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [{ ang: 62 }],
  },
  {
    id: "dict-bhana",
    gurmukhi: "ਭਾਣਾ",
    normalizedGurmukhi: "ਭਾਣਾ",
    transliteration: "Bhaanaa",
    ipaPronunciation: "bʰɑɳɑ",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Masculine singular ending in Kanna (ਣਾ)",
    englishShort: "Sweet Divine Will, Willing Acceptance",
    punjabiShort: "ਰੱਬੀ ਰਜ਼ਾ ਨੂੰ ਮਿੱਠਾ ਕਰਕੇ ਮੰਨਣਾ",
    contextualGurbaniMeaning:
      "Encourages resilience without bitterness by trusting the Creator's wisdom.",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [],
  },
  {
    id: "dict-kirat",
    gurmukhi: "ਕਿਰਤਿ",
    normalizedGurmukhi: "ਕਿਰਤਿ",
    transliteration: "Kirat(i)",
    ipaPronunciation: "kɪɾət̪",
    partOfSpeech: "Noun (Feminine Singular)",
    grammaticalForm: "Feminine singular noun ending with Sihari (ਤਿ)",
    englishShort: "Honest Livelihood, Action / Moral Earning",
    punjabiShort: "ਸੱਚੀ ਸੁੱਚੀ ਕਮਾਈ, ਉੱਦਮ",
    contextualGurbaniMeaning:
      "Gurbani celebrates dignified labour alongside sharing ('Ghal Khaye Kichh Hathhon De').",
    scholarlyNotes: [
      {
        sourceTitle: "Sri Guru Granth Sahib Darpan",
        author: "Prof. Sahib Singh",
      },
    ],
    occurrences: [],
  },
  {
    id: "dict-bibek",
    gurmukhi: "ਬਿਬੇਕੁ",
    normalizedGurmukhi: "ਬਿਬੇਕੁ",
    transliteration: "Bibek(u)",
    ipaPronunciation: "bɪbek",
    partOfSpeech: "Noun (Masculine Singular)",
    grammaticalForm: "Tadbhava form of 'viveka' with masculine Aunkar (ਕੁ)",
    englishShort: "Spiritual Discernment, Clear Discrimination",
    punjabiShort: "ਸੱਚ-ਝੂਠ ਦੀ ਪਰਖ ਕਰਨ ਵਾਲੀ ਸੂਝ",
    contextualGurbaniMeaning:
      "In Nitnem (Benti Chaupai / Anand Sahib / Shabad contexts), Bibek protects wisdom from superstition.",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [],
  },
  {
    id: "dict-ardaas",
    gurmukhi: "ਅਰਦਾਸਿ",
    normalizedGurmukhi: "ਅਰਦਾਸਿ",
    transliteration: "Ardaas(i)",
    ipaPronunciation: "əɾd̪ɑs",
    partOfSpeech: "Noun (Feminine Singular)",
    grammaticalForm: "Persian 'arz-dasht' adapted as feminine Sihari noun (ਸਿ)",
    englishShort: "Humble Supplication, Collective Prayer",
    punjabiShort: "ਨਿਮਰ ਬੇਨਤੀ, ਸਰਬੱਤ ਦੇ ਭਲੇ ਦੀ ਅਰਜੋਈ",
    contextualGurbaniMeaning:
      "Teaches approaching the Creator directly with humility rather than bargaining.",
    scholarlyNotes: [
      {
        sourceTitle: "Mahan Kosh",
        author: "Bhai Kahn Singh Nabha",
      },
    ],
    occurrences: [],
  },
];

export function findDictionaryEntryByWord(
  rawWord: string
): GurbaniDictionaryEntry | null {
  const clean = normalizeGurmukhiLookupToken(rawWord);
  if (!clean) return null;
  const stem = stripTerminalMatraForStem(clean);

  const exact = GURBANI_DICTIONARY_ENTRIES.find(
    (entry) =>
      entry.normalizedGurmukhi === clean ||
      entry.gurmukhi === clean ||
      entry.transliteration.toLowerCase() === clean.toLowerCase()
  );
  if (exact) return exact;

  return (
    GURBANI_DICTIONARY_ENTRIES.find(
      (entry) =>
        stripTerminalMatraForStem(entry.normalizedGurmukhi) === stem &&
        stem.length >= 2
    ) || null
  );
}
