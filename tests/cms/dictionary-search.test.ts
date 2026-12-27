import { describe, expect, it } from "vitest";
import { GURBANI_DICTIONARY_ENTRIES } from "@/lib/gurbani-dictionary";
import { searchStudyWords } from "@/lib/dictionary-search";

describe("Study word search", () => {
  it("returns the original entries and puts exact forms first", () => {
    expect(searchStudyWords("   ")).toEqual(GURBANI_DICTIONARY_ENTRIES);
    for (const entry of GURBANI_DICTIONARY_ENTRIES) {
      expect(searchStudyWords(entry.gurmukhi)[0]).toBe(entry);
      expect(searchStudyWords(entry.transliteration)[0]).toBe(entry);
    }
  });
  it("allows Roman aliases and short meanings without inventing references", () => {
    for (const text of [" seva ", "SeWa", "Sevaa", "Sewaa", "ਸੇਵਾ", "selfless service", "ਖਿਦਮਤ"]) {
      const result = searchStudyWords(text)[0];
      expect(result.gurmukhi).toBe("ਸੇਵਾ");
      expect(result.occurrences).toEqual([]);
    }
    for (const text of ["naam", "naamu", "Naam(u)"])
      expect(searchStudyWords(text)[0].gurmukhi).toBe("ਨਾਮੁ");
    expect(searchStudyWords("ਨਾਮੂ").some((e) => e.gurmukhi === "ਨਾਮੁ")).toBe(false);
    // Everyday spellings, in both scripts.
    for (const [text, word] of [["ਸ਼ਬਦ", "ਸਬਦੁ"], ["ਵਿਚਾਰ", "ਵੀਚਾਰੁ"], ["ardas", "ਅਰਦਾਸਿ"], ["vichar", "ਵੀਚਾਰੁ"], ["bhana", "ਭਾਣਾ"], ["akal", "ਅਕਾਲ"], ["hukum", "ਹੁਕਮੁ"], ["nam", "ਨਾਮੁ"], ["ik onkar", "ੴ"], ["ਨਾਮ", "ਨਾਮੁ"]])
      expect(searchStudyWords(text)[0]?.gurmukhi, text).toBe(word);
    expect(searchStudyWords("not an entry")).toEqual([]);
  });
});
