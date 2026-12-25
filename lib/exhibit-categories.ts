/** The groups used on the exhibitions page. Kept apart from the exhibits, so a page can use one without the other. */
export type HeritageExhibitCategory =
  | "all"
  | "manuscript"
  | "painting"
  | "photography"
  | "instrument"
  | "architecture"
  | "literature";

export const HERITAGE_EXHIBIT_CATEGORIES: {
  id: HeritageExhibitCategory;
  label: string;
}[] = [
  { id: "all", label: "All Exhibits" },
  { id: "manuscript", label: "Puratan Manuscripts" },
  { id: "painting", label: "Historical Paintings" },
  { id: "photography", label: "Historical Photography" },
  { id: "instrument", label: "Traditional Instruments" },
  { id: "architecture", label: "Architecture" },
  { id: "literature", label: "Literature & Artefacts" },
];
