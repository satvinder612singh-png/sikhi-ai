/**
 * Turns the registers inside the dossiers into linked records, and the audits into proposed corrections.
 *
 * - `raw/Integration/names_map.json` (private) says which names are the same record. A name it does not hold becomes a
 *   draft record of its own, tagged `kind-guessed`, so future research imports without new code.
 * - Everything arrives as draft or held. Words such as "Verified" in the research are kept as the research's own words.
 * - No position is made up: a marker exists only where a register writes coordinates.
 * - A correction is only ever proposed here. Nothing changes a chapter.
 */
import fs from "node:fs";
import path from "node:path";
import {
  clean, evidenceFromWords, guessKind, hasGurmukhi, locatePassage, parsePosition, quoted, readAuditRows, readClaims, readFindings, readLinkLines, readLinkTables,
  readMasterRows, readOpenQuestions, readOutstanding, readPlaces, readSources, readTables, readVisuals, slugify, urlsIn,
} from "./registers.mjs";
import { consolidateCorrections } from "./synthesis.mjs";

const EMPTY_MAP = { entities: [], works: [], places: {}, placeLabels: {}, hubs: {}, hubRelation: {}, extends: {}, audits: {}, superseded: {}, documentEntities: {}, positionsFromText: [], provenance: {}, skipNames: [] };
export const loadNamesMap = (rawDir) => {
  const file = path.join(rawDir, "Integration/names_map.json");
  return fs.existsSync(file) ? { ...EMPTY_MAP, ...JSON.parse(fs.readFileSync(file, "utf8")) } : EMPTY_MAP;
};

const REVIEW = { verificationStatus: "unreviewed", editorialApproval: "draft" };

/** What the research says about a place: documented in history, linked to a journey by tradition, or disputed. */
export function placeAssociation(text) {
  const s = String(text).toLowerCase();
  if (/exclud|definitively (not|belong)/.test(s)) return "excluded";
  if (/unverified|disputed|refuted|anachron|speculative|late 20th|\be6\b|contested/.test(s)) return "disputed";
  if (/tradition|janamsakhi|\be[34]\b/.test(s)) return "tradition";
  return "documented";
}
const ASSOCIATION_EVIDENCE = { excluded: "later_historical_evidence", disputed: "disputed", tradition: "traditional_account", documented: "later_historical_evidence" };

const relationType = (words) =>
  /traditionally[- ]associated|traditionally debated/i.test(words) ? "visited-tradition" : /contemporary/i.test(words) ? "contemporary-with" : /founded/i.test(words) ? "founded" : /source|scriptural|gurbani link/i.test(words) ? "cited-in" : /theme/i.test(words) ? "taught-about" : "associated-with";

