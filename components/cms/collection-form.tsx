"use client";

import { useState } from "react";
import { cleanValue, fieldValue, titleOf, type Collection, type CollectionField, type RecordValue } from "@/lib/collections";
import { messageOf, uploadPicture } from "@/components/founder/client";

type Row = Record<string, string>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The form for one entry. `original` is the entry as it ships with the site, so a field can go back to it. */
export function CollectionForm({ collection, entry, original, onSave, onCancel, children }: { collection: Collection; entry: Record<string, unknown> & { id: string }; original?: Record<string, unknown>; onSave: (values: Record<string, RecordValue | undefined>) => void; onCancel: () => void; children?: React.ReactNode }) {
  const [form, setForm] = useState<Record<string, RecordValue>>(() => Object.fromEntries(collection.fields.map((f) => [f.key, fieldValue(entry, f)])));
  const [problem, setProblem] = useState("");
  const set = (key: string, value: RecordValue) => setForm((now) => ({ ...now, [key]: value }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault(); setProblem("");
    const out: Record<string, RecordValue | undefined> = {};
    for (const field of collection.fields) {
      const now = form[field.key], before = fieldValue(entry, field);
      if (same(now, before)) continue;
      const value = cleanValue(field, now);
      if (value === undefined && now !== "") return setProblem(`Check “${field.label}”.`);
      if (field.required && (value === undefined || value === "" || (Array.isArray(value) && !value.length))) return setProblem(`“${field.label}” is needed.`);
      // Going back to the built-in wording removes the change instead of storing a copy of it.
      out[field.key] = original && same(value ?? "", fieldValue(original, field)) ? undefined : value ?? "";
    }
    onSave(out);
  };
  return (
    <form className="ce-form" onSubmit={submit} aria-label={titleOf(collection, entry)}>
      {collection.note && <p className="fa-quiet">{collection.note}</p>}
      {collection.fields.map((f) => <Field key={f.key} field={f} value={form[f.key]} onChange={(v) => set(f.key, v)} reset={original && !same(form[f.key], fieldValue(original, f)) ? () => set(f.key, fieldValue(original, f)) : undefined} />)}
      {problem && <p role="alert" className="fa-problem">{problem}</p>}
      <div className="fa-row ce-form-end"><button type="submit" className="fa-primary">Save</button><button type="button" onClick={onCancel}>Cancel</button>{children}</div>
    </form>
  );
}

function Field({ field, value, onChange, reset }: { field: CollectionField; value: RecordValue; onChange: (v: RecordValue) => void; reset?: () => void }) {
  const name = <span className="ce-label">{field.label}{!field.required && field.kind !== "choice" && <small> optional</small>}{reset && <button type="button" className="fa-link" onClick={reset}>Original</button>}</span>;
  if (field.kind === "pairs") return <Pairs field={field} rows={value as Row[]} onChange={onChange} name={name} />;
  if (field.kind === "image") return <Picture value={String(value)} onChange={onChange} name={name} />;
  const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
  return (
    <label className="fa-field">{name}
      {field.kind === "choice" ? <select value={text} onChange={(e) => onChange(e.target.value)}>{!field.options?.some(([k]) => k === text) && <option value="">Choose one</option>}{field.options?.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        : field.kind === "text" ? <textarea rows={Math.min(9, 2 + Math.ceil(text.length / 60))} value={text} onChange={(e) => onChange(e.target.value)} />
        : field.kind === "lines" || field.kind === "paragraphs" ? <Lines value={value as string[]} gap={field.kind === "paragraphs" ? "\n\n" : "\n"} onChange={onChange} />
        : <input value={text} inputMode={field.kind === "number" ? "decimal" : undefined} onChange={(e) => onChange(e.target.value)} />}
      {field.help && <small>{field.help}</small>}
    </label>
  );
}
function Lines({ value, gap, onChange }: { value: string[]; gap: string; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join(gap));
  return <textarea rows={Math.min(12, 2 + text.split("\n").length)} value={text} onChange={(e) => { setText(e.target.value); onChange(e.target.value.split(gap === "\n" ? /\n/ : /\n\s*\n/).map((x) => x.trim()).filter(Boolean)); }} />;
}
function Pairs({ field, rows, onChange, name }: { field: CollectionField; rows: Row[]; onChange: (v: Row[]) => void; name: React.ReactNode }) {
  const columns = field.columns ?? [], edit = (i: number, key: string, v: string) => onChange(rows.map((r, n) => (n === i ? { ...r, [key]: v } : r)));
  return (
    <fieldset className="ce-pairs"><legend>{name}</legend>
      {rows.map((row, i) => <div key={i} className="ce-pair">{columns.map((c) => <label key={c.key}>{c.label}{c.options ? <select value={row[c.key] ?? c.options[0][0]} onChange={(e) => edit(i, c.key, e.target.value)}>{c.options.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select> : <input value={row[c.key] ?? ""} onChange={(e) => edit(i, c.key, e.target.value)} />}</label>)}<button type="button" onClick={() => onChange(rows.filter((_, n) => n !== i))} aria-label={`Remove row ${i + 1}`}>Remove</button></div>)}
      {field.help && <small>{field.help}</small>}
      <button type="button" onClick={() => onChange([...rows, Object.fromEntries(columns.map((c) => [c.key, c.options?.[0][0] ?? ""]))])}>Add {field.label.toLowerCase().replace(/s$/, "")}</button>
    </fieldset>
  );
}
function Picture({ value, onChange, name }: { value: string; onChange: (v: string) => void; name: React.ReactNode }) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [allowed, setAllowed] = useState(false);
  return (
    <div className="fa-field">{name}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {value && <img src={value} alt="" className="ce-picture" />}
      <label className="fa-tick"><input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} /><span>The picture is mine, openly licensed, or used with permission.</span></label>
      <label className="fa-file" aria-disabled={!allowed || busy}>{busy ? "Adding…" : value ? "Use a different picture" : "Choose a picture"}<input type="file" className="sr-only" disabled={!allowed || busy} accept="image/jpeg,image/png,image/webp,image/avif" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; setBusy(true); setProblem(""); try { onChange(await uploadPicture(file, "collections", "entry")); } catch (err) { setProblem(messageOf(err)); } setBusy(false); }} /></label>
      {problem && <p role="alert" className="fa-problem">{problem}</p>}
    </div>
  );
}
