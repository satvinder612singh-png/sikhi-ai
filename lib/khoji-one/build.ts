import type { Debate, Entry } from "@/lib/gurus/types";
import type { KnowledgeDataset } from "@/lib/knowledge/schema";
import { CITED, CLASS_CON, guruBySlug, GURU_OF, GURUS, KIND_OF, LINKED, MANUSCRIPTS, NAME, ORDER, SAME, TOPICS, TREATS, WORLD_TRACKS } from "./curated";
import { fold as foldText, mainWords as mainWordsOf, once } from "./text";
import { type Con, type Detail, type Edge, type Ev, type Kind, type LinkType, linkKey, LINKS, type Network, type Node, type TrackId } from "./types";
const fold = once(foldText), mainWords = once(mainWordsOf);

/** What the Founder has changed on the desk. The records themselves stay as they were; these are laid over them. */
export type Patch = { label?: string; pa?: string; sum?: string; date?: string; y0?: number | null; y1?: number | null; lat?: number | null; lon?: number | null; prec?: string; ev?: Ev[]; text?: string; source?: string; /** What the position stands for today and in the years of the research. */ about?: string };
export type Changes = {
  patch?: Record<string, Patch>; hidden?: string[]; /** Records the Founder added or imported. */ added?: { node: Node; text?: string; source?: string; facts?: [string, string][]; open?: boolean }[];
  merges?: [keep: string, gone: string][]; links?: (Edge & { id: string })[]; /** Links switched off. */ cut?: string[];
};
export type Seen = { e: Entry; draft?: boolean; /** Not public yet. */ priv?: boolean; hid?: boolean };
export type Input = { data: KnowledgeDataset; entries: Seen[]; debates?: Debate[]; changes?: Changes; /** The Founder also gets what is hidden, marked as such. */ founder?: boolean };

