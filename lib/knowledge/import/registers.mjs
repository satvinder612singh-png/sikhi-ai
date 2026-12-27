/**
 * Reads the registers that Khoji research keeps inside its Markdown: claims, places, sources, visuals, graph links,
 * open questions and corrections. Tables are recognised by their column headings, so new research in the same form
 * needs no new code. Nothing here holds research text; the text always comes from the private corpus.
 */

export const clean = (s) =>
  String(s ?? "").replace(/<br\s*\/?>/gi, " ").replace(/\*\*|\*|`/g, "").replace(/\s+/g, " ").trim();

export const slugify = (s) =>
  String(s).toLowerCase().replace(/\.(md|json|zip)$/i, "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const cells = (line) => line.trim().replace(/^\|/, "").replace(/\|\s*$/, "").split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim());
const isRule = (line) => /^\s*\|[\s:|-]+\|?\s*$/.test(line) && line.includes("-");

/** Every table with the heading it stands under. */
export function readTables(markdown) {
  const lines = markdown.split(/\r?\n/), out = [];
  let heading = "", table = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i], h = line.match(/^#{1,6}\s+(.+)$/);
    if (h) { heading = clean(h[1]); table = null; continue; }
    if (!line.trim().startsWith("|")) { table = null; continue; }
    if (isRule(line)) continue;
    if (!table) {
      if (!isRule(lines[i + 1] ?? "")) continue;
      table = { heading, header: cells(line).map(clean), rows: [] };
      out.push(table);
    } else table.rows.push(cells(line));
  }
  return out;
}

/** The first column whose heading matches, tried in the order given. */
const pick = (t, ...patterns) => {
  for (const p of patterns) { const i = t.header.findIndex((h) => p.test(h)); if (i !== -1) return i; }
  return -1;
};
const at = (row, i) => (i === -1 ? "" : clean(row[i]));
export const urlsIn = (s) => Array.from(new Set(String(s ?? "").match(/https?:\/\/[^\s`<>|]+/g) ?? [])).map((u) => {
  // A closing bracket belongs to the sentence unless the address opened one, as many Commons addresses do.
  let v = u.replace(/[.,;:]+$/, "");
  while (/\)$/.test(v) && (v.match(/\(/g) ?? []).length < (v.match(/\)/g) ?? []).length) v = v.slice(0, -1).replace(/[.,;:]+$/, "");
  return v;
});
export const hasGurmukhi = (s) => /[\u0A00-\u0A7F]/.test(s ?? "");

/** The research's own E1–E7 scale. "Disputed" in the status always wins; nothing here can mark a record verified. */
export function evidenceFromScale(cls, status = "") {
  if (/disputed|unproven|contested/i.test(status)) return "disputed";
  const n = String(cls).match(/\bE([1-7])\b/)?.[1];
  return { 1: "contemporary_evidence", 2: "later_historical_evidence", 3: "traditional_account", 4: "traditional_account", 5: "scholarly_interpretation", 6: "disputed", 7: "unverified" }[n] ?? "unverified";
}

/** Evidence words used in the older registers, which have no E number. */
export function evidenceFromWords(text) {
  const s = String(text).toLowerCase();
  if (/contradict|disputed|contested|unverified|insufficient|unsupported|conflat|legend/.test(s)) return "disputed";
  if (/tradition|janamsakhi|oral/.test(s)) return "traditional_account";
  if (/established|documented|verified/.test(s)) return "later_historical_evidence";
  return "unverified";
}

// ---------------------------------------------------------------------------------------------------------------------
// Coordinates
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Reads a position only where the research writes one. A stated range or a region gives nothing, because a marker
 * there would be an invented point. "~", "approx" and "internal" lower the precision.
 */
