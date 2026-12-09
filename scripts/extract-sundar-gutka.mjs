import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const PDF_PATH = "C:/Users/satvi/Downloads/sikhi-ai/Sundar-Gutka-Damdami-Taksal-Complete.pdf";
const OUT_DIR = path.resolve("lib/nitnem-scripture/data/damdami-taksal-v1");
const SOURCE_URL = "https://drive.google.com/file/d/1E-QS5I88_wAkIXbu7KOXdekAH5H7nML3/view";
const VERSION = "damdami-taksal-v1";

export const BAANI_SPECS = [
  { order: 1, baniId: 2, slug: "japji-sahib", slot: "morning", startPage: 11, endPage: 31, titleEn: "Japji Sahib", titlePa: "ਜਪੁਜੀ ਸਾਹਿਬ" },
  { order: 2, baniId: 4, slug: "jaap-sahib", slot: "morning", startPage: 32, endPage: 60, titleEn: "Jaap Sahib", titlePa: "ਜਾਪੁ ਸਾਹਿਬ" },
  { order: 3, baniId: 6, slug: "tav-prasad-savaiye", slot: "morning", startPage: 61, endPage: 65, titleEn: "Tav-Prasad Savaiye (Sraavag Sudh)", titlePa: "ਤ੍ਵ ਪ੍ਰਸਾਦਿ ਸਵੱਯੇ (ਸ੍ਰਾਵਗ ਸੁੱਧ)" },
  { order: 4, baniId: 9, slug: "chaupai-sahib", slot: "morning", startPage: 66, endPage: 73, titleEn: "Benti Chaupai Sahib", titlePa: "ਬੇਨਤੀ ਚੌਪਈ ਸਾਹਿਬ" },
  { order: 5, baniId: 10, slug: "anand-sahib", slot: "morning", startPage: 74, endPage: 90, titleEn: "Anand Sahib", titlePa: "ਅਨੰਦੁ ਸਾਹਿਬ" },
  { order: 6, baniId: 3, slug: "shabad-hazare", slot: "extended", startPage: 91, endPage: 100, titleEn: "Shabad Hazare", titlePa: "ਸ਼ਬਦ ਹਜ਼ਾਰੇ" },
  { order: 7, baniId: 27, slug: "barah-maha-majh", slot: "extended", startPage: 101, endPage: 110, titleEn: "Barah Maha Majh", titlePa: "ਬਾਰਹ ਮਾਹਾ ਮਾਂਝ" },
  { order: 8, baniId: 5, slug: "shabad-hazare-10", slot: "extended", startPage: 111, endPage: 119, titleEn: "Shabad Hazare Patshahi 10", titlePa: "ਸ਼ਬਦ ਹਜ਼ਾਰੇ ਪਾਤਸ਼ਾਹੀ ੧੦" },
  { order: 9, baniId: 7, slug: "savaiye-deenan", slot: "extended", startPage: 120, endPage: 123, titleEn: "Savaiye (Deenan Ki Pritpal)", titlePa: "ਸਵੱਯੇ ਦੀਨਨ" },
  { order: 10, baniId: 21, slug: "rehras-sahib", slot: "evening", startPage: 124, endPage: 155, titleEn: "Rehras Sahib", titlePa: "ਰਹਰਾਸਿ ਸਾਹਿਬ" },
  { order: 11, baniId: 24, slug: "ardas", slot: "evening", startPage: 156, endPage: 162, titleEn: "Ardas", titlePa: "ਅਰਦਾਸਿ" },
  { order: 12, baniId: 22, slug: "aarti", slot: "evening", startPage: 163, endPage: 168, titleEn: "Aarti", titlePa: "ਆਰਤੀ" },
  { order: 13, baniId: 1001, slug: "rakhiya-de-shabad", slot: "night", startPage: 169, endPage: 171, titleEn: "Rakhiya De Shabad", titlePa: "ਰੱਖਿਆ ਦੇ ਸ਼ਬਦ" },
  { order: 14, baniId: 23, slug: "kirtan-sohila", slot: "night", startPage: 172, endPage: 176, titleEn: "Kirtan Sohila Sahib", titlePa: "ਕੀਰਤਨ ਸੋਹਿਲਾ ਸਾਹਿਬ" },
  { order: 15, baniId: 33, slug: "bavan-akhri", slot: "extended", startPage: 177, endPage: 211, titleEn: "Bavan Akhri", titlePa: "ਬਾਵਨ ਅਖਰੀ" },
  { order: 16, baniId: 31, slug: "sukhmani-sahib", slot: "extended", startPage: 212, endPage: 311, titleEn: "Sukhmani Sahib", titlePa: "ਸੁਖਮਨੀ ਸਾਹਿਬ" },
  { order: 17, baniId: 90, slug: "asa-di-vaar", slot: "extended", startPage: 312, endPage: 361, titleEn: "Asa Di Vaar", titlePa: "ਆਸਾ ਦੀ ਵਾਰ" },
  { order: 18, baniId: 35, slug: "dakhni-oankar", slot: "extended", startPage: 362, endPage: 384, titleEn: "Dakhni Oankar", titlePa: "ਦਖਣੀ ਓਅੰਕਾਰੁ" },
  { order: 19, baniId: 34, slug: "sidh-gosht", slot: "extended", startPage: 385, endPage: 409, titleEn: "Sidh Gosht", titlePa: "ਸਿਧ ਗੋਸਟਿ" },
  { order: 20, baniId: 101, slug: "ramkali-ki-vaar", slot: "extended", startPage: 410, endPage: 416, titleEn: "Ramkali Ki Vaar (Rai Balwand & Satta)", titlePa: "ਰਾਮਕਲੀ ਕੀ ਵਾਰ" },
  { order: 21, baniId: 104, slug: "basant-ki-vaar", slot: "extended", startPage: 417, endPage: 418, titleEn: "Basant Ki Vaar", titlePa: "ਬਸੰਤ ਕੀ ਵਾਰ" },
  { order: 22, baniId: 1002, slug: "barah-maha-tukhari", slot: "extended", startPage: 419, endPage: 427, titleEn: "Barah Maha Tukhari", titlePa: "ਬਾਰਹ ਮਾਹਾ ਤੁਖਾਰੀ" },
  { order: 23, baniId: 11, slug: "laavan", slot: "extended", startPage: 428, endPage: 430, titleEn: "Laavan (Anand Karaj)", titlePa: "ਲਾਵਾਂ" },
  { order: 24, baniId: 30, slug: "salok-mahalla-9", slot: "extended", startPage: 431, endPage: 440, titleEn: "Salok Mahalla 9", titlePa: "ਸਲੋਕ ਮਹਲਾ ੯" },
  { order: 25, baniId: 13, slug: "chandi-di-vaar", slot: "extended", startPage: 441, endPage: 470, titleEn: "Chandi Di Vaar", titlePa: "ਚੰਡੀ ਦੀ ਵਾਰ" },
  { order: 26, baniId: 38, slug: "raag-mala", slot: "extended", startPage: 471, endPage: 474, titleEn: "Raag Mala", titlePa: "ਰਾਗ ਮਾਲਾ" },
];