const CLASS_EV: Record<string, Ev | null> = { contemporary_evidence: "E1", later_historical_evidence: "E4", traditional_account: "E5", scholarly_interpretation: "E6", disputed: "E7", unverified: null };
const evs = (s?: string) => { const m = [...new Set((s ?? "").match(/E[1-8]/g) ?? [])] as Ev[]; return m.length ? m : undefined; };
const plain = (s: string) => s.replace(/\*+/g, "").replace(/\s+/g, " ").trim();
const short = (s: string, n = 260) => { const t = plain(s); if (t.length <= n) return t; const cut = t.slice(0, n), at = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; ")); return at > n * 0.5 ? cut.slice(0, at + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`; };
const km = (a: Node, b: Node) => Math.hypot((a.lat! - b.lat!) * 111, (a.lon! - b.lon!) * 111 * Math.cos((a.lat! * Math.PI) / 180));

function kindOfEntity(id: string, kind: string): Kind {
  if (KIND_OF[id]) return KIND_OF[id];
  if (id.startsWith("gurbani-")) return "gurbani"; if (id.startsWith("community-")) return "community"; if (id.startsWith("polity-")) return "power"; if (id.startsWith("world-ev-")) return "world"; if (id.startsWith("world-region-")) return "period"; if (id.startsWith("work-")) return "work"; if (id.startsWith("event-") || id.startsWith("hist-")) return "event";
  return ({ guru: "guru", person: "person", place: "place", site: "place", event: "event", period: "period", work: "work", concept: "teaching", term: "teaching", exhibition: "work", publication: "work" } as Record<string, Kind>)[kind] ?? "teaching";
}
const connection = (s: string | undefined): Con | undefined => (!s ? undefined : /coincidence/i.test(s) ? "same" : /possible/i.test(s) ? "possible" : /linked|main life|later than his life/i.test(s) ? "documented" : undefined);
function tracksOf(e: Entry, title: string): TrackId[] {
  const own = WORLD_TRACKS[e.id]; if (own) return own; const out = new Set<TrackId>();
  if (e.con === "life" || /\b(Guru|Bhai|Mata|Bibi) /.test(title)) out.add("sikh");
  if (e.con === "region") { if (/Punjab|Lahore|Multan|Khadur|Goindwal|Sirhind|Kalanaur|Pakpattan|Khokhar/.test(title)) out.add("punjab"); if (/Babur|Humayun|Akbar|Sher Shah|Lodi|Afghan|Mughal|Suri|Niazi/.test(title)) out.add("mughal"); if (!out.size) out.add("india"); }
  return [...out];
}
/** Chapters of a batch: a record goes with the chapters that name it, or with the one its kind belongs to. */
const HOME: Record<string, string> = { "04story": "F012-B04B", "04person": "F012-B04A", "05story": "F012-B05G", "05person": "F012-B05E", "05place": "F012-B05C", "05event": "F012-B05F" };

export function buildNetwork(input: Input): Network & { origin: Map<string, string[]> } {
  const { data, entries, changes = {}, founder = false } = input, raw = new Map<string, Node>(), hidden = new Set(changes.hidden ?? []);
  const put = (n: Node) => { if (hidden.has(n.id)) { if (!founder) return; n.hid = true; } raw.set(n.id, n); };

  /* 1. Records */
  for (const g of GURUS) put({ id: g.id, kind: "guru", label: g.label, pa: g.pa, alt: g.alt, sum: g.sum, ...(g.y0 ? { y0: g.y0 } : {}), ...(g.y1 ? { y1: g.y1 } : {}), date: g.y1 ? `${g.y0}–${g.y1}${g.guru ? `. Guru ${g.guru}` : ""}` : `Guru ${g.guru}`, g: [g.id], href: `/khoji/gurus/${g.slug}` });
  const world = new Map(data.parallelWorldHistory.map((w) => [w.id, w]));
  for (const e of data.entities) {
    if (raw.has(e.id) || (e.kind === "publication" && e.id.startsWith("doc-"))) continue;
    const kind = kindOfEntity(e.id, e.kind), w = kind === "world" ? world.get(e.id.replace("world-ev-", "")) : undefined, ev = kind === "gurbani" ? "E2" : CLASS_EV[e.evidenceClassification], later = e.topicId === "later" || e.topicId === "centre";
    const sum = w ? w.summary : /^Named in /.test(e.summary) ? "" : e.summary.replace(/\s*Association as recorded:[\s\S]*$/, "");
    put({
      id: e.id, kind, label: plain(e.label), ...(e.labelPa ? { pa: e.labelPa } : {}), ...(e.aliases.length ? { alt: e.aliases } : {}), ...(sum ? { sum: short(sum) } : {}), ...(e.startYear !== null ? { y0: e.startYear } : {}), ...(e.endYear !== null && e.endYear !== e.startYear ? { y1: e.endYear } : {}), ...(w?.yearLabel || e.eraOrDate ? { date: w?.yearLabel ?? e.eraOrDate! } : {}),
      ...(e.coordinates ? { lat: e.coordinates.lat, lon: e.coordinates.lon, prec: e.coordinates.precision, ...(e.coordinates.modernName ?? e.modernSiteName ? { modern: (e.coordinates.modernName ?? e.modernSiteName)! } : {}) } : {}), ...(w ? { con: CLASS_CON[w.parallelClass], tr: WORLD_TRACKS[w.id.slice(-4)] ?? [] } : WORLD_TRACKS[e.id] ? { tr: WORLD_TRACKS[e.id] } : kind === "event" ? { tr: ["sikh"] } : {}),
      ...(ev ? { ev: [ev] } : {}), ...(GURU_OF[e.id] ? { g: GURU_OF[e.id] } : !later && kind !== "world" && kind !== "period" ? { g: ["guru-nanak"] } : {}), ...(e.verificationStatus === "verified" ? {} : { draft: true as const }),
    });
  }
  // World events that have no record of their own in the graph yet.
  for (const w of data.parallelWorldHistory) if (!raw.has(`world-ev-${w.id}`)) put({ id: `world-ev-${w.id}`, kind: "world", label: plain(w.title), sum: short(w.summary), ...(w.startYear !== null ? { y0: w.startYear } : {}), ...(w.endYear !== null && w.endYear !== w.startYear ? { y1: w.endYear! } : {}), date: w.yearLabel, ...(w.coordinates ? { lat: w.coordinates.lat, lon: w.coordinates.lon, prec: w.coordinates.precision } : {}), con: CLASS_CON[w.parallelClass], tr: WORLD_TRACKS[w.id.slice(-4)] ?? ({ europe: ["europe"], africa: ["africa"], americas: ["americas"], "punjab-south-asia": ["india"], "middle-east-central-asia": ["mideast"], "east-southeast-asia": ["china"] } as Record<string, TrackId[]>)[w.region], ev: ["E6"], draft: true });
  for (const d of data.documents) if (!d.registerOnly && !d.isAudit) put({ id: `doc-${d.slug}`, kind: "chapter", label: d.slug === "parallel-world-history-1469-1539" ? "World events during Guru Nanak Dev Ji’s life, 1469–1539" : d.slug === "parallel-world-history-and-chronology" ? "Dating world events, 1400–1550 · Chronology and evidence" : d.title, ...(d.summary ? { sum: short(d.summary) } : {}), g: ["guru-nanak"], href: `/khoji/research/${d.slug}`, draft: true });
  for (const j of data.journeys ?? []) put({ id: `journey-${j.id}`, kind: "journey", label: j.name, ...(j.namePa ? { pa: j.namePa } : {}), sum: short(j.caution), ev: [j.standing === "tradition" ? "E5" : "E7"], g: ["guru-nanak"], draft: true });

  const mine = new Map<string, Seen>();
  for (const s of entries) {
    const { e } = s, g = guruBySlug(e.guru)?.id, f = Object.fromEntries(e.f), kind = ({ chapter: "chapter", story: "sakhi", person: "person", place: "place", event: e.con === "world" ? "world" : "event", gurbani: "gurbani", source: "work" } as Record<string, Kind>)[e.kind];
    if (!g || !kind || (!founder && (s.priv || s.hid))) continue;
    mine.set(e.id, s);
    const about = e.kind === "gurbani" ? f["Plain sense"] : e.kind === "story" ? e.text : e.kind === "chapter" ? f["In short"] : e.kind === "source" ? f.Reference : f["What happened"] ?? f["Why it matters"] ?? ([f.Who, f.About].filter(Boolean).join(". ") || undefined);
    put({
      id: e.id, kind, label: plain(e.kind === "gurbani" ? `Ang ${f.Ang ?? ""}: ${e.title}` : e.title), ...(e.kind === "gurbani" ? { pa: e.title } : {}), ...(about ? { sum: short(about) } : {}), ...(e.y !== undefined ? { y0: e.y } : {}), ...(e.date ? { date: e.date } : {}), ...(e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lon: e.lon, prec: "approximate" } : {}),
      ...(evs(e.ev) ? { ev: evs(e.ev) } : {}), g: kind === "world" ? [] : GURU_OF[e.id] ?? [g], ...(e.kind === "event" ? { tr: tracksOf(e, e.title), ...(connection(f.Connection) && e.con === "world" ? { con: connection(f.Connection) } : {}) } : {}), href: `/gurus/${e.guru}/${e.id}`, ...(s.draft || s.priv ? { draft: true as const } : {}), ...(s.priv ? { priv: true as const } : {}), ...(s.hid ? { hid: true as const } : {}),
    });
  }
  for (const a of changes.added ?? []) if (a.open || founder) put({ ...a.node, ...(a.open ? {} : { priv: true as const }), draft: true });
  for (const [id, p] of Object.entries(changes.patch ?? {})) { const n = raw.get(id); if (!n) continue; const { text: _t, source: _s, about: _a, ...set } = p; for (const [k, v] of Object.entries(set)) { if (v === null || v === "") delete (n as Record<string, unknown>)[k]; else if (v !== undefined) (n as Record<string, unknown>)[k] = v; } }

  /* 2. One record for one person, place or event. A hidden record is never named, not even by its number. */
  const group = new Map<string, string[]>(), join = (ids: string[]) => { const all = [...new Set(ids.flatMap((i) => group.get(i) ?? [i]))]; for (const i of all) group.set(i, all); };
  for (const s of SAME) join(s); for (const [keep, gone] of changes.merges ?? []) join([keep, gone]);
  const was: Record<string, string> = {}, nodes = new Map<string, Node>(), origin = new Map<string, string[]>();
  for (const [id, n] of raw) {
    if (was[id]) continue;
    const set = (group.get(id) ?? [id]).filter((i) => raw.has(i)), keep = raw.get(set[0])!, out: Node = { ...keep }, alt = new Set(keep.alt ?? []), g = new Set(keep.g ?? []), tr = new Set(keep.tr ?? []);
    for (const i of set.slice(1)) { const m = raw.get(i)!; was[i] = set[0]; if (fold(m.label) !== fold(out.label)) alt.add(m.label); m.alt?.forEach((x) => alt.add(x)); m.g?.forEach((x) => g.add(x)); m.tr?.forEach((x) => tr.add(x)); for (const k of ["pa", "sum", "y0", "y1", "date", "lat", "lon", "prec", "modern", "ev", "con", "href"] as const) if (out[k] === undefined && m[k] !== undefined && !(k === "lon" && keep.lat !== undefined)) (out as Record<string, unknown>)[k] = m[k]; if (!m.priv) delete out.priv; if (!m.hid) delete out.hid; if (m.draft) out.draft = true; }
    if (NAME[set[0]] && !changes.patch?.[set[0]]?.label) { if (out.label !== NAME[set[0]]) alt.add(out.label); out.label = NAME[set[0]]; }
    for (const x of alt) if (/°|District|\d{4} CE$/.test(x) || x === out.label) alt.delete(x);
    if (alt.size) out.alt = [...alt].slice(0, 12); if (g.size) out.g = ORDER.filter((x) => g.has(x)); else delete out.g; if (tr.size) out.tr = [...tr];
    if (out.kind === "guru") { delete out.ev; delete out.draft; delete out.priv; out.g = [out.id]; }
    nodes.set(set[0], out); origin.set(set[0], set); was[set[0]] = set[0]; void n;
  }
  const at = (id: string): string | null => was[id] ?? (() => { const s = group.get(id)?.find((i) => was[i]); return s ? was[s] : null; })();

  /* 3. Links */
  const links = new Map<string, Edge>(), cut = new Set(changes.cut ?? []);
  const link = (a0: string, t: LinkType, b0: string, more: Partial<Edge> = {}) => {
    const a = at(a0), b = at(b0); if (!a || !b || a === b) return; const e: Edge = { a, b, t, ...more }, key = linkKey(e); if (cut.has(key)) return;
    const back = links.get(linkKey({ a: b, b: a, t })), old = links.get(key); if (back && LINKS[t][0] === LINKS[t][1]) return; if (old && (!old.auto || more.auto)) return; links.set(key, e);
  };
  for (const [a, t, b, ev, src, say] of LINKED) link(a, t, b, { ev, src, ...(say ? { say } : {}) });
  const TYPE: Record<string, LinkType> = { "born-at": "born", "lived-at": "lived", founded: "founded", "visited-tradition": "visited", "taught-about": "related", "defined-in": "discusses", "contemporary-with": "same_time", "associated-with": "related", "commemorated-by": "related", "related-idea": "related", "succeeded-by": "succeeded" };
  for (const r of data.relations) {
    const ev = CLASS_EV[r.evidenceClassification], more: Partial<Edge> = { ...(ev ? { ev: [ev] } : {}), ...(r.evidenceClassification === "disputed" ? { dis: true as const } : {}) }, A = at(r.sourceId), B = at(r.targetId); if (!A || !B) continue;
    const ka = nodes.get(A)!.kind, kb = nodes.get(B)!.kind, say = r.label && !/^(studied in this chapter|documented place in this chapter|cited in the chapter|Udasi research|Himalayan research)/.test(r.label) ? { say: r.label } : {};
    if (r.relation === "cited-in") link(B, "cites", A, more);
    else if (r.relation === "documented-in" || kb === "chapter" || ka === "chapter") { if (ka === "chapter") link(A, "discusses", B, more); else if (kb === "chapter") link(B, "discusses", A, more); else link(A, "related", B, { ...more, ...say }); }
    else { const t = TYPE[r.relation] ?? "related"; if (t === "visited") link(A, kb === "place" ? "visited" : kb === "person" ? "met" : "related", B, { ...more, ...(kb === "place" ? {} : say) }); else link(A, t, B, { ...more, ...(["related", "founded", "same_time"].includes(t) ? say : {}) }); }
  }
  for (const e of data.entities) for (const s of e.documentSlugs) if (e.id !== "guru-nanak") link(`doc-${s}`, "discusses", e.id, { auto: true });
  for (const j of data.journeys ?? []) { link(`journey-${j.id}`, "related", "guru-nanak", { ev: [j.standing === "tradition" ? "E5" : "E7"], say: "is a telling of the travels of", ...(j.standing === "disputed" ? { dis: true as const } : {}) }); j.stops.forEach((s) => link(`journey-${j.id}`, "stop", s.id, { ev: ["E5"], ...(j.standing === "disputed" ? { dis: true as const } : {}) })); }

  const all = [...nodes.values()], places = all.filter((n) => n.kind === "place" && n.lat !== undefined), chapters = [...mine.values()].filter((s) => s.e.kind === "chapter"), works = [...mine.values()].filter((s) => s.e.kind === "source").map((s) => [plain(s.e.title), s.e.id] as const).sort((a, b) => b[0].length - a[0].length);
  // Names that can only mean one person or place. They are used to see which records name each other.
  const names = new Map<string, string | null>(), say = (name: string, id: string) => { const k = name.trim(); if (k.length < 4) return; names.set(k, names.has(k) && names.get(k) !== id ? null : id); };
  for (const n of all) if (["guru", "person", "place"].includes(n.kind)) for (const l of [n.label, ...(n.kind === "guru" ? n.alt ?? [] : [])]) { const base = l.replace(/^Sri /, "").replace(/\s*[(/,—].*$/, ""); if (/ (and|&) /.test(base)) continue; say(base, n.id); if (n.kind !== "guru") { const bare = base.replace(/^(Bhai|Bibi|Baba|Mata|Mai) /, "").replace(/ (Ji|Sahib)$/g, ""); if (/^(Akbar|Humayun|Babur|Goindwal|Khadur|Kartarpur|Basarke|Lahore|Hardwar|Kurukshetra|Jwalamukhi|Dalla|Amritsar)$/.test(bare) || bare.includes(" ")) say(bare, n.id); } }
  const list = [...names].filter((x): x is [string, string] => Boolean(x[1])).sort((a, b) => b[0].length - a[0].length);
  const finds = list.map(([name, id]) => [name, new RegExp(`(?<![A-Za-z])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z])`, "g"), id] as const);
  const named = (text: string) => { const out = new Set<string>(); let t = ` ${text} `; for (const [name, re, id] of finds) if (t.includes(name)) { const next = t.replace(re, " · "); if (next !== t) { out.add(id); t = next; } } return out; };
  for (const s of mine.values()) {
    const { e } = s, f = Object.fromEntries(e.f), me = e.id;
    if (e.kind !== "chapter") {
      const same = chapters.filter((c) => c.e.guru === e.guru && c.e.batch === e.batch), key = mainWords(e.title).slice(0, 2), by = same.filter((c) => { const t = fold(c.e.text ?? ""); return key.length > 0 && key.every((w) => t.includes(w)); });
      const chosen = by.length && by.length < 3 ? by : same.filter((c) => c.e.id === HOME[e.batch + e.kind]); for (const c of chosen.length ? chosen : same.slice(0, 1)) link(c.e.id, "discusses", me);
    }
    if (e.kind === "gurbani") for (const id of named(f.By ?? "")) if (nodes.get(id)?.kind === "guru") link(me, "by", id, { ev: ["E2"], src: `Sri Guru Granth Sahib Ji, Ang ${f.Ang ?? ""}` });
    if (f.Source) for (const part of plain(f.Source).split(";").map((x) => x.trim())) { const w = works.find(([t]) => part === t || part.startsWith(t)); if (w) link(me, "cites", w[1]); }
    if (e.kind === "event" && f["Shown on the map at"]) { const here = nodes.get(was[me]), words = mainWords(f["Shown on the map at"]), p = here?.lat === undefined ? undefined : places.find((q) => km(here, q) < 2.5 && [q.label, ...(q.alt ?? [])].some((l) => mainWords(l).some((w) => words.includes(w)))); if (p) link(me, "at", p.id, { ...(evs(e.ev) ? { ev: evs(e.ev) } : {}), src: `Shown there by the chapter` }); }
    if (e.kind === "story" || e.kind === "event" || e.kind === "person") for (const id of named([e.title, e.text ?? "", f["What happened"] ?? "", e.kind === "person" ? `${f.Who ?? ""} ${f.About ?? ""}` : ""].join(" "))) if (id !== was[me]) link(me, "mentions", id, { auto: true });
  }
  // A chapter that no person or place was filed under is linked with those it names more than once.
  const has = new Set([...links.values()].flatMap((l) => [[l.a, l.b], [l.b, l.a]]).filter(([c, x]) => nodes.get(c)?.kind === "chapter" && ["person", "place"].includes(nodes.get(x)?.kind ?? "")).map(([c, x]) => `${c}|${nodes.get(x)!.kind}`));
  const texts = [...data.documents.map((d) => [`doc-${d.slug}`, d.fullMarkdown ?? ""] as const), ...chapters.map((c) => [c.e.id, c.e.text ?? ""] as const)];
  for (const [id, text] of texts) { const lack = (["person", "place"] as const).filter((k) => !has.has(`${id}|${k}`)); if (!lack.length) continue; const t = text.replace(/[*_\\]/g, ""), n = new Map<string, number>(); for (const [name, re, to] of finds) { const k = nodes.get(to)?.kind; if (!lack.some((x) => x === k) || !t.includes(name)) continue; n.set(to, Math.max(n.get(to) ?? 0, t.match(re)?.length ?? 0)); } for (const [to] of [...n].filter(([, c]) => c > 1).sort((x, y) => y[1] - x[1]).slice(0, 14)) link(id, "mentions", to, { auto: true }); }
  for (const [c, l] of Object.entries(TREATS)) for (const i of l.split(" ")) link(c, "discusses", i, { auto: true });
  // Each chapter is linked with the books it names itself. The computer finds the names; the chapter’s own words decide.
  const books = [...mine.values()].filter((s) => s.e.kind === "source").map((s) => [s.e.id, plain(s.e.title)] as const).filter(([i, t]) => !CITED[i] && t.length > 7 && !/^(SikhiWiki|Wikipedia)/.test(t));
  const reads = (id: string, text: string) => { for (const [b, re] of Object.entries(CITED)) if (re.test(text)) link(id, "cites", b, { auto: true }); for (const [b, t] of books) if (text.includes(t)) link(id, "cites", b, { auto: true }); };
  for (const d of data.documents) reads(`doc-${d.slug}`, d.fullMarkdown ?? ""); for (const c of chapters) reads(c.e.id, (c.e.text ?? "").replace(/[*_\\]/g, ""));
  for (const s of entries) if (s.e.kind === "relation" && (founder || (!s.priv && !s.hid))) {
    const m = /^(.+?), ((?:grand)?(?:father|mother|son|daughter|nephew)[^A-Z]*?of(?: \([^)]*\))?|great-grandson of|married|brought to the Guru|chose as Guru|applied the tilak to|uncle of) (.+)$/.exec(plain(s.e.title)); if (!m) continue;
    const find = (x: string) => { const w = x.trim(), hit = [...named(w)][0]; if (hit) return hit; const k = mainWords(w).join(" "); return all.find((n) => n.kind === "person" && [n.label, ...(n.alt ?? [])].some((l) => mainWords(l).join(" ") === k || mainWords(l)[0] === k))?.id; }, a = find(m[1]), b = find(m[3]); if (!a || !b) continue;
    const src = Object.fromEntries(s.e.f).Source, more = { ...(evs(s.e.ev) ? { ev: evs(s.e.ev) } : {}), ...(src ? { src: plain(src) } : {}), id: s.e.id };
    if (/chose as Guru/.test(m[2])) { if (!links.has(linkKey({ a, b, t: "succeeded" }))) link(a, "succeeded", b, more); } else if (/brought|tilak/.test(m[2])) link(a, "met", b, { ...more, say: m[2] }); else link(a, "family", b, { ...more, say: /^married/.test(m[2]) ? "was married to" : `was ${/^great/.test(m[2]) ? "a" : "the"} ${m[2]}` });
  }
  for (const l of changes.links ?? []) { const { a, b, t, ...more } = l; if (LINKS[t]) link(a, t, b, more); }

  // A record that belongs to a Guru is always linked with that Guru, even before there is a chapter on him.
  const paired = new Set([...links.values()].map((e) => [e.a, e.b].sort().join("|")));
  for (const n of [...nodes.values()]) for (const g of n.g ?? []) if (g !== n.id && !(g in TOPICS && g !== "guru-granth-sahib") && !paired.has([g, n.id].sort().join("|"))) link(g, "related", n.id, { ...(n.ev ? { ev: n.ev } : {}) });
  // Where a link says more, the plain “names” link between the same two records is not needed.
  const told = new Set([...links.values()].filter((e) => !e.auto).map((e) => [e.a, e.b].sort().join("|"))); for (const [k, e] of links) if (e.auto && told.has([e.a, e.b].sort().join("|"))) links.delete(k);

  for (const i of MANUSCRIPTS) { const n = nodes.get(was[i] ?? i); if (n) n.ms = true; }
  /* 4. Topics. They only arrange what is there; a Guru without records has none. */
  for (const [guru, rules] of Object.entries(TOPICS)) {
    const G = nodes.get(guru); if (!G) continue;
    const own = [...nodes.values()].filter((n) => n.g?.includes(guru) && n.id !== guru && n.kind !== "topic"), family = new Set((rules.find((r) => r.id === "family")?.ids ?? "").split(" ").map(at));
    const texts = new Set((rules.find((r) => r.id === "manuscripts")?.ids ?? "").split(" ").map(at)), batch = (n: Node) => (origin.get(n.id) ?? []).map((i) => mine.get(i)?.e).find((e) => e && guruBySlug(e.guru)?.id === guru)?.batch;
    for (const r of rules) {
      const set = new Set<string>(); for (const d of (r.docs ?? "").split(" ").filter(Boolean)) { const i = at(`doc-${d}`) ?? at(d); if (i) set.add(i); } for (const i of (r.ids ?? "").split(" ").filter(Boolean)) { const x = at(i); if (x) set.add(x); }
      for (const n of own) { if (r.ms && n.ms) set.add(n.id); if (r.disputed && n.g?.[0] === guru && n.ev?.includes("E7")) set.add(n.id); if (r.kinds?.includes(n.kind) && !(r.id === "people" && family.has(n.id)) && !(r.id === "sources" && texts.has(n.id))) set.add(n.id); if (r.batches && batch(n) && r.batches.split(" ").includes(batch(n)!)) set.add(n.id); }
      if (r.ms) for (const e of links.values()) if (e.t === "cites" && nodes.get(e.b)?.ms && nodes.get(e.a)?.kind === "chapter" && nodes.get(e.a)!.g?.[0] === guru) set.add(e.b);
      if (r.id === "world") for (const n of nodes.values()) if (n.kind === "world" && n.y0 !== undefined && G.y1 !== undefined && n.y0 >= G.y0! && n.y0 <= G.y1) set.add(n.id);
      if (!set.size) continue;
      const id = `topic-${guru}-${r.id}`; nodes.set(id, { id, kind: "topic", label: r.label, g: [guru], sum: `${set.size} ${set.size === 1 ? "record" : "records"}` }); was[id] = id; origin.set(id, []);
      links.set(`${guru}|part|${id}`, { a: guru, b: id, t: "part" }); for (const x of set) if (x !== guru) links.set(`${id}|in|${x}`, { a: id, b: x, t: "in" });
    }
  }
  const held = new Set([...links.values()].filter((e) => e.t === "part").map((e) => e.a)); for (const g of GURUS) { const n = nodes.get(g.id); if (n && !held.has(g.id)) n.empty = true; }
  // Group only on the visitor projection. Never infer a reading from an incipit.
  const byText = new Map<string,string>();
  for (const [id,{e,priv,hid}] of mine) {
    const n = nodes.get(id);
    if (!n || priv || hid || n.priv || n.hid) continue;
    const f = Object.fromEntries(e.f);
    if (e.kind === "gurbani" && e.text && f.Ang && f.By) {
      const key = JSON.stringify([e.guru,f.Ang,f.By,e.text]);
      if (!byText.has(key)) byText.set(key,id);
      n.quoteGroup = byText.get(key);
    }
    if (e.kind === "chapter" && e.text) {
      const text = e.text.replaceAll("*","");
      n.bibliography = [...mine.values()].filter(({e:w}) => {
        if (w.kind !== "source") return false;
        const ref = Object.fromEntries(w.f).Reference, work = nodes.get(w.id);
        return work && !work.hid && !work.priv && ref && ref.length > 15 && text.includes(ref.replaceAll("*",""));
      }).map(w => w.e.id);
    }
  }
  const shown = new Set(nodes.keys()), gone = Object.fromEntries(Object.entries(was).filter(([a, b]) => a !== b));
  return {
    rev: "", gurus: ORDER, nodes: [...nodes.values()], edges: [...links.values()].filter((e) => shown.has(e.a) && shown.has(e.b)), was: gone, origin,
    routes: (data.atlasRoutes ?? []).map((r) => ({ id: r.id, name: r.name, kind: r.routeKind === "historical_trade_route" ? "trade" as const : r.confidence === "disputed_corridor" ? "disputed" as const : "journey" as const, y0: r.startYear, y1: r.endYear, note: r.uncertaintyNote, cite: r.citation, pts: r.waypoints.map((p) => [p.lat, p.lon, p.label] as [number, number, string]) })),
    regions: (data.historicalPolities ?? []).map((p) => ({ id: p.id, name: p.name, y0: p.startYear, y1: p.endYear, light: p.colorLight, dark: p.colorDark, note: `${p.summary} ${p.uncertaintyNote}`.trim(), poly: p.polygon })),
  };
}