export function parsePosition(raw) {
  const text = clean(raw).replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/,\s*(?=\d)/g, ", ");
  const dec = text.match(/(~|c\.\s*)?(-?\d{1,2}\.\d+)\s*°?\s*([NS])?\s*,\s*(-?\d{1,3}\.\d+)\s*°?\s*([EW])?/);
  const dms = text.match(/(~)?(\d{1,2})°\s*(\d{1,2})'\s*(?:([\d.]+)")?\s*([NS])\s*,\s*(\d{1,3})°\s*(\d{1,2})'\s*(?:([\d.]+)")?\s*([EW])/);
  if (/region\s*\(|region only|no fixed gps|–\s*\d+(\.\d+)?°/i.test(text) && !dms) return null;
  const rough = /~|approx|internal|pending|requires gis/i.test(text);
  const first = dms && (!dec || dms.index < dec.index) ? "dms" : dec ? "dec" : null;
  if (!first) return null;
  let lat, lon;
  if (first === "dms") {
    const deg = (d, m, s, side) => (Number(d) + Number(m) / 60 + Number(s || 0) / 3600) * (/[SW]/.test(side) ? -1 : 1);
    lat = deg(dms[2], dms[3], dms[4], dms[5]); lon = deg(dms[6], dms[7], dms[8], dms[9]);
  } else {
    lat = Number(dec[2]) * (dec[3] === "S" ? -1 : 1); lon = Number(dec[4]) * (dec[5] === "W" ? -1 : 1);
  }
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)), rough, asWritten: text.slice(0, 220) };
}

// ---------------------------------------------------------------------------------------------------------------------
// Registers
// ---------------------------------------------------------------------------------------------------------------------

const code = (s) => clean(s).replace(/^\[|\]$/g, "").toUpperCase();

export function readClaims(tables) {
  const out = [];
  for (const t of tables) {
    const e = pick(t, /^evidence class/i, /layer & class/i);
    if (!/^claim id$/i.test(t.header[0]) || e === -1) continue; // older claim tables keep their own reader
    const what = pick(t, /claim/i) === 0 ? 1 : pick(t, /claim/i), why = pick(t, /reasoning|supporting/i), st = pick(t, /^status$/i);
    for (const r of t.rows) {
      const ref = code(r[0]);
      if (!/^[A-Z0-9]+-C\d+$/.test(ref)) continue;
      out.push({ ref, assertion: at(r, what), evidenceText: at(r, e), reasoning: at(r, why), researchStatus: at(r, st), evidence: evidenceFromScale(at(r, e), at(r, st)) });
    }
  }
  return out;
}

export function readPlaces(tables) {
  const out = [];
  for (const t of tables) {
    const pos = pick(t, /coordinates/i, /^lat \/ long/i);
    if (pos === -1 || !/^(location|loc id|location id)/i.test(t.header[0])) continue;
    const hasId = /id$/i.test(t.header[0]), name = pick(t, /modern name/i, /^location$/i), old = pick(t, /historical name|historical \/ alternate|alternate/i);
    const role = pick(t, /historical role|feature type|historical polity|reported association|associated buildings/i);
    const assoc = pick(t, /journey association|attribution confidence|association certainty|evidence classification|evidence categories|nature of historical association/i);
    const country = pick(t, /country/i), notes = pick(t, /alternative ids|remaining uncertai|current institution/i);
    for (const r of t.rows) {
      const written = clean(r[pos]), position = parsePosition(r[pos]);
      out.push({
        ref: hasId ? code(r[0]) : null, name: at(r, name === -1 ? 0 : name), historicalName: at(r, old), country: at(r, country), position, written,
        role: at(r, role), association: at(r, assoc), notes: at(r, notes), rowText: clean(r.join(" · ")),
      });
    }
  }
  return out;
}

