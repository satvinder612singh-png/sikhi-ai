import { describe, expect, it } from "vitest";
import { decodeEditSession, encodeEditSession, fingerprintState, MAX_PERSISTED_HISTORY } from "@/lib/cms-edit-session";

type Snap = { slots: Record<string, unknown>; sections: Record<string, unknown>; navigation: unknown[] };
const isSnap = (v: unknown): v is Snap => {
  const o = v as Snap | null;
  return Boolean(o && typeof o === "object" && o.slots && o.sections && Array.isArray(o.navigation));
};
const snap = (n: number): Snap => ({ slots: { t: { text: "v" + n } }, sections: { "home.paths": { removed: n === 2 } }, navigation: [] });

describe("editing session across reloads", () => {
  it("restores the working copy and undo/redo history when nothing changed on the server", () => {
    const base = fingerprintState(snap(0));
    const raw = encodeEditSession(base, snap(2), [snap(0), snap(1)], [snap(3)]);
    const r = decodeEditSession(raw, base, isSnap)!;
    expect(r.working).toEqual(snap(2));
    expect(r.past).toEqual([snap(0), snap(1)]);
    expect(r.future).toEqual([snap(3)]);
    expect(r.historyKept).toBe(true);
  });
  it("keeps the working copy but drops history when the server state changed since", () => {
    const raw = encodeEditSession(fingerprintState(snap(0)), snap(2), [snap(0)], []);
    const r = decodeEditSession(raw, fingerprintState(snap(9)), isSnap)!;
    expect(r.working).toEqual(snap(2));
    expect(r.past).toEqual([]);
    expect(r.historyKept).toBe(false);
  });
  it("accepts the older stored format (a bare working copy) and rejects junk", () => {
    expect(decodeEditSession(JSON.stringify(snap(1)), "x", isSnap)!.working).toEqual(snap(1));
    expect(decodeEditSession("{not json", "x", isSnap)).toBeNull();
    expect(decodeEditSession(JSON.stringify({ v: 2, base: "x", working: { nope: 1 } }), "x", isSnap)).toBeNull();
    expect(decodeEditSession(null, "x", isSnap)).toBeNull();
  });
  it("bounds stored history", () => {
    const many = Array.from({ length: 80 }, (_, i) => snap(i));
    const r = decodeEditSession(encodeEditSession("b", snap(1), many, many), "b", isSnap)!;
    expect(r.past.length).toBe(MAX_PERSISTED_HISTORY);
    expect(r.past[r.past.length - 1]).toEqual(snap(79));
  });
  it("fingerprint ignores key order", () => {
    expect(fingerprintState({ a: 1, b: { c: 2, d: 3 } })).toBe(fingerprintState({ b: { d: 3, c: 2 }, a: 1 }));
    expect(fingerprintState({ a: 1 })).not.toBe(fingerprintState({ a: 2 }));
  });
});
