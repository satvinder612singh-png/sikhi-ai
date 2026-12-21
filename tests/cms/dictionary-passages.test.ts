import { describe, expect, it } from "vitest";
import { passages, sourcesFor, studyPaths, totalHits } from "@/lib/dictionary-passages";
import { searchStudyWords } from "@/lib/dictionary-search";

describe("Dictionary print and digital references", () => {
  it("uses existing entries and retains each exact form", () => {
    for (const p of studyPaths) expect(searchStudyWords(p.forms[0])[0].id).toBe(p.id);
    expect(studyPaths.map((p) => totalHits(passages[p.forms[0]]))).toEqual([5, 4, 2, 7]);
    expect(passages["ਸਿਮਰਨੁ"].map((p) => [p.id, p.ang, p.row, p.line])).toEqual([
      ["AGJR", 262, 25, 16],
      ["EJU0", 263, 2, 1],
      ["RCH9", 263, 18, 11],
      ["9XQ5", 263, 24, 15],
      ["09SC", 263, 29, 18],
    ]);
    expect(passages["ਸਿਮਰਨ"].map((p) => p.id)).toEqual(["Q6B1", "HRC3", "CK6D"]);
    expect(passages["ਸਿਮਰਨਿ"].every((p) => p.digital && !p.row)).toBe(true);
    expect([262, 263].map((ang) => totalHits(passages["ਸਿਮਰਨਿ"].filter((x) => x.ang === ang)))).toEqual([
      15, 18,
    ]);
  });
  it("distinguishes headings, repeated tokens and words with different initial vowels", () => {
    expect(passages["ਅਨੰਦੁ"].filter((p) => p.kind === "heading").map((p) => p.id)).toEqual(["LTKA"]);
    expect(totalHits(passages["ਆਨੰਦੁ"])).toBe(5);
    expect(passages["ਆਨੰਦੁ"].find((p) => p.id === "ZDQR")?.count).toBe(3);
    for (const key of ["ਆਨੰਦੁ", "ਅਨੰਦੁ"])
      expect(passages[key].find((p) => p.id === "G2W5")?.count).toBe(1);
  });
  it("keeps source URLs tied to each reference", () => {
    for (const ref of Object.values(passages).flat()) {
      const src = sourcesFor(ref);
      expect(src.primary).toContain("/" + ref.id.slice(0, 2) + "/" + ref.id + ".toml");
      expect(src.compare).toContain("Param=" + ref.ang);
      expect(src.print).toContain("#page=" + src.page);
    }
    expect(sourcesFor(passages["ਅਨੰਦੁ"][0])).toMatchObject({ volume: 3, page: 393 });
  });
});
