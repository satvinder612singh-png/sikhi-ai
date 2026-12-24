import "server-only";

import type {
  HistoricalPeriodCoverage,
  KnowledgeDataset,
  MissingResearchRecord,
  SikhStacksEssayDraft,
  SourceInspectionStatus,
  SourceVerificationItem,
} from "@/lib/knowledge/schema";

/**
 * Truthful missing research recovery register recorded after forensic search across
 * authorised Google Drive (including Trash, Docs, Colab), and local Downloads.
 * Zero missing originals were silently regenerated.
 */
export function buildMissingResearchRegister(): MissingResearchRecord[] {
  return [
    {
      id: "missing-batch-01",
      item: "Batch 01 — Talwandi, early life & family",
      scope: "Early Guru Nanak Dev Ji biography (c. 1469–1485 CE), family context, and Rai Bhoi di Talwandi setting",
      status: "missing",
      locationsSearched: [
        "Google Drive master folder (01_Original_Research, 02_Verified_Research, 09_Progress_And_Backups)",
        "Google Drive Trash & full-content search ('LEVEL 1', 'Rai Bhoi', 'Talwandi')",
        "Google Docs & Colab notebooks",
        "Local archive exports",
      ],
      excludedUnrelatedArtefacts: [
        "learnsikhi_batch_01_v2_compliant.json / .csv (Dec 11 curriculum export — not a Khoji prose dossier)",
        "educational_content_batch_01_v1.json / .csv (Dec 11 curriculum export)",
      ],
      supportingArtefactsFound: [],
      guidance:
        "Original Khoji Markdown dossier unlocated. Do NOT label a reconstruction as an original; request prior Gemini export or commission a fresh cited draft.",
    },
    {
      id: "missing-batch-02",
      item: "Batch 02 — Sultanpur Lodhi, Kurukshetra & Bhai Mardana Ji",
      scope: "Sultanpur Lodhi period, Kali Bein, Modikhana, Kurukshetra solar eclipse dating, and Bhai Mardana Ji",
      status: "missing",
      locationsSearched: [
        "Google Drive master folder & Trash",
        "Google Drive full-content search ('Sultanpur Lodhi', 'Kurukshetra', 'Mardana')",
        "Colab notebooks ('LearnSikhi - Foundations research - Kurukshetra.ipynb', 'Learn Sikhi Research Lab')",
        "Local archive exports",
      ],
      excludedUnrelatedArtefacts: [
        "learnsikhi_batch_02_v1_compliant.json / .csv (Dec 11 curriculum export — not a Khoji prose dossier)",
        "Learn Sikhi Research Lab (1.5 MB Playwright / Archive.org script with zero Batch 02 prose)",
      ],
      supportingArtefactsFound: [
        "LearnSikhi - Foundations research - Kurukshetra.ipynb (private archive, 3.6 KB) — solar eclipse date calculation script referencing R.C. Kapoor (2017) & Pal Singh Purewal (1992). Supporting calculation artefact ONLY, not a Batch 02 dossier.",
      ],
      guidance:
        "Preserve the Kurukshetra calculation notebook as a supporting chronological reference when commissioning or recovering the original Batch 02 prose dossier.",
    },
    {
      id: "missing-batch-03b-01-gaya",
      item: "Batch 03B.01 — Gaya (batch_03b_01_gaya.md)",
      scope: "Eastern Udasi stop at Gaya, Bihar (preceding Jagannath Puri and Bengal)",
      status: "missing",
      locationsSearched: [
        "Google Drive Batch_03B folder & Trash",
        "Google Drive filename & content search ('batch_03b_01_gaya', 'Gaya')",
        "Colab notebooks & local archive exports",
      ],
      excludedUnrelatedArtefacts: [
        "Incidental cross-references inside Jagannath Puri, Bengal, Assam, Baghdad, and tracker files only",
      ],
      supportingArtefactsFound: [],
      guidance:
        "File is absent from Batch_03B. Record truthfully as missing; do not silently regenerate until an archival export is confirmed unavailable.",
    },
  ];
}

