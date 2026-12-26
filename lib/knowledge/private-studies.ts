import "server-only";

import fs from "node:fs";
import path from "node:path";
import { privateCorpusDir } from "@/lib/knowledge/editorial-state";
import type { StudyJourney } from "@/lib/knowledge/schema";

/**
 * Journeys, population counts and the plan of the economics page. They live in `studies/` in the private research, so
 * no research text or figure is in the site's code. A missing or damaged file only leaves that page empty.
 */
export interface PopulationPoint { year: number; value: number; share?: number; checked: "official" | "quoted"; other?: number; note?: string; sources: { title: string; url: string }[] }
export interface PopulationPlace { id: string; name: string; note: string; breakAfter?: number; points: PopulationPoint[] }
export interface EconomicsPlan { documentSlug: string; earlierSlug?: string; groups: { title: string; claims: string[]; caution?: boolean }[] }

const read = (name: string): Record<string, unknown> | null => { try { return JSON.parse(fs.readFileSync(path.join(privateCorpusDir(), "studies", `${name}.json`), "utf8")); } catch { return null; } };
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const isLink = (u: unknown) => typeof u === "string" && /^https:\/\//.test(u);

export const readJourneys = (): StudyJourney[] => list<StudyJourney>(read("journeys")?.journeys).filter((j) => j?.id && j.name && (j.standing === "tradition" || j.standing === "disputed") && Array.isArray(j.stops));
/** A count without a source that can be opened is left out. */
export const readPopulation = (): PopulationPlace[] =>
  list<PopulationPlace>(read("population")?.places).map((p) => ({ ...p, points: list<PopulationPoint>(p.points).filter((x) => Number.isFinite(x.year) && x.value > 0 && x.sources?.some((s) => isLink(s.url))).map((x) => ({ ...x, sources: x.sources.filter((s) => isLink(s.url)) })).sort((a, b) => a.year - b.year) })).filter((p) => p.points.length);
export const readEconomicsPlan = (): EconomicsPlan | null => { const p = read("economics") as unknown as EconomicsPlan | null; return p?.documentSlug && Array.isArray(p.groups) ? p : null; };