const ANMOL_CONSONANTS = {
  a: "ੳ", A: "ਅ", e: "ੲ", s: "ਸ", h: "ਹ",
  k: "ਕ", K: "ਖ", g: "ਗ", G: "ਘ", "|": "ਙ",
  c: "ਚ", C: "ਛ", j: "ਜ", J: "ਝ", "\\": "ਞ",
  t: "ਟ", T: "ਠ", f: "ਡ", F: "ਢ", x: "ਣ",
  q: "ਤ", Q: "ਥ", d: "ਦ", D: "ਧ", n: "ਨ",
  p: "ਪ", P: "ਫ", b: "ਬ", B: "ਭ", m: "ਮ",
  X: "ਯ", r: "ਰ", l: "ਲ", v: "ਵ", V: "ੜ",
  S: "ਸ਼", "^": "ਖ਼", Z: "ਗ਼", z: "ਜ਼", "&": "ਫ਼", L: "ਲ਼",
};

const ANMOL_DIRECT = {
  E: "ਓ", "<": "ੴ",
  w: "ਾ", W: "ਾਂ", i: "ਿ", I: "ੀ", u: "ੁ", U: "ੂ", ü: "ੁ", "±": "ੂ",
  y: "ੇ", Y: "ੈ", o: "ੋ", O: "ੌ",
  M: "ੰ", "μ": "ੰ", N: "ਂ", "~": "ੱ", "`": "ੱ",
  R: "੍ਰ", Æ: "੍ਰ", H: "੍ਹ", "@": "੍ਹ", Í: "੍ਵ", Î: "੍ਯ", "´": "੍ਯ", œ: "੍ਤ",
  Ú: "ਃ", "]": "॥", "[": "।",
  "0": "੦", "1": "੧", "2": "੨", "3": "੩", "4": "੪",
  "5": "੫", "6": "੬", "7": "੭", "8": "੮", "9": "੯",
};

