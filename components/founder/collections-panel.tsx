"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { EntryForm, useDefaults } from "@/components/cms/edit-layer";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { applyRecords, collectionOf, COLLECTIONS, missingFields, recordKey, stateOf, titleOf, type Collection } from "@/lib/collections";
import "./founder.css";

let sections = 0;
/** Turns editing on while a section that needs it is open. The bar with Publish appears once there is a change. */
export function useEditingHere() {
  const cms = useVisualCms(), { canEdit, editing, setEditMode } = cms, finish = useRef(cms.finishEditing);
  finish.current = cms.finishEditing;
  useEffect(() => { if (canEdit && !editing) setEditMode(true); }, [canEdit, editing, setEditMode]);
  // Leaving the last such section saves the draft and ends editing. Moving from one to another does not.
  useEffect(() => { sections++; return () => { sections--; setTimeout(() => { if (!sections) void finish.current(); }, 0); }; }, []);
  return cms;
}
export function CollectionsPanel() {
  const [id, setId] = useState("timeline");
  useEffect(() => { const wanted = new URLSearchParams(window.location.search).get("collection"); if (wanted && collectionOf(wanted)) setId(wanted); }, []);
  return (
    <section className="fa fa-panel">
      <header className="fa-head"><div><h1>Collections</h1><p className="fa-quiet">Lists shown on the website. Add, change, hide, archive or reorder entries. Visitors see the changes when you press Publish.</p></div></header>
      <div className="fa-filter"><div className="fa-row" role="group" aria-label="Collection">{COLLECTIONS.map((c) => <button key={c.id} type="button" aria-pressed={id === c.id} onClick={() => setId(c.id)}>{c.label}</button>)}</div></div>
      <Entries key={id} collection={collectionOf(id)!} />
    </section>
  );
}
function Entries({ collection }: { collection: Collection }) {
  const cms = useEditingHere(), base = useDefaults(collection.id), [query, setQuery] = useState(""), [open, setOpen] = useState<string | null>(null), [archived, setArchived] = useState(false);
  const all = useMemo(() => (base && cms.ready ? applyRecords(collection.id, base, cms.records, "all") : null), [base, cms.ready, collection.id, cms.records]);
  const state = (id: string) => stateOf(cms.records[recordKey(collection.id, id)]);
  const list = (all ?? []).filter((e) => (archived ? state(e.id) === "archived" : state(e.id) !== "archived")).filter((e) => !query.trim() || JSON.stringify(e).toLowerCase().includes(query.trim().toLowerCase()));
  const old = (all ?? []).filter((e) => state(e.id) === "archived").length, sorted = Boolean(collection.sortBy), orderable = !sorted && collection.canAdd && !query && !archived;
  const move = (i: number, by: -1 | 1) => { const ids = list.map((e) => e.id), j = i + by; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; cms.orderRecords(collection.id, ids); };
  const add = () => { const id = `${collection.id}-${Date.now().toString(36)}`; cms.addRecord(collection.id, id, {}); setOpen(id); };
  return (
    <>
      <div className="fa-filter fa-two"><label><span className="sr-only">Search</span><input type="search" placeholder={`Search ${collection.label.toLowerCase()}`} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <div className="fa-row">{collection.canAdd && <button type="button" className="fa-primary" disabled={!all} onClick={add}>Add {/^[aeiou]/.test(collection.one) ? "an" : "a"} {collection.one}</button>}{collection.id !== "topics" && <Link className="fa-do" href={collection.page}>View the page</Link>}{(old > 0 || archived) && <button type="button" aria-pressed={archived} onClick={() => setArchived(!archived)}>{archived ? "Back to the list" : `Archive ${old}`}</button>}</div></div>
      {collection.note && <p className="fa-quiet">{collection.note}</p>}
      {!all ? <p role="status">Opening…</p> : !list.length ? <p className="fa-empty">{query ? "Nothing matches." : "Nothing here."}</p> : (
        <ul className="fa-list">{list.map((e, i) => { const s = state(e.id), record = cms.records[recordKey(collection.id, e.id)], missing = missingFields(collection, e); return (
          <li key={e.id}><div><button type="button" className="fa-name" onClick={() => setOpen(e.id)}>{titleOf(collection, e)}</button>
            <p>{missing.length > 0 ? <span className="fa-warnword">Unfinished: needs {missing.join(", ").toLowerCase()}</span> : s !== "shown" ? <span className="fa-pill" data-state="off">{s === "hidden" ? "Hidden" : "Archived"}</span> : record && <span className="fa-pill" data-state="newer">{record.added ? "Added by you" : "Changed by you"}</span>}{sorted && <span>{String((e as Record<string, unknown>).dateLabel ?? "")}</span>}</p></div>
            <div className="fa-row fa-small">{orderable && <><button type="button" className="ce-icon" disabled={!i} aria-label={`Move ${titleOf(collection, e)} up`} onClick={() => move(i, -1)}><ArrowUp size={15} aria-hidden /></button><button type="button" className="ce-icon" disabled={i === list.length - 1} aria-label={`Move ${titleOf(collection, e)} down`} onClick={() => move(i, 1)}><ArrowDown size={15} aria-hidden /></button></>}
              <button type="button" onClick={() => setOpen(e.id)}>Edit</button>
              {s === "archived" ? <button type="button" onClick={() => cms.updateRecord(collection.id, e.id, { archived: false })}>Restore</button> : <button type="button" onClick={() => cms.updateRecord(collection.id, e.id, { hidden: s !== "hidden" })}>{s === "hidden" ? "Show" : "Hide"}</button>}</div></li>); })}</ul>
      )}
      {open && <EntryForm collection={collection.id} id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