/**
 * Builds the structured 6-workstream Independent Source Verification Queue.
 * Epistemological rule: ZERO items start as `directly_inspected`.
 */
export function buildVerificationQueue(
  dataset: KnowledgeDataset
): SourceVerificationItem[] {
  const queue: SourceVerificationItem[] = [];

  // 1. All 30 Parallel World History sources (H05G-WS001–WS030)
  for (const src of dataset.parallelSources ?? []) {
    const needsInternalCheck = /internal knowledge requiring verification|unverified/i.test(
      src.inspectionStatus
    );
    const initialStatus: SourceInspectionStatus = needsInternalCheck
      ? "not_yet_inspected"
      : "partially_inspected";

    const supportedClaimIds = dataset.parallelWorldHistory
      .filter((ev) => (ev.sourceCodes ?? []).includes(src.code.toUpperCase()))
      .map((ev) => ev.id.toUpperCase());

    queue.push({
      id: `vq-${src.code.toLowerCase()}`,
      workstream: "parallel_world_history_30",
      code: src.code,
      author: src.author,
      work: src.work,
      edition: src.edition || "Edition pending verification",
      passageOrLocator: src.locator || "Locator pending verification",
      directUrl: src.url,
      inspectionStatus: initialStatus,
      supportedClaimIds,
      remainingUncertainties: `${src.inspectionStatus}. ${src.limitations}`.trim(),
      inspectorNotes: null,
      inspectedAt: null,
      inspectedBy: null,
      revisionHistory: [],
    });
  }

  // 2. Himalayan Audit 02 — Tibet, Ladakh & Pathar Sahib (batch_03b_05b)
  const ladakhClaims = dataset.claims
    .filter((c) => c.sourceDocumentSlug === "batch-03b-05b-tibet-ladakh-pathar-sahib")
    .map((c) => c.sourceClaimRef || c.id);

  queue.push(
    {
      id: "vq-audit-02-ladakh-corpus",
      workstream: "himalayan_audit_02",
      code: "AUDIT-02-MAIN",
      author: "Primary & secondary Himalayan historiography (to inspect)",
      work: "Himalayan Part 2 — Tibet, Ladakh & Gurdwara Pathar Sahib (14 claims)",
      edition: "Pending independent printed/archival edition check",
      passageOrLocator: "Claims H05B-C001 through H05B-C014",
      directUrl: null,
      inspectionStatus: "not_yet_inspected",
      supportedClaimIds: ladakhClaims,
      remainingUncertainties:
        "Next assigned independent historical audit following Audit 01 (Sumer/Kailash). Verify Ladakhi/Tibetan oral traditions separately from 16th-century documentary evidence and commemorative shrine history.",
      inspectorNotes: null,
      inspectedAt: null,
      inspectedBy: null,
      revisionHistory: [],
    },
    {
      id: "vq-audit-02-chronology",
      workstream: "himalayan_audit_02",
      code: "AUDIT-02-CHRONO",
      author: "Rinpungpa / Guge & Ladakhi chronicles (to inspect)",
      work: "Chronology of Western Tibet (1499 Guge) vs traditional Nanak Lama accounts",
      edition: "Pending scholarly edition check",
      passageOrLocator: "Cross-reference H05G-W011 & H05G-W021",
      directUrl: null,
      inspectionStatus: "not_yet_inspected",
      supportedClaimIds: ["H05G-W011", "H05G-W021"],
      remainingUncertainties:
        "Distinguish verified political dates (e.g. Rinpungpa overlordship 1499) from later devotional oral dating of Pathar Sahib boulder narratives.",
      inspectorNotes: null,
      inspectedAt: null,
      inspectedBy: null,
      revisionHistory: [],
    }
  );

  // 3. Himalayan Part 6 routes & geographical claims (batch_03b_05f)
  const part6Claims = dataset.claims
    .filter((c) => c.sourceDocumentSlug === "batch-03b-05f-remaining-himalayan-claims-and-routes")
    .map((c) => c.sourceClaimRef || c.id);

  const himalayanRoutes = (dataset.atlasRoutes ?? []).filter(
    (r) => r.routeKind === "udasi_schematic" && r.id.startsWith("route-h05f-")
  );

  queue.push({
    id: "vq-part6-h05f-l017",
    workstream: "himalayan_part_6_routes",
    code: "H05F-L017-CHECK",
    author: "Part 6 tracker cross-check",
    work: "Himalayan Part 6 Geographical Register (H05F-L017 vs Part 3 Sikkim)",
    edition: "Cross-reference pending between Part 3 & Part 6 drafts",
    passageOrLocator: "H05F-L017 & H05F-C001..C016",
    directUrl: null,
    inspectionStatus: "not_yet_inspected",
    supportedClaimIds: part6Claims,
    remainingUncertainties:
      "Tracker requires checking H05F-L017 against full Part 3 (Sikkim) and verifying all 11 corridors before upgrading any schematic map treatment.",
    inspectorNotes: null,
    inspectedAt: null,
    inspectedBy: null,
    revisionHistory: [],
  });

  for (const route of himalayanRoutes) {
    queue.push({
      id: `vq-${route.id}`,
      workstream: "himalayan_part_6_routes",
      code: route.name.split(":")[0]?.trim() || route.id.toUpperCase(),
      author: "Historical route register (draft)",
      work: route.name,
      edition: "Pending live GIS & primary itinerary verification",
      passageOrLocator: route.waypoints.map((w) => w.label).join(" → "),
      directUrl: null,
      inspectionStatus: "not_yet_inspected",
      supportedClaimIds: [route.id.toUpperCase()],
      remainingUncertainties: route.uncertaintyNote,
      inspectorNotes: null,
      inspectedAt: null,
      inspectedBy: null,
      revisionHistory: [],
    });
  }

  // 4. Pakpattan Ang 1384 Salok 119/120 erratum
  queue.push({
    id: "vq-pakpattan-ang-1384",
    workstream: "pakpattan_ang_1384",
    code: "ERRATUM-ANG-1384",
    author: "Sheikh Farid / Guru Nanak Dev Ji (attribution under check)",
    work: "Sri Guru Granth Sahib Ji — Salok Sheikh Farid Ke (Saloks 119 & 120)",
    edition: "Authoritative printed SGGS edition required (pending check)",
    passageOrLocator: "Ang 1384, Salok 119 & Salok 120 headings",
    directUrl: null,
    inspectionStatus: "unresolved",
    supportedClaimIds: ["ERRATUM-ANG-1384"],
    remainingUncertainties:
      "Reported erratum from preservation handoff attributes Salok 119 to Sheikh Farid and Salok 120 to Guru Nanak Dev Ji. Archived draft left untouched until checked directly against authoritative SGGS edition.",
    inspectorNotes: null,
    inspectedAt: null,
    inspectedBy: null,
    revisionHistory: [],
  });

  // 5. Five SGGS lines flagged in tests/cms/gurbani-text.test.ts (Foundations Lesson 01.1)
  const foundationsLines: { code: string; ang: string; excerpt: string; file: string }[] = [
    {
      code: "F01-SGGS-466-A",
      ang: "Ang 466",
      excerpt: "ਹਉਮੈ ਬੂਝੈ ਤਾ ਦਰੁ ਸੂਝੈ",
      file: "lib/foundations-lesson-01.ts",
    },
    {
      code: "F01-SGGS-286",
      ang: "Ang 286",
      excerpt: "ਤਿਸੁ ਜਨ ਕੀ ਤੂ ਸੇਵਾ ਲਾਗੁ",
      file: "lib/foundations-lesson-01.ts",
    },
    {
      code: "F01-SGGS-465-1",
      ang: "Ang 465 (occurrence 1)",
      excerpt: "ਸਿਖੀ ਸਿਖਿਆ ਗੁਰ ਵੀਚਾਰਿ",
      file: "lib/foundations-lesson-01.ts",
    },
    {
      code: "F01-SGGS-466-B",
      ang: "Ang 466",
      excerpt: "ਕਿਰਪਾ ਕਰੇ ਜੇ ਆਪਣੀ ਤਾ ਗੁਰ ਕਾ ਸਬਦੁ ਕਮਾਹਿ",
      file: "lib/foundations-lesson-01.ts",
    },
    {
      code: "F01-SGGS-465-2",
      ang: "Ang 465 (occurrence 2)",
      excerpt: "ਸਿਖੀ ਸਿਖਿਆ ਗੁਰ ਵੀਚਾਰਿ",
      file: "lib/foundations-lesson-01.ts",
    },
  ];
  for (const ln of foundationsLines) {
    queue.push({
      id: `vq-${ln.code.toLowerCase()}`,
      workstream: "foundations_gurbani_6",
      code: ln.code,
      author: "Sri Guru Granth Sahib Ji",
      work: `Foundations Lesson 01.1 — ${ln.excerpt}`,
      edition: "Pending check against Shabad OS / authoritative printed SGGS",
      passageOrLocator: `${ln.ang} (${ln.file})`,
      directUrl: null,
      inspectionStatus: "not_yet_inspected",
      supportedClaimIds: [ln.code],
      remainingUncertainties:
        "Flagged by tests/cms/gurbani-text.test.ts because verified-lines.json only covers the 62 lines reviewed on 13 Dec 2026. Text left completely unchanged until scholar verification.",
      inspectorNotes: null,
      inspectedAt: null,
      inspectedBy: null,
      revisionHistory: [],
    });
  }

  // 6. Bhai Gurdas Kabitt 100 (separate primary literary work from SGGS)
  queue.push({
    id: "vq-bhai-gurdas-kabitt-100",
    workstream: "bhai_gurdas_kabitt_100",
    code: "BG-KABITT-100",
    author: "Bhai Gurdas Ji",
    work: "Kabitt Savaiye — ਜੈਸਾ ਗੁਰਸਿਖ ਸਾਧਸੰਗਤ ਕੋ ਨਾਤਾ ਹੈ",
    edition: "Pending check against authoritative Kabitt Savaiye edition (separate from SGGS)",
    passageOrLocator: "Kabitt 100 (private Foundations Lesson 01.1 draft)",
    directUrl: null,
    inspectionStatus: "not_yet_inspected",
    supportedClaimIds: ["BG-KABITT-100"],
    remainingUncertainties:
      "Flagged by gurbani-text.test.ts alongside SGGS lines because it belongs to Bhai Gurdas Ji's Kabitt Savaiye rather than SGGS. Requires separate literary edition verification.",
    inspectorNotes: null,
    inspectedAt: null,
    inspectedBy: null,
    revisionHistory: [],
  });

  return queue;
}

