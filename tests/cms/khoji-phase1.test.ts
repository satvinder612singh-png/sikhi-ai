import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkKhojiPreviewAccess,
  isKhojiPreviewEnabled,
  signKhojiPreviewSession,
  verifyKhojiPreviewSession,
  verifyKhojiPreviewToken,
} from "@/lib/khoji-preview-guard";
import { buildPublicBaselineDataset } from "@/lib/knowledge/adapters";
import {
  computeDeterministicGraphLayout,
  computeNodeRadius,
  selectVisibleLabels,
} from "@/lib/knowledge/graph-layout";
import {
  applyClaimUpdate,
  canPromoteCitation,
  replaceClaimInDataset,
  validateKnowledgeDataset,
  type CanonicalEntity,
  type HistoricalClaim,
  type KnowledgeRelation,
  type ParallelRelationClass,
} from "@/lib/knowledge/schema";

const ROOT = process.cwd();
const CORPUS = path.join(process.env.KHOJI_PRIVATE_CORPUS_DIR?.trim() || path.join(ROOT, "data/private/khoji-research"), "imported-corpus.json");
const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

describe("Khoji Phase 1 — Canonical Reconciled Architecture, Security & Performance", () => {
  it("validates public baseline dataset with zero unapproved drafts or private reviewer notes", () => {
    const dataset = buildPublicBaselineDataset();
    const res = validateKnowledgeDataset(dataset);
    expect(res.ok, res.errors.join("; ")).toBe(true);
    expect(dataset.entities.length).toBeGreaterThan(20);
    expect(dataset.relations.length).toBeGreaterThan(15);
    expect(dataset.documents).toHaveLength(0);
    expect(dataset.parallelWorldHistory).toHaveLength(0);
    expect(
      dataset.entities.every((e) => e.editorialApproval === "approved")
    ).toBe(true);
    expect(
      dataset.claims.every(
        (c) => c.editorialApproval === "approved" && c.reviewerNotes === null
      )
    ).toBe(true);
    expect(
      dataset.relations
        .filter((r) => r.relation === "contemporary-with")
        .every((r) => r.impliesInfluence === false)
    ).toBe(true);
  });

  it("blocks automatic promotion of AI-generated citations and D/E/F influence edges", () => {
    const aiClaim: HistoricalClaim = {
      id: "claim-ai-test",
      assertion: "Example uninspected claim with AI-generated citation.",
      personalityIds: ["guru-nanak"],
      locationIds: [],
      eventIds: [],
      entityIds: ["guru-nanak"],
      earliestYear: 1500,
      latestYear: 1520,
      dateLabel: "c. 1500–1520",
      datePrecision: "approximate",
      supportingSourceIds: ["src-ai-unverified"],
      contradictingSourceIds: [],
      evidenceClassification: "unverified",
      verificationStatus: "unreviewed",
      editorialApproval: "draft",
      revisionHistory: [],
      aiGeneratedCitation: true,
    };

    expect(canPromoteCitation(aiClaim, "verified", "editor@learnsikhi.org").allowed).toBe(false);
    expect(() =>
      applyClaimUpdate(aiClaim, { verificationStatus: "verified" }, "editor@learnsikhi.org")
    ).toThrow(/AI-generated/);

    const base = buildPublicBaselineDataset();
    const badDataset = {
      ...base,
      relations: [
        ...base.relations,
        {
          id: "rel-bad-parallel-e",
          sourceId: "guru-nanak",
          targetId: "bhai-mardana",
          relation: "associated-with" as const,
          label: "bad coincidence marked influential",
          evidenceClassification: "unverified" as const,
          verificationStatus: "unreviewed" as const,
          editorialApproval: "approved" as const,
          sourceIds: [],
          impliesInfluence: true,
          parallelClass: "E" as const,
        },
      ],
    };
    const check = validateKnowledgeDataset(badDataset);
    expect(check.ok).toBe(false);
    expect(check.errors.some((e) => e.includes("Parallel class E"))).toBe(true);
  });

  it("updates a HistoricalClaim with revision history and propagates consistently", () => {
    const base = buildPublicBaselineDataset();
    const target: HistoricalClaim = {
      id: "claim-prop-test",
      assertion: "Traditional account under scholarly review.",
      personalityIds: ["guru-nanak"],
      locationIds: [],
      eventIds: [],
      entityIds: ["guru-nanak"],
      earliestYear: 1515,
      latestYear: 1525,
      dateLabel: "c. 1515–1525",
      datePrecision: "approximate",
      supportingSourceIds: ["src-f01-1"],
      contradictingSourceIds: [],
      evidenceClassification: "traditional_account",
      verificationStatus: "unreviewed",
      editorialApproval: "approved",
      revisionHistory: [],
      aiGeneratedCitation: false,
    };

    const updated = applyClaimUpdate(
      target,
      {
        evidenceClassification: "disputed",
        verificationStatus: "in_review",
        reviewerNotes: "Checking parallel edition dating.",
      },
      "human-reviewer"
    );

    expect(updated.revisionHistory).toHaveLength(1);
    expect(updated.evidenceClassification).toBe("disputed");
    expect(updated.editorialApproval).toBe("approved");

    const nextDataset = replaceClaimInDataset(base, updated);
    const fetched = nextDataset.claims.find((c) => c.id === "claim-prop-test");
    expect(fetched?.verificationStatus).toBe("in_review");
    expect(fetched?.reviewerNotes).toBe("Checking parallel edition dating.");
  });

  it("enforces strict HMAC-SHA256 preview guard (fail-closed, short token, hosted, tamper & expiry)", async () => {
    // 1. Disabled when flag missing (even if HOME_PREVIEW is set)
    delete process.env.LEARNSIKHI_KHOJI_PREVIEW_ENABLED;
    process.env.LEARNSIKHI_ENABLE_HOME_PREVIEW = "1";
    process.env.LEARNSIKHI_KHOJI_PREVIEW_TOKEN = "valid-long-reviewer-token-1234";
    expect(isKhojiPreviewEnabled()).toBe(false);

    // 2. Disabled when token shorter than 16 chars
    process.env.LEARNSIKHI_KHOJI_PREVIEW_ENABLED = "1";
    process.env.LEARNSIKHI_KHOJI_PREVIEW_TOKEN = "short-token";
    expect(isKhojiPreviewEnabled()).toBe(false);

    // 3. Disabled in hosted env without explicit allow flag
    process.env.LEARNSIKHI_KHOJI_PREVIEW_TOKEN = "valid-long-reviewer-token-1234";
    process.env.FIREBASE_APP_HOSTING = "1";
    delete process.env.LEARNSIKHI_KHOJI_PREVIEW_ALLOW_HOSTED;
    expect(isKhojiPreviewEnabled()).toBe(false);

    // 4. Local enabled with valid token + signed cookie
    delete process.env.FIREBASE_APP_HOSTING;
    expect(isKhojiPreviewEnabled()).toBe(true);
    expect(verifyKhojiPreviewToken("valid-long-reviewer-token-1234")).toBe(true);
    expect(verifyKhojiPreviewToken("wrong-token-value-1234567890")).toBe(false);

    const now = 1_760_000_000;
    const cookie = signKhojiPreviewSession(now);
    expect(verifyKhojiPreviewSession(cookie, now + 100)).toBe(true);
    expect(verifyKhojiPreviewSession(cookie, now + 60 * 60 * 13)).toBe(false);
    expect(verifyKhojiPreviewSession(`${cookie}tampered`, now + 100)).toBe(false);

    const unauth = await checkKhojiPreviewAccess({});
    expect(unauth.enabled).toBe(true);
    expect(unauth.authorized).toBe(false);

    const tokenAuth = await checkKhojiPreviewAccess({
      tokenHeader: "valid-long-reviewer-token-1234",
    });
    expect(tokenAuth.authorized).toBe(true);
    expect(tokenAuth.mode).toBe("token");
  });

  it("enforces strict constellation node radius caps (1.8–6.0 px)", () => {
    expect(computeNodeRadius(0)).toBeGreaterThanOrEqual(1.5);
    expect(computeNodeRadius(2)).toBeLessThanOrEqual(2.5);
    expect(computeNodeRadius(4)).toBeGreaterThanOrEqual(3.0);
    expect(computeNodeRadius(6)).toBeLessThanOrEqual(4.0);
    expect(computeNodeRadius(12)).toBeLessThanOrEqual(6.0);
    expect(computeNodeRadius(250)).toBeLessThanOrEqual(6.0);
  });

  it("computes deterministic Barnes-Hut layouts at 1,000-node scale within 3 seconds", () => {
    const base = buildPublicBaselineDataset();
    const run1 = computeDeterministicGraphLayout(base.entities, base.relations);
    const run2 = computeDeterministicGraphLayout(base.entities, base.relations);
    expect(run1.map((n) => [n.entity.id, n.x, n.y])).toEqual(
      run2.map((n) => [n.entity.id, n.x, n.y])
    );

    const defaultLabels = selectVisibleLabels({
      nodes: run1,
      zoom: 0.9,
      selectedId: null,
      hoveredId: null,
      neighborIds: new Set(),
      toScreen: (wx, wy) => ({ sx: wx + 450, sy: wy + 300 }),
      viewportWidth: 900,
      viewportHeight: 600,
    });
    expect(defaultLabels.length).toBeLessThanOrEqual(14);

    const synthEntities: CanonicalEntity[] = Array.from({ length: 1000 }, (_, i) => ({
      id: `n-${String(i).padStart(4, "0")}`,
      kind: i % 3 === 0 ? "person" : i % 3 === 1 ? "place" : "event",
      label: `Node ${i}`,
      aliases: [],
      summary: "Barnes-Hut scale test node",
      startYear: null,
      endYear: null,
      evidenceClassification: "unverified",
      verificationStatus: "unreviewed",
      editorialApproval: "draft",
      sourceIds: [],
      documentSlugs: [],
      tags: [],
    }));
    const synthRelations: KnowledgeRelation[] = Array.from({ length: 999 }, (_, i) => ({
      id: `e-${i}`,
      sourceId: `n-${String(Math.floor(i / 4)).padStart(4, "0")}`,
      targetId: `n-${String(i + 1).padStart(4, "0")}`,
      relation: i % 5 === 0 ? "contemporary-with" : "associated-with",
      label: "linked",
      evidenceClassification: "unverified",
      verificationStatus: "unreviewed",
      editorialApproval: "draft",
      sourceIds: [],
      impliesInfluence: false,
      parallelClass: i % 5 === 0 ? "E" : undefined,
    }));

    const t0 = performance.now();
    const scaled = computeDeterministicGraphLayout(synthEntities, synthRelations);
    const elapsed = performance.now() - t0;
    expect(scaled).toHaveLength(1000);
    expect(
      scaled.every((n) => n.radius <= 6.0 && Number.isFinite(n.x) && Number.isFinite(n.y))
    ).toBe(true);
    expect(elapsed).toBeLessThan(3000);
  });

  it.skipIf(!existsSync(CORPUS))("verifies reconciled canonical corpus (802,328 B, 102,315 words, 132 claims, 46 A–F rows)", () => {
    const corpusPath = CORPUS;
    const raw = JSON.parse(readFileSync(corpusPath, "utf8")) as {
      inventoryStats: {
        draftDocuments: number;
        draftBytes: number;
        auditDocuments: number;
        auditBytes: number;
        totalWordCount: number;
        hyphenSplitWordCount: number;
        whitespaceWordCount: number;
        duplicatePairs: number;
      };
      documents: {
        slug: string;
        batch: string;
        byteCount: number;
        isAudit: boolean;
        hyphenSplitWordCount: number;
        whitespaceWordCount: number;
        wordCount: number;
        editorialApproval: string;
        fullMarkdown: string;
        levels: { level: number }[];
      }[];
      claims: { id: string; sourceDocumentSlug?: string; verificationStatus: string }[];
      parallelWorldHistory: {
        id: string;
        region: string;
        linkType: string;
        parallelClass: ParallelRelationClass;
      }[];
    };

    // More research was added later. Everything in the first import must stay exactly as it was.
    const isRecovered = (slug?: string) => !/^batch-(03a-0[1-5]|03b-0[2-4]|03b-05[a-i])-/.test(slug ?? "");
    const first = raw.documents.filter((d) => !isRecovered(d.slug)), sum = (f: (d: (typeof first)[number]) => number) => first.reduce((n, d) => n + f(d), 0);
    expect(first.filter((d) => !d.isAudit)).toHaveLength(16);
    expect(first.filter((d) => !d.isAudit).reduce((n, d) => n + d.byteCount, 0)).toBe(748282);
    expect(first.filter((d) => d.isAudit).map((d) => d.byteCount)).toEqual([54046]);
    expect(sum((d) => d.byteCount)).toBe(802328);
    expect(sum((d) => d.wordCount)).toBe(102315);
    expect(sum((d) => d.hyphenSplitWordCount)).toBe(105068);
    expect(sum((d) => d.whitespaceWordCount)).toBe(109344);
    expect(raw.inventoryStats.duplicatePairs).toBe(3);

    expect(raw.claims.filter((c) => !isRecovered(c.sourceDocumentSlug) && !c.id.startsWith("claim-finding-"))).toHaveLength(132);
    expect(
      raw.claims.filter((c) => c.sourceDocumentSlug === "batch-03b-05f-remaining-himalayan-claims-and-routes" && !c.id.startsWith("claim-finding-"))
    ).toHaveLength(16);
    expect(
      raw.claims.filter((c) => c.sourceDocumentSlug === "batch-03b-04-assam")
    ).toHaveLength(5);
    expect(
      raw.claims.filter((c) => c.sourceDocumentSlug === "batch-03b-05i-audit-01-sumer-kailash-siddhas")
    ).toHaveLength(27);
    expect(
      raw.claims.some(
        (c) =>
          c.id === "claim-erratum-pakpattan-ang-1384" &&
          c.verificationStatus === "flagged_erratum"
      )
    ).toBe(true);

    // Assam levels unlocked via ### LEVEL X parser
    const assamDoc = raw.documents.find((d) => d.slug === "batch-03b-04-assam");
    expect(assamDoc?.levels.length).toBeGreaterThanOrEqual(4);

    // Exact A–F distribution across all 46 parallel world history rows
    const firstRows = raw.parallelWorldHistory.filter((r) => r.id.startsWith("h05g-"));
    expect(firstRows).toHaveLength(46);
    const counts: Record<ParallelRelationClass, number> = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
    for (const row of firstRows) {
      counts[row.parallelClass] += 1;
      if (row.parallelClass === "C" || row.parallelClass === "D" || row.parallelClass === "E" || row.parallelClass === "F") {
        expect(row.linkType).toBe("chronological_coincidence");
      }
    }
    expect(counts).toEqual({ A: 9, B: 17, C: 4, D: 6, E: 10, F: 0 });

    for (const doc of raw.documents) {
      expect(doc.wordCount).toBeGreaterThan(0);
      expect(doc.fullMarkdown.length).toBeGreaterThan(1000);
      expect(doc.editorialApproval).not.toBe("approved");
    }
  });

  it("enforces server-only repository isolation, deduplicated hubs, and standalone stripping", () => {
    const previewPage = readFileSync(path.join(ROOT, "app/khoji-preview/page.tsx"), "utf8");
    const viewPage = readFileSync(path.join(ROOT, "app/khoji-preview/[view]/page.tsx"), "utf8");
    const readerPage = readFileSync(
      path.join(ROOT, "app/khoji-preview/research/[slug]/page.tsx"),
      "utf8"
    );
    const pkgScript = readFileSync(path.join(ROOT, "scripts/package-standalone.cjs"), "utf8");
    const serverRepo = readFileSync(path.join(ROOT, "lib/knowledge/server-repository.ts"), "utf8");

    expect(previewPage).toContain("isKhojiPreviewEnabled()");
    expect(previewPage).toContain("KhojiAccessGate");
    expect(previewPage).toContain("notFound()");
    expect(previewPage).toContain("index: false");
    for (const page of [readerPage, viewPage]) for (const guard of ["isKhojiPreviewEnabled()", "KhojiAccessGate", "notFound()", "index: false"]) expect(page).toContain(guard);
    expect(pkgScript).toContain("rmSync(standalonePrivate");
    expect(serverRepo).toContain("hubIdBySlug.has(doc.slug)");

    const preview = "components/khoji/preview";
    const clientFiles = ["components/khoji/khoji-access-gate.tsx", "components/khoji/khoji-editorial-studio.tsx", ...readdirSync(path.join(ROOT, preview)).map((f) => `${preview}/${f}`)];
    for (const rel of clientFiles) {
      const src = readFileSync(path.join(ROOT, rel), "utf8");
      expect(src, `Client bundle leaked data/private in ${rel}`).not.toContain("data/private");
      expect(src, `Client bundle imported server-repository in ${rel}`).not.toContain(
        "server-repository"
      );
      // A type is erased when the page is built; a value from the server would not be.
      expect(src, `${rel} takes a value from server-only code`).not.toMatch(/import (?!type)[^;]*from "@\/lib\/(knowledge\/(editorial-state|import|totals|reader-props|chapter-html)|khoji-design\/store)/);
    }
  });
});