const ASEES_CONSONANTS = {
  T: "ੳ", n: "ਅ", J: "ੲ", ";": "ਸ", j: "ਹ",
  e: "ਕ", y: "ਖ", r: "ਗ", x: "ਘ", "|": "ਙ",
  u: "ਚ", S: "ਛ", i: "ਜ", M: "ਝ", "\\": "ਞ",
  N: "ਟ", m: "ਠ", v: "ਡ", F: "ਢ", D: "ਣ",
  s: "ਤ", E: "ਥ", d: "ਦ", X: "ਧ", B: "ਨ",
  g: "ਪ", c: "ਫ", p: "ਬ", G: "ਭ", w: "ਮ",
  ":": "ਯ", o: "ਰ", b: "ਲ", t: "ਵ", V: "ੜ",
};

const ASEES_DIRECT = {
  k: "ਾ", K: "ਾਂ", f: "ਿ", h: "ੀ", "[": "ੁ", "{": "ੂ",
  "/": "ੇ", "?": "ੈ", "'": "ੋ", '"': "ੌ",
  z: "ੰ", "`": "ੰ", Z: "ਂ", "~": "ੱ",
  q: "੍ਰ", H: "੍ਹ", Í: "੍ਵ", Î: "੍ਯ", "´": "੍ਯ",
  ">": "॥", "<": "ੴ",
  "0": "੦", "1": "੧", "2": "੨", "3": "੩", "4": "੪",
  "5": "੫", "6": "੬", "7": "੭", "8": "੮", "9": "੯",
};

function convertAnmolLine(raw) {
  let s = raw
    .replace(/ƒ/g, "nUM")
    .replace(/[ˆ¨Ø]+I/g, "IN")
    .replace(/[ˆ¨Ø]+/g, "N")
    .replace(/¤/g, "")
    .replace(/\s+([ü±])/g, "$1");

  let reordered = "";
  for (let idx = 0; idx < s.length; idx++) {
    const ch = s[idx];
    if (ch === "i" && idx + 1 < s.length) {
      const next = s[idx + 1];
      if (next === "e") {
        reordered += "\u0A07";
        idx += 1;
        continue;
      }
      if (ANMOL_CONSONANTS[next]) {
        let cluster = next;
        let j = idx + 2;
        while (j < s.length && "RÆH@ÍÎ´œ".includes(s[j])) {
          cluster += s[j];
          j++;
        }
        reordered += cluster + "i";
        idx = j - 1;
        continue;
      }
    }
    reordered += ch;
  }

  let out = "";
  for (let i = 0; i < reordered.length; i++) {
    const ch = reordered[i];
    const next = reordered[i + 1];
    if (ch === "A" && next === "w") { out += "ਆ"; i++; continue; }
    if (ch === "A" && next === "Y") { out += "ਐ"; i++; continue; }
    if (ch === "A" && next === "O") { out += "ਔ"; i++; continue; }
    if (ch === "e" && next === "I") { out += "ਈ"; i++; continue; }
    if (ch === "e" && next === "y") { out += "ਏ"; i++; continue; }
    if (ch === "a" && next === "u") { out += "ਉ"; i++; continue; }
    if (ch === "a" && next === "U") { out += "ਊ"; i++; continue; }
    if (ch === "<" && next === ">") { out += "ੴ"; i++; continue; }

    if (ANMOL_CONSONANTS[ch]) out += ANMOL_CONSONANTS[ch];
    else if (ANMOL_DIRECT[ch]) out += ANMOL_DIRECT[ch];
    else out += ch;
  }

  return out.replace(/\s+/g, " ").trim().normalize("NFC");
}

