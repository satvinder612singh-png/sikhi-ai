/**
 * Where research papers are kept. Three collections, none of which a browser can read directly:
 *   paper_checks     what is still open about each chapter (private)
 *   paper_reviews    the Founder's decisions while preparing a paper (private)
 *   research_papers  approved papers, each with its fixed versions; the website reads these through the server
 */
import type { Firestore } from "firebase-admin/firestore";
import { writeServerModerationLog } from "@/lib/firebase/admin";
import { Refused, type Founder } from "@/lib/founder/access";
import { addCacheEpochBumpToBatch, clearLocalPublicContentCache } from "@/lib/public-content-cache";
import { chapterList, readChapter, recordList, recordNames, type Chapter } from "./build";
import { assess, blockers, citeReferences, digest, generalDecided, generalHolds, leaks, mayHoldGurbani, NO_DECISIONS, referencesInUse, type Assessment } from "./rules";
import { isSlug, PAPERS, versionId } from "./public";
import type { ChapterChecks, CheckedClaim, CheckedCorrection, GeneralDecision, GeneralPoint, GeneralScope, PaperCard, PaperDecisions, PaperRecord, PaperReference, PaperVersion, PreparedPaper } from "./types";

export const CHECKS = "paper_checks", REVIEWS = "paper_reviews";
export const PACKAGE = "learnsikhi-paper-checks";
const now = () => new Date().toISOString();
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

type Review = PaperDecisions & { slug: string; rev: number; title: string; byline: string; plain: string; with: string[]; added: string[]; removed: string[]; updated_at: string };
const fresh = (c: Chapter): Review => ({ ...NO_DECISIONS, slug: c.slug, rev: 0, title: c.title, byline: "LearnSikhi", plain: "", with: [], added: [], removed: [], updated_at: "" });

/* ---- The private list of what is still open ---- */

type Loaded = { chapters: ChapterChecks[]; general: GeneralPoint[]; claims: CheckedClaim[]; prepared: PreparedPaper[] };
export function readPackage(input: Record<string, unknown>): Loaded {
  if (input.format !== PACKAGE || input.version !== 2 || !Array.isArray(input.chapters) || !input.chapters.length || !Array.isArray(input.general) || !Array.isArray(input.claims)) throw new Refused("This is not a list of open corrections and claims.");
  const known = new Set(chapterList().map((c) => c.slug));
  const claimsOf = (list: unknown[], bad: (why: string) => never) => (list as Record<string, unknown>[]).map((x): CheckedClaim => {
    if (typeof x?.id !== "string" || typeof x.text !== "string" || typeof x.settled !== "boolean") bad("has a claim that cannot be read");
    return { id: str(x.id, 160), ref: str(x.ref, 40) || null, text: str(x.text, 4000), settled: x.settled as boolean, held: x.held === true, note: str(x.note, 2000) || null };
  });
  const refuse = (what: string) => (why: string): never => { throw new Refused(`The entry for “${what.slice(0, 80)}” ${why}. Nothing was changed.`); };
  const chapters = input.chapters.map((raw): ChapterChecks => {
    const c = raw as Record<string, unknown>, slug = String(c?.slug ?? ""), bad = refuse(slug);
    if (!known.has(slug)) bad("does not match a chapter on this website");
    if (typeof c.text !== "string" || !Array.isArray(c.corrections) || !Array.isArray(c.claims) || !Array.isArray(c.withheld)) bad("is incomplete");
    const corrections = (c.corrections as Record<string, unknown>[]).map((x): CheckedCorrection => {
      if (typeof x?.id !== "string" || typeof x.finding !== "string" || typeof x.gurbani !== "boolean" || typeof x.critical !== "boolean" || !Array.isArray(x.passages)) bad("has a correction that cannot be read");
      return { id: str(x.id, 80), gurbani: x.gurbani as boolean, critical: x.critical as boolean, severity: str(x.severity, 40), finding: str(x.finding, 4000), change: str(x.change, 4000), replacement: str(x.replacement, 4000) || null, passages: (x.passages as unknown[]).map((p) => str(p, 2000)).filter(Boolean) };
    });
    return { slug, text: c.text as string, corrections, claims: claimsOf(c.claims as unknown[], bad), withheld: (c.withheld as unknown[]).map((w) => (typeof w === "string" ? w.slice(0, 20_000) : bad("has a passage that cannot be read"))) };
  });
  const general = (input.general as Record<string, unknown>[]).map((x): GeneralPoint => {
    const bad = refuse(String(x?.id ?? "a general correction"));
    if (typeof x?.id !== "string" || typeof x.finding !== "string" || typeof x.gurbani !== "boolean" || !["papers", "gurbani", "chapters", "records"].includes(String(x.scope)) || !Array.isArray(x.chapters)) bad("cannot be read");
    return { id: str(x.id, 80), scope: x.scope as GeneralScope, chapters: (x.chapters as unknown[]).map((c) => str(c, 120)), severity: str(x.severity, 40), status: str(x.status, 200), finding: str(x.finding, 4000), change: str(x.change, 4000), gurbani: x.gurbani as boolean };
  });
  const prepared = (Array.isArray(input.prepared) ? (input.prepared as Record<string, unknown>[]) : []).map((x): PreparedPaper => {
    const bad = refuse(String(x?.slug ?? "a prepared paper")), texts = (v: unknown) => (Array.isArray(v) ? v.map((t) => str(t, 120)).slice(0, 60) : bad("cannot be read")), slugs = texts(x?.with);
    if (![String(x?.slug), ...slugs].every((s) => known.has(s))) bad("names a chapter that is not on this website");
    return { slug: String(x.slug), title: str(x.title, 220), with: slugs.slice(0, 3), out: texts(x.out), added: texts(x.added), removed: texts(x.removed) };
  });
  return { chapters, general, claims: claimsOf(input.claims as unknown[], refuse("claims that belong to no chapter")), prepared };
}
/** Where everything that belongs to no single chapter is kept. No chapter can have this name. */
const GENERAL = "_general";
const pointsOf = (c: { corrections?: { id: string }[]; claims?: { id: string }[]; general?: { id: string }[] } | undefined) => [...(c?.corrections ?? []), ...(c?.claims ?? []), ...(c?.general ?? [])].map((x) => x.id);

