/**
 * The rules for what may go into a published research paper. Nothing here can be overridden: a part of a chapter that
 * states an unresolved claim, or that an open correction touches, stays out until a person has decided that point.
 */
import { createHash } from "node:crypto";
import { INTERNAL, WRONG_GURBANI, WRONG_HERE } from "@/lib/knowledge/public-export";
import type { ChapterChecks, CheckedClaim, CheckedCorrection, GeneralDecision, GeneralPoint, Hold, PaperDecisions, PaperReference, PaperSection, PaperVersion, ReviewedSection } from "./types";

export const CITE_OPEN = "\uE010", CITE_CLOSE = "\uE011";
const MARKS = new RegExp(`[${WRONG_HERE}${WRONG_GURBANI}]`, "g");
export const digest = (value: unknown): string => createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex").slice(0, 24);
export const NO_DECISIONS: PaperDecisions = { sections: {}, corrections: {}, claims: {}, references: null };

/** Gurmukhi of any length may be Gurbani, and so may a passage that names an Ang. A person has to look at both. */
export const mayHoldGurbani = (text: string): boolean => /[\u0A00-\u0A7F]{2}/.test(text) || /\bAngs?\.?\s*\d/i.test(text);

/** Cuts a reading level into its own headed parts. Headings inside a code block are left alone. */
export function splitSections(markdown: string, level: 1 | 2 | 3, prefix: string, first: string): PaperSection[] {
  const parts: { heading: string; lines: string[] }[] = [{ heading: first, lines: [] }];
  let fence = false;
  for (const line of markdown.replace(/^\s*---\s*$/gm, "").split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const head = fence ? null : /^#{1,5}\s+(.+?)\s*#*\s*$/.exec(line);
    if (head) parts.push({ heading: head[1].replace(/[*_`]/g, "").replace(/^[A-Z]\.\s+/, "").trim(), lines: [] }); else parts[parts.length - 1].lines.push(line);
  }
  return parts.map((p) => ({ heading: p.heading, markdown: p.lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() })).filter((p) => /[\p{L}\p{N}]/u.test(p.markdown)).map((p, i) => ({ id: `${prefix}-${i + 1}`, level, ...p }));
}

/** Finds a passage even where the text sets part of it in bold, italics or code marks. */
function loose(passage: string): RegExp | null {
  const words = passage.replace(/(\.{3}|…)$|[*`_"“”]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (words.join("").length < 6) return null;
  return new RegExp(`${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(`[\\s*\`_"“”${WRONG_HERE}${WRONG_GURBANI}]+`)}[*\`_"”]*[${WRONG_HERE}${WRONG_GURBANI}]*`, "gi");
}
const passageIn = (text: string, c: CheckedCorrection) => c.passages.some((p) => { const at = loose(p); return at ? at.test(text) : false; });

const COMMON = new Set("about above after again also because been before being between both could does each from have into more most only other over same some such than that their them then there these they this those through under until very were what when where which while with within without guru nanak sikh".split(" "));
const words = (text: string) => new Set((text.toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{M}\p{N}]{4,}/gu) ?? []).filter((w) => !COMMON.has(w)).map((w) => w.slice(0, 7)));
/** True when a part of the text probably says what the claim says. It is generous on purpose: a person decides after. */
export function statesClaim(text: Set<string>, claim: string): boolean {
  const own = [...words(claim)];
  return own.length > 0 && own.filter((w) => text.has(w)).length / own.length >= 0.5;
}

export const correctionDecided = (c: CheckedCorrection, d: PaperDecisions) => { const own = d.corrections[c.id]; return own && own.digest === digest(c) && (!c.gurbani || own.gurbani) && (!c.critical || (own.witness ?? "").length >= 8) ? own : null; };
export const generalDecided = (g: GeneralPoint, d: Record<string, GeneralDecision>) => { const own = d[g.id]; return Boolean(own && own.digest === digest(g) && (!g.gurbani || own.gurbani)); };
/** The general corrections that hold this paper. One with no known scope holds every paper. */
export const generalHolds = (list: GeneralPoint[], d: Record<string, GeneralDecision>, chapters: string[], quotesGurbani: boolean) => list.filter((g) => !generalDecided(g, d) && g.scope !== "records" && (g.scope !== "gurbani" || quotesGurbani) && (g.scope !== "chapters" || g.chapters.some((c) => chapters.includes(c))));
export const claimDecided = (c: CheckedClaim, d: PaperDecisions) => c.settled || d.claims[c.id]?.digest === digest(c);
export const referenceText = (list: PaperReference[]) => list.map((r) => [r.author, r.title, r.locator, r.url].filter(Boolean).join(". ")).join("\n");

export type Assessment = {
  sections: ReviewedSection[];
  /** Corrections that no single part contains. They hold the whole paper until each is decided. */
  whole: CheckedCorrection[];
  /** Unresolved claims that no part seems to state. Shown so that nothing is missed. */
  loose: CheckedClaim[];
  references: { hash: string; hasGurbani: boolean; holds: Hold[]; checked: boolean };
};

export function assess(chapter: { sections: PaperSection[]; references: PaperReference[] }, checks: Pick<ChapterChecks, "corrections" | "claims">, decisions: PaperDecisions): Assessment {
  const placed = new Set<string>(), stated = new Set<string>();
  const holdOf = (c: CheckedCorrection): Hold => ({ kind: "correction", id: c.id, text: c.finding, gurbani: c.gurbani });
  const sections = chapter.sections.map((s): ReviewedSection => {
    const holds: Hold[] = [];
    let text = s.markdown;
    for (const c of checks.corrections) {
      if (!passageIn(`${s.heading}\n${s.markdown}`, c)) continue;
      placed.add(c.id);
      const own = correctionDecided(c, decisions);
      if (!own) { holds.push(holdOf(c)); continue; }
      for (const p of c.passages) { const at = loose(p); if (at) text = text.replace(at, (m) => (own.choice === "use" && c.replacement ? c.replacement : m.replace(MARKS, ""))); }
    }
    // A mark that is left belongs to a mistake nobody has decided on, even if the private list does not name it.
    if (!holds.length && text.search(MARKS) >= 0) holds.push({ kind: "mark", id: "mark", text: "The research marks a known mistake here that is not in the list of corrections.", gurbani: text.includes(WRONG_GURBANI) });
    const own = words(`${s.heading} ${text}`);
    for (const c of checks.claims) if (statesClaim(own, c.text)) { stated.add(c.id); if (!claimDecided(c, decisions)) holds.push({ kind: "claim", id: c.id, text: c.text, gurbani: false }); }
    if (INTERNAL.test(text) || INTERNAL.test(s.heading)) holds.push({ kind: "note", id: "note", text: "This part contains a working note about how the research was made.", gurbani: false });
    const hash = digest([s.heading, text]), hasGurbani = mayHoldGurbani(`${s.heading}\n${text}`), d = decisions.sections[s.id], current = d?.hash === hash ? d : null;
    const state = d?.out ? "out" : holds.length ? "held" : current && (!hasGurbani || current.gurbani) ? "ready" : "unread";
    return { ...s, markdown: text, hash, hasGurbani, holds, state };
  });
  const refs = referenceText(chapter.references), refHolds: Hold[] = [];
  for (const c of checks.corrections) if (passageIn(refs, c)) { placed.add(c.id); if (!correctionDecided(c, decisions)) refHolds.push(holdOf(c)); }
  const hash = digest(chapter.references);
  return {
    sections, whole: checks.corrections.filter((c) => !placed.has(c.id) && !correctionDecided(c, decisions)), loose: checks.claims.filter((c) => !stated.has(c.id) && !claimDecided(c, decisions)),
    references: { hash, hasGurbani: mayHoldGurbani(refs), holds: refHolds, checked: decisions.references?.hash === hash },
  };
}

/** Everything that still stands in the way, in the words the Founder reads. An empty list means the paper can be approved. */
export function blockers(a: Assessment, references: PaperReference[], title: string, general: GeneralPoint[] = []): string[] {
  const out: string[] = [], ready = a.sections.filter((s) => s.state === "ready");
  if (!title.trim()) out.push("Give the paper a title.");
  if (general.length) out.push(`Decide the ${general.length === 1 ? "general correction" : `${general.length} general corrections`} that this paper depends on: ${general.map((g) => g.id).join(", ")}.`);
  if (a.whole.length) out.push(`Decide the ${a.whole.length === 1 ? "correction" : `${a.whole.length} corrections`} about the chapter as a whole.`);
  if (!a.sections.some((s) => s.level < 3)) out.push("Write a plain summary. This chapter has none.");
  else if (!ready.some((s) => s.level < 3)) out.push("Approve at least one part in plain words.");
  if (!a.sections.some((s) => s.level === 3)) out.push("This chapter has no academic part yet, so it cannot become a research paper.");
  else if (!ready.some((s) => s.level === 3)) out.push("Approve at least one academic part.");
  if (!references.length) out.push("This chapter has no references, so it cannot become a research paper.");
  else if (a.references.holds.length) out.push("Decide the corrections that touch the reference list.");
  else if (!a.references.checked) out.push("Check the reference list.");
  return out;
}

const surname = (author: string | null) => (author ?? "").split(/[(&;,/]/)[0].trim().split(/\s+/).at(-1) ?? "";
/**
 * Puts a numbered citation after the first place in a part that names a reference: its title, its author with the year,
 * the Ang, or the Vaar and Pauri. No reference is guessed, and no word is added or changed. A title that is only the
 * name of a person or place (`names`, in small letters) proves nothing, so it is not used.
 */
export function citeReferences(markdown: string, references: PaperReference[], names: ReadonlySet<string> = new Set()): string {
  const found: { at: number; n: number }[] = [], gap = `[*_\`"“”]*`, esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, `${gap}\\s+${gap}`).replace(/['’]/g, "['’]");
  for (const r of references) {
    const tests: string[] = [], where = r.locator ?? "", scripture = /guru granth sahib/i.test(r.title);
    for (const t of r.title.split(/\s*[(&;:]\s*|"/).map((x) => x.replace(/["“”*]/g, "").trim())) if (t.split(/\s+/).length >= 3 && t.length >= 14 && !scripture && !names.has(t.toLowerCase())) tests.push(esc(t));
    for (const m of where.matchAll(/\bVaar (\d+)[^)]{0,4}Pauri (\d+)/gi)) tests.push(`Vaar${gap}\\s+${m[1]}${gap},?\\s*${gap}Pauri${gap}\\s+${m[2]}(?!\\d)`);
    if (scripture) for (const m of `${r.title} ${where}`.matchAll(/\bAngs?\s+(\d{1,4})/gi)) tests.push(`Angs?\\s+${m[1]}(?!\\d)`);
    // The chapters often cite in brackets: (Hambly, *Iranica*) or (*Britannica*, "Kabir"), or name a work in italics.
    const head = r.title.split(/[(:&—]|\s[-–]\s/)[0].replace(/["“”*]/g, "").trim();
    if (head.length >= 3) tests.push(`["“]${esc(head)}["”]`);
    if (head.length >= 8 && !scripture && !names.has(head.toLowerCase())) tests.push(`(?<!\\*)\\*(?!\\*)${esc(head)}\\*(?!\\*)`);
    if (surname(r.author).length > 3 && references.filter((x) => surname(x.author) === surname(r.author)).length === 1) tests.push(`\\((?:[^()\\n]*?[;,]\\s*)?${esc(surname(r.author))},`);
    const year = /\b(1[4-9]\d\d|20\d\d)\b/.exec(`${r.author ?? ""} ${r.title}`)?.[1], name = surname(r.author);
    if (year && name.length > 3 && !scripture) tests.push(`${esc(name)}\\b[^.\\n]{0,80}?\\b${year}(?!\\d)`);
    const hits = tests.map((t) => new RegExp(`${t}${gap}(?:[^\\n()]{0,60}\\))?`, "iu").exec(markdown)).filter((m): m is RegExpExecArray => Boolean(m)).sort((a, b) => a.index - b.index);
    if (!hits[0]) continue;
    // Never inside a web address, a picture or a table edge: the mark moves back to the end of the plain match.
    let at = hits[0].index + hits[0][0].length;
    if (/[|]|https?:/.test(hits[0][0])) at = hits[0].index + hits[0][0].search(/\s*[|]|https?:/);
    if (/https?:\/\/\S*$/.test(markdown.slice(0, at))) continue;
    found.push({ at, n: r.n });
  }
  let out = markdown;
  for (const f of found.sort((a, b) => b.at - a.at || b.n - a.n)) out = `${out.slice(0, f.at)}${CITE_OPEN}${f.n}${CITE_CLOSE}${out.slice(f.at)}`;
  return out;
}

/** The last look before a version is written, whatever happened earlier. Private words must not be in it. */
export function leaks(version: PaperVersion, checks: Pick<ChapterChecks, "corrections" | "claims">, decisions: PaperDecisions): string[] {
  const text = [version.title, version.byline, version.note, ...[...version.plain, ...version.academic].flatMap((s) => [s.heading, s.markdown]), referenceText(version.references)].join("\n"), out: string[] = [];
  if (text.search(MARKS) >= 0) out.push("A known mistake is still in the text.");
  if (INTERNAL.test(text)) out.push("A working note is still in the text.");
  for (const c of checks.corrections) if (!correctionDecided(c, decisions) && (text.includes(c.id) || passageIn(text, c))) out.push(`An open correction (${c.id}) touches the text.`);
  for (const c of checks.claims) if (!claimDecided(c, decisions) && ((c.ref && text.includes(c.ref)) || text.includes(c.text))) out.push(`An unresolved claim (${c.ref ?? c.id}) is in the text.`);
  return out;
}

/** References that came with a borrowed chapter stay only if a part of this paper names them. The list is then numbered again. */
export function referencesInUse(references: PaperReference[], borrowed: ReadonlySet<number>, sections: Pick<PaperSection, "markdown">[], names: ReadonlySet<string> = new Set()): PaperReference[] {
  if (!borrowed.size) return references;
  const used = new Set(sections.flatMap((s) => [...citeReferences(s.markdown, references, names).matchAll(new RegExp(`${CITE_OPEN}(\\d+)${CITE_CLOSE}`, "g"))].map((m) => Number(m[1]))));
  return references.filter((r) => !borrowed.has(r.n) || used.has(r.n)).map((r, i) => ({ ...r, n: i + 1 }));
}