export function readSources(tables) {
  const out = [];
  for (const t of tables) {
    const url = pick(t, /url/i), insp = pick(t, /inspect/i);
    if (!/source (& [\w ]+ )?register/i.test(t.heading) || url === -1) continue;
    const hasId = /^(source )?id$/i.test(t.header[0]);
    const author = pick(t, /author/i), work = pick(t, /original work|^work/i, /^source$/i, /key source/i), edition = pick(t, /edition|composition|period/i), pub = pick(t, /publisher|custodian/i);
    const locator = pick(t, /locator|ref \(|location \/ reference|page \/ folio/i), est = pick(t, /establish|supporting evidence/i), lim = pick(t, /limitation|remains interpretation/i);
    t.rows.forEach((r, i) => {
      const title = at(r, work === author && work !== -1 ? work : work);
      if (!title) return;
      out.push({
        ref: hasId ? code(r[0]) : null, row: i + 1, author: author === work ? "" : at(r, author), title: title.replace(/https?:\/\/[^\s)\]]+/g, "").replace(/[([][\s;,&]*[)\]]/g, "").replace(/:\s*\)/g, ")").replace(/\s+/g, " ").replace(/ ([;,.)])/g, "$1").trim(),
        edition: edition === work ? "" : at(r, edition), publisher: pub === author || pub === edition ? "" : at(r, pub), locator: at(r, locator), urls: urlsIn(r[url]), inspection: at(r, insp),
        establishes: at(r, est), limitations: lim === est ? "" : at(r, lim),
      });
    });
  }
  return out;
}

export function readVisuals(tables) {
  const out = [];
  for (const t of tables) {
    if (!/^asset id$/i.test(t.header[0])) continue;
    const title = pick(t, /title/i), creator = pick(t, /creator/i), src = pick(t, /source page|commons page|repository/i), size = pick(t, /dimensions/i);
    const lic = pick(t, /licen[cs]e/i, /rights|copyright/i), limit = pick(t, /limitation|guardrail/i, /outstanding/i);
    for (const r of t.rows) {
      const ref = code(r[0]);
      if (!/-V\d+$/.test(ref)) continue;
      const licence = at(r, lic);
      out.push({ ref, title: at(r, title), creator: at(r, creator), pageUrl: urlsIn(r[src])[0] ?? null, dimensions: at(r, size), licence, limitation: at(r, limit), classHeading: t.heading });
    }
  }
  return out;
}

