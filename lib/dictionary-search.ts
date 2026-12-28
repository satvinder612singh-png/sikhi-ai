import { GURBANI_DICTIONARY_ENTRIES, normalizeGurmukhiLookupToken } from "./gurbani-dictionary";

// Search hints only. Never rewrite the word, its pronunciation or its gloss.
export const STUDY_NAMES: Record<string, string[]> = {
  "dict-ik-oankaar": ["ik onkar", "ek onkar", "ikonkar", "ik oankar", "ek oankaar", "onkar"],
  "dict-sat": ["sat", "satnam", "sati"],
  "dict-naam": ["nam", "ਨਾਮ"],
  "dict-hukam": ["hukum", "hukam", "ਹੁਕਮ"],
  "dict-rajai": ["rajai", "razai", "raza"],
  "dict-nadar": ["nadar", "nazar", "ਨਦਰ"],
  "dict-gurprasad": ["gurprasad", "gur prasad", "gurparsad", "gur parsad", "ਗੁਰ ਪ੍ਰਸਾਦਿ", "ਗੁਰਪ੍ਰਸਾਦ"],
  "dict-nirbhau": ["nirbhao", "nirbhai"],
  "dict-nirvair": ["nirvair", "nirvayr", "ਨਿਰਵੈਰ"],
  "dict-akaal": ["akal"],
  "dict-haumai": ["homai", "haume"],
  "dict-shabad": ["shabad", "sabad", "shabd", "sabd", "ਸਬਦ", "ਸ਼ਬਦ", "ਸ਼ਬਦੁ"],
  "dict-seva": ["seva", "sewa", "sewaa"],
  "dict-simran": ["simran", "ਸਿਮਰਨ"],
  "dict-anand": ["anand", "ਅਨੰਦ", "ਆਨੰਦ"],
  "dict-sangat": ["sangat", "sangati", "ਸੰਗਤ"],
  "dict-santokh": ["santokh", "ਸੰਤੋਖ"],
  "dict-daya": ["daya", "ਦਯਾ"],
  "dict-vichaar": ["vichar", "veechar", "vechar", "ਵਿਚਾਰ", "ਵੀਚਾਰ"],
  "dict-sach": ["sach", "ਸੱਚ", "ਸਚ"],
  "dict-bhana": ["bhana", "bhanna"],
  "dict-kirat": ["kirat", "ਕਿਰਤ"],
  "dict-bibek": ["bibek", "bebek", "vivek", "ਬਿਬੇਕ"],
  "dict-ardaas": ["ardas", "ardaas", "ਅਰਦਾਸ"],
};

const normalize = (value: string) => value.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

const index = GURBANI_DICTIONARY_ENTRIES.map((entry) => {
  const roman = normalize(entry.transliteration);
  const spellings = [
    normalize(entry.gurmukhi),
    roman,
    roman.replace(/[()]/g, ""),
    roman.replace(/\([a-z]+\)$/, ""),
    ...(STUDY_NAMES[entry.id] ?? []).map(normalize),
  ];
  return {
    entry,
    spellings,
    meanings: [
      entry.englishShort,
      entry.punjabiShort,
      entry.grammaticalForm,
      entry.contextualGurbaniMeaning,
    ].map(normalize),
  };
});

export function searchStudyWords(raw: string) {
  const query = normalize(normalizeGurmukhiLookupToken(raw));
  if (!query) return GURBANI_DICTIONARY_ENTRIES;
  return index
    .map(({ entry, spellings, meanings }) => {
      const rank = spellings.includes(query)
        ? 0
        : spellings.some((s) => s.startsWith(query))
          ? 1
          : spellings.some((s) => s.includes(query))
            ? 2
            : meanings.some((s) => s.includes(query))
              ? 3
              : -1;
      return { entry, rank };
    })
    .filter((hit) => hit.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((hit) => hit.entry);
}
