/**
 * Canonical Khoji Phase 1 Research Importer.
 *
 * Reads the 16 original Google Drive research drafts + Historical Audit 01 (802,328 B)
 * verbatim from `data/private/khoji-research/raw/` (gitignored, never bundled publicly).
 *
 * Reconciled conventions:
 * - Canonical wordCount uses the hyphen-preserving Unicode regex (102,315 words across 17 files).
 *   Also records `hyphenSplitWordCount` (105,068) and `whitespaceWordCount` (109,344) for audit parity.
 * - Extracts structured levels (including Assam's `### LEVEL X` headings and `## 11. LEVEL 5`).
 * - Extracts `toc[]` anchors for sticky encyclopaedia reading navigation.
 * - Extracts ALL formal claim registers (`05a..05f`, `05i` Audit 01, Assam `[ASSAM-C...]`),
 *   Batch 03A / `03b_02..03` scholarly debate items, AND the Pakpattan Ang 1384 erratum.
 * - Extracts ALL 46 `H05G-W001`–`W046` Parallel World History rows with exact
 *   `ParallelRelationClass` (A–F). Classes D/E/F strictly emit `chronological_coincidence`.
 * - Batches 01 and 02 (recovered 26 December 2026) also carry `registers/*.json`: their records, links, sources, dated
 *   events and open gaps are read by `importRegisters` and mapped onto existing records by `raw/Integration/*.json`.
 * - Missing batches are worked out from the files present, so recovered research is never reported as missing.
 * - `KHOJI_PRIVATE_CORPUS_DIR` moves the whole private folder. Nothing is written outside it.
 * - ZERO auto-approvals: every draft remains `draft`/`unreviewed` or `held`/`flagged_erratum`.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

import { importDossiers, loadNamesMap } from "./dossiers.mjs";
import { readExtraSources, readExtraVisuals, readIncomingGraphs, readStagingCopies } from "./synthesis.mjs";

// Set at the start of each build. A build runs from start to end without a pause, so two builds never mix.
let RAW_DIR = "", OUT_JSON = "", PREVIOUS_DRIVE_IDS = {};
// Beside the corpus, not in docs/: the report names unpublished files, and docs/ is public.
const REPORT_NAME = "KHOJI_RESEARCH_IMPORT_REPORT.md";

/** Batches the programme expects. One is listed as missing only while none of its files is in `raw/`. */
const EXPECTED_ORIGINALS = [
  { item: "Batch 01", dir: "Batch_01", file: /^batch_01_/, searchTerms: "Talwandi, early life, family", status: "Prior work reported, originals unlocated" },
  { item: "Batch 02", dir: "Batch_02", file: /^batch_02_/, searchTerms: "Sultanpur Lodhi, Kurukshetra, Bhai Mardana", status: "Prior work reported, originals unlocated" },
  { item: "Batch 03B.1", dir: "Batch_03B", file: /^batch_03b_01_/, searchTerms: "batch_03b_01_gaya.md", status: "Missing from Batch_03B" },
];
const rawFiles = (dir) => (fs.existsSync(path.join(RAW_DIR, dir)) ? fs.readdirSync(path.join(RAW_DIR, dir)).filter((f) => f.endsWith(".md")) : []);
const missingOriginals = () =>
  EXPECTED_ORIGINALS.filter((e) => !rawFiles(e.dir).some((f) => e.file.test(f))).map(({ item, searchTerms, status }) => ({ item, searchTerms, status }));

/** Drive file IDs are private: they come from `raw/Integration/drive_file_ids.json`, or else from the last import. */
const readDriveIds = () => {
  const file = path.join(RAW_DIR, "Integration/drive_file_ids.json");
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  if (!fs.existsSync(OUT_JSON)) return {};
  return Object.fromEntries((JSON.parse(fs.readFileSync(OUT_JSON, "utf8")).documents || []).filter((d) => d.driveFileId).map((d) => [d.filename, d.driveFileId]));
};

const KNOWN_DUPLICATES = {
  "batch_03b_05a_sumer_kailash_siddhas.md": [
    "Exact SHA-256 match with local Downloads/himalayan_regions_part_1_sumer_parbat_mount_kailash_and_the_siddhas.md",
  ],
  "batch_03b_05b_tibet_ladakh_pathar_sahib.md": [
    "Exact SHA-256 match with local Downloads/himalayan_regions_part_2_tibet_ladakh_and_gurdwara_pathar_sahib.md",
  ],
  "batch_03b_05c_sikkim_gurudongmar_chungthang.md": [
    "Exact SHA-256 match with local Downloads/himalayan_regions_part_3_sikkim_gurudongmar_lake_and_chungthang.md",
  ],
};