function convertAseesLine(raw) {
  let s = raw.replace(/¤/g, "");
  let reordered = "";
  for (let idx = 0; idx < s.length; idx++) {
    const ch = s[idx];
    if (ch === "f" && idx + 1 < s.length) {
      const next = s[idx + 1];
      if (next === "J") {
        reordered += "\u0A07";
        idx += 1;
        continue;
      }
      if (ASEES_CONSONANTS[next]) {
        let cluster = next;
        let j = idx + 2;
        while (j < s.length && "qHÍÎ´".includes(s[j])) {
          cluster += s[j];
          j++;
        }
        reordered += cluster + "f";
        idx = j - 1;
        continue;
      }
    }
    reordered += ch;
  }

  let out = "";
  for (let i = 0; i < reordered.length; i++) {
    const ch = reordered[i];
    const next = reordered[i + 1];
    if (ch === "n" && next === "k") { out += "ਆ"; i++; continue; }
    if (ch === "n" && next === "?") { out += "ਐ"; i++; continue; }
    if (ch === "n" && next === "T" && reordered[i + 2] === "[") { out += "ਔ"; i += 2; continue; }
    if (ch === "J" && next === "h") { out += "ਈ"; i++; continue; }
    if (ch === "J" && next === "/") { out += "ਏ"; i++; continue; }
    if (ch === "T" && next === "[") { out += "ਉ"; i++; continue; }
    if (ch === "T" && next === "{") { out += "ਊ"; i++; continue; }
    if (ch === "n" && next === "'") { out += "ਓ"; i++; continue; }

    if (ASEES_CONSONANTS[ch]) out += ASEES_CONSONANTS[ch];
    else if (ASEES_DIRECT[ch]) out += ASEES_DIRECT[ch];
    else out += ch;
  }

  return out.replace(/\s+/g, " ").trim().normalize("NFC");
}

function buildSections(baaniSpec, pageLines) {
  const sections = [];
  let buffer = [];
  let secIdx = 1;

  const flush = (titleOverride) => {
    if (buffer.length === 0) return;
    sections.push({
      title: titleOverride || `Section ${secIdx}`,
      gurmukhiTitle: `${baaniSpec.titlePa} · ਭਾਗ ${secIdx}`,
      lines: buffer,
    });
    secIdx++;
    buffer = [];
  };

  for (let i = 0; i < pageLines.length; i++) {
    const item = pageLines[i];
    buffer.push({
      id: `${baaniSpec.slug}-${i + 1}`,
      ang: item.sourcePage,
      sourcePage: item.sourcePage,
      text: item.text,
    });

    const isMajorBreak =
      buffer.length >= 20 &&
      /(?:॥\s*[੦-੯]+\s*॥$|ਪਉੜੀ॥$|ਸਲੋਕੁ?॥$)/u.test(item.text);
    if (isMajorBreak || buffer.length >= 34) {
      flush();
    }
  }
  flush();
  return sections;
}

