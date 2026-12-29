import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildNetwork, type Input } from "@/lib/khoji-one/build";
import { prepare } from "@/components/khoji/one/state";
import { guruIn } from "@/components/khoji/one/walk";
import { boxOf } from "@/components/khoji/one/dot-map";
import { findStop, keepStop, nameFinder, namesOf, readStops, relatedChapters, sayShared } from "@/lib/khoji-one/reading";
import type { Node } from "@/lib/khoji-one/types";

const root = process.cwd(), D = JSON.parse(readFileSync(path.join(root, "data/khoji-public/dataset.json"), "utf8")).data, X = JSON.parse(readFileSync(path.join(root, "data/gurus-public/edition.json"), "utf8"));
const input: Input = { data: D, entries: X.entries.map((e: object) => ({ e, draft: true })), debates: X.debates }, net = prepare(buildNetwork(input)), chapters = net.nodes.filter((n) => n.kind === "chapter"), open = (n: Node) => !n.priv && !n.hid;
const node = (id: string, label: string, kind: Node["kind"] = "person", alt?: string[]) => ({ id, label, kind, alt }) as Node;

describe("coming back to a paragraph", () => {
  const texts = ["Title", "One", "Two", "Three words here", "Four"];
  it("goes to the same paragraph, or to the one that has its words now", () => { const s = { p: 3, t: "Three words here", pct: 60, at: 1 }; expect(findStop(s, texts)).toBe(3); expect(findStop(s, ["New", ...texts])).toBe(4); expect(findStop({ ...s, t: "gone" }, texts)).toBe(3); });
  it("starts at the top for a chapter that is new, just begun or finished", () => { expect(findStop(undefined, texts)).toBe(-1); expect(findStop({ p: 1, t: "One", pct: 4, at: 1 }, texts)).toBe(-1); expect(findStop({ p: 4, t: "Four", pct: 100, at: 1 }, texts)).toBe(-1); });
  describe("on the device", () => {
    beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) }); vi.stubGlobal("window", { dispatchEvent: () => true }); return () => vi.unstubAllGlobals(); });
    it("a finished chapter stays finished when someone reads it again", () => { keepStop("a", { p: 9, t: "x", pct: 99 }); keepStop("a", { p: 2, t: "y", pct: 10 }); expect(readStops().a).toMatchObject({ done: true, pct: 10 }); });
    it("survives a broken or blocked store", () => { vi.stubGlobal("localStorage", { getItem: () => "{oops", setItem: () => { throw new Error("full"); } }); expect(readStops()).toEqual({}); expect(() => keepStop("a", { p: 1, t: "", pct: 1 })).not.toThrow(); });
  });
});

describe("names in a chapter", () => {
  const find = nameFinder([node("p", "Baba Nanak"), node("d", "Dera Baba Nanak", "place"), node("s", "Datu (son)"), node("g", "ਨਾਨਕ")]);
  it("takes whole names, the longest first", () => { expect(find("At Dera Baba Nanak, Datu met Baba Nanak. Datura grows there.").map((h) => h.id)).toEqual(["d", "s", "p"]); });
  it("never marks a line that holds Gurmukhi, and never looks for a Gurmukhi name", () => { expect(find("Datu ਸਤਿ ਨਾਮੁ Baba Nanak")).toEqual([]); expect(namesOf(node("g", "ਨਾਨਕ", "gurbani"))).toEqual([]); });
  it("knows a place without Sahib and a person without Ji, but not one bare word of a person", () => { expect(namesOf(node("k", "Khadur Sahib", "place"))).toEqual(["Khadur Sahib", "Khadur"]); expect(namesOf(node("a", "Bibi Amro Ji"))).toEqual(["Bibi Amro Ji", "Bibi Amro"]); expect(namesOf(node("p", "Pheru Ji"))).toEqual(["Pheru Ji"]); });
  it("does nothing without names", () => { expect(nameFinder([])("Baba Nanak")).toEqual([]); });
});

describe("related chapters", () => {
  it("every chapter has suggestions, each with a reason, and never itself or a chapter that is left out", () => { for (const c of chapters) { const skip = [chapters[0].id], l = relatedChapters(net.ties, c.id, open, skip); expect(l.length, c.id).toBeGreaterThan(0); for (const r of l) { expect(r.n.kind).toBe("chapter"); expect(r.n.id).not.toBe(c.id); expect(skip).not.toContain(r.n.id); expect(sayShared(r.why)).toMatch(/^Both (speak of|use) /); const mine = new Set((net.ties.get(c.id) ?? []).map((t) => t.to.id)); for (const w of r.why) expect(mine.has(w.id)).toBe(true); } } });
  it("a private or hidden chapter is never suggested, and a private record is never the reason", () => { const c = chapters[60], best = relatedChapters(net.ties, c.id, open)[0]; expect(relatedChapters(net.ties, c.id, (n) => open(n) && n.id !== best.n.id).map((r) => r.n.id)).not.toContain(best.n.id); best.why[0].priv = true; expect(relatedChapters(net.ties, c.id, open, [], 9).flatMap((r) => r.why.map((w) => w.id))).not.toContain(best.why[0].id); delete best.why[0].priv; });
});

describe("the walk and the map", () => {
  it("knows who was the Guru in a year", () => { expect([1468, 1469, 1538, 1545, 1560, 1600, 1666, 1700, 1800].map(guruIn)).toEqual([null, "guru-nanak", "guru-nanak", "guru-angad", "guru-amar-das", "guru-arjan", "guru-tegh-bahadur", "guru-gobind-singh", "guru-granth-sahib"]); });
  it("a map of one place still shows the land round it", () => { const [w, s, e, n] = boxOf([{ lat: 31.4, lon: 75 }]); expect(e - w).toBeGreaterThan(1); expect(n - s).toBeGreaterThan(1); });
});
