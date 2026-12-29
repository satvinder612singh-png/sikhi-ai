/** Makes a long research text easier to read, without changing one word of it: where a paragraph is very long it is shown in parts, and a list of sources in the middle of a sentence waits behind a small number. */
const PA = /[\u0A00-\u0A7F]/;
export const gurmukhi = (s: string): string[] => s.match(/[\u0A00-\u0A7F]+/g) ?? [];

const AUTHOR = "(?:Max Arthur |M\\. ?A\\. ?)?Macauliffe|McLeod|Padam|Hambly|Pashaura Singh|Grewal|Dhillon|Moosvi|Habib|Kaur|Mann|Mohinder Kaur Gill|Sarup Das Bhalla|Giani Gian Singh|Kesar Singh Chhibber|(?:Kavi|Bhai) Santokh Singh|Jauhar Aftabchi";
const WORK = "Mahima Prakash|Suraj Prakash|Sri Gur Pratap Suraj Granth|Gurpratap Suraj Granth|Bansavalinama|Baburnama|Akbarnama|Humayun-nama|Tazkirat al-Waqiat|Tadhkirat al-Waqiat|Puratan Janamsakhi|Panjab under the Great Mughals|The Sikh Religion[^*]*|The Sikhs of the Punjab|Hindu Goddesses|Victory to the Mother|Encyclopa?edia (?:Iranica|of Sikhism)";
const TAIL = "(?:,? ?(?:\\d{4}|trans\\. \\w+|Kavita|Oxford UP|vol\\.? ?\\w+|ch\\.? ?\\d+|pp?\\. ?[\\d–, -]+|Ras \\d+|Ansu [\\d–-]+|Sakhis? [\\d–-]+|chs?\\. ?[\\d–-]+|\\*[A-Z][^*]{3,80}\\*))*";
const ONE = new RegExp(`^(?:see |cf\\. |e\\.g\\.,? )?(?:https?://\\S+|(?:Foundations \\d+(?:\\.\\d+)?(?:, )?)?Chapters? \\d+(?:(?:, | and |, section |–)\\d+)*|Foundations \\d+(?:\\.\\d+)?|(?:${AUTHOR})(?:,? (?=\\d{4}|\\*|vol|p)|$)${TAIL}|\\*(?:${WORK})\\*${TAIL}(?: and (?:${AUTHOR}))?)$`);
/** Is this bracket nothing but a list of sources? Anything that says more, such as a doubt, a date or a meaning, stays in the sentence. */
export function isSource(inner: string): boolean { return inner.length < 420 && !PA.test(inner) && !/^(?:Kaur|Mann)$/.test(inner) && inner.split(/;\s*|(?<=\*), (?=\*)/).every((p) => ONE.test(p.trim())); }

const SHORT = /(?:^|[\s(])(?:c|ca|cf|vs|v|Dr|Mr|Mrs|Ms|St|vol|ch|chs|pp?|ed|eds|trans|no|fl|d|b|r|e\.g|i\.e|etc|al|Skt|Pers|approx|[A-Z])\.$/;
const SPECIAL = /^\s*(?:#|>|\||[-*+]\s|\d+[.)]\s|```|~~~|!\[|\[\^)/;
/** Cuts a long paragraph after whole sentences. Each part says two or three things. */
export function parts(p: string, long = 460, want = 300): string[] {
  if (p.length < long || PA.test(p) || p.includes("\n") || SPECIAL.test(p)) return [p];
  const out: string[] = []; let from = 0; for (const m of p.matchAll(/[.!?]["”’)*]*\s+(?=["“‘(*]*[A-Z])/g)) {
    const at = m.index! + m[0].length, head = p.slice(from, at).trimEnd(), rest = p.length - at; if (head.length < want || rest < 130 || SHORT.test(p.slice(Math.max(0, m.index! - 12), m.index! + 1))) continue;
    // Never inside brackets, a link, or words in bold or italics.
    const n = (c: string) => head.split(c).length - 1; if (n("(") !== n(")") || n("[") !== n("]") || n("**") % 2 || (n("*") - 2 * n("**")) % 2 || n("__") % 2 || n("`") % 2 || n("“") !== n("”") || n('"') % 2) continue;
    out.push(head); from = at;
  }
  return out.length ? [...out, p.slice(from)] : [p];
}

export type Block = { text: string; /** The empty lines after it, exactly as they were. */ gap: string };
/** The blocks of a text. Put together again they are the same text, letter for letter. */
export function blocksOf(text: string): Block[] {
  const out: Block[] = []; let fence = ""; for (const line of text.split(/(?<=\n)/)) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line)?.[1], last = out.at(-1);
    if (fence) { last!.text += line; if (mark?.startsWith(fence)) fence = ""; continue; }
    if (!line.trim()) { if (last) last.gap += line; else out.push({ text: "", gap: line }); continue; }
    if (!last || last.gap) out.push({ text: line, gap: "" }); else last.text += line; if (mark) fence = mark;
  }
  // The line break that ends a block belongs to the gap, so that an edited block needs no care about it.
  for (const b of out) { const end = /\s*$/.exec(b.text)![0]; if (end) { b.text = b.text.slice(0, -end.length); b.gap = end + b.gap; } } return out;
}
export const joinBlocks = (l: Block[]): string => l.map((b, i) => (i < l.length - 1 && b.text && !/\n\s*\n/.test(b.gap) ? `${b.text}\n\n` : b.text + b.gap)).join("");
/** Verses, and drawings made of code, cannot be opened for editing. */
export function locked(text: string): "gurbani" | "drawing" | null { if (/^\s*(`{3,}|~{3,})/.test(text)) return "drawing"; const pa = gurmukhi(text).join("").length; return pa > 12 && pa > text.replace(/[^\p{L}\p{M}]/gu, "").length * 0.35 ? "gurbani" : null; }
/** Punjabi words that were there must still be there, in the same order. More may be added. */
export function keepsGurmukhi(before: string, after: string): boolean { const now = gurmukhi(after); let i = 0; for (const w of gurmukhi(before)) { while (i < now.length && now[i] !== w) i += 1; if (i === now.length) return false; i += 1; } return true; }
/** Records and pages of this site that a text links to. */
export function linksTo(text: string): string[] { return [...new Set([...text.matchAll(/\]\(\/khoji\?read=([A-Za-z0-9%._:-]{1,160})\)/g)].map((m) => { try { return decodeURIComponent(m[1]); } catch { return ""; } }).filter(Boolean))]; }
/** Footnotes numbered inside one paragraph become notes in place, so that two paragraphs never fight over a number. */
export function notesInPlace(md: string): string {
  const notes = new Map<string, string>(), body = md.split("\n").filter((l) => { const m = /^\[\^([^\]\s]{1,40})\]:\s?(.*)$/.exec(l); if (m) notes.set(m[1], m[2].trim()); return !m; }).join("\n").trimEnd();
  return notes.size ? body.replace(/\[\^([^\]\s]{1,40})\]/g, (all, id: string) => (notes.has(id) ? `^[${notes.get(id)!.replace(/[[\]]/g, (c) => (c === "[" ? "(" : ")"))}]` : all)) : md.trimEnd();
}
