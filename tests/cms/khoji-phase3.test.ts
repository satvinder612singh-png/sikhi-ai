import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPublicBaselineDataset } from "@/lib/knowledge/adapters";
import {
  applyDocumentReviewUpdate,
  applyVerificationUpdate,
  canApproveDocument,
  validateKnowledgeDataset,
  type HistoricalClaim,
  type ResearchDocumentRecord,
  type SourceVerificationItem,
} from "@/lib/knowledge/schema";

const ROOT = process.cwd();

describe("Khoji Phase 3 — Historical Integrity, Editorial Guardrails & Discovery", () => {
  it("blocks document approval without reviewer note, on open errata, or with unverified AI citations", () => {
    const baseDoc: ResearchDocumentRecord = {
      slug: "batch-03a-02-pakpattan-ajodhan",
      filename: "batch_03a_02_pakpattan_ajodhan.md",
      batch: "Batch_03A",
      title: "PAKPATTAN / AJODHAN",
      byteCount: 27270,
      wordCount: 3600,
      sha256: "0aed69557a64",
      editorialApproval: "draft",
      verificationStatus: "flagged_erratum",
      isAudit: false,
      openFlags: ["Open erratum on Ang 1384"],
      hasErratum: true,
      summary: "Test draft",
      fullMarkdown: "# Test",
      levels: [],
      gurbaniReferences: [],
      investigationQuestions: [],
      relatedWorldHistory: [],
      connectedEntityIds: [],
      claimIds: [],
      sourceIds: [],
      duplicateMatches: [],
      revisionHistory: [],
      importedAt: "2026-12-24T00:00:00.000Z",
    };

    // Erratum blocks approval even with actor + note
    expect(
      canApproveDocument(baseDoc, [], "editor@learnsikhi.org", "Looks complete and ready for public release").allowed
    ).toBe(false);
    expect(() =>
      applyDocumentReviewUpdate(
        baseDoc,
        [],
        { editorialApproval: "approved", reviewerNotes: "Attempting premature approval" },
        "editor@learnsikhi.org"
      )
    ).toThrow(/erratum/i);

    // Clean doc still blocks approval without substantive reviewer note
    const cleanDoc: ResearchDocumentRecord = {
      ...baseDoc,
      slug: "clean-test",
      hasErratum: false,
      verificationStatus: "in_review",
    };
    expect(canApproveDocument(cleanDoc, [], "editor@learnsikhi.org", "ok").allowed).toBe(false);

    // Clean doc blocks approval if a linked claim has an unverified AI-generated citation
    const aiClaim: HistoricalClaim = {
      id: "claim-ai-1",
      assertion: "Test assertion",
      personalityIds: [],
      locationIds: [],
      eventIds: [],
      entityIds: [],
      earliestYear: null,
      latestYear: null,
      dateLabel: "Undated",
      datePrecision: "undated",
      supportingSourceIds: [],
      contradictingSourceIds: [],
      evidenceClassification: "unverified",
      verificationStatus: "unreviewed",
      editorialApproval: "draft",
      revisionHistory: [],
      aiGeneratedCitation: true,
    };
    expect(
      canApproveDocument(cleanDoc, [aiClaim], "editor@learnsikhi.org", "Reviewed entire dossier thoroughly.").allowed
    ).toBe(false);

    // Clean doc approves with valid reviewer + substantive note + no errata/AI claims
    const approved = applyDocumentReviewUpdate(
      cleanDoc,
      [],
      { editorialApproval: "approved", reviewerNotes: "Examined all cited primary editions and sources." },
      "editor@learnsikhi.org",
      "2026-12-24T12:00:00.000Z"
    );
    expect(approved.editorialApproval).toBe("approved");
    expect(approved.approvalHistory).toHaveLength(1);
    expect(approved.approvalHistory?.[0].actor).toBe("editor@learnsikhi.org");
  });

  it("blocks marking a source directly_inspected without concrete edition, locator, and notes", () => {
    const item: SourceVerificationItem = {
      id: "vq-test",
      workstream: "parallel_world_history_30",
      code: "H05G-WS002",
      author: "Test Author",
      work: "Test Work",
      edition: "Edition pending verification",
      passageOrLocator: "Locator pending verification",
      directUrl: null,
      inspectionStatus: "not_yet_inspected",
      supportedClaimIds: [],
      remainingUncertainties: "Not yet examined.",
      inspectorNotes: null,
      inspectedAt: null,
      inspectedBy: null,
      revisionHistory: [],
    };

    expect(() =>
      applyVerificationUpdate(item, { inspectionStatus: "directly_inspected" }, "reviewer-1")
    ).toThrow(/edition/i);

    expect(() =>
      applyVerificationUpdate(
        item,
        {
          inspectionStatus: "directly_inspected",
          edition: "Oxford University Press (2019)",
          passageOrLocator: "TBD",
          inspectorNotes: "Checked against library copy carefully.",
        },
        "reviewer-1"
      )
    ).toThrow(/locator/i);

    expect(() =>
      applyVerificationUpdate(
        item,
        {
          inspectionStatus: "directly_inspected",
          edition: "Oxford University Press (2019)",
          passageOrLocator: "pp. 112–114",
          inspectorNotes: "short",
        },
        "reviewer-1"
      )
    ).toThrow(/notes/i);

    const inspected = applyVerificationUpdate(
      item,
      {
        inspectionStatus: "directly_inspected",
        edition: "Oxford University Press (2019)",
        passageOrLocator: "pp. 112–114",
        inspectorNotes: "Confirmed date and wording directly against printed chapter 4.",
      },
      "reviewer-1",
      "2026-12-24T12:00:00.000Z"
    );
    expect(inspected.inspectionStatus).toBe("directly_inspected");
    expect(inspected.inspectedBy).toBe("reviewer-1");
    expect(inspected.revisionHistory).toHaveLength(1);
  });

  it("blocks leaking Phase 3 editorial arrays into the public dataset scope", () => {
    const base = buildPublicBaselineDataset();
    expect(validateKnowledgeDataset(base).ok).toBe(true);
    expect(
      validateKnowledgeDataset({
        ...base,
        scope: "public",
        sikhStacksEssays: [
          {
            id: "leak-essay",
            number: 1,
            title: "Leak test",
            subtitle: "Leak test",
            status: "outline_blocked_pending_source_approval",
            prerequisiteDocSlugs: [],
            prerequisiteVerificationIds: [],
            linkedEntityIds: [],
            linkedThemeCodes: [],
            sections: {
              establishedEvidence: "",
              sikhTeachingsAndGurbani: "",
              historicalContext: "",
              comparativeInterpretation: "",
              chronologicalCoincidence: "",
              documentedInfluence: "",
              modernRelevance: "",
            },
            antiSuperiorityGuardrail: "",
            reviewerNotes: null,
          },
        ],
      }).ok
    ).toBe(false);
  });

  it("keeps Phase 3 client components free of server-only imports and private canary strings", () => {
    const clientFiles = [
      "components/khoji/khoji-beginner-journeys.tsx",
      "components/khoji/khoji-editorial-studio.tsx",
      "components/khoji/khoji-workspace-client.tsx",
    ];
    const canaries = [
      "server-repository",
      "phase3-editorial-data",
      "data/private",
      "batch_03b_05h_parallel_world_history",
      "H08A-P01-001",
      "Bhangarnath",
      "ASSAM-C001",
    ];
    for (const rel of clientFiles) {
      const src = readFileSync(path.join(ROOT, rel), "utf8");
      for (const c of canaries) {
        expect(src, `${rel} must not contain ${c}`).not.toContain(c);
      }
    }

    // Confirm Phase 3 server builder keeps zero pre-inspected sources and real recovery audit
    const builderSrc = readFileSync(
      path.join(ROOT, "lib/knowledge/phase3-editorial-data.ts"),
      "utf8"
    );
    expect(builderSrc).toContain("missing-batch-01");
    expect(builderSrc).toContain("missing-batch-02");
    expect(builderSrc).toContain("missing-batch-03b-01-gaya");
    expect(builderSrc).toContain("Kurukshetra");
    expect(builderSrc).toContain("not a Batch 02 dossier");
    expect(builderSrc).toContain("vq-pakpattan-ang-1384");
    expect(builderSrc).toContain("vq-bhai-gurdas-kabitt-100");
    expect(builderSrc).not.toContain('inspectionStatus: "directly_inspected"');
    expect(builderSrc).toContain("outline_blocked_pending_source_approval");
  });
});
