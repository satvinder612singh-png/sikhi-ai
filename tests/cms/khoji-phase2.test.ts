import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPublicBaselineDataset } from "@/lib/knowledge/adapters";
import {
  HIMALAYAN_ROUTE_WAYPOINTS,
  HISTORICAL_POLITIES_1469_1539,
  HISTORICAL_TRADE_ROUTES,
  UDASI_HUB_COORDINATES,
} from "@/lib/knowledge/historical-atlas-data";
import {
  validateKnowledgeDataset,
  type HistoricalAtlasRoute,
  type ParallelRelationClass,
} from "@/lib/knowledge/schema";

const ROOT = process.cwd();
const CORPUS = path.join(process.env.KHOJI_PRIVATE_CORPUS_DIR?.trim() || path.join(ROOT, "data/private/khoji-research"), "imported-corpus.json");

describe("Khoji Phase 2 — Parallel History, Historical World Atlas & Synchronisation", () => {
  it.skipIf(!existsSync(CORPUS))("verifies all 11 regional essays, 13 comparative themes, 30 source rows, 46 geocoded events, and 11 Himalayan routes", () => {
    const corpusPath = CORPUS;
    const raw = JSON.parse(readFileSync(corpusPath, "utf8")) as {
      documents: { slug: string; byteCount: number; wordCount: number }[];
      parallelWorldHistory: {
        id: string;
        parallelClass: ParallelRelationClass;
        linkType: string;
        coordinates?: { lat: number; lon: number; precision: string } | null;
      }[];
      regionalEssays: { id: string; index: number; wordCount: number; markdown: string }[];
      comparativeThemes: { id: string; code: string; parallelClasses: ParallelRelationClass[] }[];
      parallelSources: { code: string; inspectionStatus: string }[];
      pendingVerificationFlags: string[];
      himalayanRoutes: { id: string; code: string; confidence: string; uncertaintyNote: string }[];
    };

    // Phase 1 corpus integrity remains untouched
    const first = raw.documents.filter((d) => /^batch-(03a-0[1-5]|03b-0[2-4]|03b-05[a-i])-/.test(d.slug));
    expect(first.reduce((n, d) => n + d.byteCount, 0)).toBe(802328);
    expect(first.reduce((n, d) => n + d.wordCount, 0)).toBe(102315);

    // Phase 2 Parallel History completeness
    const firstRows = raw.parallelWorldHistory.filter((r) => r.id.startsWith("h05g-"));
    expect(firstRows).toHaveLength(46);
    expect(firstRows.every((e) => Boolean(e.coordinates))).toBe(true);
    expect(raw.regionalEssays).toHaveLength(11);
    expect(raw.regionalEssays.every((e) => e.wordCount > 100 && e.markdown.trim().length > 300)).toBe(true);
    expect(raw.comparativeThemes).toHaveLength(13);
    expect(raw.comparativeThemes[0].code).toBe("CMP-01");
    expect(raw.comparativeThemes[12].code).toBe("CMP-13");
    expect(raw.parallelSources).toHaveLength(30);
    expect(raw.pendingVerificationFlags.length).toBeGreaterThanOrEqual(4);

    // Exact A–F distribution & non-influence rule
    const counts: Record<ParallelRelationClass, number> = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
    for (const ev of firstRows) {
      counts[ev.parallelClass] += 1;
      if (["C", "D", "E", "F"].includes(ev.parallelClass)) {
        expect(ev.linkType).toBe("chronological_coincidence");
      }
    }
    expect(counts).toEqual({ A: 9, B: 17, C: 4, D: 6, E: 10, F: 0 });

    // All 11 Himalayan routes strictly marked schematic/disputed with waypoints
    expect(raw.himalayanRoutes).toHaveLength(11);
    for (const r of raw.himalayanRoutes) {
      expect(["traditional_schematic", "disputed_corridor"]).toContain(r.confidence);
      expect(r.uncertaintyNote.length).toBeGreaterThan(20);
      expect(HIMALAYAN_ROUTE_WAYPOINTS[r.id]?.length ?? 0).toBeGreaterThanOrEqual(2);
    }
  });

  it("enforces geographical uncertainty rules across polities, Udasi hubs, and routes", () => {
    // Disputed Himalayan hubs must never claim exact_site
    expect(UDASI_HUB_COORDINATES["udasi-sumer-kailash"].precision).toBe("disputed_location");
    expect(UDASI_HUB_COORDINATES["udasi-tibet-ladakh"].precision).toBe("disputed_location");
    expect(UDASI_HUB_COORDINATES["udasi-sikkim"].precision).toBe("disputed_location");
    expect(Object.keys(UDASI_HUB_COORDINATES)).toHaveLength(13);

    // Every historical polity carries uncertainty note and valid year range
    expect(HISTORICAL_POLITIES_1469_1539.length).toBeGreaterThanOrEqual(10);
    for (const p of HISTORICAL_POLITIES_1469_1539) {
      expect(p.startYear).toBeLessThanOrEqual(p.endYear);
      expect(p.uncertaintyNote.trim().length).toBeGreaterThan(15);
      expect(p.polygon.length).toBeGreaterThanOrEqual(4);
    }

    // Schema validator blocks any udasi_schematic route claiming documented_corridor
    const base = buildPublicBaselineDataset();
    const badRoute: HistoricalAtlasRoute = {
      id: "route-bad-udasi",
      name: "False verified Udasi",
      routeKind: "udasi_schematic",
      periodLabel: "1500–1520",
      startYear: 1500,
      endYear: 1520,
      confidence: "documented_corridor",
      uncertaintyNote: "Should be rejected by validator",
      citation: "Test",
      waypoints: [
        { lat: 31.45, lon: 73.71, label: "A" },
        { lat: 31.07, lon: 81.31, label: "B" },
      ],
    };
    const badCheck = validateKnowledgeDataset({
      ...base,
      atlasRoutes: [...(base.atlasRoutes ?? []), badRoute],
    });
    expect(badCheck.ok).toBe(false);
    expect(badCheck.errors.some((e) => e.includes("documented_corridor"))).toBe(true);

    // Documented trade routes carry valid citations and waypoints
    expect(HISTORICAL_TRADE_ROUTES.length).toBeGreaterThanOrEqual(4);
    for (const tr of HISTORICAL_TRADE_ROUTES) {
      expect(tr.waypoints.length).toBeGreaterThanOrEqual(4);
      expect(tr.uncertaintyNote.length).toBeGreaterThan(15);
    }
  });

  it("keeps public dataset scope free of unpublished Phase 2 draft research arrays", () => {
    const base = buildPublicBaselineDataset();
    expect(validateKnowledgeDataset(base).ok).toBe(true);
    expect(base.documents).toHaveLength(0);
    expect(base.parallelWorldHistory).toHaveLength(0);
    expect(base.regionalEssays ?? []).toHaveLength(0);
    expect(base.comparativeThemes ?? []).toHaveLength(0);
    expect(base.parallelSources ?? []).toHaveLength(0);

    // Confirm bad public dataset with leaked essays is rejected
    const leaked = validateKnowledgeDataset({
      ...base,
      scope: "public",
      pendingVerificationFlags: ["leak"],
    });
    expect(leaked.ok).toBe(false);
  });

  it("draws the atlas from land only, with no borders, and keeps scrolling under its own control", () => {
    const atlas = readFileSync(path.join(ROOT, "components/khoji/preview/world-atlas.tsx"), "utf8"), canvas = readFileSync(path.join(ROOT, "components/khoji/preview/use-canvas-view.ts"), "utf8");
    expect(atlas).toContain("world-atlas/land-110m.json");
    expect(atlas).not.toMatch(/world-atlas\/countries/);
    expect(atlas).not.toContain("leaflet");
    expect(canvas).toContain("passive: false");
    expect(canvas).not.toContain("onWheel=");
  });

  it("never lets a proposed journey appear among the trade routes", () => {
    const atlas = readFileSync(path.join(ROOT, "components/khoji/preview/world-atlas.tsx"), "utf8");
    expect(atlas).toContain('r.routeKind === "historical_trade_route" ? layers.trade : layers.journeys');
    expect(HISTORICAL_TRADE_ROUTES.every((r) => r.routeKind === "historical_trade_route")).toBe(true);
  });
});
