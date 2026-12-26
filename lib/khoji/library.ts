/** Reading helpers shared by the graph, map, timeline and reader. Pure functions, no storage. */
import type { KhojiArticleRef, KhojiKind, KhojiLibrary, KhojiLink, KhojiRecord } from "./types";
import { KIND_ORDER } from "./types";

/**
 * Adds research entries to the published library. An entry about a subject that is already published is attached to it,
 * so a subject is one point in the graph and on the map, never two.
 */
export function mergeLibrary(base: KhojiLibrary, extra: KhojiLibrary): KhojiLibrary {
  const records = new Map(base.records.map((r) => [r.id, r]));
  const alias = new Map<string, string>();
  for (const r of extra.records) {
    const home = r.sameAs && records.has(r.sameAs) ? r.sameAs : records.has(r.id) ? r.id : null;
    if (home) {
      const old = records.get(home)!;
      alias.set(r.id, home);
      records.set(home, {
        ...old,
        aka: [...new Set([...(old.aka ?? []), r.title, ...(r.aka ?? [])])].filter((x) => x !== old.title),
        lat: old.lat ?? r.lat, lon: old.lon ?? r.lon, coordNote: old.coordNote ?? r.coordNote,
        yearStart: old.yearStart ?? r.yearStart, yearEnd: old.yearEnd ?? r.yearEnd, period: old.period ?? r.period,
        research: [...(old.research ?? []), r],
      });
    } else records.set(r.id, r);
  }
  const links = new Map(base.links.map((l) => [l.id, l]));
  for (const l of extra.links) {
    const from = alias.get(l.from) ?? l.from, to = alias.get(l.to) ?? l.to;
    if (from !== to && records.has(from) && records.has(to)) links.set(`x:${l.id}`, { ...l, id: `x:${l.id}`, from, to });
  }
  const sources = new Map([...base.sources, ...extra.sources].map((s) => [s.id, s]));
  const articles = new Map([...(base.articles ?? []), ...(extra.articles ?? [])].map((a) => [a.id, a]));
  return { records: [...records.values()], links: [...links.values()], sources: [...sources.values()], ...(articles.size ? { articles: [...articles.values()] } : {}) };
}

const normDocId = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Finds published articles linked to a Khoji entry by explicit entry ID or matching source document ID. */
export function articlesForRecord(record: KhojiRecord, articles: KhojiArticleRef[] = []): KhojiArticleRef[] {
  if (!articles.length) return [];
  const ids = new Set([record.id, record.sameAs, ...(record.research ?? []).map((r) => r.id)].filter(Boolean) as string[]);
  const docs = new Set([record.docId, ...(record.research ?? []).map((r) => r.docId)].map(normDocId).filter(Boolean));
  return articles.filter((a) => {
    if (a.khojiIds.some((id) => ids.has(id))) return true;
    const origin = normDocId(a.originDocId);
    return Boolean(origin && docs.has(origin));
  });
}

/** Dated Sikh-history entries in chronological reading order for Prev / Next navigation. */
export function chronologicalSequence(library: KhojiLibrary): KhojiRecord[] {
  return library.records
    .filter((r) => r.yearStart != null && r.kind !== "world" && (r.kind === "event" || r.kind === "journey" || r.kind === "place" || r.kind === "site"))
    .sort((a, b) => a.yearStart! - b.yearStart! || (a.kind === "event" ? -1 : 1) - (b.kind === "event" ? -1 : 1) || a.title.localeCompare(b.title));
}

export type Neighbour = { record: KhojiRecord; links: KhojiLink[] };

/** Everything directly connected to one record, grouped by kind and then by how well supported the link is. */
export function neighboursOf(library: KhojiLibrary, id: string): Neighbour[] {
  const byId = new Map(library.records.map((r) => [r.id, r]));
  const found = new Map<string, Neighbour>();
  for (const l of library.links) {
    const other = l.from === id ? l.to : l.to === id ? l.from : null;
    const record = other ? byId.get(other) : null;
    if (!record) continue;
    const entry = found.get(record.id) ?? { record, links: [] };
    entry.links.push(l);
    found.set(record.id, entry);
  }
  return [...found.values()].sort((a, b) =>
    KIND_ORDER.indexOf(a.record.kind) - KIND_ORDER.indexOf(b.record.kind) ||
    (a.record.yearStart ?? 9999) - (b.record.yearStart ?? 9999) || a.record.title.localeCompare(b.record.title));
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function searchLibrary(library: KhojiLibrary, query: string, kinds?: Set<KhojiKind>, limit = 30): KhojiRecord[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored: [number, KhojiRecord][] = [];
  for (const r of library.records) {
    if (kinds?.size && !kinds.has(r.kind)) continue;
    const title = fold(`${r.title} ${r.titlePa ?? ""}`), names = fold((r.aka ?? []).join(" ") + " " + (r.modern ?? ""));
    const rest = fold([r.summary, r.region, r.period, ...(r.research ?? []).map((x) => x.summary)].filter(Boolean).join(" "));
    let score = 0;
    for (const w of words) {
      const s = title.startsWith(w) ? 8 : title.includes(w) ? 6 : names.includes(w) ? 4 : rest.includes(w) ? 1 : 0;
      if (!s) { score = 0; break; }
      score += s;
    }
    if (score) scored.push([score, r]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].title.localeCompare(b[1].title)).slice(0, limit).map(([, r]) => r);
}

export type DateCertainty = "stated" | "approximate" | "differs" | "unknown";
export const DATE_CERTAINTY_LABEL: Record<DateCertainty, string> = {
  stated: "Date given in the sources", approximate: "Approximate date", differs: "Accounts give different dates", unknown: "No confirmed date",
};
export function dateCertainty(r: KhojiRecord): DateCertainty {
  const label = r.period ?? "";
  if (r.yearStart == null) return "unknown";
  if (/disput|differ|unverified|versus|\bvs\b| or \d/i.test(label) || r.evidence === "disputed" || /\b(founded in \d{4} or|differing birth|different dates)/i.test(r.note ?? "")) return "differs";
  if (/\bc\.|\bca\.|about|circa|early|late|traditional|window|approx/i.test(label)) return "approximate";
  return "stated";
}

export const spans = (r: KhojiRecord, from: number, to: number) =>
  r.yearStart != null && r.yearStart <= to && (r.yearEnd ?? r.yearStart) >= from;
