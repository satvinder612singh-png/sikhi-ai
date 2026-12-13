import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  approveForPublishing,
  assembleQuiz,
  findDuplicates,
  gurbaniSignal,
  publicLearningItems,
  validateLearningItem,
  type LearningItem,
} from "@/lib/learning-content";

const good = (over: Record<string, unknown> = {}) => ({
  id: "quiz-sample-one",
  kind: "quiz",
  category: "Test",
  difficulty: "beginner",
  language: "en",
  question: "Which option is the correct synthetic answer?",
  options: ["Right", "Wrong"],
  correctIndex: 0,
  explanation: "Because this is synthetic test data.",
  sources: [{ title: "Synthetic", url: "https://example.org/a", accessed: "2026-12-11", supports: "Nothing real" }],
  verification: { status: "unverified" },
  published: false,
  ...over,
});

describe("learning item validation", () => {
  it("accepts a complete item", () => expect(validateLearningItem(good()).ok).toBe(true));
  it.each([
    ["no sources", { sources: [] }],
    ["http source", { sources: [{ title: "t", url: "http://example.org", accessed: "2026-12-11", supports: "x" }] }],
    ["javascript source", { sources: [{ title: "t", url: "javascript:alert(1)", accessed: "2026-12-11", supports: "x" }] }],
    ["bad id", { id: "Has Spaces" }],
    ["missing verification", { verification: {} }],
    ["correctIndex out of range", { correctIndex: 5 }],
    ["duplicate options", { options: ["Same", "same"] }],
    ["missing explanation", { explanation: "" }],
    ["unknown difficulty", { difficulty: "expert" }],
  ])("rejects: %s", (_n, over) => expect(validateLearningItem(good(over)).ok).toBe(false));
  it("allows ordinary Punjabi / Gurmukhi educational text", () => {
    const r = validateLearningItem(good({ question: "ਪੰਜਾਬੀ ਵਿੱਚ 'ਪਾਣੀ' ਦਾ ਮਤਲਬ ਕੀ ਹੈ?", options: ["Water", "Fire"], explanation: "ਪਾਣੀ means water." }));
    expect(r.ok).toBe(true);
  });
  it("rejects scripture-looking text unless it is declared as a Gurbani quotation", () => {
    const r = validateLearningItem(good({ explanation: "ਇਕ ਓਅੰਕਾਰ ਸਤਿ ਨਾਮੁ ॥ ਰਹਾਉ" }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.join(" ")).toMatch(/looks like Gurbani/);
  });
  it.each([
    ["Rahao named as a term", "ਸ਼ਬਦ ਵਿੱਚ 'ਰਹਾਉ' ਵਾਲੀ ਤੁਕ ਕੇਂਦਰੀ ਭਾਵ ਦੱਸਦੀ ਹੈ."],
    ["structure words in a list", "ਵਾਰ, ਪਉੜੀ ਅਤੇ ਸਲੋਕ"],
    ["counts of Saloks", "ਨੌਵੇਂ ਗੁਰੂ ਜੀ ਦੇ 59 ਸ਼ਬਦ ਅਤੇ 57 ਸਲੋਕ ਦਰਜ ਹਨ."],
    ["Mahala used to name a Guru", "ਸ੍ਰੀ ਗੁਰੂ ਤੇਗ ਬਹਾਦਰ ਜੀ (ਮਹਲਾ ੯)"],
    ["Chhant named as a form", "ਪਹਿਲਾਂ ਚਉਪਦੇ, ਫਿਰ ਅਸ਼ਟਪਦੀਆਂ, ਛੰਤ ਅਤੇ ਵਾਰਾਂ"],
    ["a few raag names", "ਸਿਰੀ ਰਾਗੁ ਤੋਂ ਰਾਗੁ ਜੈਜਾਵੰਤੀ"],
    ["English with a Gurmukhi term", "The word 'Rahao' (ਰਹਾਉ) means pause."],
  ])("accepts explanatory text that only names Gurbani structure: %s", (_n, text) => {
    expect(gurbaniSignal(text)).toBeNull();
    expect(validateLearningItem(good({ explanation: text })).ok).toBe(true);
  });
  it.each([
    ["double danda", "ਸਿੰਥੈਟਿਕ ਪੰਗਤੀ ॥੧॥"],
    ["typed pipes in place of a double danda", "ਸਿੰਥੈਟਿਕ ਪੰਗਤੀ ||1||"],
    ["Gurbani orthography without any verse marks", "ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ ਅਕਾਲ ਮੂਰਤਿ"],
    ["a quotation embedded in a Punjabi explanation", "ਮੂਲ ਮੰਤਰ ਵਿੱਚ ਆਉਂਦਾ ਹੈ: 'ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ ਨਿਰਭਉ ਨਿਰਵੈਰੁ' ਅਤੇ ਅੱਗੇ."],
  ])("still requires a declared, sourced quotation for: %s", (_n, text) => {
    expect(gurbaniSignal(text)).not.toBeNull();
    const r = validateLearningItem(good({ explanation: text }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.join(" ")).toMatch(/looks like Gurbani/);
  });
  const quote = (over: Record<string, unknown> = {}) => ({
    text: "ਸਿੰਥੈਟਿਕ ਪਰੀਖਿਆ ਪੰਗਤੀ", reference: "SGGS Ang 1", ang: 1,
    sourceTitle: "Synthetic licensed source", sourceUrl: "https://example.org/sggs", licence: "Synthetic test licence",
    ...over,
  });
  it("a declared quotation needs Ang, an https licensed source and a licence", () => {
    expect(validateLearningItem(good({ gurbaniQuotes: [quote()] })).ok).toBe(true);
    for (const bad of [{ ang: undefined, reference: "somewhere" }, { sourceUrl: "http://example.org" }, { licence: "" }, { text: "plain english" }, { ang: 5000, reference: "x" }]) {
      expect(validateLearningItem(good({ gurbaniQuotes: [quote(bad)] })).ok, JSON.stringify(bad)).toBe(false);
    }
  });
  it("an item with quotations cannot be approved until every quotation is verified by a person", () => {
    const base = { verification: { status: "approved", reviewedBy: "r", reviewedAt: "2026-12-11T00:00:00Z" } };
    expect(validateLearningItem(good({ ...base, gurbaniQuotes: [quote()] })).ok).toBe(false);
    expect(validateLearningItem(good({ ...base, gurbaniQuotes: [quote({ verifiedBy: "scholar", verifiedAt: "2026-12-11T00:00:00Z" })] })).ok).toBe(true);
  });
  it("scheduled items stay private until their time, and recycled items are never public", () => {
    const live = approveForPublishing((validateLearningItem(good({ id: "quiz-sched-one" })) as { ok: true; item: LearningItem }).item, "r", "2026-12-11T00:00:00Z");
    const later = { ...live, publishAt: "2026-12-20T00:00:00Z" };
    expect(publicLearningItems([later], Date.parse("2026-12-11T00:00:00Z"))).toEqual([]);
    expect(publicLearningItems([later], Date.parse("2026-12-21T00:00:00Z"))).toHaveLength(1);
    expect(publicLearningItems([{ ...live, deletedAt: "2026-12-12T00:00:00Z" }])).toEqual([]);
  });
  it("cannot be published without approval", () => {
    expect(validateLearningItem(good({ published: true })).ok).toBe(false);
    expect(validateLearningItem(good({ published: true, verification: { status: "approved" } })).ok).toBe(false);
  });
});

describe("publishing gate", () => {
  it("approval records the reviewer and then publishes", () => {
    const item = (validateLearningItem(good()) as { ok: true; item: LearningItem }).item;
    const live = approveForPublishing(item, "reviewer@example.test", "2026-12-11T10:00:00Z");
    expect(live.published).toBe(true);
    expect(live.verification.reviewedBy).toBe("reviewer@example.test");
  });
  it("the live site only receives approved, published items", () => {
    const a = (validateLearningItem(good({ id: "quiz-a-draft" })) as { ok: true; item: LearningItem }).item;
    const b = approveForPublishing((validateLearningItem(good({ id: "quiz-b-live", question: "A completely different synthetic question about something else?" })) as { ok: true; item: LearningItem }).item, "r", "2026-12-11T10:00:00Z");
    expect(publicLearningItems([a, b]).map((i) => i.id)).toEqual(["quiz-b-live"]);
  });
  it("quizzes are assembled without any AI call and are repeatable for a seed", () => {
    const live = Array.from({ length: 8 }, (_, n) =>
      approveForPublishing((validateLearningItem(good({ id: `quiz-live-${n}`, question: `Synthetic question number ${n} about topic ${"abcdefgh"[n]}?` })) as { ok: true; item: LearningItem }).item, "r", "2026-12-11T10:00:00Z")
    );
    const one = assembleQuiz(live, 5, 42).map((i) => i.id);
    expect(one).toHaveLength(5);
    expect(assembleQuiz(live, 5, 42).map((i) => i.id)).toEqual(one);
  });
});

describe("de-duplication", () => {
  it("flags repeated ids and near-identical questions", () => {
    const a = (validateLearningItem(good({ id: "quiz-first-one", question: "Who compiled the first version of the synthetic scripture?" })) as { ok: true; item: LearningItem }).item;
    const b = (validateLearningItem(good({ id: "quiz-second-one", question: "Who compiled the first version of the synthetic scripture book?" })) as { ok: true; item: LearningItem }).item;
    const c = { ...a };
    const dupes = findDuplicates([a, b, c]);
    expect(dupes.some((d) => d.reason === "similar-text")).toBe(true);
    expect(dupes.some((d) => d.reason === "same-id")).toBe(true);
  });
});

// Optional: validates the private pilot batch when LEARNING_BATCH points at it.
const batchPath = process.env.LEARNING_BATCH;
describe.skipIf(!batchPath)("private pilot batch", () => {
  it("every item is valid, unique, unpublished and unverified", () => {
    const data = JSON.parse(fs.readFileSync(batchPath as string, "utf8"));
    const items: LearningItem[] = [];
    for (const raw of data.items) {
      const r = validateLearningItem(raw);
      expect(r.ok, JSON.stringify(r)).toBe(true);
      if (r.ok) items.push(r.item);
    }
    expect(findDuplicates(items)).toEqual([]);
    expect(items.every((i) => !i.published && i.verification.status === "unverified")).toBe(true);
    expect(publicLearningItems(items)).toEqual([]);
  });
});
