import { describe, expect, it } from "vitest";
import { clipLine, group, scaleOf, stepOf } from "@/lib/khoji-map/groups";
import { askPlace, takePlace } from "@/lib/khoji-one/reading";
import { around, canRead, storyLine } from "@/lib/khoji-one/story";
import type { Node } from "@/lib/khoji-one/types";

const n = (id: string, more: Partial<Node> = {}): Node => ({ id, kind: "event", label: id, ...more }) as Node;

describe("grouped places on the map", () => {
  const dots = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, x: 700 + (i % 8) * 0.6, y: 200 + Math.floor(i / 8) * 0.6, busy: i % 7 }));
  it("loses no place and keeps the leading dots apart", () => { for (const k of [2, 8, 40]) { const g = group(dots, stepOf(k)); expect(g.flatMap((x) => x.all).length).toBe(60); const far = 24 / scaleOf(stepOf(k)); g.forEach((a, i) => g.slice(i + 1).forEach((b) => expect(Math.hypot(a.lead.x - b.lead.x, a.lead.y - b.lead.y)).toBeGreaterThanOrEqual(far - 1e-9))); } });
  it("opens every group when the map is close", () => { expect(group(dots, stepOf(2)).length).toBeLessThan(5); expect(group(dots, stepOf(160)).length).toBe(60); });
  it("never hides what stands alone, and gives it no company", () => { const g = group([...dots, { id: "own", x: 701, y: 201, busy: 0, alone: true }], stepOf(2)); expect(g.find((x) => x.lead.id === "own")!.all.length).toBe(1); });
  it("draws only the part of a line that is in view", () => { expect(clipLine(-1000, 50, 1000, 50, 100, 100, 0)).toEqual([0, 50, 100, 50, 1000]); expect(clipLine(-10, -50, 200, -50, 100, 100, 0)).toBeNull(); });
});

describe("reading about an event", () => {
  const list = [n("b", { y0: 1526, g: ["guru-nanak"] }), n("a", { y0: 1398, tr: ["punjab"] }), n("own", { y0: 1500, priv: true }), n("off", { y0: 1501, hid: true }), n("w", { kind: "world", y0: 1517, tr: ["europe"] }), n("none"), n("far", { y0: 1510, tr: ["europe"] })];
  it("puts the events in order and leaves private and hidden ones out", () => { expect(storyLine(list, "event").map((x) => x.id)).toEqual(["a", "b"]); expect(storyLine(list, "world").map((x) => x.id)).toEqual(["w"]); });
  it("finds what stands near a year", () => { expect(around(storyLine(list, "world"), 1520, 4, 3).map((x) => x.id)).toEqual(["w"]); expect(around(storyLine(list, "world"), 1540, 4, 3)).toEqual([]); });
  it("opens nothing private", () => { expect(canRead(n("x"))).toBe(true); expect(canRead(n("x", { priv: true }))).toBe(false); expect(canRead(n("x", { kind: "gurbani" }))).toBe(false); });
  it("opens the chapter at the passage once", () => { askPlace("c", "**Timur's** invasion of [1398](/x) broke the power of the sultans."); const t = ["Other words here.", "Timur's invasion of 1398 broke the power of the sultans."]; expect(takePlace("d", t)).toBe(-1); expect(takePlace("c", t)).toBe(1); expect(takePlace("c", t)).toBe(-1); });
});
