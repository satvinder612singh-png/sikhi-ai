import { describe, expect, it, vi } from "vitest";
import { lookupGurbani, parseGurbaniRequest, stripAiGurbani } from "@/lib/gurbani-question";
import { looksLikeGurbani } from "@/lib/learning-content";

// Synthetic BaniDB-shaped responses: the structure matters here, not the text.
const verse = (gurmukhi: string, pageNo: number, extra: Record<string, unknown> = {}) => ({
  verse: { unicode: gurmukhi },
  pageNo,
  shabadId: 7,
  translation: { en: { ms: "Synthetic translation." } },
  ...extra,
});

describe("finding a Gurbani reference in a question", () => {
  it.each([
    ["What does Ang 1430 say?", 1430],
    ["explain ang 2 please", 2],
    ["What is on page 594 of SGGS?", 594],
    ["SGGS 917 Anand Sahib", 917],
    ["ਅੰਗ ੧੨ ਬਾਰੇ ਦੱਸੋ", 12],
  ])("%s → Ang %i", (q, ang) => expect(parseGurbaniRequest(q)).toEqual({ kind: "ang", ang }));

  it("ignores numbers that are not Angs", () => {
    expect(parseGurbaniRequest("What happened in 1699?")).toBeNull();
    expect(parseGurbaniRequest("Ang 1500")).toBeNull();
    expect(parseGurbaniRequest("What is Hukam?")).toBeNull();
  });

  it("treats three or more Gurmukhi words as a line to look up", () => {
    expect(parseGurbaniRequest("What does ਸਿੰਥੈਟਿਕ ਪਰੀਖਿਆ ਪੰਗਤੀ ॥੧॥ mean?")).toEqual({ kind: "passage", text: "ਸਿੰਥੈਟਿਕ ਪਰੀਖਿਆ ਪੰਗਤੀ" });
    expect(parseGurbaniRequest("What is ਹੁਕਮ?")).toBeNull();
  });
});

describe("looking up the exact lines", () => {
  it("an Ang question returns only lines from that Ang, with the translator credited", async () => {
    const fetchJson = vi.fn(async () => ({ page: [verse("ਸਿੰਥੈਟਿਕ ਇਕ", 5), verse("ਸਿੰਥੈਟਿਕ ਦੋ", 6)] }));
    const r = await lookupGurbani({ kind: "ang", ang: 5 }, fetchJson);
    expect(fetchJson).toHaveBeenCalledWith("https://api.banidb.com/v2/angs/5", 6000);
    expect(r).toMatchObject({ found: true, ang: 5, readerUrl: "/granths?ang=5" });
    expect(r.found && r.lines).toEqual([expect.objectContaining({ gurmukhi: "ਸਿੰਥੈਟਿਕ ਇਕ", translationSource: "Bhai Manmohan Singh" })]);
  });

  it("says plainly when BaniDB cannot be reached, instead of inventing text", async () => {
    const r = await lookupGurbani({ kind: "ang", ang: 9 }, async () => null);
    expect(r).toEqual({ found: false, kind: "ang", ang: 9, reason: "unavailable" });
  });

  it("a quoted line is accepted only when BaniDB returns a line that contains its words", async () => {
    const fetchJson = vi.fn(async (url: string) =>
      url.includes("searchtype=2")
        ? { verses: [verse("ਹੋਰ ਕੋਈ ਪੰਗਤੀ", 40), verse("ਸਿੰਥੈਟਿਕ ਪਰੀਖਿਆ ਪੰਗਤੀ ॥੧॥", 41)] }
        : { verses: [] }
    );
    const r = await lookupGurbani({ kind: "passage", text: "ਸਿੰਥੈਟਿਕ ਪਰੀਖਿਆ ਪੰਗਤੀ" }, fetchJson);
    expect(r).toMatchObject({ found: true, kind: "passage", ang: 41 });
    expect(r.found && r.lines.map((l) => l.gurmukhi)).toEqual(["ਸਿੰਥੈਟਿਕ ਪਰੀਖਿਆ ਪੰਗਤੀ ॥੧॥"]);

    const none = await lookupGurbani({ kind: "passage", text: "ਬਿਲਕੁਲ ਵੱਖਰੇ ਸ਼ਬਦ" }, fetchJson);
    expect(none).toEqual({ found: false, kind: "passage", reason: "not-found" });
  });
});

describe("removing Gurbani the AI wrote itself", () => {
  it("keeps the English explanation and drops verse", () => {
    const ai = "The opening line teaches oneness.\n\nਸਿੰਥੈਟਿਕ ਪੰਗਤੀ ਇਕ ਦੋ ॥੧॥\n\nIt is read at dawn.";
    expect(stripAiGurbani(ai, looksLikeGurbani)).toBe("The opening line teaches oneness.\n\nIt is read at dawn.");
  });
  it("keeps Punjabi terms that are not quotations", () => {
    const ai = "The word ਹੁਕਮ means divine order, and ਰਹਾਉ marks the central line.";
    expect(stripAiGurbani(ai, looksLikeGurbani)).toBe(ai);
  });
  it("removes an inline quotation in Gurbani spelling", () => {
    const ai = "Guru Ji says \"ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ\" at the start.";
    expect(stripAiGurbani(ai, looksLikeGurbani)).toBe("Guru Ji says at the start.");
  });
});