async function main() {
  if (!fs.existsSync(PDF_PATH)) {
    throw new Error(`PDF not found at ${PDF_PATH}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const data = new Uint8Array(fs.readFileSync(PDF_PATH));
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true }).promise;

  const pageMap = new Map();
  for (let p = 11; p <= 474; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    let cur = "";
    const rawLines = [];
    for (const it of tc.items) {
      if ("str" in it) {
        cur += it.str;
        if (it.hasEOL) { rawLines.push(cur); cur = ""; }
      }
    }
    if (cur) rawLines.push(cur);
    pageMap.set(p, rawLines);
  }

  const manifest = [];
  const strayTokens = new Set();

  for (const spec of BAANI_SPECS) {
    const extractedLines = [];
    for (let p = spec.startPage; p <= spec.endPage; p++) {
      const rawLines = pageMap.get(p) || [];
      for (let li = 0; li < rawLines.length; li++) {
        const raw = rawLines[li].trim();
        if (!raw) continue;
        // Skip page numbers & bottom running title footers
        if (/^\d+$/.test(raw)) continue;
        const isFooterSlot = li >= rawLines.length - 2 && raw.length <= 36;
        if (isFooterSlot) {
          const maybeUni = convertAnmolLine(raw).replace(/\s+/g, "");
          const titleNoSpace = spec.titlePa.replace(/\s+/g, "");
          if (
            maybeUni === titleNoSpace ||
            maybeUni === "ਜਪੁਜੀਸਾਹਿਬ" ||
            maybeUni === "ਤ੍ਵਪ੍ਰਸਾਦਿਸਵੱਯੇ" ||
            maybeUni === "ਬੇਨਤੀਚੌਪਈ" ||
            maybeUni === "ਕੀਰਤਨਸੋਹਿਲਾ" ||
            maybeUni === "ਰੱਖਿਆਦੇਸ਼ਬਦ" ||
            maybeUni === "ਸਲੋਕਮਹਲਾ੯"
          ) {
            continue;
          }
        }

        const isAsees = spec.slug === "raag-mala" && (p > 471 || (p === 471 && li >= 5));
        let converted = isAsees ? convertAseesLine(raw) : convertAnmolLine(raw);
        if (!converted) continue;

        // Record any remaining ASCII Latin letters outside expected English/punctuation
        const matches = converted.match(/[A-Za-z]/g);
        if (matches) {
          for (const m of matches) strayTokens.add(`${spec.slug}@p${p}:${m} in "${converted}"`);
        }
        extractedLines.push({ sourcePage: p, text: converted });
      }
    }

    const sections = buildSections(spec, extractedLines);
    const editionObj = {
      baniId: spec.baniId,
      version: VERSION,
      order: spec.order,
      slug: spec.slug,
      slot: spec.slot,
      titleEn: spec.titleEn,
      titlePa: spec.titlePa,
      publisher: "Khalis Foundation (in association with Damdami Taksal)",
      tradition: "Damdami Taksal",
      sourcePages: `${spec.startPage}–${spec.endPage}`,
      sourceLabel: `Damdami Taksal Sundar Gutka · pp. ${spec.startPage}–${spec.endPage} (Khalis Foundation)`,
      sourceUrl: SOURCE_URL,
      sections,
    };

    const sha256 = createHash("sha256").update(JSON.stringify(editionObj), "utf8").digest("hex");
    fs.writeFileSync(path.join(OUT_DIR, `${spec.slug}.json`), JSON.stringify(editionObj, null, 2) + "\n", "utf8");

    manifest.push({
      order: spec.order,
      baniId: spec.baniId,
      slug: spec.slug,
      slot: spec.slot,
      titleEn: spec.titleEn,
      titlePa: spec.titlePa,
      version: VERSION,
      sourcePages: `${spec.startPage}–${spec.endPage}`,
      sectionCount: sections.length,
      lineCount: extractedLines.length,
      sha256,
    });
  }

  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify({ version: VERSION, sourceUrl: SOURCE_URL, count: manifest.length, editions: manifest }, null, 2) + "\n", "utf8");
  console.log(`Extracted ${manifest.length} Baanis to ${OUT_DIR}`);
  console.log(`Stray Latin letters: ${strayTokens.size}`);
  if (strayTokens.size > 0) {
    console.log([...strayTokens].slice(0, 20).join("\n"));
  }
  console.log(manifest.map(m => `${String(m.order).padStart(2, "0")}. ${m.slug.padEnd(22)} pp.${m.sourcePages.padEnd(8)} lines=${m.lineCount} secs=${m.sectionCount}`).join("\n"));
}

main().catch(err => { console.error(err); process.exit(1); });