export async function loadChecks(db: Firestore, founder: Founder, input: Record<string, unknown>): Promise<{ chapters: number; corrections: number; claims: number; general: number; gone: number }> {
  const list = readPackage(input), batch = db.batch(), at = now(), before = new Map((await db.collection(CHECKS).get()).docs.map((d) => [d.id, d.data() as ChapterChecks & { general?: GeneralPoint[] }]));
  // A point that is missing from the new list is no longer held, so the Founder is told how many there are.
  const still = new Set([...list.chapters.flatMap(pointsOf), ...pointsOf(list)]), gone = [...before.values()].flatMap(pointsOf).filter((id) => !still.has(id)).length;
  for (const c of list.chapters) batch.set(db.collection(CHECKS).doc(c.slug), { ...c, loaded_at: at });
  batch.set(db.collection(CHECKS).doc(GENERAL), { general: list.general, claims: list.claims, loaded_at: at });
  // A paper laid out beforehand is added only where the Founder has not begun one. Parts can be left out in it, never approved.
  const begun = await Promise.all(list.prepared.map((p) => db.collection(REVIEWS).doc(p.slug).get()));
  list.prepared.forEach((p, i) => { if (!begun[i].exists) batch.set(db.collection(REVIEWS).doc(p.slug), { ...fresh(readChapter(p.slug)!), title: p.title, with: p.with, added: p.added, removed: p.removed, rev: 1, updated_at: at, sections: Object.fromEntries(p.out.map((id) => [id, { hash: "", at, gurbani: false, out: true }])) }); });
  await batch.commit();
  const total = { chapters: list.chapters.length, corrections: list.chapters.reduce((n, c) => n + c.corrections.length, 0), claims: list.chapters.reduce((n, c) => n + c.claims.length, list.claims.length), general: list.general.length, gone };
  await writeServerModerationLog({ action: "paper_checks_loaded", targetType: "paper", targetId: "checks", moderatorUid: founder.uid, moderatorName: founder.name, moderatorRole: "founder", reversible: false, reason: `Loaded the private list for ${total.chapters} chapters${gone ? `; ${gone} earlier points are not in it` : ""}` });
  return total;
}

/* ---- Everything still open, for review ---- */

