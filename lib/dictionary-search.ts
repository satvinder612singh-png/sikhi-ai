import { GURBANI_DICTIONARY_ENTRIES, normalizeGurmukhiLookupToken } from "./gurbani-dictionary";

// Search hints only. Never rewrite the word, its pronunciation or its gloss.
const aliases: Record<string, string[]> = {
  "dict-seva": ["seva", "sewa", "sewaa"],
};

const normalize = (value: string) => value.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

const index = GURBANI_DICTIONARY_ENTRIES.map((entry) => {
  const roman = normalize(entry.transliteration);
  const spellings = [
    normalize(entry.gurmukhi),
    roman,
    roman.replace(/[()]/g, ""),
    roman.replace(/\([a-z]+\)$/, ""),
    ...(aliases[entry.id] ?? []),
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
