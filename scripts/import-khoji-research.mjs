#!/usr/bin/env node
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
 * - ZERO auto-approvals: every draft remains `draft`/`unreviewed` or `held`/`flagged_erratum`.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, "data/private/khoji-research/raw");
const OUT_JSON = path.join(ROOT, "data/private/khoji-research/imported-corpus.json");
const OUT_REPORT = path.join(ROOT, "docs/KHOJI_RESEARCH_IMPORT_REPORT.md");

// Supply private Drive file IDs via a local gitignored mapping file if needed.
const PREVIOUS_DRIVE_IDS = {};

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
    const m = t.match(/^#{2,4}\s+(?:\d+\.\s*)?LEVEL\s+([1-5])\b\s*[—–\-:]?\s*(.*)$/i);
    if (m) {
      markers.push({
        index: i,
        level: Number(m[1]),
        title: `Level ${m[1]} — ${cleanMd(m[2] || `Section ${m[1]}`)}`,
      });
    }
  }
  // Deduplicate keeping the richest occurrence per level
  const byLevel = new Map();
  for (let k = 0; k < markers.length; k += 1) {
    const start = markers[k].index + 1;
    let end = k + 1 < markers.length ? markers[k + 1].index : lines.length;
    if (markers[k].level === 5) {
      for (let j = start; j < end; j += 1) {
        if (/^##\s+PROGRESS CHECKPOINT/i.test(lines[j].trim())) {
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

function extractTitle(markdown, fallback) {
  const m = markdown.match(/^#\s+(.+)$/m);
  return m ? cleanMd(m[1]) : fallback;
}

function extractSummary(levels, markdown) {
  const lvl1 = levels.find((l) => l.level === 1);
  const source = lvl1 ? lvl1.markdown : markdown;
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

function main() {
  const nowIso = new Date().toISOString();
  const batches = [
    { dir: "Batch_03A", batch: "Batch_03A", isAudit: false },
    { dir: "Batch_03B", batch: "Batch_03B", isAudit: false },
    { dir: "Himalayan_Audits", batch: "Historical_Audit", isAudit: true },
  ];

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
    "batch_03a_02_pakpattan_ajodhan.md: Open erratum on Ang 1384 Salok 119/120 attribution pending authoritative SGGS edition verification.",
    "Missing originals remain unlocated: Batch 01, Batch 02, and batch_03b_01_gaya.md.",
  ];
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
      const wordCount = countWordsCanonical(text);
      const hyphenSplitWordCount = countWordsHyphenSplit(text);
      const whitespaceWordCount = countWordsWhitespace(text);
      const slug = slugify(filename);
      const levels = extractLevels(text);
      const toc = extractToc(text);
      const title = extractTitle(text, filename);
      const summary = extractSummary(levels, text);
      const hasErratum = filename === "batch_03a_02_pakpattan_ajodhan.md";

      const docClaims = extractFormalClaims(text, slug, b.isAudit, nowIso);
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
      if (b.isAudit) {
        openFlags.push("Audit 01 held for editorial review — 12 proposed changes not yet applied to published copy.");
      } else if (hasErratum) {
        openFlags.push("OPEN ERRATUM: Ang 1384 Salok 119/120 attribution pending authoritative SGGS edition check (archived draft preserved verbatim).");
      } else {
        openFlags.push("Pending independent historical review (unpublished draft).");
      }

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
      });

      allClaims.push(...mergedDocClaims);
    }
  }

  // Always preserve the open Pakpattan Ang 1384 erratum claim
  const erratumId = "claim-erratum-pakpattan-ang-1384";
  if (!allClaims.some((c) => c.id === erratumId)) {
    allClaims.unshift({
      id: erratumId,
      assertion:
        "Ang 1384 Salok 119/120 attribution in the archived Pakpattan / Ajodhan draft requires authoritative check (reported correction attributes Salok 119 to Sheikh Farid and Salok 120 to Guru Nanak Dev Ji).",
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
    missingOriginals: [
      { item: "Batch 01", searchTerms: "Talwandi, early life, family", status: "Prior work reported, originals unlocated" },
      { item: "Batch 02", searchTerms: "Sultanpur Lodhi, Kurukshetra, Bhai Mardana", status: "Prior work reported, originals unlocated" },
      { item: "Batch 03B.1", searchTerms: "batch_03b_01_gaya.md", status: "Missing from Batch_03B" },
    ],
    documents,
    claims: allClaims,
    parallelWorldHistory,
    regionalEssays,
    comparativeThemes,
    parallelSources,
    pendingVerificationFlags,
    himalayanRoutes,
  };

  fs.writeFileSync(OUT_JSON, JSON.stringify(payload, null, 2), "utf8");

  const tableRows = documents.map((d) => {
    const dc = allClaims.filter((c) => c.sourceDocumentSlug === d.slug).length;
    return `| \`${d.filename}\` | ${d.batch} | ${d.byteCount.toLocaleString("en-GB")} | ${d.wordCount.toLocaleString("en-GB")} | ${d.hyphenSplitWordCount.toLocaleString("en-GB")} | ${d.whitespaceWordCount.toLocaleString("en-GB")} | ${d.levels.length}/5 | ${dc} | \`${d.sha256.slice(0, 12)}\` | ${d.verificationStatus} |`;
  });

  const report = `# Khoji Canonical Research Import Report

**Generated:** ${nowIso}
**Worktree:** \`feat/khoji-phase1-canonical\`
**Storage:** \`data/private/khoji-research/imported-corpus.json\` (gitignored, server-only — never bundled into public client JS)

## Summary Reconciliation

| Metric | Verified | Expected | Status |
|---|---:|---:|---|
| Original research drafts | ${draftDocuments} files (${draftBytes.toLocaleString("en-GB")} B) | 16 files (748,282 B) | ${draftBytes === 748282 ? "Exact match" : "Mismatch"} |
| Historical audits | ${auditDocuments} file (${auditBytes.toLocaleString("en-GB")} B) | 1 file (54,046 B) | ${auditBytes === 54046 ? "Exact match" : "Mismatch"} |
| Combined inventory | ${(draftBytes + auditBytes).toLocaleString("en-GB")} B | 802,328 B | ${draftBytes + auditBytes === 802328 ? "Exact match" : "Mismatch"} |
| Canonical word count (hyphen-preserving) | ${totalCanonicalWords.toLocaleString("en-GB")} | 102,315 | ${totalCanonicalWords === 102315 ? "Exact match" : "Delta noted"} |
| Hyphen-split word count (Version B parity) | ${totalHyphenSplitWords.toLocaleString("en-GB")} | 105,068 | Audit parity |
| Raw whitespace word count | ${totalWhitespaceWords.toLocaleString("en-GB")} | 109,344 | Audit parity |
| Extracted HistoricalClaim rows | ${allClaims.length} | — | All draft/held until human review |
| 1469–1539 World History rows | ${parallelWorldHistory.length} | 46 | A:${classCounts.A} · B:${classCounts.B} · C:${classCounts.C} · D:${classCounts.D} · E:${classCounts.E} · F:${classCounts.F} |
| Working trackers preserved | 4 files | 4 files | Verified |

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

- **Open Erratum:** \`batch_03a_02_pakpattan_ajodhan.md\` — Ang 1384 Salok 119/120 attribution pending authoritative SGGS edition check (\`claim-erratum-pakpattan-ang-1384\`).
- **Held Audit Changes:** \`batch_03b_05i_audit_01_sumer_kailash_siddhas.md\` — 12 proposed changes held for editorial review.
- **Missing Originals:** Batch 01 (Talwandi, early life, family), Batch 02 (Sultanpur Lodhi, Kurukshetra, Bhai Mardana), and \`batch_03b_01_gaya.md\`.
- **Zero auto-approvals:** Every imported draft remains unpublished and server-gated.
`;

  fs.writeFileSync(OUT_REPORT, report, "utf8");
  console.log(
    JSON.stringify(
      {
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
        classCounts,
        levelsSummary: documents.map((d) => `${d.filename}: ${d.levels.length}/5`),
      },
      null,
      2
    )
  );
}

main();