/** Everything the panel shows about one record: each source’s own words, kept apart. */
export function detailOf(input: Input, net: ReturnType<typeof buildNetwork>, id0: string): Detail | null {
  const id = net.was[id0] ?? id0, node = net.nodes.find((n) => n.id === id); if (!node) return null;
  const out: Detail = { node, facts: [], sources: [], from: [] }, { data, entries, changes = {}, debates } = input, ents = new Map(data.entities.map((e) => [e.id, e])), seen = new Map(entries.map((s) => [s.e.id, s.e])), srcs = new Map(data.sources.map((s) => [s.id, s])), have = new Set<string>();
  const source = (title: string, url?: string | null, note?: string | null) => { const t = plain(title); if (!t || have.has(fold(t))) return; have.add(fold(t)); out.sources.push({ title: t, ...(url ? { url } : {}), ...(note ? { note } : {}) }); };
  const fact = (a: string, v: string) => { if (v && !out.facts.some(([x, y]) => x === a && y === v)) out.facts.push([a, plain(v)]); };
  for (const i of net.origin.get(id) ?? []) {
    const e = ents.get(i), x = seen.get(i), w = i.startsWith("world-ev-") ? data.parallelWorldHistory.find((p) => p.id === i.slice(9)) : undefined, patch = changes.patch?.[i];
    if (e) { const s = e.summary && !/^Named in /.test(e.summary) ? e.summary : ""; out.from.push({ id: i, title: plain(e.label), ...(s ? { words: plain(s) } : {}) }); if (e.coordinates?.uncertaintyNote) fact("About the position", e.coordinates.uncertaintyNote); for (const s2 of e.sourceIds) { const y = srcs.get(s2); if (y) source(y.title, y.url, y.locator); }
      for (const c of data.claims) if (c.entityIds.includes(i)) (out.claims ??= []).push({ say: c.assertion, ...(c.uncertaintyNote ? { note: c.uncertaintyNote } : {}) }); }
    if (w) { if (!e) out.from.push({ id: i, title: plain(w.title), words: plain(w.summary) }); if (w.disputeNote) fact("Still open", w.disputeNote); if (w.keyIndividuals?.length) fact("People", w.keyIndividuals.join(", ")); if (w.sourceNote && w.sourceNote !== w.disputeNote) source(w.sourceNote); }
    if (x) { const f = Object.fromEntries(x.f); out.from.push({ id: i, title: plain(x.title), ...(x.kind === "story" && x.text ? { words: plain(x.text) } : {}) }); if (x.kind === "gurbani" && x.text) out.text = x.text; for (const [a, v] of x.f) { if (a === "Source") plain(v).split(";").forEach((p) => source(p.trim())); else if (a === "Link") source(f.Reference ?? x.title, v, f["Opened?"]); else if (!["Reference", "Origin", "In short"].includes(a)) fact(a, v); } }
    if (patch?.source) source(patch.source); if (patch?.text) out.text = patch.text; if (patch?.about) fact("About the position", patch.about);
  }
  const added = changes.added?.find((a) => a.node.id === id); if (added) { out.from.push({ id, title: added.node.label }); if (added.text) out.text = added.text; if (added.source) source(added.source); added.facts?.forEach(([a, v]) => fact(a, v)); }
  const debate = debates?.find((d) => d.entry === id || net.edges.some((e) => e.a === d.entry && e.b === id && e.t === "discusses" && /birth/i.test(node.label) && /birth/i.test(d.label) && node.g?.includes("guru-amar-das"))) ?? (id === "guru-amar-das" ? debates?.[0] : undefined); if (debate && net.nodes.some((n) => n.id === debate.entry)) out.debate = debate;
  return out;
}
