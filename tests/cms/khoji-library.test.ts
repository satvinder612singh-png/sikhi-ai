/** The public Khoji library, and how research is joined to it. Research records here are synthetic. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import basemap from "@/lib/khoji/basemap.json";
import { dateCertainty, mergeLibrary, neighboursOf, searchLibrary } from "@/lib/khoji/library";
import { getPublicKhojiLibrary, KHOJI_CENTRE } from "@/lib/khoji/public-library";
import type { KhojiLink, KhojiRecord } from "@/lib/khoji/types";
import { HERITAGE_ATLAS_LOCATIONS } from "@/lib/sikh-heritage-atlas";
import { SIKH_HISTORY_TIMELINE } from "@/lib/sikh-history-data";
import { KNOWLEDGE_NODES } from "@/lib/sikh-knowledge-graph";

const library = getPublicKhojiLibrary();
const get = (id: string) => library.records.find((r) => r.id === id)!;
const research = (id: string, extra: Partial<KhojiRecord> = {}): KhojiRecord => ({ id, kind: "place", title: `Title ${id}`, summary: `Synthetic ${id}`, evidence: "tradition", status: "draft", ...extra });
const link = (from: string, to: string): KhojiLink => ({ id: `${from}--${to}`, from, to, label: "Synthetic link", cls: "tradition", status: "draft" });

describe("public Khoji library", () => {
  it("holds only published entries with a source, and every link joins two of them", () => {
    const ids = new Set(library.records.map((r) => r.id));
    expect(ids.size).toBe(library.records.length);
    for (const r of library.records) {
      expect(r.status).toBe("published");
      expect(r.summary.length, r.id).toBeGreaterThan(10);
      expect(r.citations?.length, r.id).toBeGreaterThan(0);
      expect(r.research, r.id).toBeUndefined();
    }
    for (const l of library.links) { expect(ids.has(l.from) && ids.has(l.to), l.id).toBe(true); expect(l.status).toBe("published"); }
  });
  it("carries every published graph, atlas and timeline entry, joining entries about one subject", () => {
    for (const n of KNOWLEDGE_NODES) expect(get(n.id)?.summary).toBe(n.summary);
    expect(library.records.filter((r) => r.lat != null)).toHaveLength(HERITAGE_ATLAS_LOCATIONS.length);
    for (const e of SIKH_HISTORY_TIMELINE) expect(library.records.some((r) => r.summary === e.summary || r.why === e.summary), e.id).toBe(true);
    expect(get("gurd-harmandir-sahib").lat).toBeCloseTo(31.62, 2);
    expect(library.records.some((r) => r.id === "loc-amritsar" || r.id === "hist-1604-adi-granth")).toBe(false);
  });
  it("starts from Guru Nanak Dev Ji and leaves no entry without a connection", () => {
    expect(neighboursOf(library, KHOJI_CENTRE).length).toBeGreaterThanOrEqual(10);
    for (const r of library.records) expect(neighboursOf(library, r.id).length, r.id).toBeGreaterThan(0);
  });
  it("does not present traditional journeys or disputed dates as certain", () => {
    expect(get("route-udasi-east").evidence).toBe("disputed");
    expect(neighboursOf(library, KHOJI_CENTRE).find((n) => n.record.id === "loc-panja-sahib")!.links[0].cls).toBe("tradition");
    expect(dateCertainty(get("hist-1469-prakash"))).toBe("differs");
    expect(dateCertainty(get("loc-sultanpur"))).toBe("approximate");
    expect(get("event-adi-granth-1604").yearEnd).toBeNull();
  });
  it("shows images only from Wikimedia Commons, with a credit and a licence", () => {
    const images = library.records.flatMap((r) => (r.image ? [r.image] : []));
    expect(images.length).toBeGreaterThan(0);
    for (const i of images) { expect(i.src).toMatch(/^https:\/\/commons\.wikimedia\.org\//); expect(i.credit && i.licence && i.page).toBeTruthy(); }
  });
  it("keeps every place inside the map", () => {
    const [west, south, east, north] = basemap.bounds;
    for (const r of library.records) if (r.lat != null) expect(r.lon! > west && r.lon! < east && r.lat > south && r.lat < north, r.id).toBe(true);
  });
});

describe("search", () => {
  it("finds English and Gurmukhi names, puts names before mentions, and can be limited to one kind", () => {
    expect(searchLibrary(library, "kartarpur")[0].title).toMatch(/Kartarpur/);
    expect(searchLibrary(library, "ਨਾਨਕ").map((r) => r.id)).toContain("guru-nanak");
    expect(searchLibrary(library, "nanak", new Set(["place"])).every((r) => r.kind === "place")).toBe(true);
    expect(searchLibrary(library, "zzzz")).toEqual([]);
  });
});

describe("adding research", () => {
  it("attaches a record about a published subject instead of adding a second one, and moves its links", () => {
    const merged = mergeLibrary(library, { records: [research("r-one", { sameAs: "loc-nankana" }), research("r-two")], links: [link("r-one", "r-two"), link("r-two", "missing")], sources: [] });
    expect(merged.records).toHaveLength(library.records.length + 1);
    const home = merged.records.find((r) => r.id === "loc-nankana")!;
    expect(home.research?.map((r) => r.id)).toEqual(["r-one"]);
    expect(home.summary).toBe(get("loc-nankana").summary);
    expect(neighboursOf(merged, "loc-nankana").map((n) => n.record.id)).toContain("r-two");
    expect(merged.links).toHaveLength(library.links.length + 1);
    expect(get("loc-nankana").research).toBeUndefined();
  });
});

describe("nothing private is shipped", () => {
  it("the Khoji code and pages contain no research package or internal research codes", () => {
    for (const f of ["lib/khoji/public-library.ts", "lib/khoji/library.ts", "lib/khoji/types.ts", "app/khoji/page.tsx", "app/khoji/research/page.tsx", "components/khoji/khoji-explorer.tsx", "components/khoji/khoji-reader.tsx", "components/khoji/khoji-desk.tsx"]) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/H0\d[A-Z]-[A-Z]\d{3}|batch_03/);
    }
  });
});
