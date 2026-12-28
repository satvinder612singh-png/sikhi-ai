/** Search that forgives spelling: English, Gurmukhi, Punjabi in English letters, and older spellings of a place. */
const PA: Record<string, string> = { ੳ: "u", ਅ: "a", ੲ: "i", ਸ: "s", ਹ: "h", ਕ: "k", ਖ: "kh", ਗ: "g", ਘ: "gh", ਙ: "n", ਚ: "ch", ਛ: "chh", ਜ: "j", ਝ: "jh", ਞ: "n", ਟ: "t", ਠ: "th", ਡ: "d", ਢ: "dh", ਣ: "n", ਤ: "t", ਥ: "th", ਦ: "d", ਧ: "dh", ਨ: "n", ਪ: "p", ਫ: "f", ਬ: "b", ਭ: "bh", ਮ: "m", ਯ: "y", ਰ: "r", ਲ: "l", ਵ: "v", ੜ: "r", ਸ਼: "sh", ਖ਼: "kh", ਗ਼: "g", ਜ਼: "z", ਫ਼: "f", ਲ਼: "l", ਆ: "a", ਇ: "i", ਈ: "i", ਉ: "u", ਊ: "u", ਏ: "e", ਐ: "e", ਓ: "o", ਔ: "o", "ਾ": "a", "ਿ": "i", "ੀ": "i", "ੁ": "u", "ੂ": "u", "ੇ": "e", "ੈ": "e", "ੋ": "o", "ੌ": "o", "ੰ": "n", "ਂ": "n", "ੱ": "", "੍": "", "਼": "", "ੴ": "ik onkar" };
export const hasGurmukhi = (s: string) => /[\u0A00-\u0A7F]/.test(s);
/** Gurmukhi in plain English letters, only good enough to compare with. It is never shown. */
export function roman(s: string): string { let out = ""; const cs = [...s.normalize("NFC")]; for (let i = 0; i < cs.length; i += 1) { const c = cs[i], v = PA[c]; if (v === undefined) { out += c; continue; } out += v; const next = cs[i + 1] ?? " "; if (/[ਕ-ਹੜ]/.test(c) && /[ਕ-ਹੜੰਂੱ]/.test(next)) out += "a"; } return out; }
/** Two spellings of one name should end up the same: Goindval and Goindwal, Baoli and Bauli, Sri and Shri. */
export function fold(s: string): string {
  return (hasGurmukhi(s) ? roman(s) : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’'`ʼ.]/g, "").replace(/[^a-z0-9]+/g, " ")
    .replace(/w/g, "v").replace(/ph/g, "f").replace(/sh/g, "s").replace(/ck|q/g, "k").replace(/z/g, "j").replace(/([bcdgjkpt])h/g, "$1").replace(/ee|ii|y\b/g, "i").replace(/oo|uu/g, "u").replace(/aa/g, "a").replace(/ao|au/g, "o").replace(/ai|ae|ei/g, "e").replace(/(.)\1/g, "$1").replace(/\s+/g, " ").trim();
}
/** The same function, but each text is only worked out once. It forgets everything when it holds too much. */
export function once<T>(f: (s: string) => T, most = 20_000): (s: string) => T { const kept = new Map<string, T>(); return (s) => { let v = kept.get(s); if (v === undefined) { if (kept.size >= most) kept.clear(); kept.set(s, (v = f(s))); } return v; }; }
const LITTLE = new Set(["sri", "si", "guru", "ji", "dev", "bai", "baba", "sahib", "the", "of", "and", "in", "a", "an", "at", "to", "ka", "ke", "ki", "da", "di", "de", "mata", "bibi", "gurdvara"]);
export const words = (s: string) => fold(s).split(" ").filter(Boolean);
export const mainWords = (s: string) => { const all = words(s), big = all.filter((w) => !LITTLE.has(w) && w.length > 1); return big.length ? big : all; };
function near(a: string, b: string): boolean { // one letter apart
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
  let i = 0, j = 0, off = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i += 1; j += 1; } else { off += 1; if (off > 1) return false; if (a.length > b.length) i += 1; else if (b.length > a.length) j += 1; else { i += 1; j += 1; } } } return off + (a.length - i) + (b.length - j) <= 1;
}
export type Range = [number, number];
/** “1539”, “1500-1550”, “16th century”, “before 1500”, “after 1700”. */
export function yearsIn(q: string): Range | null {
  const t = q.toLowerCase(), m = /\b(1[0-9]{3}|20[0-9]{2})\s*(?:-|–|to)\s*(1[0-9]{3}|20[0-9]{2})\b/.exec(t); if (m) return [Math.min(+m[1], +m[2]), Math.max(+m[1], +m[2])];
  const c = /\b(1[0-9]|20)(?:th|st)\s+century\b/.exec(t); if (c) return [(+c[1] - 1) * 100, (+c[1] - 1) * 100 + 99];
  const y = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(t); if (!y) return null;
  return /\bbefore\b/.test(t) ? [1000, +y[1]] : /\bafter\b/.test(t) ? [+y[1], 2100] : [+y[1], +y[1]];
}
export type Key = { id: string; /** The record’s own name. It counts more than its other names. */ own: string[]; names: string[][]; more: string[] };
/** 0 means no match. Whole names count most, then the start of a name, then words in the short text. */
export function score(q: string[], k: Key, loose = false): number {
  if (!q.length) return 0; let best = 0;
  for (const n of k.names) { let got = 0; for (const w of q) got += n.includes(w) ? 1 : n.some((x) => x.startsWith(w) && w.length > 1) ? 0.8 : loose && n.some((x) => near(x, w)) ? 0.6 : 0; if (got >= q.length * 0.6) best = Math.max(best, (got / q.length) * 100 + (got >= q.length && n.length === q.length ? 30 : 0) - Math.min(20, (n.length - q.length) * 2)); }
  if (best) return best + (q.every((w) => k.own.some((x) => x === w || (x.startsWith(w) && w.length > 2))) ? 34 : 0);
  let got = 0; for (const w of q) if (k.more.includes(w)) got += 1; return got === q.length ? 20 : 0;
}
