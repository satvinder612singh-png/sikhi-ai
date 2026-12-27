/** Order, sounds and plain words for the dictionary. Nothing here changes a spelling: it only helps to find one. */
export const LETTERS: [id: string, letter: string, name: string][] = [
  ["ik_onkar", "ੴ", "Ik Oankaar"], ["oora", "ੳ", "Oora"], ["aira", "ਅ", "Aira"], ["eeree", "ੲ", "Eeree"], ["sassa", "ਸ", "Sassa"], ["haha", "ਹ", "Haha"],
  ["kakka", "ਕ", "Kakka"], ["khakha", "ਖ", "Khakha"], ["gagga", "ਗ", "Gagga"], ["ghagga", "ਘ", "Ghagga"], ["nganga", "ਙ", "Nganga"],
  ["chacha", "ਚ", "Chacha"], ["chhachha", "ਛ", "Chhachha"], ["jajja", "ਜ", "Jajja"], ["jhajja", "ਝ", "Jhajja"], ["nyanya", "ਞ", "Nyanya"],
  ["tainka", "ਟ", "Tainka"], ["thatha_retro", "ਠ", "Thatha"], ["dadda_retro", "ਡ", "Dadda"], ["dhadda_retro", "ਢ", "Dhadda"], ["nana_retro", "ਣ", "Nana"],
  ["tatta", "ਤ", "Tatta"], ["thatha", "ਥ", "Thatha"], ["dadda", "ਦ", "Dadda"], ["dhadda", "ਧ", "Dhadda"], ["nanna", "ਨ", "Nanna"],
  ["pappa", "ਪ", "Pappa"], ["phapha", "ਫ", "Phapha"], ["babba", "ਬ", "Babba"], ["bhabba", "ਭ", "Bhabba"], ["mamma", "ਮ", "Mamma"],
  ["yayya", "ਯ", "Yayya"], ["rara", "ਰ", "Rara"], ["lalla", "ਲ", "Lalla"], ["vava", "ਵ", "Vava"], ["rara_retro", "ੜ", "Rara"],
];
const ORDER = [..."ੴੳਉਊਓਅਆਐਔੲਇਈਏਸਹਕਖਗਘਙਚਛਜਝਞਟਠਡਢਣਤਥਦਧਨਪਫਬਭਮਯਰਲਵੜਾਿੀੁੂੇੈੋੌੰਂੱ਼੍"], RANK = new Map(ORDER.map((c, i) => [c, i]));
/** The order of the Gurmukhi alphabet. */
export function compareWords(a: string, b: string): number {
  const x = [...a], y = [...b];
  for (let i = 0; i < Math.min(x.length, y.length); i += 1) { const d = (RANK.get(x[i]) ?? 99) - (RANK.get(y[i]) ?? 99); if (d) return d; }
  return x.length - y.length || (a < b ? -1 : a > b ? 1 : 0);
}
export const isGurmukhi = (s: string) => /[\u0A00-\u0A7F]/.test(s);
/** Consonants and full vowels only, so ਨਾਮ, ਨਾਮੁ and ਨਾਮਿ can be found together. */
export const bare = (s: string) => s.normalize("NFD").replace(/[\u0A01-\u0A03\u0A3C\u0A3E-\u0A51\u0A70\u0A71\u0A75]/g, "");

const SOUND: Record<string, string> = { ੴ: "ik oankaar", ਅ: "a", ਆ: "aa", ਇ: "i", ਈ: "ee", ਉ: "u", ਊ: "oo", ਏ: "e", ਐ: "ai", ਓ: "o", ਔ: "au", ਸ: "s", ਹ: "h", ਕ: "k", ਖ: "kh", ਗ: "g", ਘ: "gh", ਙ: "ng", ਚ: "ch", ਛ: "chh", ਜ: "j", ਝ: "jh", ਞ: "nj", ਟ: "t", ਠ: "th", ਡ: "d", ਢ: "dh", ਣ: "n", ਤ: "t", ਥ: "th", ਦ: "d", ਧ: "dh", ਨ: "n", ਪ: "p", ਫ: "ph", ਬ: "b", ਭ: "bh", ਮ: "m", ਯ: "y", ਰ: "r", ਲ: "l", ਵ: "v", ੜ: "r", ਸ਼: "sh", ਜ਼: "z", ਫ਼: "f", ਖ਼: "kh", ਗ਼: "gh", ਲ਼: "l" };
const SIGN: Record<string, string> = { "ਾ": "aa", "ਿ": "i", "ੀ": "ee", "ੁ": "u", "ੂ": "oo", "ੇ": "e", "ੈ": "ai", "ੋ": "o", "ੌ": "au" };
/** A rough guide to the sound, made by rule. It is shown only where the research has no pronunciation, and says so. */
export function roughSound(word: string): string {
  const c = [...word.normalize("NFC")]; let out = "";
  for (let i = 0; i < c.length; i += 1) {
    const here = c[i], next = c[i + 1];
    if (here === "ੱ") { const s = SOUND[next] ?? ""; out += s[0] ?? ""; continue; }
    if (here === "ੰ" || here === "ਂ" || here === "ਁ") { out += "n"; continue; }
    if (SIGN[here]) { if (!(i === c.length - 1 && (here === "ਿ" || here === "ੁ") && c.length > 2)) out += SIGN[here]; continue; }
    if (!SOUND[here]) continue;
    out += SOUND[here];
    if (/[ਸ-ਹਕ-ਵੜ]/.test(here) && next !== undefined && next !== "੍" && !SIGN[next] && (next === "ੰ" || next === "ਂ" || next === "ੱ" || SOUND[next])) out += "a";
  }
  return out;
}
/** Makes different ways of writing one sound the same: naam and nam, seva and sewa, waheguru and vaheguru. */
export const soundKey = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\([^)]*\)/g, "").replace(/[^a-z]/g, "").replace(/w/g, "v").replace(/ph/g, "f").replace(/sh/g, "s").replace(/z/g, "j").replace(/aa+/g, "a").replace(/ee+|ii+/g, "i").replace(/oo+|uu+/g, "u").replace(/(.)\1+/g, "$1");
export const plainRoman = (s: string) => s.replace(/\s*\([^)]*\)/g, "").trim();
