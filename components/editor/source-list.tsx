"use client";

import { useState } from "react";
import { CITATION_TYPE_LABELS, formatCitationHarvard, type CitationSourceType, type StructuredCitation } from "@/lib/citations";

const KINDS: [CitationSourceType, string][] = [["academic_book", "Book"], ["journal_article", "Article or paper"], ["puratan_granth", "Puratan Granth"], ["manuscript", "Manuscript or Bir"], ["historical_archive", "Archive or website"], ["gurbani", "Gurbani"]];
const FIELDS: [keyof StructuredCitation, string, string][] = [["title", "Title", ""], ["author", "Author or editor", ""], ["year", "Year", ""], ["publisher", "Publisher, journal or archive", ""], ["page", "Page or folio", ""], ["url", "Web address", "https://…"]];
const BLANK = { type: "academic_book" as CitationSourceType, title: "", author: "", year: "", publisher: "", page: "", ang: "", url: "" };
type Form = typeof BLANK;

/** The sources of an article. Nothing here is marked as checked: that is a separate decision when publishing. */
export function SourceList({ sources, onChange, onCite }: { sources: StructuredCitation[]; onChange: (next: StructuredCitation[]) => void; onCite: (source: StructuredCitation) => void }) {
  const [editing, setEditing] = useState<string | null>(null), [form, setForm] = useState<Form>(BLANK), [all, setAll] = useState(false);
  const open = (s?: StructuredCitation) => { setForm(s ? { type: s.type, title: s.title, author: s.author ?? "", year: s.year ?? "", publisher: s.publisher ?? "", page: s.page ?? "", ang: s.ang ? String(s.ang) : "", url: s.url ?? "" } : BLANK); setEditing(s?.id ?? "new"); };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const old = sources.find((s) => s.id === editing), ang = Number(form.ang);
    const next: StructuredCitation = { ...old, id: old?.id ?? `src_${crypto.randomUUID().slice(0, 8)}`, type: form.type, title: form.title.trim(), author: form.author.trim() || null, year: form.year.trim() || null, publisher: form.publisher.trim() || null, page: form.page.trim() || null, ang: Number.isInteger(ang) && ang > 0 ? ang : null, url: form.url.trim() || null };
    onChange(old ? sources.map((s) => (s.id === old.id ? next : s)) : [...sources, next]);
    setEditing(null);
  };
  const shown = all ? sources : sources.slice(0, 6);
  const input = (key: keyof Form, label: string, hint = "") => <label key={key}>{label}<input value={form[key]} placeholder={hint} required={key === "title"} type={key === "url" ? "url" : "text"} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>;
  const editor = (
    <form className="fa-source-form" onSubmit={save}>
      <label>Kind<select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as CitationSourceType })}>{KINDS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></label>
      {FIELDS.map(([key, label, hint]) => input(key as keyof Form, label, hint))}{form.type === "gurbani" && input("ang", "Ang")}
      <div className="fa-row"><button type="submit" className="fa-primary">{editing === "new" ? "Add source" : "Save source"}</button><button type="button" onClick={() => setEditing(null)}>Cancel</button></div>
    </form>
  );
  return (
    <div className="fa-sources">
      <ol>{shown.map((s) => editing === s.id ? <li key={s.id}>{editor}</li> : (
        <li key={s.id}><p title={CITATION_TYPE_LABELS[s.type]}>{formatCitationHarvard(s)}</p>
          <div className="fa-row fa-small"><button type="button" onClick={() => onCite(s)}>Cite in text</button><button type="button" onClick={() => open(s)}>Edit</button><button type="button" onClick={() => onChange(sources.filter((x) => x.id !== s.id))}>Remove</button></div></li>
      ))}</ol>
      {sources.length > 6 && <button type="button" className="fa-link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${sources.length} sources`}</button>}
      {editing === "new" ? editor : <button type="button" onClick={() => open()}>Add a source</button>}
    </div>
  );
}