type GeneralReview = { rev: number; decisions: Record<string, GeneralDecision> };
async function readGeneral(db: Firestore): Promise<{ list: { general: GeneralPoint[]; claims: CheckedClaim[] } | null; review: GeneralReview }> {
  const [list, review] = await Promise.all([db.collection(CHECKS).doc(GENERAL).get(), db.collection(REVIEWS).doc(GENERAL).get()]);
  return { list: list.exists ? (list.data() as { general: GeneralPoint[]; claims: CheckedClaim[] }) : null, review: { rev: 0, decisions: {}, ...(review.data() as Partial<GeneralReview> | undefined) } };
}
export type OpenPoints = {
  rev: number; general: (GeneralPoint & { decided: GeneralDecision | null })[];
  claims: { id: string; ref: string | null; text: string; note: string | null; state: "held" | "unresolved" | "approved"; chapter: string | null; chapterTitle: string | null }[];
  corrections: { id: string; text: string; severity: string; gurbani: boolean; critical: boolean; chapter: string; chapterTitle: string }[];
};
/** Every open point in one place. Nothing here is ever sent to a reader. */
export async function openPoints(db: Firestore): Promise<OpenPoints> {
  const [{ list, review }, all] = await Promise.all([readGeneral(db), db.collection(CHECKS).get()]), title = new Map(chapterList().map((c) => [c.slug, c.title]));
  const chapters = all.docs.filter((d) => d.id !== GENERAL).map((d) => d.data() as ChapterChecks), claim = (c: CheckedClaim, slug: string | null): OpenPoints["claims"][number] => ({ id: c.id, ref: c.ref, text: c.text, note: c.note, state: c.settled ? "approved" : c.held ? "held" : "unresolved", chapter: slug, chapterTitle: slug && (title.get(slug) ?? slug) });
  return {
    rev: review.rev, general: (list?.general ?? []).map((g) => ({ ...g, decided: generalDecided(g, review.decisions) ? review.decisions[g.id] : null })),
    claims: [...chapters.flatMap((c) => c.claims.map((x) => claim(x, c.slug))), ...(list?.claims ?? []).map((x) => claim(x, null))],
    corrections: chapters.flatMap((c) => c.corrections.map((x) => ({ id: x.id, text: x.finding, severity: x.severity, gurbani: x.gurbani, critical: x.critical, chapter: c.slug, chapterTitle: title.get(c.slug) ?? c.slug }))),
  };
}
/** Records what the Founder decided about one general correction, or takes the decision back. */
export async function decideGeneral(db: Firestore, founder: Founder, body: Record<string, unknown>): Promise<void> {
  const { list, review } = await readGeneral(db), id = str(body.id, 80), point = list?.general.find((g) => g.id === id), note = str(body.note, 600);
  if (!point) throw new Refused("That correction was not found.", 404);
  if (body.rev !== review.rev) throw new Refused("This list was changed in another window. Open it again.", 409, { conflict: true });
  const decisions = { ...review.decisions };
  if (body.choice === "clear") delete decisions[id];
  else {
    if (note.length < 8) throw new Refused("Write what you decided and how you checked it.");
    if (point.gurbani && body.gurbani !== true) throw new Refused("This one is about Gurbani. Compare it with Sri Guru Granth Sahib Ji first, then tick the box to say that you have.", 409, { needs: "gurbani" });
    decisions[id] = { digest: digest(point), at: now(), note, gurbani: body.gurbani === true };
  }
  const ref = db.collection(REVIEWS).doc(GENERAL);
  await db.runTransaction(async (t) => {
    if ((((await t.get(ref)).data() as GeneralReview | undefined)?.rev ?? 0) !== review.rev) throw new Refused("This list was changed in another window. Open it again.", 409, { conflict: true });
    t.set(ref, { rev: review.rev + 1, decisions, updated_at: now(), by: founder.uid });
  });
  await writeServerModerationLog({ action: "general_correction", targetType: "paper", targetId: id, moderatorUid: founder.uid, moderatorName: founder.name, moderatorRole: "founder", reversible: true, reason: body.choice === "clear" ? "Decision taken back" : "Decided" });
}

/* ---- Preparing a paper ---- */

type Desk = { chapter: Chapter; review: Review; checks: Pick<ChapterChecks, "corrections" | "claims"> | null; whyNoChecks: string | null; records: PaperRecord[]; assessment: Assessment | null; general: GeneralPoint[]; card: PaperCard | null };
const cardOf = (d: FirebaseFirestore.DocumentSnapshot): PaperCard | null => (d.exists ? ({ ...(d.data() as PaperCard), slug: d.id }) : null);

