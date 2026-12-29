import { describe, expect, it } from "vitest";
import { opening, PICKS, picksFor } from "@/lib/research-picks";

describe("research on the front page", () => {
  const day = new Date("2026-12-29T18:00:00Z"), next = new Date("2026-12-30T18:00:00Z");
  it("shows six chapters, two from each life, and others the next day", () => { const a = picksFor(day, () => true), b = picksFor(next, () => true); expect(new Set(a).size).toBe(6); for (const l of PICKS) expect(a.filter((x) => l.includes(x)).length).toBe(2); expect(a.some((x) => b.includes(x))).toBe(false); });
  it("never shows a chapter that is not public", () => { for (let i = 0; i < 9; i += 1) expect(picksFor(new Date(day.getTime() + i * 864e5), (id) => id !== "F013-B04")).not.toContain("F013-B04"); expect(picksFor(day, () => false)).toEqual([]); });
  it("uses the chapter's own first sentences, word for word", () => { const p = "Khadur Sahib is a historic town in the green plains of Punjab. It sits close to the Beas River, and it was the home of the second Guru for many years. A third sentence follows here that is long enough to be left out of the card on the front page."; const o = opening(`# Head\n\n- a list that is not a sentence\n\n${p}`); expect(p.startsWith(o)).toBe(true); expect(o.endsWith(".")).toBe(true); });
});
