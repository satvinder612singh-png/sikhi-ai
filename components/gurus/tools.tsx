"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Step } from "@/lib/gurus/store";
import { STATUSES, STATUS_NAME, type EntryView, type Status } from "@/lib/gurus/types";
import { api } from "./client";

/** What the Founder can do with one record. The server checks every step again. */
export function EntryTools({ e }: { e: EntryView }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState(""), [edit, setEdit] = useState(false), [ask, setAsk] = useState(false), status = e.status ?? "draft";
  const run = async (job: () => Promise<unknown>, note: string) => { setBusy(true); setError(""); setDone(""); try { await job(); setDone(note); setEdit(false); setAsk(false); router.refresh(); return true; } catch (x) { setError((x as Error).message); return false; } finally { setBusy(false); } };
  const step = (s: Partial<Step>, note: string) => run(() => api("", { method: "POST", body: JSON.stringify({ guru: e.guru, ids: [e.id], ...s }) }), note);
  const ready = status === "approved" && !e.warn, fields = Object.entries(e.original ?? {}).filter(([k]) => e.kind !== "gurbani" || k === "f0"), value = (k: string) => (k === "title" ? e.title : k === "text" ? e.text ?? "" : now(e, k)), name = (k: string) => (k === "title" ? "Title" : k === "text" ? (e.kind === "chapter" ? "Chapter" : "Text") : label(e, k));
  return (
    <aside className="gr-tools" aria-label="Your tools">
      <p><b>{status === "published" ? (e.hidden ? "Published, but hidden" : "Everyone can see this") : "Only you can see this"}</b></p>
      {e.warn && <p className="dr-error">{e.warn}</p>}
      <div className="gr-row">
        <label>Step <select value={status} disabled={busy} onChange={(x) => { const to = x.target.value as Status; if (to === "published" && !ready) { setAsk(true); return; } void step({ to }, `Now: ${STATUS_NAME[to]}`); }}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_NAME[s]}</option>)}</select></label>
        <button type="button" className="dr-button" disabled={busy} onClick={() => void step({ hide: !e.hidden }, e.hidden ? "No longer hidden" : "Hidden")}>{e.hidden ? "Unhide" : "Hide"}</button>
        <button type="button" className="dr-button" disabled={busy} aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? "Close" : "Edit"}</button>
      </div>
      {ask && <div className="gr-ask" role="group" aria-label="Publish as a draft"><p>This is not approved yet{e.warn ? " and has an open problem" : ""}. You can still publish it. Visitors will see “Draft: checks are still open”.</p><div className="gr-row"><button type="button" className="dr-button dr-main" disabled={busy} onClick={() => void step({ to: "published", override: true }, "Published as a draft")}>Publish as a draft</button><button type="button" className="dr-button" onClick={() => setAsk(false)}>Keep it private</button></div></div>}
      {edit && <form className="gr-edit" onSubmit={(x) => { x.preventDefault(); const f = new FormData(x.currentTarget), set: Record<string, string> = {}; for (const [k] of fields) { const v = String(f.get(k) ?? "").replace(/\r/g, ""); if (v !== value(k)) set[k] = v; } if (Object.keys(set).length) void run(() => api("", { method: "PUT", body: JSON.stringify({ id: e.id, set }) }), "Saved"); else setEdit(false); }}>
        {fields.map(([k, was]) => <div key={k}><label htmlFor={`edit-${k}`}>{name(k)}</label>{k === "title" ? <input id={`edit-${k}`} name={k} defaultValue={value(k)} /> : <textarea id={`edit-${k}`} name={k} defaultValue={value(k)} rows={k === "text" ? (e.kind === "chapter" ? 24 : 8) : 3} />}{value(k) !== was && <button type="button" className="wd-link" disabled={busy} onClick={() => void run(() => api("", { method: "PUT", body: JSON.stringify({ id: e.id, set: { [k]: null } }) }), "The first wording is back")}>Put back the first wording</button>}</div>)}
        <button type="submit" className="dr-button dr-main" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
        {status === "published" && !e.hidden && <p className="dr-small">This record is public. Your changes will show at once.</p>}
      </form>}
      {Boolean(e.history?.length) && <details><summary>Changes ({e.history!.length})</summary><ul>{[...e.history!].reverse().map((h, i) => <li key={i} className="dr-small">{new Date(h.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}: {name(h.field)} {h.after === null ? "put back" : "changed"}</li>)}</ul></details>}
      <p role="status" className="wd-done">{done}</p>{error && <p role="alert" className="dr-error">{error}</p>}
    </aside>
  );
}
/* Fields are numbered as in the uploaded record. An emptied field is not shown on the page, so its label comes from the list of labels. */
const label = (e: EntryView, k: string) => e.labels?.[Number(k.slice(1))] ?? "Detail";
const now = (e: EntryView, k: string) => { const l = label(e, k); return e.f.find(([a]) => a === l)?.[1] ?? ""; };
