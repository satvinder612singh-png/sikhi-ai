"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CollectionForm } from "@/components/cms/collection-form";
import { SidePanel } from "@/components/cms/side-panel";
import type { Collection } from "@/lib/collections";
import { LIBRARY_FIELDS, type LibraryListItem, type OpenLibraryRecord } from "@/lib/founder/library-fields";
import { founder, messageOf, when } from "./client";
import "./founder.css";
import "@/components/cms/edit.css";

const RECORD: Collection = { id: "library", label: "Library catalogue", one: "record", page: "/admin?tab=library", title: "title_english", fields: LIBRARY_FIELDS, canAdd: false };
const STATUS = { approved: ["In the library", "live"], pending_review: ["Waiting for review", "newer"], hidden: ["Hidden", "off"] } as const;

/** Every record of the public library. Its details are changed here and shown at once; what they replaced is kept. */
export function LibraryPanel() {
  const [records, setRecords] = useState<LibraryListItem[] | null>(null), [open, setOpen] = useState<string | null>(null), [query, setQuery] = useState(""), [busy, setBusy] = useState(""), [message, setMessage] = useState(""), [problem, setProblem] = useState("");
  const load = useCallback(async () => { try { setRecords((await founder<{ records: LibraryListItem[] }>("library")).records); } catch (e) { setProblem(messageOf(e)); } }, []);
  useEffect(() => { void load(); setOpen(new URLSearchParams(window.location.search).get("record")); }, [load]);
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(""), 6000); return () => clearTimeout(t); }, [message]);
  const shown = useMemo(() => { const q = query.trim().toLowerCase(); return (records ?? []).filter((r) => !q || `${r.title} ${r.author} ${r.category}`.toLowerCase().includes(q)); }, [records, query]);
  const toggle = async (r: LibraryListItem) => {
    setBusy(r.id); setProblem("");
    try { await founder(`library/${encodeURIComponent(r.id)}`, { method: "POST", body: { action: r.status === "hidden" ? "show" : "hide" } }); setMessage(r.status === "hidden" ? `“${r.title}” is back.` : `“${r.title}” is hidden from visitors.`); await load(); } catch (e) { setProblem(messageOf(e)); }
    setBusy("");
  };
  return (
    <section className="fa fa-panel">
      <header className="fa-head"><div><h1>Library catalogue</h1><p className="fa-quiet">Each record describes a book or manuscript and says where it can be read. The catalogue is closed to visitors; its records are kept here. To write or publish a text of your own, use <Link href="/admin?tab=articles">Articles</Link>.</p></div></header>
      <label className="fa-filter"><span className="sr-only">Search the catalogue</span><input type="search" placeholder="Search the catalogue" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <div aria-live="polite">{message && <p className="fa-toast">{message}</p>}{problem && <p role="alert" className="fa-problem">{problem}</p>}</div>
      {!records ? !problem && <p role="status">Opening the catalogue…</p> : !shown.length ? <p className="fa-empty">Nothing matches.</p> : (
        <ul className="fa-list">{shown.map((r) => (
          <li key={r.id}><div><button type="button" className="fa-name" onClick={() => setOpen(r.id)}>{r.title}</button><p><span className="fa-pill" data-state={STATUS[r.status][1]}>{STATUS[r.status][0]}</span><span>{r.author}</span>{r.reviewed && <span>Independently reviewed</span>}{r.waiting && <span className="fa-warnword">A suggested change is waiting</span>}</p></div>
            <div className="fa-row fa-small"><button type="button" onClick={() => setOpen(r.id)}>Edit</button>{r.status !== "pending_review" && <button type="button" disabled={busy === r.id} onClick={() => void toggle(r)}>{r.status === "hidden" ? "Show" : "Hide"}</button>}</div></li>))}</ul>
      )}
      {open && <RecordForm id={open} onClose={() => setOpen(null)} onDone={(text) => { setMessage(text); void load(); }} />}
    </section>
  );
}

function RecordForm({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: (message: string) => void }) {
  const [record, setRecord] = useState<OpenLibraryRecord | null>(null), [problem, setProblem] = useState(""), path = `library/${encodeURIComponent(id)}`;
  const load = useCallback(() => { setProblem(""); founder<{ record: OpenLibraryRecord }>(path).then((d) => setRecord(d.record)).catch((e) => setProblem(messageOf(e))); }, [path]);
  useEffect(load, [load]);
  const send = async (body: object, done: string, close: boolean) => { setProblem(""); try { setRecord((await founder<{ record: OpenLibraryRecord }>(path, { method: "POST", body })).record); onDone(done); if (close) onClose(); } catch (e) { setProblem(messageOf(e)); } };
  return (
    <SidePanel title="Edit record" onClose={onClose}>
      {problem && <div role="alert" className="fa-alert"><p>{problem}</p><div className="fa-row fa-small"><button type="button" onClick={load}>Open it again</button></div></div>}
      {!record ? !problem && <p role="status">Opening…</p> : <>
        <p className="fa-quiet">{record.status === "approved" ? "Visitors see your changes as soon as you save." : "Visitors cannot see this record now."}{record.reviewed ? " This record was independently reviewed. If you change it, that label is taken off until someone reviews it again." : ""}</p>
        {record.versions.length > 0 && <details className="fa-more"><summary>Earlier details ({record.versions.length})</summary><ul className="ce-list">{record.versions.map((v) => <li key={v.id}><span className="ce-name">{when(v.at, true)}<small>{v.note}</small></span><span><button type="button" onClick={() => void send({ action: "restore", version: v.id }, "The earlier details are back.", false)}>Put these back</button></span></li>)}</ul></details>}
        <CollectionForm key={record.stamp} collection={RECORD} entry={{ id: record.id, ...record.details }} onCancel={onClose} onSave={(values) => { if (!Object.keys(values).length) return onClose(); void send({ action: "save", stamp: record.stamp, details: values }, "Saved.", true); }} />
      </>}
    </SidePanel>
  );
}