async function desk(db: Firestore, slug: string): Promise<Desk> {
  const alone = isSlug(slug) ? readChapter(slug) : null;
  if (!alone) throw new Refused("That chapter was not found.", 404);
  const saved = await db.collection(REVIEWS).doc(slug).get(), extra = (saved.get("with") as string[] | undefined) ?? [], shown = extra.length ? readChapter(slug, {}, extra)! : alone;
  const [card, general, ...lists] = await Promise.all([db.collection(PAPERS).doc(slug).get(), readGeneral(db), ...shown.chapters.map((s) => db.collection(CHECKS).doc(s).get())]);
  // Without the private list nobody can know what is unresolved, so nothing can be approved.
  const missing = !general.list || lists.some((l) => !l.exists), stale = !missing && lists.some((l) => l.get("text") !== shown.texts[l.id]);
  const base = missing || stale ? shown : readChapter(slug, Object.fromEntries(lists.map((l) => [l.id, (l.data() as ChapterChecks).withheld])), extra)!;
  const review = { ...fresh(base), ...(saved.data() as Partial<Review> | undefined) }, whole: Chapter = review.plain ? { ...base, sections: [{ id: "own-1", level: 1 as const, heading: "In brief", markdown: review.plain }, ...base.sections.filter((s) => s.level === 3)] } : base, chapter: Chapter = { ...whole, references: referencesInUse(whole.references, whole.borrowed, whole.sections.filter((s) => !review.sections[s.id]?.out), recordNames()) };
  const checks = missing || stale ? null : { corrections: lists.flatMap((l) => (l.data() as ChapterChecks).corrections), claims: lists.flatMap((l) => (l.data() as ChapterChecks).claims) };
  const all = new Map([...recordList(), ...base.records].map((r) => [r.id, r])), records = [...base.records.filter((r) => !review.removed.includes(r.id)), ...review.added.filter((id) => !base.records.some((r) => r.id === id)).map((id) => all.get(id)).filter((r): r is PaperRecord => Boolean(r))];
  const assessment = checks && assess(chapter, checks, review), quotes = Boolean(assessment && (assessment.references.hasGurbani || assessment.sections.some((x) => x.state === "ready" && x.hasGurbani)));
  return { chapter, review, checks, general: generalHolds(general.list?.general ?? [], general.review.decisions, base.chapters, quotes), whyNoChecks: missing ? "Add the private list of open corrections and claims first. Without it this website cannot tell what is unresolved." : stale ? "The private list was made for an earlier text of this chapter. Add a new one." : null, records, assessment, card: cardOf(card) };
}

export type OpenPaper = {
  slug: string; rev: number; title: string; byline: string; plain: string; with: string[]; chapterTitle: string; blocked: string[]; problem: string | null; ready: number; leftOut: number; changed: boolean;
  assessment: Assessment | null; chapterOptions: { slug: string; title: string }[]; corrections: (CheckedCorrection & { decided: "keep" | "use" | null; canUse: boolean })[]; claims: (CheckedClaim & { decided: string | null })[];
  /** Points that came up after approval and touch the version readers see now. */
  alerts: string[];
  /** General corrections that hold this paper. They are decided once, for the whole website. */
  general: GeneralPoint[];
  references: PaperReference[]; records: PaperRecord[]; options: PaperRecord[]; card: PaperCard | null;
};
const contentOf = (v: Pick<PaperVersion, "title" | "byline" | "plain" | "academic" | "references" | "records">) => digest([v.title, v.byline, v.plain, v.academic, v.references, v.records]);