export function importDossiers({ rawDir, documents, claims, nowIso }) {
  const map = loadNamesMap(rawDir);
  const out = { entities: [], extensions: [], relations: [], sources: [], claims: [], verificationItems: [], visualAssets: [], corrections: [], hubs: { ...map.hubs }, guessed: [], sourceCitations: 0 };
  const bySlug = new Map(documents.map((d) => [d.slug, d]));
  // A short title for readers. The file's own heading is kept beside it.
  for (const d of documents) { d.originalTitle = d.title; d.title = map.titles?.[d.slug] ?? d.title; }
  const byName = new Map(), spec = new Map();
  for (const e of map.entities) { spec.set(e.id, e); for (const n of e.names) byName.set(n, e.id); }

  const entities = new Map(), extensions = new Map(), relIds = new Set();
  const touch = (id, slug) => {
    const target = entities.get(id) ?? extensions.get(id);
    if (target) { if (slug && !target.documentSlugs.includes(slug)) target.documentSlugs.push(slug); return target; }
    const s = spec.get(id);
    if (s && !s.new) { const x = { id, documentSlugs: slug ? [slug] : [], aliases: [] }; extensions.set(id, x); return x; }
    const e = {
      id, kind: s?.kind ?? "place", label: s?.label ?? map.placeLabels[id] ?? id, labelPa: s?.labelPa ?? null, aliases: s ? s.names.filter((n) => n !== s.label) : [], summary: "",
      eraOrDate: s?.startYear ? (s.endYear && s.endYear !== s.startYear ? `${s.startYear}–${s.endYear} CE` : `${s.startYear} CE`) : null, startYear: s?.startYear ?? null, endYear: s?.endYear ?? null,
      coordinates: null, evidenceClassification: "unverified", ...REVIEW, sourceIds: [], documentSlugs: slug ? [slug] : [], href: slug ? `/khoji-preview/research/${slug}` : null,
      sectionLabel: "Research register (Draft)", tags: s ? [s.category] : [],
    };
    entities.set(id, e);
    return e;
  };
  const idFor = (name, slug) => {
    const known = byName.get(name);
    if (known) { touch(known, slug); return known; }
    const id = `reg-${slugify(name).slice(0, 60)}`, guess = guessKind(name);
    if (!entities.has(id)) {
      const e = touch(id, slug);
      Object.assign(e, { kind: guess.kind, label: name, tags: [guess.category, "kind-guessed"] });
      byName.set(name, id); out.guessed.push({ id, name, kind: guess.category, documentSlug: slug });
    }
    return id;
  };
  const link = (r) => {
    if (r.sourceId === r.targetId || relIds.has(r.id)) return;
    relIds.add(r.id);
    out.relations.push({ sourceIds: [], impliesInfluence: false, ...REVIEW, ...r });
  };
  /** The record a dossier's own links start from: its place on the map, or the document itself. */
  const own = (slug) => out.hubs[slug] ?? LEGACY_HUBS[slug] ?? `doc-${slug}`;

  for (const [slug, id] of Object.entries(map.hubs)) {
    const doc = bySlug.get(slug);
    if (!doc) { delete out.hubs[slug]; continue; }
    const e = touch(id, slug);
    Object.assign(e, { summary: doc.summary, evidenceClassification: "traditional_account", sectionLabel: `${doc.batch.replace(/_/g, " ")} (Draft)`, tags: ["place", "udasi-research", "assoc-tradition", doc.batch.toLowerCase()] });
    link({ id: `rel-udasi-gn-${id}`, sourceId: "guru-nanak", targetId: id, relation: "visited-tradition", label: map.hubRelation[id] ?? "traditional journey", evidenceClassification: "traditional_account" });
  }

  const sources = new Map();
  for (const doc of documents) {
    const { slug } = doc, tables = readTables(doc.fullMarkdown), here = own(slug);
    if (map.provenance[slug]) { doc.provenanceNote = map.provenance[slug]; doc.openFlags.push(`Provenance: ${map.provenance[slug]}`); }
    if (map.superseded[slug] && bySlug.has(map.superseded[slug])) { doc.supersededBy = map.superseded[slug]; doc.openFlags.push("Replaced by a newer version of this register."); }
    doc.registerOnly = !doc.isAudit && (!doc.levels.length || Boolean(map.workingPapers?.includes(doc.slug)));
    if (doc.isAudit) continue;

    // Sources: one record for one work, with every place the dossiers cite it.
    const rows = readSources(tables), refToSource = new Map();
    for (const s of rows) {
      const work = map.works.find((w) => new RegExp(w.match, "i").test(s.title)), key = work?.id ?? slugify(s.title).slice(0, 70);
      if (!key) continue;
      const id = `src-${key}`;
      if (!sources.has(id)) {
        sources.set(id, {
          id, title: (work && spec.get(work.id)?.label) || s.title, author: s.author || null, classification: /sri guru granth sahib|vaaran bhai gurdas|janamsakhi \(|b40|puratan|baburnama|rashidi/i.test(s.title) ? "primary" : /wikipedia|google maps|commons|tourism|scribd|blogspot/i.test(`${s.title} ${s.author} ${s.urls[0] ?? ""}`) ? "tertiary" : "secondary",
          yearOrEdition: [s.edition, s.publisher].filter(Boolean).join(", ") || null, url: s.urls[0] ?? null, locator: s.locator || null,
          provenanceNote: ["Recorded by the research; not yet opened by an editor.", s.limitations].filter(Boolean).join(" "), editorialApproval: "draft", citations: [],
        });
      }
      const rec = sources.get(id);
      if (!rec.url && s.urls[0]) rec.url = s.urls[0];
      rec.citations.push({ ref: s.ref ?? `Row ${s.row}`, title: s.title, author: s.author || null, documentSlug: slug, locator: s.locator || null, urls: s.urls, inspection: s.inspection || null, establishes: s.establishes || null });
      out.sourceCitations += 1;
      if (s.ref) refToSource.set(s.ref, id);
      if (work) {
        touch(work.id, slug);
        link({ id: `rel-cites-${slug}-${work.id}`, sourceId: here, targetId: work.id, relation: "cited-in", label: `cited in the source register${s.ref ? ` (${s.ref})` : ""}`, evidenceClassification: "scholarly_interpretation", sourceIds: [id] });
      }
    }
    doc.sourceIds = Array.from(new Set([...doc.sourceIds, ...rows.map((s) => { const w = map.works.find((x) => new RegExp(x.match, "i").test(s.title)); return `src-${w?.id ?? slugify(s.title).slice(0, 70)}`; })]));
    const refsIn = (text) => {
      const refs = [...String(text).matchAll(/\b([A-Z0-9]+)-S(\d+)\b|\bS(\d{3})\b/g)];
      const prefix = String(text).match(/\b([A-Z0-9]+)-S\d+/)?.[1];
      return Array.from(new Set(refs.map((m) => refToSource.get(m[1] ? `${m[1]}-S${m[2]}` : `${prefix}-S${m[3]}`)).filter(Boolean)));
    };

    for (const c of readClaims(tables)) {
      const id = `claim-${slug}-${slugify(c.ref)}`;
      if (claims.some((x) => x.id === id) || out.claims.some((x) => x.id === id)) continue;
      out.claims.push({
        id, assertion: c.assertion, personalityIds: ["guru-nanak"], locationIds: [], eventIds: [], entityIds: Array.from(new Set(["guru-nanak", here])), earliestYear: null, latestYear: null, dateLabel: "See the claim", datePrecision: c.evidence === "disputed" ? "disputed" : "undated",
        uncertaintyNote: `The research's own class: ${c.evidenceText || "none"}. Its own status: ${c.researchStatus || "none"}.`, supportingSourceIds: refsIn(c.reasoning), contradictingSourceIds: [], evidenceClassification: c.evidence, ...REVIEW,
        auditStatus: "unaudited", sourceDocumentSlug: slug, sourceClaimRef: c.ref, reviewerNotes: c.reasoning || null,
        revisionHistory: [{ at: nowIso, actor: "import-khoji-research.mjs", note: `Imported from the claim register of ${slug} as an unreviewed record.`, nextVerificationStatus: "unreviewed", nextEvidenceClassification: c.evidence, nextEditorialApproval: "draft" }], aiGeneratedCitation: false,
      });
    }

    for (const p of readPlaces(tables)) {
      const short = p.name.replace(/\s*\(.*$/, "").replace(/,.*$/, "").trim();
      const id = map.places[p.ref] ?? map.places[p.name] ?? `place-${slugify(short)}`;
      const isLegacyHub = Object.values(LEGACY_HUBS).includes(id), association = placeAssociation(`${p.association} ${p.rowText.includes("Excluded for Guru Nanak") ? "excluded" : ""}`);
      const e = touch(id, slug);
      if ("kind" in e && !spec.get(id)?.new) { e.label = map.placeLabels[id] ?? short; e.kind = "place"; }
      if ("kind" in e) {
        if (!e.summary) e.summary = [p.role, p.association && `Association as recorded: ${p.association}.`].filter(Boolean).join(" ");
        e.modernSiteName ??= [p.name, p.country].filter(Boolean).join(", ") || null;
        if (p.historicalName && !e.aliases.includes(p.historicalName)) e.aliases.push(p.historicalName);
        if (!e.tags.some((t) => t.startsWith("assoc-"))) { e.tags = Array.from(new Set([...e.tags, "place", `assoc-${association}`])); e.evidenceClassification = ASSOCIATION_EVIDENCE[association]; }
      }
      if (p.position && !isLegacyHub) {
        const at = { lat: p.position.lat, lon: p.position.lon, precision: association === "disputed" ? "disputed_location" : p.position.rough ? "approximate_region" : "exact_site", modernName: p.name || null, uncertaintyNote: `As written in the research: ${p.position.asWritten}. The marker shows the place, not proof of a visit.` };
        if (!e.coordinates) e.coordinates = at;
      }
      if (p.ref) e.registerRefs = Array.from(new Set([...(e.registerRefs ?? []), p.ref]));
      link({ id: `rel-place-${slug}-${id}`, sourceId: here, targetId: id, relation: "associated-with", label: { excluded: "studied and excluded for Guru Nanak Dev Ji", disputed: "disputed or unverified association", tradition: "associated by tradition", documented: "documented place in this chapter" }[association], evidenceClassification: ASSOCIATION_EVIDENCE[association] });
    }

    const links = [...readLinkLines(doc.fullMarkdown).map((l) => ({ ...l, evidence: l.line })), ...readLinkTables(tables)];
    links.forEach((l, i) => {
      if (map.skipNames.includes(l.to) || map.skipNames.includes(l.from)) return; // a chapter that is planned, not a record
      const a = l.from ? idFor(l.from, slug) : here, b = idFor(l.to, slug);
      const scale = l.relation.match(/\bE[1-7]\b/)?.[0], cls = l.relation.match(/\bClass ([A-F](?:\/[A-F])?)/)?.[1] ?? null;
      const evidence = scale ? { E1: "contemporary_evidence", E2: "later_historical_evidence", E3: "traditional_account", E4: "traditional_account", E5: "scholarly_interpretation", E6: "disputed", E7: "unverified" }[scale] : evidenceFromWords(`${l.relation} ${l.evidence}`);
      // Classes A and B claim influence, so an import never sets them; the research's wording stays in the label.
      link({ id: `rel-kg-${slug}-${i + 1}`, sourceId: a, targetId: b, relation: relationType(l.relation), label: l.relation, evidenceClassification: evidence, ...(cls && /^[C-F]$/.test(cls) ? { parallelClass: cls } : {}), disputeNote: cls && /[AB]/.test(cls) ? `The research proposes class ${cls}. An editor decides whether that stands.` : l.from ? null : l.evidence || null });
    });

    for (const id of map.documentEntities[slug] ?? []) { touch(id, slug); link({ id: `rel-doc-${slug}-${id}`, sourceId: here, targetId: id, relation: "documented-in", label: "studied in this chapter", evidenceClassification: "unverified" }); }

    // Gurbani locators the chapter quotes. Only the Ang number is kept; no line of Gurbani is copied into a record.
    const angs = Array.from(new Set(doc.gurbaniReferences.map((g) => g.ang).filter((n) => n && n <= 1430)));
    for (const n of angs) (out._angs ??= new Map()).set(n, [...(out._angs.get(n) ?? []), slug]);

    readOpenQuestions(doc.fullMarkdown).forEach((q, i) => out.verificationItems.push({
      id: `vq-open-${slug}-${i + 1}`, workstream: "dossier_open_questions", code: `${slug.replace(/^batch-/, "").split("-").slice(0, 2).join("-").toUpperCase()}-Q${String(i + 1).padStart(2, "0")}`, author: doc.title, work: q.text.length > 180 ? `${q.text.slice(0, 177)}…` : q.text,
      edition: "Open question in the chapter", passageOrLocator: q.heading, directUrl: null, inspectionStatus: "unresolved", supportedClaimIds: [], remainingUncertainties: q.text, inspectorNotes: null, inspectedAt: null, inspectedBy: null, revisionHistory: [],
    }));
    for (const v of readVisuals(tables)) out.visualAssets.push({ id: v.ref.toLowerCase(), ...v, documentSlug: slug });
  }

  // An Ang becomes a record when two or more chapters rest on it, or when a register links to it by name.
  for (const [n, slugs] of out._angs ?? []) {
    const named = `gurbani-ang-${n}`, unique = Array.from(new Set(slugs));
    if (unique.length < 2 && !entities.has(named)) continue;
    for (const slug of unique) {
      const e = touch(named, slug);
      if (!spec.has(named)) Object.assign(e, { kind: "work", label: `Ang ${n}`, tags: ["gurbani"] });
      Object.assign(e, { evidenceClassification: "contemporary_evidence", summary: `Sri Guru Granth Sahib Ji, Ang ${n}. Cited in ${unique.length} ${unique.length === 1 ? "chapter" : "chapters"}. Read the Ang itself for its words.`, tags: Array.from(new Set([...e.tags, "gurbani"])) });
      link({ id: `rel-ang-${n}-${slug}`, sourceId: own(slug), targetId: named, relation: "cited-in", label: "Gurbani cited in this chapter", evidenceClassification: "contemporary_evidence" });
    }
  }
  delete out._angs;

  for (const p of map.positionsFromText) {
    const doc = bySlug.get(p.document), line = doc?.fullMarkdown.split(/\r?\n/).find((l) => new RegExp(p.line).test(l)), at = line && parsePosition(line);
    if (!at) continue;
    const e = touch(p.id, p.document);
    if (p.label) Object.assign(e, { label: p.label, kind: "place", tags: ["place", "assoc-tradition"], evidenceClassification: "traditional_account", summary: e.summary || `Place studied in ${doc.title}.` });
    e.coordinates = { lat: at.lat, lon: at.lon, precision: "approximate_region", modernName: p.label ?? null, uncertaintyNote: "Position as written in the research. It marks the town, not a verified site or visit." };
    if (p.link) { touch(p.link, p.document); link({ id: `rel-pos-${p.id}`, sourceId: p.id, targetId: p.link, relation: "associated-with", label: "setting of the tradition", evidenceClassification: "traditional_account" }); }
  }

  for (const [slug, parents] of Object.entries(map.extends)) {
    const doc = bySlug.get(slug);
    if (!doc) continue;
    doc.extendsSlugs = parents.filter((p) => bySlug.has(p));
    for (const p of doc.extendsSlugs) { const parent = bySlug.get(p); parent.expansionSlugs = Array.from(new Set([...(parent.expansionSlugs ?? []), slug])); link({ id: `rel-extends-${slug}-${p}`, sourceId: own(slug), targetId: own(p), relation: "associated-with", label: "adds to this chapter", evidenceClassification: "unverified" }); }
  }

  out.corrections = readCorrections({ rawDir, map, documents, bySlug, claims: [...claims, ...out.claims], out, own, link });
  for (const e of entities.values()) if (!e.summary) e.summary = `Named in ${e.documentSlugs.map((s) => bySlug.get(s)?.title).filter(Boolean).slice(0, 3).join("; ") || "the research registers"}.`;
  out.entities = [...entities.values()];
  out.extensions = [...extensions.values()];
  out.sources = [...sources.values()];
  return out;
}

/** Dossiers whose place record is made by the server code, so links must point at that record. */
export const LEGACY_HUBS = {
  "batch-03a-01-achal-batala": "udasi-achal-batala", "batch-03a-02-pakpattan-ajodhan": "udasi-pakpattan", "batch-03a-03-multan": "udasi-multan", "batch-03a-04-mecca": "udasi-mecca", "batch-03a-05-baghdad": "udasi-baghdad",
  "batch-03b-02-jagannath-puri": "udasi-jagannath-puri", "batch-03b-03-bengal": "udasi-bengal", "batch-03b-04-assam": "udasi-assam", "batch-03b-05a-sumer-kailash-siddhas": "udasi-sumer-kailash", "batch-03b-05b-tibet-ladakh-pathar-sahib": "udasi-tibet-ladakh",
  "batch-03b-05c-sikkim-gurudongmar-chungthang": "udasi-sikkim", "batch-03b-05d-nepal-kathmandu-nanak-math": "udasi-nepal", "batch-03b-05e-uttarakhand-nanakmatta-reetha-sahib": "udasi-uttarakhand",
};

function readCorrections({ rawDir, map, documents, bySlug, claims, out, own, link }) {
  const audits = documents.filter((d) => d.isAudit), auditRows = new Map(), masters = [], outstanding = new Map();
  const targetOf = (auditSlug) => { const hit = Object.entries(map.audits).find(([a]) => auditSlug.startsWith(a)); return hit ? documents.find((d) => !d.isAudit && d.slug.startsWith(hit[1])) ?? null : null; };
  for (const doc of audits) {
    const tables = readTables(doc.fullMarkdown), target = targetOf(doc.slug);
    if (target) { doc.auditsSlug = target.slug; target.auditSlugs = Array.from(new Set([...(target.auditSlugs ?? []), doc.slug])); link({ id: `rel-audit-${doc.slug}`, sourceId: `doc-${doc.slug}`, targetId: own(target.slug), relation: "cited-in", label: "independent audit of this chapter", evidenceClassification: "scholarly_interpretation", verificationStatus: "held", editorialApproval: "held" }); }
    if (doc.supersededBy) continue;
    for (const r of readAuditRows(tables)) auditRows.set(r.id, { ...r, auditSlug: doc.slug, targetSlug: target?.slug ?? null });
    for (const r of readMasterRows(tables)) masters.push({ ...r, registerSlug: doc.slug });
    for (const o of readOutstanding(tables)) {
      for (const id of o.masterIds) outstanding.set(id, o);
      out.verificationItems.push({
        id: `vq-${o.id.toLowerCase()}`, workstream: "himalayan_outstanding_evidence", code: o.id, author: "Outstanding evidence register", work: o.target, edition: o.why, passageOrLocator: `For ${o.masterIds.join(", ")}`, directUrl: null, inspectionStatus: "unresolved",
        supportedClaimIds: o.masterIds, remainingUncertainties: `To close it: ${o.action}`, inspectorNotes: null, inspectedAt: null, inspectedBy: null, revisionHistory: [],
      });
    }
    for (const f of readFindings(tables)) {
      const chapter = documents.find((d) => !d.isAudit && d.slug.startsWith(`batch-03b-${f.draft}-`));
      out.claims.push({
        id: `claim-finding-${slugify(f.id)}`, assertion: f.finding, personalityIds: [], locationIds: [], eventIds: [], entityIds: [chapter ? own(chapter.slug) : `doc-${doc.slug}`], earliestYear: null, latestYear: null, dateLabel: "Audit finding", datePrecision: "undated",
        uncertaintyNote: "The audit reports this as confirmed. No editor has checked it yet.", supportingSourceIds: [], contradictingSourceIds: [], evidenceClassification: "scholarly_interpretation", verificationStatus: "held", editorialApproval: "held", auditStatus: "held-for-review",
        sourceDocumentSlug: chapter?.slug ?? doc.slug, sourceClaimRef: f.id, reviewerNotes: f.evidence, revisionHistory: [], aiGeneratedCitation: false,
      });
    }
  }

  const make = ({ id, kind, auditIds, registerSlug, auditSlug, target, section, original, problem, replacement, evidence, status, priority, extraClaims = "" }) => {
    const open = outstanding.get(id) ?? null, urls = urlsIn(`${evidence} ${replacement}`), all = `${original} ${problem} ${replacement} ${evidence} ${status}`;
    const blocked = Boolean(open) || /inaccessible|paywalled|pending|awaiting|requires (direct|additional)/i.test(`${status} ${evidence} ${problem}`);
    const prefix = target ? { "batch-03b-05b": "H05B", "batch-03b-05c": "H05C", "batch-03b-05d": "H05D", "batch-03b-05e": "H05E", "batch-03b-05f": "H05F" }[target.slug.slice(0, 13)] : null;
    const refs = new Set([...`${section} ${problem} ${extraClaims}`.matchAll(/\b(HC-\d+|[A-Z0-9]+-C\d{3})\b/g)].map((m) => m[1]));
    for (const m of section.matchAll(/(?<![A-Z0-9]-)\bC(\d{3})\b/g)) if (prefix) refs.add(`${prefix}-C${m[1]}`);
    const claimIds = target ? claims.filter((c) => c.sourceDocumentSlug === target.slug && refs.has(c.sourceClaimRef)).map((c) => c.id) : [];
    const passages = target && original ? quoted(original).map((q) => ({ text: q, ...locatePassage(target.fullMarkdown, q) })) : [];
    // Some proposals are the new words themselves; others tell an editor what to do. Only the first kind can ever be placed in a copy.
    const exact = replacement.match(/^`([^`]+)`\s*$/)?.[1].trim() ?? null;
    return {
      id, kind, auditIds, registerSlug, auditSlug: auditSlug ?? null, documentSlug: target?.slug ?? null, section: section || null, originalPassage: original ? clean(original) : null, passages,
      problem: problem || null, proposedReplacement: replacement ? exact ?? clean(replacement) : null, replacementIsText: Boolean(exact), evidence: evidence ? clean(evidence) : null, evidenceUrls: urls,
      evidenceAvailability: blocked && urls.length ? "partly" : blocked ? "not-available" : urls.length ? "linked" : "none-given", evidenceBarrier: open ? open.why : blocked ? status || null : null, closureAction: open?.action ?? null, outstandingId: open?.id ?? null,
      priority: priority ?? "P3", registerStatus: status || null, claimIds, claimRefs: [...refs],
      touchesGurbani: hasGurmukhi(`${original} ${replacement}`) || /\b(gurbani|sggs|shabad|raag|mahalla|m\.\d|salok|vaar\b|pauri|angs?\s+\d)/i.test(all),
    };
  };

  const rows = [];
  for (const m of masters) {
    const base = m.auditId.match(/^[A-Z0-9]+-P\d+-\d{3}/)?.[0] ?? null, a = base ? auditRows.get(base) : null;
    const letter = m.draft.match(/\b0?5([a-h])\b/)?.[1], target = letter ? documents.find((d) => !d.isAudit && d.slug.startsWith(`batch-03b-05${letter}-`)) : null;
    const section = m.kind === "error" ? m.draft : [m.draft, a?.section].filter(Boolean).join(" · ");
    rows.push(make({
      id: m.id, kind: m.kind, auditIds: [m.auditId], registerSlug: m.registerSlug, auditSlug: a?.auditSlug, target, section,
      original: m.original || (m.kind === "improvement" ? a?.original ?? "" : ""), problem: m.problem || (m.kind === "improvement" ? a?.problem || clean(a?.evidence) || "" : ""), replacement: m.replacement, evidence: m.evidence === m.replacement ? a?.evidence ?? m.evidence : m.evidence, status: m.status || a?.status || "", priority: m.priority, extraClaims: a?.claim,
    }));
  }
  const covered = new Set(masters.map((m) => m.registerSlug.slice(0, 11)));
  for (const a of auditRows.values()) {
    if (/-P\d+-/.test(a.id) && covered.size) continue; // already in the master register
    const kind = /unresolved|open archival/i.test(`${a.status} ${a.problem}`) ? "question" : /improvement|upgrade/i.test(a.status) ? "improvement" : "error";
    rows.push(make({ id: a.id, kind, auditIds: [a.id], registerSlug: a.auditSlug, auditSlug: a.auditSlug, target: a.targetSlug ? bySlug.get(a.targetSlug) : null, section: a.section, original: a.original, problem: a.problem, replacement: a.replacement, evidence: a.evidence, status: a.status, priority: a.priority }));
  }
  // Findings from a register that covers several chapters at once. The map says which chapter each one is about.
  for (const e of map.errata ?? []) rows.push(make({ ...e, auditIds: [e.id], registerSlug: "batch-06c-independent-verification-audits", target: bySlug.get(e.document) ?? null }));
  const consolidated = consolidateCorrections({ rawDir, held: rows, documents, make });
  out.correctionGroups = consolidated.groups; out.correctionCheck = consolidated.check;
  return consolidated.corrections;
}
