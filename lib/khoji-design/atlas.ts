import type { CanonicalEntity } from "@/lib/knowledge/schema";

export type PlaceClass = "documented" | "tradition" | "disputed" | "event";
/** How a place is tied to the story. The register's own words decide; a disputed position always counts as disputed. */
export function placeClass(e: Pick<CanonicalEntity, "tags" | "evidenceClassification" | "coordinates" | "id">): PlaceClass {
  if (e.tags.includes("parallel-world-history")) return "event";
  if (e.tags.includes("assoc-disputed") || e.coordinates?.precision === "disputed_location" || e.coordinates?.precision === "symbolic_geography" || e.evidenceClassification === "disputed") return "disputed";
  if (e.tags.includes("assoc-tradition") || e.tags.includes("udasi-research")) return "tradition";
  return "documented";
}
export const PLACE_CLASSES: { id: PlaceClass; label: string; help: string }[] = [
  { id: "documented", label: "Documented place", help: "The place itself is well documented. This says nothing about a visit." },
  { id: "tradition", label: "Journey by tradition", help: "Linked to Guru Nanak Dev Ji’s journeys by Janamsakhi or local tradition." },
  { id: "disputed", label: "Disputed", help: "The place, or its link to the journeys, is disputed or unverified." },
  { id: "event", label: "World event", help: "Something that happened elsewhere in the same years." },
];

// Miller's projection: familiar shapes, without Mercator's huge north.
const RAD = Math.PI / 180;
export const WORLD_WIDTH = 1000;
export const project = (lon: number, lat: number): [number, number] => [((lon + 180) / 360) * WORLD_WIDTH, (WORLD_WIDTH / (2 * Math.PI)) * (2.0 - 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * Math.max(-85, Math.min(85, lat)) * RAD)))];
export const unproject = (x: number, y: number): [number, number] => [(x / WORLD_WIDTH) * 360 - 180, ((Math.atan(Math.exp((2.0 - (y * 2 * Math.PI) / WORLD_WIDTH) / 1.25)) - Math.PI / 4) / 0.4) / RAD];
export const TOP = project(0, 80)[1], BOTTOM = project(0, -57)[1];