function edition(d: Desk, n: number, note: string, at: string): PaperVersion {
  const { chapter, review, records } = d, a = d.assessment!, ready = a.sections.filter((s) => s.state === "ready");
  const cut = (level: (l: number) => boolean) => ready.filter((s) => level(s.level)).map(({ id, heading, level: l, markdown }) => ({ id, heading, level: l, markdown: citeReferences(markdown, chapter.references, recordNames()) }));
  return { slug: chapter.slug, n, title: review.title.trim(), byline: review.byline.trim() || "LearnSikhi", approved_at: at, note, plain: cut((l) => l < 3), academic: cut((l) => l === 3), references: chapter.references, records, left_out: a.sections.length - ready.length };
}
const currentVersion = async (db: Firestore, card: PaperCard | null) => (card ? ((await db.collection(PAPERS).doc(card.slug).collection("versions").doc(versionId(card.current)).get()).data() as PaperVersion | undefined) ?? null : null);
export async function openPaper(db: Firestore, slug: string): Promise<OpenPaper> {
  const d = await desk(db, slug), { chapter, review, checks, assessment: a } = d;
  const blocked = d.whyNoChecks ? [d.whyNoChecks] : blockers(a!, chapter.references, review.title, d.general), ready = a?.sections.filter((s) => s.state === "ready").length ?? 0;
  const shown = await currentVersion(db, d.card), last = shown && contentOf(shown);
  return {
    slug, rev: review.rev, title: review.title, byline: review.byline, plain: review.plain, with: review.with, chapterTitle: chapter.title, blocked, problem: d.whyNoChecks, ready, leftOut: (a?.sections.length ?? 0) - ready, changed: !last || !a || last !== contentOf(edition(d, 1, "", "")), assessment: a, chapterOptions: chapterList(),
    corrections: (checks?.corrections ?? []).map((c) => { const own = review.corrections[c.id]; return { ...c, decided: own?.digest === digest(c) ? own.choice : null, canUse: Boolean(c.replacement && c.passages.length) }; }),
    claims: (checks?.claims ?? []).map((c) => ({ ...c, decided: c.settled ? "Approved in the research" : review.claims[c.id]?.digest === digest(c) ? review.claims[c.id].basis : null })),
    general: d.general, alerts: shown && checks ? leaks(shown, checks, review) : [], references: chapter.references, records: d.records, options: recordList(), card: d.card,
  };
}

export type PaperListItem = { slug: string; title: string; state: "live" | "withdrawn" | "started" | "none"; current: number | null; canStart: boolean; checksReady: boolean };
export async function listPapers(db: Firestore): Promise<PaperListItem[]> {
  const [papers, reviews, checks] = await Promise.all([db.collection(PAPERS).get(), db.collection(REVIEWS).select("rev").get(), db.collection(CHECKS).select("text").get()]);
  const card = new Map(papers.docs.map((x) => [x.id, x.data()])), begun = new Set(reviews.docs.map((x) => x.id)), text = new Map(checks.docs.map((x) => [x.id, x.get("text")]));
  return chapterList().map(({ slug, title }) => {
    const c = readChapter(slug)!, p = card.get(slug);
    return { slug, title: p ? String(p.title) : title, state: p ? (p.live === true ? "live" : "withdrawn") : begun.has(slug) ? "started" : "none", current: p ? Number(p.current) : null, canStart: c.sections.some((s) => s.level === 3) && c.references.length > 0, checksReady: text.has(GENERAL) && c.chapters.every((s) => text.get(s) === c.texts[s]) };
  });
}

