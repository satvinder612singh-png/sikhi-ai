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

describe("Khoji Phase 2 — Parallel History, Historical World Atlas & Synchronisation", () => {
  it.skipIf(!existsSync(path.join(ROOT, "data/private/khoji-research/imported-corpus.json")))("verifies all 11 regional essays, 13 comparative themes, 30 source rows, 46 geocoded events, and 11 Himalayan routes", () => {
    const corpusPath = path.join(ROOT, "data/private/khoji-research/imported-corpus.json");
    const raw = JSON.parse(readFileSync(corpusPath, "utf8")) as {
      inventoryStats: { draftBytes: number; auditBytes: number; totalWordCount: number };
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
    expect(raw.inventoryStats.draftBytes + raw.inventoryStats.auditBytes).toBe(802328);
    expect(raw.inventoryStats.totalWordCount).toBe(102315);

    // Phase 2 Parallel History completeness
    expect(raw.parallelWorldHistory).toHaveLength(46);
    expect(raw.parallelWorldHistory.every((e) => Boolean(e.coordinates))).toBe(true);
    expect(raw.regionalEssays).toHaveLength(11);
    expect(raw.regionalEssays.every((e) => e.wordCount > 100 && e.markdown.trim().length > 300)).toBe(true);
    expect(raw.comparativeThemes).toHaveLength(13);
    expect(raw.comparativeThemes[0].code).toBe("CMP-01");
    expect(raw.comparativeThemes[12].code).toBe("CMP-13");
    expect(raw.parallelSources).toHaveLength(30);
    expect(raw.pendingVerificationFlags.length).toBeGreaterThanOrEqual(4);

    // Exact A–F distribution & non-influence rule
    const counts: Record<ParallelRelationClass, number> = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
    for (const ev of raw.parallelWorldHistory) {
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

  it("isolates Leaflet & Natural Earth world-atlas to the lazy map component only", () => {
    const mapSrc = readFileSync(
      path.join(ROOT, "components/khoji/khoji-world-atlas-map.tsx"),
      "utf8"
    );
    expect(mapSrc).toContain("world-atlas/land-110m.json");
    expect(mapSrc).toContain("zero modern borders");

    const atlasWrapper = readFileSync(
      path.join(ROOT, "components/khoji/khoji-world-atlas.tsx"),
      "utf8"
    );
    expect(atlasWrapper).toContain("ssr: false");
    expect(atlasWrapper).not.toContain("world-atlas/land-110m.json");

    const otherClients = [
      "components/khoji/khoji-workspace-client.tsx",
      "components/khoji/khoji-parallel-history.tsx",
      "components/khoji/khoji-knowledge-map.tsx",
      "components/khoji/khoji-research-library.tsx",
    ];
    for (const rel of otherClients) {
      const src = readFileSync(path.join(ROOT, rel), "utf8");
      expect(src, `${rel} must not statically import leaflet`).not.toContain('from "leaflet"');
      expect(src, `${rel} must not reference data/private`).not.toContain("data/private");
    }

    // Confirm passive wheel fix uses native addEventListener with passive: false
    const kmSrc = readFileSync(
      path.join(ROOT, "components/khoji/khoji-knowledge-map.tsx"),
      "utf8"
    );
    expect(kmSrc).toContain("passive: false");
    expect(kmSrc).not.toContain("onWheel=");
  });
});