function countWordsCanonical(text) {
  const cleaned = text.replace(/```[\s\S]*?```/g, " ").replace(/https?:\/\/\S+/g, " url ");
  const matches = cleaned.match(/[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

function countWordsHyphenSplit(text) {
  const cleaned = text.replace(/```[\s\S]*?```/g, " ").replace(/https?:\/\/\S+/g, " ");
  const matches = cleaned.match(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

function countWordsWhitespace(text) {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function slugify(input) {
  return input
    .toLowerCase()
    .replace(/\.md$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function cleanMd(input) {
  return input
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/\*\*/g, "")
    .replace(/\*/g, "")
    .replace(/`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.replace(/\\\|/g, "|").trim());
}

function parseYearRange(label) {
  const matches = (label || "").match(/\b(1[0-9]{3}|20[0-9]{2})\b/g);
  if (!matches || matches.length === 0) return { start: null, end: null };
  const nums = matches.map(Number);
  return { start: Math.min(...nums), end: Math.max(...nums) };
}

function mapRegion(raw) {
  const s = (raw || "").toLowerCase();
  if (/america|maya|inca|aztec|caribbean|columbus|mexico|peru|brazil|atlantic/.test(s)) {
    return "americas";
  }
  if (/africa|songhai|timbuktu|ethiopia|mali|kongo|swahili|egypt|cairo|mamluk|morocco|benin/.test(s)) {
    return "africa";
  }
  if (/europe|italy|florence|rome|germany|wittenberg|england|spain|portugal|france|venice|poland|hungary|vienna|prague|netherlands/.test(s)) {
    return "europe";
  }
  if (/china|ming|japan|korea|joseon|vietnam|tibet|guge|rinpung|southeast|malacca|java|siam|burma/.test(s) && !/ladakh|sikkim/.test(s)) {
    return "east-southeast-asia";
  }
  if (/ottoman|safavid|persia|iran|baghdad|mecca|arabia|syria|transoxiana|samarkand|herat|uzbek|central asia|kabul|afghan|anatolia|istanbul|hormuz/.test(s)) {
    return "middle-east-central-asia";
  }
  return "punjab-south-asia";
}

function mapDomain(title, summary) {
  const s = `${title} ${summary}`.toLowerCase();
  if (/press|print|astronomy|copernicus|leonardo|science|medicine|cartograph|compass|navigation|gunpowder|observ/.test(s)) {
    return "science";
  }
  if (/slavery|caste|peasant|women|revolt|inequal|serf|persecut|expulsion|inquisit|forced/.test(s)) {
    return "social-inequality";
  }
  if (/trade|merchant|spice|silk|gold|economy|bank|tax|silver|mint|port|market/.test(s)) {
    return "economic-systems";
  }
  if (/plague|famine|epidemic|hospital|langar|wellbeing|relief|drought|disease/.test(s)) {
    return "human-wellbeing";
  }
  if (/philosophy|humanis|erasmus|confuc|wang yangming|vedant|academy|scholarship|renaissance|art\b/.test(s)) {
    return "philosophy";
  }
  if (/empire|dynasty|battle|king|sultan|treaty|law|conquest|overlord|reign|state|war|panipat|mughal|lodi/.test(s)) {
    return "political-institutions";
  }
  return "religion";
}

function inferEvidence(text) {
  const s = (text || "").toLowerCase();
  if (/contradict|disputed|contested|debated|myth|unverified|no primary|absent|not verified|insufficient|erratum|correction|false|unsupported|legend|ahistorical/.test(s)) {
    return "disputed";
  }
  if (/contemporary|1604|primary|verified \/ consensus|high \(/.test(s)) {
    return "contemporary_evidence";
  }
  if (/later|17th|18th|19th|chronicle|inscription|grant|gazetteer|archive/.test(s)) {
    return "later_historical_evidence";
  }
  if (/tradition|janamsakhi|oral|bhai gurdas|folklore|sakhi/.test(s)) {
    return "traditional_account";
  }
  if (/scholar|historian|interpret|hypothesis/.test(s)) {
    return "scholarly_interpretation";
  }
  return "unverified";
}

function extractToc(markdown) {
  const lines = markdown.split(/\r?\n/);
  const toc = [];
  const seen = new Map();
  for (const line of lines) {
    const m = line.trim().match(/^(#{2,3})\s+(.+)$/);
    if (!m) continue;
    const level = m[1].length;
    const title = cleanMd(m[2]);
    if (!title) continue;
    let baseId = `sec-${slugify(title).slice(0, 48)}`;
    const count = seen.get(baseId) || 0;
    seen.set(baseId, count + 1);
    const id = count === 0 ? baseId : `${baseId}-${count + 1}`;
    toc.push({ id, level, title });
  }
  return toc;
}

function extractLevels(markdown) {
  const lines = markdown.split(/\r?\n/);
  const markers = [];
  for (let i = 0; i < lines.length; i += 1) {
    const t = lines[i].trim();
    const joined = t.match(/^##\s+LEVEL 2 & LEVEL 3\s+—\s+(.+)$/);
    if (joined || t === "## KHOJI QUESTIONS") {
      markers.push(joined ? { index: i, level: 2, title: `Levels 2 & 3 — ${cleanMd(joined[1])}` } : { index: i, level: 5, title: "Level 5 — Khoji Questions" });
      continue;
    }
    const m = t.match(/^#{2,4}\s+(?:\d+\.\s*)?LEVEL\s+([1-5])\b\s*[—–\-:]?\s*(.*)$/i);
    if (m) {
      markers.push({
        index: i,
        level: Number(m[1]),
        title: `Level ${m[1]} — ${cleanMd(m[2] || `Section ${m[1]}`)}`,
      });
    }
  }
  if (/^##\s+EXPANSION\s+\d/m.test(markdown)) return extractExpansionLevels(lines);
  // Deduplicate keeping the richest occurrence per level
  const byLevel = new Map();
  for (let k = 0; k < markers.length; k += 1) {
    const start = markers[k].index + 1;
    let end = k + 1 < markers.length ? markers[k + 1].index : lines.length;
    if (markers[k].level === 5) {
      for (let j = start; j < end; j += 1) {
        if (/^##\s+(PROGRESS CHECKPOINT|LATER STATUS NOTE)/i.test(lines[j].trim())) {
          end = j;
          break;
        }
      }
    }
    const body = lines.slice(start, end).join("\n").trim();
    const wc = countWordsCanonical(body);
    const existing = byLevel.get(markers[k].level);
    if (!existing || wc > existing.wordCount) {
      byLevel.set(markers[k].level, {
        level: markers[k].level,
        title: markers[k].title,
        markdown: body,
        wordCount: wc,
      });
    }
  }
  return Array.from(byLevel.values()).sort((a, b) => a.level - b.level);
}

/** An expansion file holds several short studies, each with its own levels. Every one is kept, under its own title. */
function extractExpansionLevels(lines) {
  const parts = { 1: [], 3: [], 4: [] };
  let study = "", level = null;
  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+)$/), h3 = line.match(/^###\s+(.+)$/);
    if (h2) { study = h2[1]; level = /REGISTER/i.test(study) ? 4 : null; if (level) parts[4].push(`### ${study}`, ""); continue; }
    if (/^#\s/.test(line)) { level = null; continue; }
    if (h3) {
      const m = h3[1].match(/^Level\s+([1-5])(?:\s*&\s*[1-5])?/i);
      level = m ? (m[1] === "1" ? 1 : 3) : /unresolved/i.test(h3[1]) ? 4 : level;
      if (level) parts[level].push(m ? `### ${study}` : `### ${h3[1]}`, "");
      continue;
    }
    if (level && !/^---\s*$/.test(line)) parts[level].push(line);
  }
  const titles = { 1: "Level 1 — Quick Discovery", 3: "Levels 2 & 3 — Historical Evidence and Debates", 4: "Level 4 — Research Desk" };
  return [1, 3, 4].map((n) => { const text = parts[n].join("\n").trim(); return { level: n, title: titles[n], markdown: text, wordCount: countWordsCanonical(text) }; }).filter((l) => l.markdown);
}

function extractSection(markdown, regex) {
  const lines = markdown.split(/\r?\n/);
  let start = -1;
  let headingDepth = 2;
  for (let i = 0; i < lines.length; i += 1) {
    const t = lines[i].trim();
    const hm = t.match(/^(#{2,3})\s+(.+)$/);
    if (hm && regex.test(hm[2])) {
      start = i + 1;
      headingDepth = hm[1].length;
      break;
    }
  }
  if (start === -1) return null;
  let end = lines.length;
  for (let i = start; i < lines.length; i += 1) {
    const hm = lines[i].trim().match(/^(#{2,3})\s+/);
    if (hm && hm[1].length <= headingDepth) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n").trim() || null;
}

function extractGurbaniRefs(markdown, slug) {
  const refs = [];
  const seen = new Set();
  const regex = /\bAngs?\s+\d+(?:\s*[–\-]\s*\d+)?/gi;
  const lines = markdown.split(/\r?\n/);
  for (const line of lines) {
    let m;
    while ((m = regex.exec(line)) !== null) {
      const locator = m[0].replace(/\s+/g, " ").trim();
      const excerpt = cleanMd(line).slice(0, 180);
      const key = `${locator}|${excerpt.slice(0, 48)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const angNumMatch = locator.match(/\d+/);
      refs.push({
        id: `gb-${slug}-${refs.length + 1}`,
        ang: angNumMatch ? Number(angNumMatch[0]) : null,
        locator,
        excerpt,
        note: null,
      });
      if (refs.length >= 25) return refs;
    }
  }
  return refs;
}

function extractInvestigationQuestions(levels, markdown) {
  const lvl5 = levels.find((l) => l.level === 5);
  const src = lvl5 ? lvl5.markdown : extractSection(markdown, /BECOME A KHOJI|INDEPENDENT INVESTIGATION/i) || "";
  const lines = src.split(/\r?\n/);
  const qs = [];
  for (const line of lines) {
    const m = line.trim().match(/^(?:\d+[.)]|[-*])\s+(.+\?.*)$/);
    if (m) qs.push(cleanMd(m[1]));
  }
  return qs.slice(0, 12);
}

/** The 17 files of the first import, whose totals are known and checked on every run. */
const isFirstImport = (filename) => /^batch_03a_0[1-5]_|^batch_03b_(0[234]|05[a-i])_/.test(filename);

function extractTitle(markdown, fallback) {
  const m = markdown.match(/^#\s+(.+)$/m), sub = markdown.match(/^##\s+(.+)$/m);
  // Audit files open with a project line; their own title is the line under it.
  if (m && sub && /LEARNSIKHI.*KHOJI/i.test(m[1])) return cleanMd(sub[1]);
  return m ? cleanMd(m[1]) : fallback;
}

function extractSummary(levels, markdown, recovered = false) {
  const lvl1 = levels.find((l) => l.level === 1);
  // A recovered file opens with notes about its origin; its summary starts at the research itself.
  const source = lvl1 ? lvl1.markdown : recovered && markdown.includes("\n## ") ? markdown.slice(markdown.indexOf("\n## ")) : markdown;
  const paragraphs = source
    .split(/\n{2,}/)
    .map((p) => cleanMd(p))
    .filter((p) => p.length > 60 && !p.startsWith("#") && !p.startsWith("|"));
  const first = paragraphs[0] || "";
  return first.length > 320 ? `${first.slice(0, 317)}…` : first;
}

function extractConnectedEntityIds(docSlug, text) {
  const ids = new Set(["guru-nanak"]);
  const low = `${docSlug} ${text}`.toLowerCase();
  if (/mardana|rabab/.test(low)) ids.add("bhai-mardana");
  if (/bhai gurdas|vaar 1/.test(low)) ids.add("bhai-gurdas");
  if (/sggs|guru granth|adi granth|sidh gosht/.test(low)) ids.add("adi-granth-1604");
  if (/kartarpur/.test(low)) ids.add("loc-kartarpur");
  if (/talwandi|nankana/.test(low)) ids.add("loc-talwandi");
  if (/sultanpur/.test(low)) ids.add("loc-sultanpur-lodhi");
  if (/mahan kosh/.test(low)) ids.add("pub-mahan-kosh");
  if (/haumai|ਹਉਮੈ/.test(low)) ids.add("concept-haumai");
  if (/hukam|ਹੁਕਮ/.test(low)) ids.add("concept-hukam");
  if (/naam|ਨਾਮ/.test(low)) ids.add("concept-naam");
  if (/seva|ਸੇਵਾ/.test(low)) ids.add("concept-seva");
  if (/khoji|ਖੋਜੀ/.test(low)) ids.add("concept-khoji");
  return Array.from(ids);
}

function extractFormalClaims(markdown, slug, isAudit, nowIso) {
  const claims = [];
  const seenRefs = new Set();
  const lines = markdown.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith("|")) continue;
    const cells = parseTableRow(line);
    if (cells.length < 3) continue;
    const refRaw = cleanMd(cells[0]);
    if (!refRaw || /^claim\s*id$/i.test(refRaw) || /^finding\s*id$/i.test(refRaw) || /^-+$/.test(refRaw)) {
      continue;
    }

    const isAssam = /^\[ASSAM-C\d+\]/i.test(refRaw);
    const isH08Audit = /^H08A-P01-\d+/i.test(refRaw);
    const isHcU = /^HC-U\d+/i.test(refRaw);
    const isHcClaim = /^(?:\[)?(HC-\d+|H05[B-F]-C\d+|C-?\d+)(?:\])?$/i.test(refRaw);
    if (!isAssam && !isH08Audit && !isHcU && !isHcClaim) continue;

    const cleanRef = refRaw.replace(/^\[|\]$/g, "").toUpperCase();
    if (seenRefs.has(cleanRef)) continue;
    seenRefs.add(cleanRef);

    let assertion = "";
    let uncertaintyNote = "";
    let reviewerNotes = "";
    let evidenceSourceText = "";

    if (isH08Audit) {
      assertion = cleanMd(cells[3] || cells[2] || "");
      const statusText = cleanMd(cells[4] || "");
      uncertaintyNote = `Audit 01 finding (${cleanRef}): ${statusText}`.trim();
      reviewerNotes = cleanMd(cells.slice(5).join(" | "));
      evidenceSourceText = `${statusText} ${reviewerNotes}`;
    } else if (isAssam) {
      assertion = cleanMd(cells[1] || "");
      uncertaintyNote = `Confidence: ${cleanMd(cells[5] || "Unreviewed")} · ${cleanMd(cells[6] || "")}`.trim();
      reviewerNotes = `Supporting: ${cleanMd(cells[2] || "—")} | Limiting: ${cleanMd(cells[3] || "—")}`;
      evidenceSourceText = `${cells[4] || ""} ${cells[5] || ""} ${cells[3] || ""}`;
    } else {
      assertion = cleanMd(cells[1] || "");
      const basis = cleanMd(cells[2] || "");
      const statusCell = cleanMd(cells[3] || cells[cells.length - 1] || "");
      uncertaintyNote = statusCell ? `Draft register note: ${statusCell}` : "Imported from draft claim register.";
      reviewerNotes = basis ? `Basis recorded in draft: ${basis}` : null;
      evidenceSourceText = `${statusCell} ${basis}`;
    }

    if (!assertion || assertion.length < 10) continue;

    const isHeldOrCorrection = isAudit || /correction|erratum|false|contradict/i.test(evidenceSourceText);
    const claimId = `claim-${slug}-${slugify(cleanRef)}`;
    claims.push({
      id: claimId,
      assertion,
      personalityIds: ["guru-nanak"],
      locationIds: [],
      eventIds: [],
      entityIds: ["guru-nanak", `doc-${slug}`],
      earliestYear: null,
      latestYear: null,
      dateLabel: isAudit ? "Audit 01 (Held)" : "1469–1539 / Undated",
      datePrecision: isHeldOrCorrection ? "disputed" : "undated",
      uncertaintyNote: uncertaintyNote || null,
      supportingSourceIds: [`src-note-${slug}-${slugify(cleanRef)}`],
      contradictingSourceIds: [],
      evidenceClassification: inferEvidence(evidenceSourceText),
      verificationStatus: isAudit ? "held" : "unreviewed",
      editorialApproval: isAudit ? "held" : "draft",
      auditStatus: isAudit ? "held-for-review" : "unaudited",
      sourceDocumentSlug: slug,
      sourceClaimRef: cleanRef,
      reviewerNotes: reviewerNotes || null,
      revisionHistory: [
        {
          at: nowIso,
          actor: "import-khoji-research.mjs",
          note: `Imported verbatim from ${slug} (${cleanRef}) as ${isAudit ? "held audit record" : "unreviewed draft record"}.`,
          nextVerificationStatus: isAudit ? "held" : "unreviewed",
          nextEvidenceClassification: inferEvidence(evidenceSourceText),
          nextEditorialApproval: isAudit ? "held" : "draft",
        },
      ],
      aiGeneratedCitation: false,
    });
  }

  return claims;
}

function extractScholarlyDebates(markdown, slug, nowIso) {
  const section = extractSection(markdown, /Key Scholarly Debates/i);
  if (!section) return [];
  const claims = [];
  const blocks = section.split(/\n(?=\d+\.\s+\*\*)/);
  let idx = 0;
  for (const raw of blocks) {
    const m = raw.trim().match(/^(\d+)\.\s+\*\*(.+?)\*\*:?\s*([\s\S]*)$/);
    if (!m) continue;
    idx += 1;
    const title = cleanMd(m[2]);
    const body = cleanMd(m[3]);
    if (!title) continue;
    const ref = `DEBATE-${String(idx).padStart(2, "0")}`;
    const assertion = `${title} ${body}`.trim().slice(0, 420);
    claims.push({
      id: `claim-${slug}-${slugify(ref)}`,
      assertion,
      personalityIds: ["guru-nanak"],
      locationIds: [],
      eventIds: [],
      entityIds: ["guru-nanak", `doc-${slug}`],
      earliestYear: null,
      latestYear: null,
      dateLabel: "Scholarly debate / Unresolved",
      datePrecision: "disputed",
      uncertaintyNote: "Extracted from Key Scholarly Debates & Unresolved Evidence section — requires independent primary-source verification.",
      supportingSourceIds: [],
      contradictingSourceIds: [],
      evidenceClassification: inferEvidence(`${title} ${body}`) === "contemporary_evidence" ? "disputed" : inferEvidence(`${title} ${body}`),
      verificationStatus: "unreviewed",
      editorialApproval: "draft",
      auditStatus: "unaudited",
      sourceDocumentSlug: slug,
      sourceClaimRef: ref,
      reviewerNotes: "Batch 03A / 03B narrative scholarly debate item imported for Phase 1 claim reconciliation.",
      revisionHistory: [
        {
          at: nowIso,
          actor: "import-khoji-research.mjs",
          note: `Extracted scholarly debate item ${ref} from ${slug}.`,
          nextVerificationStatus: "unreviewed",
          nextEvidenceClassification: "disputed",
          nextEditorialApproval: "draft",
        },
      ],
      aiGeneratedCitation: false,
    });
  }
  return claims;
}

const EVENT_COORDS = {
  "h05g-w001": { lat: 31.45, lon: 73.71, precision: "exact_site", modernName: "Nankana Sahib, Punjab, Pakistan" },
  "h05g-w002": { lat: 34.35, lon: 62.2, precision: "approximate_region", modernName: "Herat, Afghanistan" },
  "h05g-w003": { lat: 41.38, lon: 2.17, precision: "approximate_region", modernName: "Spain / Italy (Iberia & Florence)" },
  "h05g-w004": { lat: -13.53, lon: -71.97, precision: "approximate_region", modernName: "Cusco / Andes, Peru" },
  "h05g-w005": { lat: 35.01, lon: 135.77, precision: "approximate_region", modernName: "Kyoto, Japan" },
  "h05g-w006": { lat: 17.91, lon: 77.52, precision: "approximate_region", modernName: "Bidar, Karnataka, India" },
  "h05g-w007": { lat: 27.71, lon: 85.32, precision: "approximate_region", modernName: "Kathmandu Valley, Nepal" },
  "h05g-w008": { lat: 5.56, lon: -0.2, precision: "approximate_region", modernName: "West & West-Central Africa" },
  "h05g-w009": { lat: 40.78, lon: 72.34, precision: "approximate_region", modernName: "Andijan, Uzbekistan" },
  "h05g-w010": { lat: 51.53, lon: 11.55, precision: "approximate_region", modernName: "Eisleben / Wittenberg, Germany" },
  "h05g-w011": { lat: 34.15, lon: 77.58, precision: "approximate_region", modernName: "Leh, Ladakh & Kashmir" },
  "h05g-w012": { lat: 39.9, lon: 116.4, precision: "approximate_region", modernName: "Beijing, China" },
  "h05g-w013": { lat: -33.92, lon: 18.42, precision: "approximate_region", modernName: "Cape of Good Hope, South Africa" },
  "h05g-w014": { lat: 28.61, lon: 77.21, precision: "approximate_region", modernName: "Delhi / Agra, India" },
  "h05g-w015": { lat: 37.39, lon: -5.98, precision: "approximate_region", modernName: "Iberia & Ottoman Mediterranean" },
  "h05g-w016": { lat: 19.75, lon: -71.75, precision: "approximate_region", modernName: "Bahamas / Hispaniola" },
  "h05g-w017": { lat: 16.77, lon: -3.01, precision: "approximate_region", modernName: "Timbuktu / Gao, Mali" },
  "h05g-w018": { lat: 24.86, lon: 88.14, precision: "approximate_region", modernName: "Gaur, Bengal" },
  "h05g-w019": { lat: 21.42, lon: 39.83, precision: "approximate_region", modernName: "Mecca (via Egypt from West Africa)" },
  "h05g-w020": { lat: 11.25, lon: 75.78, precision: "approximate_region", modernName: "Calicut (Kozhikode), Kerala" },
  "h05g-w021": { lat: 31.48, lon: 79.8, precision: "approximate_region", modernName: "Tholing / Tsaparang, Western Tibet" },
  "h05g-w022": { lat: 30.73, lon: 78.43, precision: "approximate_region", modernName: "Garhwal & Kullu, Himalayas" },
  "h05g-w023": { lat: 9.93, lon: 76.26, precision: "approximate_region", modernName: "Kochi / Kerala, India" },
  "h05g-w024": { lat: 38.08, lon: 46.29, precision: "approximate_region", modernName: "Tabriz, Iran" },
  "h05g-w025": { lat: 34.55, lon: 69.21, precision: "approximate_region", modernName: "Kabul, Afghanistan" },
  "h05g-w026": { lat: 34.34, lon: 62.2, precision: "approximate_region", modernName: "Herat, Afghanistan" },
  "h05g-w027": { lat: 48.28, lon: 6.95, precision: "approximate_region", modernName: "Saint-Dié, France" },
  "h05g-w028": { lat: 15.33, lon: 76.46, precision: "approximate_region", modernName: "Hampi (Vijayanagara), Karnataka" },
  "h05g-w029": { lat: -6.27, lon: 14.25, precision: "approximate_region", modernName: "Mbanza Kongo, Angola" },
  "h05g-w030": { lat: 15.49, lon: 73.83, precision: "approximate_region", modernName: "Goa, India (parallel: Merv)" },
  "h05g-w031": { lat: 2.19, lon: 102.25, precision: "approximate_region", modernName: "Melaka, Malaysia" },
  "h05g-w032": { lat: 41.9, lon: 12.45, precision: "approximate_region", modernName: "Rome / Vatican City" },
  "h05g-w033": { lat: 54.35, lon: 19.68, precision: "approximate_region", modernName: "Frombork, Poland (parallel: Chaldiran)" },
  "h05g-w034": { lat: 30.04, lon: 31.24, precision: "approximate_region", modernName: "Cairo / Damascus / Hejaz" },
  "h05g-w035": { lat: 51.87, lon: 12.64, precision: "approximate_region", modernName: "Wittenberg (parallel: Delhi)" },
  "h05g-w036": { lat: 32.57, lon: 73.5, precision: "approximate_region", modernName: "Punjab / NW Frontier" },
  "h05g-w037": { lat: 19.43, lon: -99.13, precision: "approximate_region", modernName: "Tenochtitlan (Mexico City), Mexico" },
  "h05g-w038": { lat: 37.39, lon: -5.98, precision: "approximate_region", modernName: "Seville / Global Ocean Voyage" },
  "h05g-w039": { lat: 48.21, lon: 16.37, precision: "approximate_region", modernName: "Germany / Austria" },
  "h05g-w040": { lat: 29.39, lon: 76.97, precision: "exact_site", modernName: "Panipat, Haryana, India" },
  "h05g-w041": { lat: -6.27, lon: 14.25, precision: "approximate_region", modernName: "Mbanza Kongo → Lisbon" },
  "h05g-w042": { lat: 26.91, lon: 75.79, precision: "approximate_region", modernName: "Rajasthan, India (parallel: Jiangxi)" },
  "h05g-w043": { lat: 48.21, lon: 16.37, precision: "approximate_region", modernName: "Vienna (parallel: Ethiopia)" },
  "h05g-w044": { lat: 34.08, lon: 74.8, precision: "approximate_region", modernName: "Kashmir & Ladakh" },
  "h05g-w045": { lat: -7.16, lon: -78.5, precision: "approximate_region", modernName: "Cajamarca, Peru" },
  "h05g-w046": { lat: 32.09, lon: 75.03, precision: "exact_site", modernName: "Kartarpur Sahib (parallels: Baghdad, Chausa)" },
};

function extractRegionalEssays(markdown, slug) {
  const lvl3 = extractSection(markdown, /LEVEL\s+3\b/i) || "";
  const lines = lvl3.split(/\r?\n/);
  const essays = [];
  const starts = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].trim().match(/^###\s+(\d{1,2})\.\s+(.+)$/);
    if (m) starts.push({ idx: i, num: Number(m[1]), title: cleanMd(m[2]) });
  }
  for (let k = 0; k < starts.length; k += 1) {
    const s = starts[k];
    const end = k + 1 < starts.length ? starts[k + 1].idx : lines.length;
    const body = lines.slice(s.idx + 1, end).join("\n").trim();
    const paras = body
      .split(/\n{2,}/)
      .map((p) => cleanMd(p))
      .filter((p) => p.length > 40 && !p.startsWith("|"));
    const first = paras[0] || "";
    const summary = first.length > 260 ? `${first.slice(0, 257)}…` : first;
    const low = s.title.toLowerCase();
    const region =
      /punjab|indian subcontinent/.test(low) ? "punjab-south-asia" :
      /himalayan/.test(low) ? "punjab-south-asia" :
      /central asia|persia|ottoman|islamic/.test(low) ? "middle-east-central-asia" :
      /europe|renaissance/.test(low) ? "europe" :
      /africa/.test(low) ? "africa" :
      /china|east asia|southeast asia|indian ocean/.test(low) ? "east-southeast-asia" :
      /americas/.test(low) ? "americas" :
      "global";
    essays.push({
      id: `essay-05h-${String(s.num).padStart(2, "0")}`,
      index: s.num,
      title: s.title,
      region,
      summary,
      markdown: body,
      wordCount: countWordsCanonical(body),
      sourceDocumentSlug: slug,
    });
  }
  return essays;
}

function extractComparativeThemes(markdown, events) {
  const themes = [];
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!/^\|\s*\*?\*?CMP-\d+/i.test(line)) continue;
    const c = parseTableRow(line);
    if (c.length < 6) continue;
    const code = cleanMd(c[0]).toUpperCase();
    const title = cleanMd(c[1]);
    const sikhContext = cleanMd(c[2]);
    const globalParallels = cleanMd(c[3]);
    const classificationRaw = cleanMd(c[4]);
    const explanation = cleanMd(c[5]);
    const classMatches = classificationRaw.match(/\b([A-F])\b/g) || [];
    const parallelClasses = Array.from(new Set(classMatches.map((x) => x.toUpperCase())));

    // Deterministically link events matching keywords from theme title / parallels
    const keywords = `${title} ${globalParallels}`
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 5 && !["their", "about", "across", "early", "later", "other", "world", "history", "shared", "human"].includes(w));
    const relatedEventIds = events
      .filter((ev) => {
        const hay = `${ev.title} ${ev.summary} ${ev.kgTags?.join(" ") || ""}`.toLowerCase();
        return keywords.some((kw) => hay.includes(kw));
      })
      .slice(0, 12)
      .map((ev) => ev.id);

    themes.push({
      id: code.toLowerCase(),
      code,
      title,
      sikhContext,
      globalParallels,
      parallelClasses: parallelClasses.length ? parallelClasses : ["D"],
      classificationRaw,
      explanation,
      relatedEventIds,
    });
  }
  return themes;
}

function extractParallelSources(markdown) {
  const sources = [];
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!/^\|\s*\*?\*?H05G-WS\d+/i.test(line)) continue;
    const c = parseTableRow(line);
    if (c.length < 9) continue;
    const code = cleanMd(c[0]).toUpperCase();
    const urlMatch = (c[5] || "").match(/https?:\/\/[^)\s|]+/);
    sources.push({
      id: code.toLowerCase(),
      code,
      author: cleanMd(c[1]),
      work: cleanMd(c[2]),
      edition: cleanMd(c[3]),
      locator: cleanMd(c[4]),
      url: urlMatch ? urlMatch[0] : null,
      inspectionStatus: cleanMd(c[6]),
      establishes: cleanMd(c[7]),
      limitations: cleanMd(c[8]),
    });
  }
  return sources;
}

function extractHimalayanRoutes(markdown, slug) {
  const routes = [];
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!/^\|\s*\*?\*?H05F-R\d+/i.test(line)) continue;
    const c = parseTableRow(line);
    if (c.length < 10) continue;
    const code = cleanMd(c[0]).toUpperCase();
    const name = cleanMd(c[1]);
    const intermediate = cleanMd(c[2]);
    const periodLabel = cleanMd(c[3]);
    const routeExist = cleanMd(c[4]);
    const guruEv = cleanMd(c[5]);
    const sources = cleanMd(c[6]);
    const limitations = cleanMd(c[7]);
    const classification = cleanMd(c[8]);
    const isDisputed = /weak|disputed|speculative|insufficient|alternative|hypothetical/i.test(
      `${guruEv} ${classification}`
    );
    routes.push({
      id: `route-${code.toLowerCase()}`,
      code,
      name: `${code}: ${name}`,
      periodLabel: periodLabel || "Early 16th c.",
      confidence: isDisputed ? "disputed_corridor" : "traditional_schematic",
      uncertaintyNote: `Path: ${intermediate}. Historical trail: ${routeExist}. Guru Nanak evidence: ${guruEv}. Seasonal/terrain notes: ${limitations}`,
      citation: sources || "batch_03b_05f_remaining_himalayan_claims_and_routes.md",
      sourceDocumentSlug: slug,
    });
  }
  return routes;
}

function extractParallelWorldHistory(markdown, slug) {
  const rows = [];
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!/^\|.*H05G-W\d+/i.test(line)) continue;
    const cells = parseTableRow(line);
    if (cells.length < 10) continue;
    const code = cleanMd(cells[0]).toLowerCase();
    const title = cleanMd(cells[1]);
    const yearLabel = cleanMd(cells[2]);
    const modernLocation = cleanMd(cells[3]);
    const individualsRaw = cleanMd(cells[4]);
    const summary = cleanMd(cells[5]);
    const classCol = cleanMd(cells[7] || "");
    const sourceCol = cleanMd(cells[8] || "");
    const notesCol = cleanMd(cells[9] || "");

    const classMatch = classCol.match(/\|\s*([A-F])\b/i) || classCol.match(/\b([A-F])\s*$/i);
    const parallelClass = classMatch ? classMatch[1].toUpperCase() : "E";
    const periodWindow = classCol.split("|")[0]?.trim() || null;
    // Classes A & B represent documented direct/network historical links;
    // Classes C, D, E, F strictly NEVER claim documented_influence.
    const linkType =
      parallelClass === "A" || parallelClass === "B"
        ? "documented_influence"
        : "chronological_coincidence";

    const sourceCodes = Array.from(
      new Set((sourceCol.match(/\b(?:H05G-)?WS\d{3}\b/gi) || []).map((s) => s.toUpperCase().startsWith("H05G-") ? s.toUpperCase() : `H05G-${s.toUpperCase()}`))
    );
    const kgMatch = notesCol.match(/KG:\s*([^.]+)\.?/i);
    const kgTags = kgMatch ? kgMatch[1].split(",").map((s) => s.trim()).filter(Boolean) : [];
    const disputeNote = notesCol.replace(/KG:[^.]+\.?/i, "").trim() || null;
    const keyIndividuals = individualsRaw
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter((s) => s && s !== "—");
    const baseCoord = EVENT_COORDS[code] || null;
    const { start, end } = parseYearRange(yearLabel);

    rows.push({
      id: code,
      yearLabel,
      startYear: start,
      endYear: end,
      region: mapRegion(modernLocation),
      domain: mapDomain(title, summary),
      title,
      summary,
      linkType,
      parallelClass,
      sourceNote: `${sourceCol}${notesCol ? ` · ${notesCol}` : ""}`.trim() || null,
      sourceDocumentSlug: slug,
      modernLocation,
      periodWindow,
      keyIndividuals,
      sourceCodes,
      disputeNote,
      kgTags,
      themeIds: [],
      coordinates: baseCoord
        ? {
            lat: baseCoord.lat,
            lon: baseCoord.lon,
            precision: baseCoord.precision,
            modernName: baseCoord.modernName,
            uncertaintyNote:
              baseCoord.precision === "exact_site"
                ? null
                : "Approximate regional marker representing historical event zone (not exact boundary).",
          }
        : null,
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------------------------------------------------
// Batches 01 and 02: structured registers
// ---------------------------------------------------------------------------------------------------------------------

const readJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback);

/** The registers' own evidence words. "documented" means documented by later scholarship, never a contemporary record. */
const REGISTER_EVIDENCE = { documented: "later_historical_evidence", "attributed-tradition": "traditional_account", unresolved: "unverified" };
const REGISTER_KIND = { person: "person", place: "place", event: "event", "political-event": "event", gurdwara: "site", institution: "period", community: "period" };
const REGISTER_RELATION = {
  "born-at": "born-at", "lived-at": "lived-at", "commemorated-at": "commemorated-by", "contemporary-with": "contemporary-with",
  challenges: "taught-about", discusses: "taught-about",
};

/** "29°55' N, 78°10' E" or "31.47° N, 73.69° E". Anything else gives no marker: a place is never guessed. */
function parseCoordinates(value) {
  if (typeof value !== "string") return null;
  const m = value.match(/^\s*([\d.]+)°(?:\s*([\d.]+)')?\s*([NS])\s*,\s*([\d.]+)°(?:\s*([\d.]+)')?\s*([EW])\s*$/);
  if (!m) return null;
  const deg = (d, min, side) => Number(((Number(d) + Number(min || 0) / 60) * (/[SW]/.test(side) ? -1 : 1)).toFixed(4));
  return { lat: deg(m[1], m[2], m[3]), lon: deg(m[4], m[5], m[6]) };
}

/** Classes A and B claim influence, so an import never sets them. The record's own wording is kept beside the class. */
const worldClass = (connection) => (/^same-polity/.test(connection || "") ? "C" : "E");

/**
 * Turns the registers into the normalized layer. Records that already exist are linked to, never duplicated or changed.
 * Reviewers see everything as draft, or as held where the register holds it.
 */
function importRegisters(nowIso, documents) {
  const map = readJson(path.join(RAW_DIR, "Integration/batch_01_02_map.json"), null);
  const batches = ["01", "02"].filter((b) => fs.existsSync(path.join(RAW_DIR, `Batch_${b}/registers/graph.json`)));
  const out = { entities: [], extensions: [], relations: [], sources: [], claims: [], worldRows: [], verificationItems: [], hubs: {}, duplicates: [] };
  if (!map || !batches.length) return out;

  const slugs = new Set(documents.map((d) => d.slug));
  const canonical = (id) => map.aliases[id] || (map.sameWorldEvent[id] ? `world-ev-${map.sameWorldEvent[id]}` : map.worldEvents[id] ? `world-ev-b01-${id}` : id);
  const dossiersOf = (id) => Object.entries(map.documents).filter(([slug, ids]) => slugs.has(slug) && ids.includes(id)).map(([slug]) => slug);
  const registerSlug = { "01": "batch-01-05-parallel-world-and-registers", "02": "batch-02-11-registers" };
  const review = (status) => (status === "held" ? { verificationStatus: "held", editorialApproval: "held" } : { verificationStatus: "unreviewed", editorialApproval: "draft" });
  const evidence = (word) => REGISTER_EVIDENCE[word] || "unverified";
  out.hubs = Object.fromEntries(Object.entries(map.hubs).filter(([slug]) => slugs.has(slug)));

  const allSources = readJson(path.join(RAW_DIR, "Batch_01/registers/all_sources.json"), []);
  const sourceById = new Map(allSources.map((s) => [s.id, s]));
  out.sources = allSources.map((s) => ({
    id: s.id, title: s.title, author: s.creator || null,
    classification: /^(bg|sggs)-/.test(s.id) ? "primary" : /^wiki-/.test(s.id) ? "tertiary" : "secondary",
    yearOrEdition: [s.publisher, s.date].filter(Boolean).join(", ") || null, url: s.url || null, locator: s.locator || null,
    provenanceNote: `Recorded by the original research, not yet opened by an editor. ${s.limitations || ""}`.trim(), editorialApproval: "draft",
  }));

  const claim = (fields) => ({
    personalityIds: fields.entityIds.includes("guru-nanak") ? ["guru-nanak"] : [], locationIds: [], eventIds: [], earliestYear: null, latestYear: null,
    contradictingSourceIds: [], auditStatus: "unaudited", aiGeneratedCitation: false,
    reviewerNotes: "Recovered from the original research conversation. Open each cited source before verifying.",
    revisionHistory: [{ at: nowIso, actor: "import-khoji-research.mjs", note: "Imported unchanged from the recovered registers as an unreviewed record.", nextVerificationStatus: fields.verificationStatus, nextEvidenceClassification: fields.evidenceClassification, nextEditorialApproval: fields.editorialApproval }],
    ...fields,
  });

  for (const b of batches) {
    const dir = path.join(RAW_DIR, `Batch_${b}/registers`), load = (name, key) => readJson(path.join(dir, `${name}.json`), {})[key] || [];
    const nodes = load("graph", "nodes"), heldNodes = new Set(nodes.filter((n) => n.reviewStatus === "held").map((n) => n.id));
    const places = new Map(load("locations", "locations").map((l) => [l.id.replace(/^loc-/, ""), l]));

    for (const n of nodes) {
      const id = canonical(n.id), documentSlugs = [...dossiersOf(n.id), registerSlug[b]].filter((s) => slugs.has(s));
      const aliases = [n.title, ...(n.alternativeNames || [])].filter(Boolean);
      // An existing approved record keeps its own words. It only gains the dossiers and other names.
      if (map.aliases[n.id] && !Object.values(map.hubs).includes(id)) { out.extensions.push({ id, documentSlugs, aliases }); continue; }
      const isHub = Object.values(map.hubs).includes(id), at = parseCoordinates(n.coordinates) || parseCoordinates(places.get(n.id)?.coordinates);
      out.entities.push({
        id, kind: REGISTER_KIND[n.category] || "concept", label: n.title, labelPa: null, aliases: aliases.slice(1), summary: n.shortIntroduction || "",
        eraOrDate: n.historicalPeriod || null, startYear: n.startYear ?? null, endYear: n.endYear ?? null, modernSiteName: n.modernLocation || null,
        coordinates: at ? { ...at, precision: "approximate_region", modernName: n.modernLocation || null, uncertaintyNote: "Coordinates as given in the recovered research; they mark the town, not a verified site or visit." } : null,
        evidenceClassification: evidence(n.evidenceClassification), ...review(n.reviewStatus), sourceIds: n.sourceIds || [], documentSlugs,
        href: `/khoji-preview/research/${documentSlugs[0]}`, sectionLabel: `Batch ${b} (${heldNodes.has(n.id) ? "Held" : "Draft"})`,
        tags: [`batch_${b}`, n.category, ...(isHub ? ["udasi-research"] : [])],
      });
      if (n.historicalDisagreements && !/^none\b/i.test(n.historicalDisagreements)) {
        out.claims.push(claim({
          id: `claim-b${b}-dispute-${n.id}`, assertion: n.historicalDisagreements, entityIds: [id], dateLabel: n.historicalPeriod || "Undated", datePrecision: "disputed",
          uncertaintyNote: `Recorded disagreement or limit about: ${n.title}`, supportingSourceIds: n.sourceIds || [], evidenceClassification: "disputed", ...review(n.reviewStatus),
          sourceDocumentSlug: documentSlugs[0], sourceClaimRef: `B${b}-${n.id}`,
        }));
      }
    }

    for (const e of load("graph", "edges")) {
      const target = canonical(e.to), visit = e.relation === "traditionally-associated-with" && e.from === "guru-nanak-dev" && Object.values(map.hubs).includes(target);
      out.relations.push({
        id: `rel-b${b}-${e.id}`, sourceId: canonical(e.from), targetId: target, relation: visit ? "visited-tradition" : REGISTER_RELATION[e.relation] || "associated-with",
        label: e.label, evidenceClassification: evidence(e.evidenceClassification), ...review(e.reviewStatus), sourceIds: e.sourceIds || [], impliesInfluence: false,
        ...(e.relation === "contemporary-with" ? { parallelClass: "E" } : {}), ...(e.relation === "disputed-by" ? { disputeNote: e.label } : {}),
      });
    }

    for (const t of load("timeline", "events")) {
      const held = heldNodes.has(t.nodeId), p = t.datePrecision || "";
      out.claims.push(claim({
        id: `claim-b${b}-${t.id}`, assertion: t.title, entityIds: [canonical(t.nodeId)], eventIds: [], earliestYear: t.startYear ?? null, latestYear: t.endYear ?? null,
        dateLabel: t.startYear ? (t.endYear && t.endYear !== t.startYear ? `${t.startYear}–${t.endYear} CE` : `${t.startYear} CE`) : p.replace(/-/g, " "),
        datePrecision: /disputed|traditional|candidate/.test(p) ? "disputed" : /range/.test(p) ? "approximate" : "exact_year",
        uncertaintyNote: `Date precision recorded in the research: ${p.replace(/-/g, " ")}.`, supportingSourceIds: t.sourceIds || [],
        evidenceClassification: evidence(t.evidenceClassification), ...review(held ? "held" : "draft"), sourceDocumentSlug: dossiersOf(t.nodeId)[0] || registerSlug[b], sourceClaimRef: `B${b}-${t.id.toUpperCase()}`,
      }));
    }

    for (const w of load("world", "worldEvents")) {
      if (map.sameWorldEvent[w.id]) { out.duplicates.push({ recovered: w.id, existing: map.sameWorldEvent[w.id] }); continue; }
      const place = map.worldEvents[w.id];
      if (!place) throw new Error(`World event ${w.id} has no entry in batch_01_02_map.json`);
      const cls = worldClass(w.connectionType);
      out.worldRows.push({
        id: `b01-${w.id}`, yearLabel: w.startYear === w.endYear ? `${w.startYear}` : `${w.startYear}–${w.endYear}`, startYear: w.startYear, endYear: w.endYear,
        region: place.region, domain: place.domain, title: w.title, summary: w.summary, linkType: "chronological_coincidence", parallelClass: cls,
        sourceNote: (w.sourceIds || []).map((s) => sourceById.get(s)).filter(Boolean).map((s) => [s.creator, s.title, s.publisher, s.url].filter(Boolean).join(", ")).join(" · ") || null,
        sourceDocumentSlug: registerSlug[b], modernLocation: place.modernLocation, periodWindow: w.temporalRelationToNanak || null, keyIndividuals: [], sourceCodes: [],
        disputeNote: `The research records “${(w.connectionType || "").replace(/-/g, " ")}”. Class ${cls} was set on import and claims no influence.`, kgTags: [], themeIds: [],
        coordinates: place.marker ? { lat: place.marker[0], lon: place.marker[1], precision: "approximate_region", modernName: place.modernLocation, uncertaintyNote: "Approximate marker for the named place. The recovered research gives no coordinates." } : null,
      });
    }

    load("unresolved", `batch${b}Unresolved`).forEach((u, i) => out.verificationItems.push({
      id: `vq-b${b}-${u.id}`, workstream: "batches_01_02_open_gaps", code: `B${b}-GAP-${String(i + 1).padStart(2, "0")}`, author: `Open gap recorded in Batch ${b}`, work: u.item,
      edition: "Not yet located or opened", passageOrLocator: "See the item", directUrl: null, inspectionStatus: "unresolved", supportedClaimIds: [],
      remainingUncertainties: u.reason || "Listed as unresolved by the research.", inspectorNotes: null, inspectedAt: null, inspectedBy: null, revisionHistory: [],
    }));
  }

  for (const doc of documents) {
    const ids = map.documents[doc.slug];
    if (!ids) continue;
    doc.connectedEntityIds = Array.from(new Set(["guru-nanak", ...ids.map(canonical)]));
    if (map.periods[doc.slug]) doc.periodId = map.periods[doc.slug];
    if (Object.values(registerSlug).includes(doc.slug)) doc.relatedWorldHistory = out.worldRows.filter((r) => r.sourceDocumentSlug === doc.slug);
    doc.claimIds.push(...out.claims.filter((c) => c.sourceDocumentSlug === doc.slug).map((c) => c.id));
    doc.sourceIds = Array.from(new Set(out.claims.filter((c) => c.sourceDocumentSlug === doc.slug).flatMap((c) => c.supportingSourceIds)));
  }
  return out;
}

/** Every research folder in `raw/`: chapters are in `Batch_…`, audits and correction registers in `…_Audits`. */
/**
 * Flow datasets kept beside a chapter in `Batch_NN/datasets`. A flow is refused when a link names a missing box, when it
 * carries an amount, or when its CSV copies say something else, because then nobody could tell which one is right.
 */
export function readDiagrams(rawDir, documents) {
  const out = [];
  for (const batch of fs.existsSync(rawDir) ? fs.readdirSync(rawDir).sort() : []) {
    const dir = path.join(rawDir, batch, "datasets");
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
      const data = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      if (!Array.isArray(data.models)) continue;
      const stem = file.match(/^batch_\d{2}[a-z]?/i)?.[0].toLowerCase().replace("_", "-"), doc = documents.find((d) => stem && d.slug.startsWith(`${stem}-`));
      if (!doc) throw new Error(`${file}: no chapter was found for this dataset.`);
      const csv = (kind) => { const name = fs.readdirSync(dir).find((f) => f.startsWith(file.replace(/_models?\.json$/, "")) && f.endsWith(`_${kind}.csv`)); return name ? readCsv(fs.readFileSync(path.join(dir, name), "utf8")) : null; };
      const nodesCsv = csv("nodes"), edgesCsv = csv("edges");
      data.models.forEach((m, order) => {
        const ids = new Set(m.nodes.map((n) => n.id)), lost = m.edges.find((e) => !ids.has(e.source) || !ids.has(e.target));
        if (lost) throw new Error(`${file}, ${m.model_id}: a link names a box that is not there (${lost.source} to ${lost.target}).`);
        if (m.numeric_values_present) throw new Error(`${file}, ${m.model_id}: this flow carries amounts, which need sources before they can be drawn.`);
        const same = (rows, list, key, rowKey) => !rows || JSON.stringify(rows.filter((r) => r.model_id === m.model_id).map(rowKey).sort()) === JSON.stringify(list.map(key).sort());
        if (!same(nodesCsv, m.nodes, (n) => `${n.id}|${n.label}|${n.evidence_layer}`, (r) => `${r.node_id}|${r.label}|${r.evidence_layer}`)) throw new Error(`${file}, ${m.model_id}: the boxes in the CSV copy differ from the JSON.`);
        if (!same(edgesCsv, m.edges, (e) => `${e.source}|${e.target}|${e.relation}|${e.evidence_layer}`, (r) => `${r.source}|${r.target}|${r.relation}|${r.evidence_layer}`)) throw new Error(`${file}, ${m.model_id}: the links in the CSV copy differ from the JSON.`);
        out.push({
          id: String(m.model_id).toLowerCase().replace(/[^a-z0-9]+/g, "-"), documentSlug: doc.slug, file, order, name: m.name, layers: data.epistemic_layers ?? {},
          nodes: m.nodes.map((n) => ({ id: n.id, label: n.label, category: n.category ?? "", layer: n.evidence_layer ?? "" })), edges: m.edges.map((e) => ({ source: e.source, target: e.target, relation: e.relation, layer: e.evidence_layer ?? "" })),
        });
      });
    }
  }
  return out;
}

/** A plain CSV with a heading row; quoted cells may hold commas and doubled quotes. */
function readCsv(text) {
  const rows = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { rows.at(-1).push(cell); cell = ""; }
    else if (ch === "\n") { rows.at(-1).push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
    else cell += ch;
  }
  if (cell || rows.at(-1).length) rows.at(-1).push(cell);
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.replace(/^\uFEFF/, ""), r[i] ?? ""])));
}

export function researchFolders(rawDir) {
  if (!fs.existsSync(rawDir)) return [];
  return fs.readdirSync(rawDir, { withFileTypes: true }).filter((d) => d.isDirectory() && /^Batch_|_Audits$/.test(d.name)).map((d) => d.name)
    .sort((a, b) => Number(/_Audits$/.test(a)) - Number(/_Audits$/.test(b)) || a.localeCompare(b))
    .map((dir) => (/_Audits$/.test(dir) ? { dir, batch: "Historical_Audit", isAudit: true } : { dir, batch: dir, isAudit: false, recovered: /^Batch_0[12]$/.test(dir) }));
}

/** Builds the whole corpus from one private folder. It writes nothing. */
/** What a correction to Gurbani says stays with the private research. Without that file only its existence is recorded. */
const corpusDirOf = () => path.dirname(RAW_DIR);
function heldWording(dir) { try { return JSON.parse(fs.readFileSync(path.join(dir, "public-edition-notes.json"), "utf8")).pakpattanErratum || PLAIN; } catch { return PLAIN; } }
const PLAIN = "An attribution of Gurbani in the archived Pakpattan / Ajodhan draft waits for a person to check it.";
export function buildCorpus(corpusDir) {
  RAW_DIR = path.join(corpusDir, "raw"); OUT_JSON = path.join(corpusDir, "imported-corpus.json"); PREVIOUS_DRIVE_IDS = readDriveIds();
  const nowIso = new Date().toISOString();
  const batches = researchFolders(RAW_DIR);
  const firstSeen = new Map((readJson(OUT_JSON, {}).documents ?? []).map((d) => [d.filename, d.addedAt ?? d.importedAt]));

  const documents = [];
  const allClaims = [];
  let parallelWorldHistory = [];
  let regionalEssays = [];
  let comparativeThemes = [];
  let parallelSources = [];
  let himalayanRoutes = [];
  const pendingVerificationFlags = [
    "batch_03b_05h_parallel_world_history_1469_1539.md: Draft research — sources marked 'Internal knowledge requiring verification' must be inspected directly before public release.",
    "batch_03b_05f_remaining_himalayan_claims_and_routes.md: All 11 Himalayan corridors are schematic traditional/disputed trails, never exact verified travel paths.",
    "batch_03b_05i_audit_01_sumer_kailash_siddhas.md: Audit 01 holds 12 formal findings + 6 unregistered assertions pending editorial review.",
    "batch_03a_02_pakpattan_ajodhan.md: Open erratum on Ang 1384, pending authoritative SGGS edition verification.",
  ];
  const missing = missingOriginals();
  if (missing.length) pendingVerificationFlags.push(`Missing originals remain unlocated: ${missing.map((m) => m.item).join(", ")}.`);
  const recoveredTotals = {}, skippedDuplicates = [], first = { drafts: 0, audits: 0, bytes: 0, auditBytes: 0, words: 0 };
  let draftDocuments = 0;
  let draftBytes = 0;
  let auditDocuments = 0;
  let auditBytes = 0;
  let totalCanonicalWords = 0;
  let totalHyphenSplitWords = 0;
  let totalWhitespaceWords = 0;

  for (const b of batches) {
    const dirPath = path.join(RAW_DIR, b.dir);
    if (!fs.existsSync(dirPath)) continue;
    const files = fs.readdirSync(dirPath).filter((f) => f.endsWith(".md")).sort();
    for (const filename of files) {
      const fullPath = path.join(dirPath, filename);
      const buf = fs.readFileSync(fullPath);
      const text = buf.toString("utf8");
      const byteCount = buf.length;
      const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
      const same = documents.find((d) => d.sha256 === sha256);
      if (same) { skippedDuplicates.push({ filename, sameAs: same.filename }); continue; }
      const recoveredFile = Boolean(b.recovered) && /^batch_\d\d_\d\d_/.test(filename), isFirstAudit = /^batch_03b_05i_/.test(filename);
      const wordCount = countWordsCanonical(text);
      const hyphenSplitWordCount = countWordsHyphenSplit(text);
      const whitespaceWordCount = countWordsWhitespace(text);
      const slug = slugify(filename);
      const levels = extractLevels(text);
      const toc = extractToc(text);
      const title = extractTitle(text, filename);
      const summary = extractSummary(levels, text, recoveredFile || !/^batch_03a_|^batch_03b_(0[234]|05[a-i])_/.test(filename));
      const hasErratum = filename === "batch_03a_02_pakpattan_ajodhan.md";

      // Later audits hand their findings to the correction list instead of the claim list.
      const docClaims = b.isAudit && !isFirstAudit ? [] : extractFormalClaims(text, slug, b.isAudit, nowIso);
      const debateClaims = extractScholarlyDebates(text, slug, nowIso);
      const mergedDocClaims = [...docClaims, ...debateClaims];

      if (filename === "batch_03b_05h_parallel_world_history_1469_1539.md") {
        parallelWorldHistory = extractParallelWorldHistory(text, slug);
        regionalEssays = extractRegionalEssays(text, slug);
        comparativeThemes = extractComparativeThemes(text, parallelWorldHistory);
        parallelSources = extractParallelSources(text);
        // Back-link themeIds onto matching parallel events
        for (const theme of comparativeThemes) {
          for (const evId of theme.relatedEventIds) {
            const ev = parallelWorldHistory.find((e) => e.id === evId);
            if (ev && !ev.themeIds.includes(theme.id)) ev.themeIds.push(theme.id);
          }
        }
      }

      if (filename === "batch_03b_05f_remaining_himalayan_claims_and_routes.md") {
        himalayanRoutes = extractHimalayanRoutes(text, slug);
      }

      const openFlags = [];
      if (b.isAudit && !isFirstAudit) {
        openFlags.push("Held for editorial review. Its proposed changes are not applied to any chapter.");
      } else if (b.isAudit) {
        openFlags.push("Audit 01 held for editorial review — 12 proposed changes not yet applied to published copy.");
      } else if (hasErratum) {
        openFlags.push("OPEN ERRATUM: Ang 1384, pending authoritative SGGS edition check (archived draft preserved verbatim).");
      } else {
        openFlags.push("Pending independent historical review (unpublished draft).");
        if (recoveredFile) openFlags.push("Recovered from the original research conversation on 26 December 2026. Recovery is not verification.");
      }
      if (!isFirstImport(filename)) {
        const t = (recoveredTotals[b.isAudit ? "Audits and registers" : b.batch] ??= { files: 0, bytes: 0, words: 0 });
        t.files += 1; t.bytes += byteCount; t.words += wordCount;
      }

      if (isFirstImport(filename)) { first.bytes += byteCount; first.words += wordCount; if (b.isAudit) { first.audits += 1; first.auditBytes += byteCount; } else first.drafts += 1; }
      if (b.isAudit) {
        auditDocuments += 1;
        auditBytes += byteCount;
      } else {
        draftDocuments += 1;
        draftBytes += byteCount;
      }
      totalCanonicalWords += wordCount;
      totalHyphenSplitWords += hyphenSplitWordCount;
      totalWhitespaceWords += whitespaceWordCount;

      documents.push({
        slug,
        filename,
        driveFileId: PREVIOUS_DRIVE_IDS[filename] || null,
        batch: b.batch,
        title,
        subtitle: null,
        byteCount,
        wordCount,
        whitespaceWordCount,
        hyphenSplitWordCount,
        sha256,
        editorialApproval: b.isAudit ? "held" : "draft",
        verificationStatus: hasErratum
          ? "flagged_erratum"
          : b.isAudit
          ? "held"
          : "unreviewed",
        isAudit: b.isAudit,
        openFlags,
        hasErratum,
        summary,
        fullMarkdown: text,
        toc,
        levels,
        evidenceRegisterMarkdown: extractSection(text, /HISTORICAL CLAIM REGISTER|COMPACT SOURCE REGISTER|AUDIT FINDINGS/i),
        gurbaniReferences: extractGurbaniRefs(text, slug),
        sourceComparisonsMarkdown: extractSection(text, /SOURCE COMPARISON/i),
        footnotesMarkdown: extractSection(text, /SOURCE REGISTER|BIBLIOGRAPHY|REFERENCES/i),
        investigationQuestions: extractInvestigationQuestions(levels, text),
        relatedWorldHistory:
          filename === "batch_03b_05h_parallel_world_history_1469_1539.md"
            ? parallelWorldHistory
            : [],
        connectedEntityIds: extractConnectedEntityIds(slug, text),
        claimIds: mergedDocClaims.map((c) => c.id),
        sourceIds: [],
        duplicateMatches: KNOWN_DUPLICATES[filename] || [],
        revisionHistory: [
          {
            at: nowIso,
            actor: "import-khoji-research.mjs",
            note: "Canonical Phase 1 reconciliation import — full verbatim markdown preserved, zero auto-approvals.",
          },
        ],
        importedAt: nowIso,
        addedAt: firstSeen.get(filename) ?? nowIso,
      });

      allClaims.push(...mergedDocClaims);
    }
  }

  const recovered = importRegisters(nowIso, documents);
  allClaims.push(...recovered.claims);
  const dossiers = importDossiers({ rawDir: RAW_DIR, documents, claims: allClaims, nowIso });
  allClaims.push(...dossiers.claims);
  for (const d of documents) d.claimIds = Array.from(new Set([...d.claimIds, ...dossiers.claims.filter((c) => c.sourceDocumentSlug === d.slug).map((c) => c.id)]));
  if (dossiers.corrections.length) pendingVerificationFlags.push(`${dossiers.corrections.length} proposed corrections wait for a decision in Editorial Studio. None is applied to a chapter.`);
  const earlierWorldRows = parallelWorldHistory.length, incoming = readIncomingGraphs(RAW_DIR);
  parallelWorldHistory = [...parallelWorldHistory, ...recovered.worldRows, ...incoming.worldRows];
  const visuals = readExtraVisuals(RAW_DIR, dossiers.visualAssets, incoming.manifest), stagingCopies = readStagingCopies(RAW_DIR, documents, dossiers.corrections);
  dossiers.sources.push(...readExtraSources(incoming.snapshot, [...recovered.sources, ...dossiers.sources]));
  if (stagingCopies.length) pendingVerificationFlags.push(`${stagingCopies.length} corrected copies wait for a person’s approval. The chapters themselves are unchanged.`);
  if (recovered.verificationItems.length) {
    pendingVerificationFlags.push(`Batches 01 and 02: recovered drafts, not yet checked. ${recovered.verificationItems.length} open gaps are in the verification queue.`);
  }

  // Always preserve the open Pakpattan Ang 1384 erratum claim
  const erratumId = "claim-erratum-pakpattan-ang-1384";
  if (!allClaims.some((c) => c.id === erratumId)) {
    allClaims.unshift({
      id: erratumId,
      assertion:
        heldWording(corpusDirOf()),
      personalityIds: ["guru-nanak"],
      locationIds: [],
      eventIds: [],
      entityIds: ["guru-nanak", "doc-batch-03a-02-pakpattan-ajodhan"],
      earliestYear: null,
      latestYear: null,
      dateLabel: "SGGS Ang 1384",
      datePrecision: "disputed",
      uncertaintyNote:
        "From KHOJI_ERRATA_REGISTER_WORKING.md: archived draft unchanged pending independent check against authoritative Guru Granth Sahib Ji edition.",
      supportingSourceIds: [],
      contradictingSourceIds: [],
      evidenceClassification: "disputed",
      verificationStatus: "flagged_erratum",
      editorialApproval: "held",
      auditStatus: "correction-proposed",
      sourceDocumentSlug: "batch-03a-02-pakpattan-ajodhan",
      sourceClaimRef: "ERRATUM-ANG-1384",
      reviewerNotes:
        "Keep archived draft unchanged and apply confirmed corrections only to a separate reviewed copy.",
      revisionHistory: [
        {
          at: nowIso,
          actor: "import-khoji-research.mjs",
          note: "Preserved open erratum from KHOJI_ERRATA_REGISTER_WORKING.md.",
          nextVerificationStatus: "flagged_erratum",
          nextEvidenceClassification: "disputed",
          nextEditorialApproval: "held",
        },
      ],
      aiGeneratedCitation: false,
    });
    const pakDoc = documents.find((d) => d.slug === "batch-03a-02-pakpattan-ajodhan");
    if (pakDoc && !pakDoc.claimIds.includes(erratumId)) {
      pakDoc.claimIds.unshift(erratumId);
    }
  }

  // The private map can say which regions an event belongs to; the older guess from words is only a fallback.
  const names = loadNamesMap(RAW_DIR);
  for (const w of parallelWorldHistory) { const known = names.worldEvents?.[w.id]; if (known) { w.lanes = known.lanes; w.domain = known.domain; } }

  const classCounts = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
  for (const w of parallelWorldHistory) {
    classCounts[w.parallelClass] = (classCounts[w.parallelClass] || 0) + 1;
  }

  const payload = {
    schemaVersion: "1.0.0",
    generatedAt: nowIso,
    sourceDir: "data/private/khoji-research/raw",
    inventoryStats: {
      draftDocuments,
      draftBytes,
      auditDocuments,
      auditBytes,
      totalWordCount: totalCanonicalWords,
      whitespaceWordCount: totalWhitespaceWords,
      hyphenSplitWordCount: totalHyphenSplitWords,
      duplicatePairs: Object.keys(KNOWN_DUPLICATES).length,
    },
    missingOriginals: missing,
    documents,
    claims: allClaims,
    parallelWorldHistory,
    regionalEssays,
    comparativeThemes,
    parallelSources,
    pendingVerificationFlags,
    himalayanRoutes,
    recovered: mergeRecovered(recovered, dossiers),
    corrections: dossiers.corrections,
    correctionGroups: dossiers.correctionGroups ?? [],
    correctionCheck: dossiers.correctionCheck ?? null,
    stagingCopies,
    incomingGraphs: incoming.sets,
    visualAssets: visuals.all,
    guessedNames: dossiers.guessed,
    skippedDuplicates,
    timeline: { claims: names.timeline?.claims ?? {}, entities: { ...(names.timeline?.entities ?? {}), ...incoming.timelineEntities } },
    gurmukhiNames: names.gurmukhiNames ?? {},
    diagrams: readDiagrams(RAW_DIR, documents),
  };

  const tableRows = documents.map((d) => {
    const dc = allClaims.filter((c) => c.sourceDocumentSlug === d.slug).length;
    return `| \`${d.filename}\` | ${d.batch} | ${d.byteCount.toLocaleString("en-GB")} | ${d.wordCount.toLocaleString("en-GB")} | ${d.hyphenSplitWordCount.toLocaleString("en-GB")} | ${d.whitespaceWordCount.toLocaleString("en-GB")} | ${d.levels.length}/5 | ${dc} | \`${d.sha256.slice(0, 12)}\` | ${d.verificationStatus} |`;
  });

  // The first import is checked against its known totals; everything added since is reported beside it.
  const addedFiles = Object.values(recoveredTotals).reduce((n, t) => n + t.files, 0), addedWords = Object.values(recoveredTotals).reduce((n, t) => n + t.words, 0);
  const firstBytes = first.bytes - first.auditBytes;
  const recoveredRows = Object.entries(recoveredTotals).map(([b, t]) => `| ${b.replace("_", " ")} (added since) | ${t.files} files, ${t.words.toLocaleString("en-GB")} words | — | Draft or held |`).join("\n");

  const report = `# Khoji Canonical Research Import Report

**Generated:** ${nowIso}
**Storage:** \`imported-corpus.json\` in the private corpus folder (gitignored, server-only — never bundled into public client JS)

## Summary Reconciliation

| Metric | Verified | Expected | Status |
|---|---:|---:|---|
| Original research drafts (Batches 03A and 03B) | ${first.drafts} files (${firstBytes.toLocaleString("en-GB")} B) | 16 files (748,282 B) | ${firstBytes === 748282 ? "Exact match" : "Mismatch"} |
| Historical Audit 01 | ${first.audits} file (${first.auditBytes.toLocaleString("en-GB")} B) | 1 file (54,046 B) | ${first.auditBytes === 54046 ? "Exact match" : "Mismatch"} |
| Combined earlier inventory | ${first.bytes.toLocaleString("en-GB")} B | 802,328 B | ${first.bytes === 802328 ? "Exact match" : "Mismatch"} |
| Earlier canonical word count (hyphen-preserving) | ${first.words.toLocaleString("en-GB")} | 102,315 | ${first.words === 102315 ? "Exact match" : "Delta noted"} |
${recoveredRows}
| All documents, canonical words | ${totalCanonicalWords.toLocaleString("en-GB")} | — | — |
| Extracted HistoricalClaim rows | ${allClaims.length} | — | All draft/held until human review |
| World History rows | ${earlierWorldRows} + ${recovered.worldRows.length} from Batch 01 | 46 + 6 | A:${classCounts.A} · B:${classCounts.B} · C:${classCounts.C} · D:${classCounts.D} · E:${classCounts.E} · F:${classCounts.F} |
| Recovered records, links, sources | ${recovered.entities.length} new and ${recovered.extensions.length} matched, ${recovered.relations.length}, ${recovered.sources.length} | — | Draft or held |
| Dossier registers | ${dossiers.entities.length} records, ${dossiers.relations.length} links, ${dossiers.sources.length} sources cited ${dossiers.sourceCitations} times, ${dossiers.claims.length} claims, ${visuals.all.length} visuals | — | Draft or held |
| Proposed corrections | ${dossiers.corrections.length} | — | None applied |
| Repeated files skipped | ${skippedDuplicates.map((d) => `${d.filename} = ${d.sameAs}`).join("; ") || "none"} | — | Not imported twice |
| Recovered world events already held | ${recovered.duplicates.map((d) => `${d.recovered} = ${d.existing}`).join("; ") || "none"} | — | Linked, not duplicated |

## Per-Document Inventory

| Filename | Batch | Bytes | Words (canon) | Hyphen-split | Whitespace | Levels | Claims | SHA-256 (12) | Status |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
${tableRows.join("\n")}

## Parallel Relation Class Distribution (A–F)

- **Class A** (Documented direct historical connection): **${classCounts.A}**
- **Class B** (Documented wider historical network): **${classCounts.B}**
- **Class C** (Shared historical conditions): **${classCounts.C}**
- **Class D** (Thematic comparison — not direct influence): **${classCounts.D}**
- **Class E** (Chronological coincidence — not historical influence): **${classCounts.E}**
- **Class F** (Speculative or unsupported connection): **${classCounts.F}**

## Open Errata & Missing Originals

- **Open Erratum:** \`batch_03a_02_pakpattan_ajodhan.md\` — Ang 1384, pending authoritative SGGS edition check (\`claim-erratum-pakpattan-ang-1384\`).
- **Held Audit Changes:** \`batch_03b_05i_audit_01_sumer_kailash_siddhas.md\` — 12 proposed changes held for editorial review.
- **Missing Originals:** ${missing.map((m) => `${m.item} (${m.searchTerms})`).join("; ") || "none"}.
- **Zero auto-approvals:** Every imported draft remains unpublished and server-gated.
`;

  const summary = {
        draftDocuments,
        draftBytes,
        auditDocuments,
        auditBytes,
        totalBytes: draftBytes + auditBytes,
        totalCanonicalWords,
        totalHyphenSplitWords,
        totalWhitespaceWords,
        claims: allClaims.length,
        parallelWorldHistory: parallelWorldHistory.length,
        regionalEssays: regionalEssays.length,
        comparativeThemes: comparativeThemes.length,
        parallelSources: parallelSources.length,
        himalayanRoutes: himalayanRoutes.length,
        recovered: { files: addedFiles, words: addedWords, entities: recovered.entities.length, matched: recovered.extensions.length, relations: recovered.relations.length, sources: recovered.sources.length, claims: recovered.claims.length, worldRows: recovered.worldRows.length, duplicates: recovered.duplicates.length, openGaps: recovered.verificationItems.length },
        missing: missing.map((m) => m.item),
        classCounts,
        levelsSummary: documents.map((d) => `${d.filename}: ${d.levels.length}/5`),
        dossiers: { entities: dossiers.entities.length, extended: dossiers.extensions.length, relations: dossiers.relations.length, sources: dossiers.sources.length, sourceCitations: dossiers.sourceCitations, claims: dossiers.claims.length, corrections: dossiers.corrections.length, consolidated: dossiers.correctionCheck, stagingCopies: stagingCopies.map((c) => c.filename), incomingGraphs: incoming.sets.map((s) => `${s.id}: ${s.nodes.length} records, ${s.edges.length} links`), visualAssets: visuals.all.length, openItems: dossiers.verificationItems.length, guessedNames: dossiers.guessed.map((g) => g.name) },
  };
  return { payload, report, summary };
}

/** Both register readers feed one list. When both hold a record, the first keeps its words and gains the other's chapters. */
function mergeRecovered(a, b) {
  const entities = new Map(a.entities.map((e) => [e.id, e])), extensions = [...a.extensions];
  for (const e of b.entities) {
    const held = entities.get(e.id);
    if (!held) { entities.set(e.id, e); continue; }
    held.documentSlugs = Array.from(new Set([...held.documentSlugs, ...e.documentSlugs])); held.coordinates ??= e.coordinates;
  }
  for (const x of b.extensions) {
    const held = entities.get(x.id);
    if (!held) { extensions.push(x); continue; }
    held.documentSlugs = Array.from(new Set([...held.documentSlugs, ...x.documentSlugs])); held.coordinates ??= x.coordinates ?? null;
  }
  const ids = new Set(a.relations.map((r) => r.id)), sourceIds = new Set(a.sources.map((s) => s.id));
  return {
    entities: [...entities.values()], extensions, relations: [...a.relations, ...b.relations.filter((r) => !ids.has(r.id))], sources: [...a.sources, ...b.sources.filter((s) => !sourceIds.has(s.id))],
    verificationItems: [...a.verificationItems, ...b.verificationItems], hubs: { ...a.hubs, ...b.hubs }, duplicateWorldEvents: a.duplicates,
  };
}

/** Writes a finished build. Each file is written beside the old one and then swapped, so a stop half way harms nothing. */
export function writeCorpus(corpusDir, { payload, report }) {
  const put = (name, text) => { const file = path.join(corpusDir, name); fs.writeFileSync(`${file}.tmp`, text, "utf8"); fs.renameSync(`${file}.tmp`, file); };
  put("imported-corpus.json", JSON.stringify(payload, null, 2)); put(REPORT_NAME, report);
}