export function readOpenQuestions(markdown) {
  const out = [], lines = markdown.split(/\r?\n/);
  let on = false, heading = "";
  for (const l of lines) {
    const h = l.match(/^#{2,4}\s+(.+)$/);
    if (h) { heading = clean(h[1]); on = /unresolved/i.test(heading) && !/register|archival evidence/i.test(heading); continue; }
    const m = on && l.match(/^\d+\.\s+(.+)$/);
    if (m) out.push({ heading, text: clean(m[1]) });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Graph links
// ---------------------------------------------------------------------------------------------------------------------

/**
 * Reads lines such as:  `A` — *relation (E3)* → `B` & `C` AND — *relation* → `D` ← *relation* → `E`
 * Only names in code marks count, so ordinary words never become records.
 */
export function readLinkLines(markdown) {
  let pendingAnd = false;
  const out = [];
  let on = false;
  for (const l of markdown.split(/\r?\n/)) {
    if (/^#{2,4}\s/.test(l)) { on = /knowledge graph/i.test(l); continue; }
    if (/\*\*(parallel|meanwhile)/i.test(l)) on = false;
    if (!on || !/^\s+-\s+`/.test(l)) continue;
    const tokens = [...l.matchAll(/`([^`]+)`|\*([^*]+)\*|(→|←|↔)|\b(AND)\b/g)];
    let subjects = [], first = null, objects = [], relation = null;
    const flush = () => { for (const a of subjects) for (const b of objects) if (relation && a !== b) out.push({ from: a, to: b, relation, line: clean(l) }); };
    for (const k of tokens) {
      const name = k[1] && clean(k[1]), rel = k[2] && clean(k[2]);
      if (name) (relation === null ? subjects : objects).push(name);
      else if (rel) {
        if (relation === null) { if (!subjects.length) continue; first = [...subjects]; relation = rel; continue; }
        // Emphasis inside a trailing note is not a relation: one is always followed by an arrow.
        if (!/^\s*(→|←|↔)/.test(l.slice(k.index + k[0].length))) continue;
        flush();
        if (!pendingAnd) subjects = objects;
        else subjects = first;
        pendingAnd = false; objects = []; relation = rel;
      } else if (k[4]) pendingAnd = true;
    }
    flush();
    pendingAnd = false;
  }
  return out;
}


/** The older link tables: "Connected Node | Relationship Type | Supporting Evidence", or subject and destination. */
export function readLinkTables(tables) {
  const out = [];
  for (const t of tables) {
    if (/^connected node$/i.test(t.header[0])) {
      for (const r of t.rows) out.push({ from: null, to: clean(r[0]), relation: clean(r[1]), evidence: clean(r[2]) });
    } else if (/^source subject$/i.test(t.header[0])) {
      for (const r of t.rows) out.push({ from: clean(r[0]), to: clean(r[2]), relation: clean(r[1]), evidence: clean(`${r[3]} Confidence recorded: ${clean(r[5])}.`) });
    }
  }
  return out;
}

/** A first guess at what a name is, used only for names nobody has mapped yet. The record is tagged so an editor can check it. */
export function guessKind(name) {
  const s = name.toLowerCase();
  if (/\bangs?\b|\bjapji\b|asa di vaar|malar ki vaar|\bbaburvani\b|sggs|salok|sidh gosht/.test(s)) return { kind: "work", category: "gurbani" };
  if (/janamsakhi|manuscript|pothi|\bbir\b|chronicle|baburnama|tarikh|vaaran|granth/.test(s)) return { kind: "work", category: "manuscript" };
  if (/battle|conquest|sack|capture|invasion|siege|treaty/.test(s)) return { kind: "event", category: "event" };
  if (/dynasty|sultanate|empire|kingdom|safavid|ottoman|mughal/.test(s)) return { kind: "period", category: "polity" };
  if (/order|yogis|siddhas|sangat|udasi|panthi|maths?\b/.test(s)) return { kind: "period", category: "community" };
  if (/^(guru|bhai|baba|mata|bhagat|sheikh|sultan|raja|king|sri|mir|pandit|sardar|shah|makhdum|maharaja)\b|\(\d{4}\s*[–-]\s*\d{4}\)/.test(s)) return { kind: "person", category: "person" };
  if (/\bvs\.?\b|theme|theolog|omnipresence|ethics|parallel/.test(s)) return { kind: "concept", category: "concept" };
  return { kind: "place", category: "place" };
}

// ---------------------------------------------------------------------------------------------------------------------
// Corrections
// ---------------------------------------------------------------------------------------------------------------------

const priorityOf = (s) => { const m = String(s).match(/\bP([0-3])\b/); if (m) return `P${m[1]}`; return /critical/i.test(s) ? "P0" : /high/i.test(s) ? "P1" : /medium/i.test(s) ? "P2" : /low/i.test(s) ? "P3" : null; };

/** One audit's own table. Its columns vary, so each row is read by heading. */
export function readAuditRows(tables) {
  const out = [];
  for (const t of tables) {
    if (!/^audit id$/i.test(t.header[0])) continue;
    const col = {
      section: pick(t, /^section|draft & section|original doc/i), original: pick(t, /original wording/i, /^orig claim \/ source/i), problem: pick(t, /identified problem/i, /explanation/i),
      replacement: pick(t, /proposed replacement/i, /^proposed correction/i, /explanation of issue/i, /proposed editorial/i), evidence: pick(t, /supporting evidence/i, /independently inspected/i),
      status: pick(t, /verification status/i, /status & priority/i, /verification class/i, /severity/i), priority: pick(t, /^(editorial )?priority$/i, /status & priority/i, /severity/i), claim: pick(t, /orig claim id/i),
    };
    for (const r of t.rows) {
      const id = code(r[0]);
      if (!/^[A-Z0-9]+(-[A-Z0-9]+)*-(A?\d+)$/.test(id)) continue;
      const raw = (i) => (i === -1 ? "" : String(r[i] ?? "").trim());
      out.push({ id, section: at(r, col.section), original: raw(col.original), problem: at(r, col.problem), replacement: raw(col.replacement), evidence: raw(col.evidence), status: at(r, col.status), priority: priorityOf(at(r, col.priority)), claim: at(r, col.claim) });
    }
  }
  return out;
}

/** The master register: errors, open questions and improvements, each with one master ID. */
export function readMasterRows(tables) {
  const out = [];
  for (const t of tables) {
    if (!/^master id$/i.test(t.header[0])) continue;
    const kind = pick(t, /original wording/i) !== -1 ? "error" : pick(t, /open question/i) !== -1 ? "question" : "improvement";
    const audit = pick(t, /^audit id$/i), draft = pick(t, /^draft/i), pr = pick(t, /priority/i);
    for (const r of t.rows) {
      const raw = (i) => (i === -1 ? "" : String(r[i] ?? "").trim());
      const id = code(r[0]);
      if (!/-M\d+$/.test(id)) continue;
      out.push({
        id, kind, auditId: code(r[audit]), draft: at(r, draft), priority: priorityOf(at(r, pr)),
        original: raw(pick(t, /original wording/i)), problem: at(r, pick(t, /identified problem/i, /open question/i)),
        replacement: raw(pick(t, /proposed replacement/i, /proposed editorial/i)), evidence: raw(pick(t, /supporting evidence/i, /proposed editorial/i)),
        status: at(r, pick(t, /verification status/i, /access barrier/i)),
      });
    }
  }
  return out;
}

/** Outstanding evidence, keyed by the master ID each row names. */
export function readOutstanding(tables) {
  const out = [];
  for (const t of tables) {
    if (!/^out-id$/i.test(t.header[0])) continue;
    for (const r of t.rows) {
      const written = clean(r[1]), base = written.match(/^([A-Z0-9]+)-M/)?.[1] ?? "", nums = [...written.matchAll(/M(\d+)/g)].map((m) => Number(m[1]));
      const ids = /–/.test(written) && nums.length === 2 ? Array.from({ length: nums[1] - nums[0] + 1 }, (_, i) => nums[0] + i) : nums;
      out.push({ id: code(r[0]), masterIds: ids.map((n) => `${base}-M${String(n).padStart(3, "0")}`), target: clean(r[3]), why: clean(r[4]), action: clean(r[5]), priority: priorityOf(clean(r[6])) });
    }
  }
  return out;
}

export function readFindings(tables) {
  return tables.filter((t) => /^finding id$/i.test(t.header[0])).flatMap((t) => t.rows.map((r) => ({ id: code(r[0]), draft: clean(r[1]), finding: clean(r[2]), evidence: clean(r[3]), urls: urlsIn(r[3]) })));
}

/** The words a register quotes, without its own marks, so they can be looked for in the chapter. */
export const quoted = (raw) => {
  const inner = [...String(raw).matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()).filter((s) => s.length > 5);
  return inner.length ? inner : [clean(raw)].filter((s) => s.length > 5);
};

/** The chapter with its marks and extra spaces taken out, and where each kept letter stands. Many passages share one chapter, so the last few are kept. */
const flattened = new Map();
function flatten(markdown) {
  const held = flattened.get(markdown);
  if (held) return held;
  const map = [], out = [];
  let last = "";
  for (let i = 0; i < markdown.length; i += 1) {
    const ch = markdown[i];
    if (ch === "*" || ch === "`") continue;
    const norm = /\s/.test(ch) ? " " : ch === "’" || ch === "‘" ? "'" : ch === "“" || ch === "”" ? '"' : ch;
    if (norm === " " && last === " ") continue;
    out.push(norm); map.push(i); last = norm;
  }
  if (flattened.size > 11) flattened.delete(flattened.keys().next().value);
  const made = { flat: out.join(""), map };
  flattened.set(markdown, made);
  return made;
}

/** Where a quoted passage stands in the chapter. Marks and spacing are ignored; the words must match exactly. */
export function locatePassage(markdown, wanted) {
  const { flat, map } = flatten(markdown);
  const needle = wanted.replace(/\*|`/g, "").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
  if (needle.length < 6) return { count: 0, start: -1, end: -1 };
  let count = 0, start = -1, end = -1;
  for (let i = flat.indexOf(needle); i !== -1; i = flat.indexOf(needle, i + needle.length)) {
    count += 1;
    if (count === 1) { start = map[i]; end = map[i + needle.length - 1] + 1; }
  }
  return { count, start, end };
}