/**
 * Real-count historical coverage dashboard (1300–1469, 1469–1539, 1539–1708).
 * Strictly ZERO fabricated completion percentages.
 */
export function buildPeriodCoverage(
  dataset: KnowledgeDataset,
  missingResearch: MissingResearchRecord[]
): HistoricalPeriodCoverage[] {
  const docs = dataset.documents;
  const approvedDocs = docs.filter((d) => d.editorialApproval === "approved").length;
  const heldOrDraftDocs = docs.filter((d) => d.editorialApproval !== "approved").length;

  const entitiesInRange = (start: number, end: number) =>
    dataset.entities.filter(
      (e) =>
        e.startYear !== null &&
        e.startYear >= start &&
        e.startYear <= end
    ).length;

  return [
    {
      id: "period-1300-1469",
      periodLabel: "World Before Guru Nanak Dev Ji",
      years: "1300–1469 CE",
      statusLabel: "Context only — no dedicated Khoji dossiers",
      dedicatedDossiers: 0,
      approvedDossiers: 0,
      draftOrHeldDossiers: 0,
      baselineEntities: entitiesInRange(1300, 1468),
      indexedClaims: 0,
      missingBatches: [],
      openBlockers: [
        "No standalone Khoji research batch commissioned yet for pre-1469 Punjab, Bhakti/Sufi precursors, or global conditions.",
      ],
      summary:
        "Background context currently appears only inside introductory sections of the 1469–1539 Parallel World History dossier and baseline atlas/history modules.",
    },
    {
      id: "period-1469-1539",
      periodLabel: "Guru Nanak Dev Ji",
      years: "1469–1539 CE",
      statusLabel: "Substantial drafts imported — 0 approved",
      dedicatedDossiers: docs.length,
      approvedDossiers: approvedDocs,
      draftOrHeldDossiers: heldOrDraftDocs,
      baselineEntities: entitiesInRange(1469, 1539),
      indexedClaims: dataset.claims.filter((c) => c.sourceDocumentSlug !== null).length,
      missingBatches: missingResearch.map((m) => m.item),
      openBlockers: [
        "3 original dossiers remain unlocated (Batch 01, Batch 02, Batch 03B.01 Gaya).",
        "Open Pakpattan Ang 1384 Salok 119/120 erratum unresolved.",
        "Audit 01 holds 12 formal findings + 6 unregistered assertions pending editorial review.",
        "Audit 02 (Tibet, Ladakh & Pathar Sahib) and Part 6 routes remain unverified.",
        "30 Parallel World History sources require direct edition/passage inspection.",
      ],
      summary:
        `Houses all ${docs.filter((d) => !d.isAudit).length} imported draft dossiers plus Audit 01 (${dataset.inventoryStats.totalWordCount.toLocaleString("en-GB")} verbatim words) and 46 parallel world history events.`,
    },
    {
      id: "period-1539-1708",
      periodLabel: "Subsequent Guru Periods",
      years: "1539–1708 CE",
      statusLabel: "Baseline records only — Khoji research not yet imported",
      dedicatedDossiers: 0,
      approvedDossiers: 0,
      draftOrHeldDossiers: 0,
      baselineEntities: entitiesInRange(1540, 1708),
      indexedClaims: dataset.claims.filter(
        (c) => c.sourceDocumentSlug === null
      ).length,
      missingBatches: [],
      openBlockers: [
        "No Khoji Drive dossiers imported for Guru Angad Dev Ji through Guru Gobind Singh Ji (1539–1708).",
        "Baseline knowledge-graph disputed claims (5) remain visible from existing site data.",
      ],
      summary:
        "Covered solely by existing verified LearnSikhi atlas, timeline, and knowledge-graph modules until dedicated Phase 4+ Khoji batches are researched.",
    },
  ];
}