type Change = Record<string, unknown>;
/** Records one decision. Each is kept with the exact wording it was made about, so a changed text has to be read again. */
export async function decide(db: Firestore, founder: Founder, slug: string, rev: number, change: Change): Promise<void> {
  const d = await desk(db, slug), next: Review = structuredClone(d.review), at = now(), id = str(change.id, 200);
  if (d.review.rev !== rev) throw new Refused("This paper was changed in another window. Open it again.", 409, { conflict: true });
  const needsChecks = () => { if (!d.checks || !d.assessment) throw new Refused(d.whyNoChecks!, 409); return { checks: d.checks, a: d.assessment }; };
  const gurbani = change.gurbani === true, askGurbani = () => { throw new Refused("Compare the Gurbani with Sri Guru Granth Sahib Ji first, then tick the box to say that you have.", 409, { needs: "gurbani" }); };
  switch (change.action) {
    case "details":
      if (typeof change.title === "string") next.title = str(change.title, 220);
      if (typeof change.byline === "string") next.byline = str(change.byline, 120);
      if (typeof change.plain === "string") next.plain = str(change.plain, 20_000);
      if (Array.isArray(change.with)) { const known = new Set(chapterList().map((c) => c.slug)); next.with = [...new Set(change.with.map((x) => str(x, 120)))].filter((x) => x !== slug); if (next.with.length > 3 || !next.with.every((x) => known.has(x))) throw new Refused("Choose up to three other chapters."); }
      break;
    case "section": {
      const { a } = needsChecks(), s = a.sections.find((x) => x.id === id);
      if (!s) throw new Refused("That part was not found.", 404);
      if (change.choice === "clear") delete next.sections[id];
      else if (change.choice === "out") next.sections[id] = { hash: s.hash, at, gurbani: false, out: true };
      else {
        if (change.hash !== s.hash) throw new Refused("The text of this part changed while you were reading. Read it again.", 409, { conflict: true });
        if (s.holds.length) throw new Refused("Something in this part is still unresolved, so it stays out of the paper.", 409);
        if (s.hasGurbani && !gurbani) askGurbani();
        next.sections[id] = { hash: s.hash, at, gurbani: s.hasGurbani, out: false };
      }
      break;
    }
    case "correction": {
      const c = needsChecks().checks.corrections.find((x) => x.id === id);
      if (!c) throw new Refused("That correction was not found.", 404);
      if (change.choice === "clear") { delete next.corrections[id]; break; }
      if (change.choice !== "keep" && change.choice !== "use") throw new Refused("Choose what to do with this correction.");
      if (change.choice === "use" && !(c.replacement && c.passages.length)) throw new Refused("This correction has no exact wording to put in, so it cannot be applied here. Leave the part out, or keep the wording if you checked it.");
      if (c.gurbani && !gurbani) askGurbani();
      const witness = str(change.witness, 300);
      if (c.critical && witness.length < 8) throw new Refused("This is a critical correction to Gurbani. Write who compared it and in which printed copy.", 409, { needs: "witness" });
      next.corrections[id] = { digest: digest(c), choice: change.choice, at, gurbani, ...(c.critical ? { witness } : {}) };
      break;
    }
    case "claim": {
      const c = needsChecks().checks.claims.find((x) => x.id === id), basis = str(change.basis, 600);
      if (!c) throw new Refused("That claim was not found.", 404);
      if (change.choice === "clear") { delete next.claims[id]; break; }
      if (basis.length < 8) throw new Refused("Write which source you checked, for example the book and page.");
      next.claims[id] = { digest: digest(c), at, basis };
      break;
    }
    case "references": {
      const { a } = needsChecks();
      if (change.hash !== a.references.hash) throw new Refused("The reference list changed. Read it again.", 409, { conflict: true });
      if (a.references.hasGurbani && !gurbani) askGurbani();
      next.references = { hash: a.references.hash, at };
      break;
    }
    case "record": {
      if (!recordList().some((r) => r.id === id) && !d.chapter.records.some((r) => r.id === id)) throw new Refused("That record was not found.", 404);
      const own = d.chapter.records.some((r) => r.id === id);
      next.added = next.added.filter((x) => x !== id); next.removed = next.removed.filter((x) => x !== id);
      if (change.on === true) { if (!own) next.added.push(id); } else if (own) next.removed.push(id);
      break;
    }
    default: throw new Refused("Unknown action.");
  }
  next.rev = rev + 1; next.updated_at = at;
  const ref = db.collection(REVIEWS).doc(slug);
  await db.runTransaction(async (t) => {
    const stored = (await t.get(ref)).data() as Review | undefined;
    if ((stored?.rev ?? 0) !== rev) throw new Refused("This paper was changed in another window. Open it again.", 409, { conflict: true });
    t.set(ref, { ...next, by: founder.uid });
  });
}

/* ---- Approving, withdrawing ---- */

