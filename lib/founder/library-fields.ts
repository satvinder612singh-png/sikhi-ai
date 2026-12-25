/** The details of a library record that the Founder edits. The licence and scan permissions keep their own review. */
import type { CollectionField } from "@/lib/collections";
import { LIBRARY_CATEGORIES, SOURCE_KIND_LABELS } from "@/lib/puratan-library";

export type LibraryField = CollectionField & { max: number };
export const LIBRARY_FIELDS: LibraryField[] = [
  { key: "title_english", label: "Title", max: 220, kind: "line", required: true },
  { key: "title_gurmukhi", label: "Title in Gurmukhi", max: 220, kind: "line" },
  { key: "author", label: "Author", max: 180, kind: "line", required: true },
  { key: "category", label: "Category", max: 80, kind: "choice", options: LIBRARY_CATEGORIES.map((c) => [c, c]) },
  { key: "source_kind", label: "Kind of source", max: 40, kind: "choice", options: Object.entries(SOURCE_KIND_LABELS) },
  { key: "composition_date", label: "When it was written", max: 120, kind: "line" },
  { key: "edition_publication_date", label: "Edition or year of publication", max: 120, kind: "line" },
  { key: "publisher", label: "Publisher", max: 180, kind: "line" },
  { key: "language_script", label: "Language and script", max: 140, kind: "line" },
  { key: "manuscript_archive_ref", label: "Archive reference", max: 220, kind: "line" },
  { key: "source_url", label: "Where it can be read", max: 2000, kind: "link" },
  { key: "summary", label: "Summary", max: 1200, kind: "text", required: true },
  { key: "historical_context", label: "Historical background", max: 1500, kind: "text" },
  { key: "scholarly_notes", label: "Notes", max: 1500, kind: "text" },
  { key: "disputed_notes", label: "What is disputed", max: 1500, kind: "text" },
];
export type LibraryDetails = Record<string, string>;
export type LibraryListItem = { id: string; title: string; author: string; category: string; status: "approved" | "pending_review" | "hidden"; reviewed: boolean; waiting: boolean; updated_at: string };
export type LibraryVersion = { id: string; at: string; note: string };
export type OpenLibraryRecord = { id: string; slug: string; status: LibraryListItem["status"]; reviewed: boolean; stamp: string; details: LibraryDetails; versions: LibraryVersion[] };