/**
 * Six SikhStacks comparative essay editorial briefs anchored to canonical Khoji data.
 * Every essay stays blocked (`outline_blocked_pending_source_approval`) until prerequisites clear.
 */
export function buildSikhStacksEditorialBriefs(
  dataset: KnowledgeDataset
): SikhStacksEssayDraft[] {
  const docApproved = (slug: string) =>
    dataset.documents.find((d) => d.slug === slug)?.editorialApproval === "approved";

  const makeStatus = (prereqs: string[]): SikhStacksEssayDraft["status"] =>
    prereqs.every(docApproved) ? "ready_for_drafting" : "outline_blocked_pending_source_approval";

  return [
    {
      id: "sikhstacks-essay-01",
      number: 1,
      title: "The World Before Guru Nanak",
      subtitle: "Political, spiritual, and economic landscapes across Eurasia and Africa leading into 1469",
      status: makeStatus(["batch-03b-05h-parallel-world-history-1469-1539"]),
      prerequisiteDocSlugs: ["batch-03b-05h-parallel-world-history-1469-1539"],
      prerequisiteVerificationIds: ["vq-h05g-ws001", "vq-h05g-ws002"],
      linkedEntityIds: ["guru-nanak", "period-1469-1539-world"],
      linkedThemeCodes: ["CMP-01", "CMP-10", "CMP-11"],
      sections: {
        establishedEvidence:
          "Pre-1469 documentary anchor points (Lodi Sultanate rise 1451, Timurid Herat, early printing in Europe, Songhai trade hubs) — pending direct inspection of H05G-WS sources.",
        sikhTeachingsAndGurbani:
          "Keep canonical Gurbani separate from 15th-century background history; introduce Guru Nanak Dev Ji's later reflections on moral and political crisis only with verified Ang citations.",
        historicalContext:
          "1300–1469 baseline across Punjab, South Asia, Central Asia, Europe, Africa, East Asia, and the Americas — noting dedicated 1300–1469 Khoji dossiers are not yet written.",
        comparativeInterpretation:
          "Highlight structural conditions shared across regions (trade mobility, vernacularization, urban centres) without flattening distinct local traditions.",
        chronologicalCoincidence:
          "Clearly mark unrelated concurrent events (e.g., Onin War onset, Inca expansion) as Class E chronological coincidence.",
        documentedInfluence:
          "Limit documented connections (Class A/B) to trade networks, Persian/Arabic literary exchange, and North Indian political transitions.",
        modernRelevance:
          "Helps readers place Sikhi inside shared human history rather than isolating it from global developments.",
      },
      antiSuperiorityGuardrail:
        "Never portray pre-1469 South Asia, Europe, Africa, or Asia as uniformly 'backward' to dramatize the emergence of Sikhi.",
      reviewerNotes: null,
    },
    {
      id: "sikhstacks-essay-02",
      number: 2,
      title: "Guru Nanak and the European Renaissance",
      subtitle: "Parallel shifts in vernacular expression, humanism, and knowledge production (1469–1539)",
      status: makeStatus(["batch-03b-05h-parallel-world-history-1469-1539"]),
      prerequisiteDocSlugs: ["batch-03b-05h-parallel-world-history-1469-1539"],
      prerequisiteVerificationIds: ["vq-h05g-ws001", "vq-h05g-ws005"],
      linkedEntityIds: ["guru-nanak", "world-region-europe", "period-1469-1539-world"],
      linkedThemeCodes: ["CMP-01", "CMP-03", "CMP-07"],
      sections: {
        establishedEvidence:
          "Verified dates of European print expansion, Renaissance Florence/Rome, and early Gurmukhi pothi/kirtan traditions (pending source checks).",
        sikhTeachingsAndGurbani:
          "Verified references to vernacular Punjabi/Sant Bhasha expression and accessible Sangat learning (no fabricated quotations).",
        historicalContext:
          "Two distinct cultural ecosystems: Italian city-states & print guilds vs Lodi/early Mughal Punjab & manuscript/oral kirtan discipline.",
        comparativeInterpretation:
          "Examine how both environments widened access to ideas beyond narrow hereditary elites, while using markedly different institutions and philosophies.",
        chronologicalCoincidence:
          "Leonardo da Vinci, Copernicus, and Guru Nanak Dev Ji overlapping in time represent Class D/E parallels — zero direct contact.",
        documentedInfluence:
          "None documented between Guru Nanak Dev Ji and European Renaissance figures.",
        modernRelevance:
          "Encourages nuanced cross-cultural literacy about creativity, oral preservation, and accessible learning.",
      },
      antiSuperiorityGuardrail:
        "Never claim Guru Nanak 'met' Renaissance figures or frame European printing vs Punjabi oral kirtan as a hierarchy.",
      reviewerNotes: null,
    },
    {
      id: "sikhstacks-essay-03",
      number: 3,
      title: "Guru Nanak and the Protestant Reformation",
      subtitle: "Comparing critiques of priestly authority without erasing theological differences",
      status: makeStatus(["batch-03b-05h-parallel-world-history-1469-1539"]),
      prerequisiteDocSlugs: ["batch-03b-05h-parallel-world-history-1469-1539"],
      prerequisiteVerificationIds: ["vq-h05g-ws001"],
      linkedEntityIds: ["guru-nanak", "world-ev-h05g-w010", "world-ev-h05g-w035"],
      linkedThemeCodes: ["CMP-02", "CMP-03", "CMP-04"],
      sections: {
        establishedEvidence:
          "Martin Luther's Wittenberg theses (1517) and early Sikh critiques of hollow ritual/priestly mediation (pending direct H05G-WS verification).",
        sikhTeachingsAndGurbani:
          "Focus strictly on verified passages on Shabad, humility, and ethical practice (distinguish canonical Gurbani from commentary).",
        historicalContext:
          "Holy Roman Empire indulgence controversies vs Punjab's multi-religious landscape (Hindu, Muslim, Nath, Sufi, Bhakti).",
        comparativeInterpretation:
          "Contrast Luther's sola scriptura and Christian soteriology with Guru Nanak's Ik Oankaar, Naam, and Sangat ethics (Class D thematic parallel).",
        chronologicalCoincidence:
          "1517 in Wittenberg and Guru Nanak's later Udasi/Kartarpur era are strictly Class E chronological coincidence.",
        documentedInfluence:
          "Zero direct historical contact or influence between Wittenberg and Punjab.",
        modernRelevance:
          "Demonstrates how careful comparison respects genuine philosophical differences instead of calling Sikhi 'the Protestantism of India'.",
      },
      antiSuperiorityGuardrail:
        "Avoid simplistic labels such as 'Eastern Luther' or claims that one tradition perfected the other.",
      reviewerNotes: null,
    },
    {
      id: "sikhstacks-essay-04",
      number: 4,
      title: "Langar: Equality Beyond Philosophy",
      subtitle: "From Kartarpur's shared kitchen to comparative global practices of mutual aid and dignity",
      status: makeStatus([
        "batch-03b-05h-parallel-world-history-1469-1539",
        "batch-03a-01-achal-batala",
      ]),
      prerequisiteDocSlugs: [
        "batch-03b-05h-parallel-world-history-1469-1539",
        "batch-03a-01-achal-batala",
      ],
      prerequisiteVerificationIds: ["vq-h05g-ws001"],
      linkedEntityIds: ["loc-kartarpur-ravi", "guru-nanak", "concept-seva"],
      linkedThemeCodes: ["CMP-07", "CMP-08", "CMP-12"],
      sections: {
        establishedEvidence:
          "Documented Kartarpur community settlement (c. 1521–1539) and early institutional continuation under Guru Angad Dev Ji / Mata Khivi Ji.",
        sikhTeachingsAndGurbani:
          "Verified Gurbani teachings on egalitarian dignity, Seva, and Kirat Karni (honest labour) & Vand Chhakna (sharing).",
        historicalContext:
          "Caste/varna dining boundaries in 16th-century South Asia alongside Sufi langar/khanqah hospitality practices.",
        comparativeInterpretation:
          "Compare practical institutional equality with other historical charity/hospitality models across South Asia and the Mediterranean.",
        chronologicalCoincidence:
          "Note contemporaneous 16th-century European/Ottoman poor-relief institutions as independent developments (Class C/D).",
        documentedInfluence:
          "Acknowledge documented regional South Asian hospitality precedents (including Chishti Sufi khanqahs) while tracing Sikh Langar's distinct anti-caste institutional ethos.",
        modernRelevance:
          "Connects everyday food justice and dignity to historical community design.",
      },
      antiSuperiorityGuardrail:
        "Acknowledge Sufi khanqah and broader charitable traditions honestly; never imply equality was invented exclusively in one society.",
      reviewerNotes: null,
    },
    {
      id: "sikhstacks-essay-05",
      number: 5,
      title: "Religious Authority and Human Dignity in the Fifteenth and Sixteenth Centuries",
      subtitle: "How thinkers across four continents questioned hierarchy, ritual, and exclusion",
      status: makeStatus(["batch-03b-05h-parallel-world-history-1469-1539"]),
      prerequisiteDocSlugs: ["batch-03b-05h-parallel-world-history-1469-1539"],
      prerequisiteVerificationIds: ["vq-h05g-ws001"],
      linkedEntityIds: ["guru-nanak", "world-ev-h05g-w042", "world-ev-h05g-w017"],
      linkedThemeCodes: ["CMP-02", "CMP-04", "CMP-08", "CMP-12"],
      sections: {
        establishedEvidence:
          "Comparative primary evidence across Punjab, Ming China (Wang Yangming), West Africa (Timbuktu scholarship), and Europe (pending source checks).",
        sikhTeachingsAndGurbani:
          "Verified passages affirming human dignity and ethical accountability over birth-based status.",
        historicalContext:
          "Social stratification across early modern agrarian states — caste, feudal serfdom, enslaved trade expansion, gendered hierarchies.",
        comparativeInterpretation:
          "Examine how very different intellectual vocabularies confronted rigid authority structures (Class C/D).",
        chronologicalCoincidence:
          "Concurrent debates across Jiangxi, Timbuktu, Rajasthan, and Wittenberg are strictly non-causal parallels.",
        documentedInfluence:
          "Distinguish internal South Asian Bhakti/Sant dialogues (Class B) from unrelated Eurasian/African developments (Class D/E).",
        modernRelevance:
          "Invites readers to examine how dignity, authority, and accountability still interact today.",
      },
      antiSuperiorityGuardrail:
        "Do not conflate spiritual critique of caste/gender hierarchy with modern 21st-century democratic institutions.",
      reviewerNotes: null,
    },
    {
      id: "sikhstacks-essay-06",
      number: 6,
      title: "Guru Nanak's Teachings in an Age of Expanding Empires",
      subtitle: "Ethical witness amid the Lodi, Mughal, Safavid, Ottoman, and Iberian imperial transitions",
      status: makeStatus(["batch-03b-05h-parallel-world-history-1469-1539"]),
      prerequisiteDocSlugs: ["batch-03b-05h-parallel-world-history-1469-1539"],
      prerequisiteVerificationIds: ["vq-h05g-ws001"],
      linkedEntityIds: ["guru-nanak", "world-ev-h05g-w040", "world-ev-h05g-w034"],
      linkedThemeCodes: ["CMP-09", "CMP-10", "CMP-11"],
      sections: {
        establishedEvidence:
          "Verified imperial turning points: Babur's Panipat victory (1526), Safavid Tabriz (1501), Ottoman Cairo/Hejaz (1517) & Baghdad (1534), Iberian Atlantic/Indian Ocean expansion.",
        sikhTeachingsAndGurbani:
          "Babarvani compositions (Angs 360, 417–18, 722–23) — verify every verse and Ang citation before drafting public text.",
        historicalContext:
          "Gunpowder empires, displacement of ordinary civilians, shifting taxation, and cross-ocean colonial conquest (Americas, Indian Ocean).",
        comparativeInterpretation:
          "Examine ordinary people's experience of conquest and displacement across Punjab, Mesoamerica, the Andes, and Eastern Europe (Class C/D).",
        chronologicalCoincidence:
          "Explicitly distinguish Babur's documented Punjab campaign (Class A) from Spanish conquests in Mexico/Peru (Class E chronological coincidence).",
        documentedInfluence:
          "Babur's campaigns in Punjab directly intersect Guru Nanak's lifetime witness (Class A); Ottoman/Safavid shifts form wider West Asian context (Class B).",
        modernRelevance:
          "Frames ethical courage and compassion for civilians during periods of geopolitical upheaval.",
      },
      antiSuperiorityGuardrail:
        "Maintain neutral historical tone toward all imperial populations and avoid sensationalizing warfare.",
      reviewerNotes: null,
    },
  ];
}