/** Writes a new fixed version. The Founder approves one paper at a time, and says so in the same request. */
export async function approvePaper(db: Firestore, founder: Founder, slug: string, rev: number, input: { approved: boolean; note: string }): Promise<number> {
  const d = await desk(db, slug), at = now(), note = input.note.trim().slice(0, 600);
  if (d.review.rev !== rev) throw new Refused("This paper was changed in another window. Read it again before you approve it.", 409, { conflict: true });
  if (!d.checks || !d.assessment) throw new Refused(d.whyNoChecks!, 409);
  const stops = blockers(d.assessment, d.chapter.references, d.review.title, d.general);
  if (stops.length) throw new Refused("The paper is not ready.", 422, { blocked: stops });
  if (!input.approved) throw new Refused("Tick the box to approve this paper.", 409, { needs: "approval" });
  if (d.card && note.length < 8) throw new Refused("Write what changed since the last version. Readers will see it.", 409, { needs: "note" });
  if (mayHoldGurbani(`${d.review.title} ${d.review.byline} ${note}`)) throw new Refused("Leave Gurbani out of the title, the name and the note about changes.");
  const n = (d.card?.versions.reduce((m, v) => Math.max(m, v.n), 0) ?? 0) + 1, version = edition(d, n, note || "First published", at);
  const found = leaks(version, d.checks, d.review);
  if (found.length) throw new Refused("Something private is still in the text, so nothing was published.", 422, { blocked: found });
  if (Buffer.byteLength(JSON.stringify(version)) > 900_000) throw new Refused("This paper is too long to publish as one piece.", 413);
  const shown = await currentVersion(db, d.card);
  if (shown && (d.card as PaperCard & { live?: boolean }).live && contentOf(shown) === contentOf(version)) throw new Refused("Nothing changed since the last version.", 409);
  const summary = version.plain[0].markdown.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`#>]|\uE010\d+\uE011/g, "").replace(/\s+/g, " ").trim(), cut = summary.length > 320 ? `${summary.slice(0, 320).replace(/\s\S*$/, "")}…` : summary;
  const card: PaperCard & { live: boolean } = { slug, title: version.title, byline: version.byline, summary: cut, current: n, first_published: d.card?.first_published ?? at, updated_at: at, versions: [...(d.card?.versions ?? []), { n, approved_at: at, note: version.note, readable: true }], records: version.records.map((r) => r.id), chapters: d.chapter.chapters, live: true };
  const ref = db.collection(PAPERS).doc(slug), batch = db.batch();
  // create() refuses to replace a version that exists, so a published version can never change.
  batch.create(ref.collection("versions").doc(versionId(n)), version);
  batch.set(ref, card);
  batch.create(db.collection(REVIEWS).doc(slug).collection("approvals").doc(versionId(n)), { n, at, by: founder.uid, note: version.note, content: contentOf(version), decisions: { sections: d.review.sections, corrections: d.review.corrections, claims: d.review.claims, references: d.review.references } });
  addCacheEpochBumpToBatch(db, batch, "papers");
  await batch.commit(); clearLocalPublicContentCache("papers");
  await writeServerModerationLog({ action: "paper_approved", targetType: "paper", targetId: slug, moderatorUid: founder.uid, moderatorName: founder.name, moderatorRole: "founder", reversible: true, reason: `Approved and published version ${n}` });
  return n;
}
/** Takes a paper off the website or puts it back, or hides the text of one version. Nothing is deleted. */
export async function changeVisibility(db: Firestore, founder: Founder, slug: string, change: { live?: boolean; version?: number; readable?: boolean }): Promise<void> {
  const ref = db.collection(PAPERS).doc(slug), snap = isSlug(slug) ? await ref.get() : null, card = snap && cardOf(snap);
  if (!card) throw new Refused("This paper has not been published.", 404);
  if (change.live === true || change.readable === true) {
    // What came up since then counts too: a text with an open point does not go back in front of readers.
    const d = await desk(db, slug), n = change.live ? card.current : change.version, text = (await ref.collection("versions").doc(versionId(Number(n) || 0)).get()).data() as PaperVersion | undefined;
    if (!d.checks) throw new Refused(d.whyNoChecks!, 409);
    const found = text ? leaks(text, d.checks, d.review) : ["That version was not found."];
    if (found.length) throw new Refused(`This text still has something unresolved, so it stays off the website. ${found[0]}`, 409, { blocked: found });
  }
  const patch: Record<string, unknown> = {};
  let said = "";
  if (typeof change.live === "boolean") { patch.live = change.live; said = change.live ? "Put back on the website" : "Taken off the website"; }
  else {
    if (!card.versions.some((v) => v.n === change.version)) throw new Refused("That version was not found.", 404);
    if (change.version === card.current && !change.readable) throw new Refused("This is the current version. Take the whole paper off the website instead.");
    patch.versions = card.versions.map((v) => (v.n === change.version ? { ...v, readable: change.readable === true } : v)); said = `${change.readable ? "Showed" : "Hid"} the text of version ${change.version}`;
  }
  const batch = db.batch(); batch.update(ref, patch); addCacheEpochBumpToBatch(db, batch, "papers");
  await batch.commit(); clearLocalPublicContentCache("papers");
  await writeServerModerationLog({ action: "paper_visibility", targetType: "paper", targetId: slug, moderatorUid: founder.uid, moderatorName: founder.name, moderatorRole: "founder", reversible: true, reason: said });
}
export async function previewPaper(db: Firestore, slug: string): Promise<PaperVersion> {
  const d = await desk(db, slug);
  if (!d.assessment) throw new Refused(d.whyNoChecks!, 409);
  return edition(d, (d.card?.current ?? 0) + 1, "", now());
}
