"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, FileUp } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { EVIDENCE_META, KIND_META, STATUS_LABEL, type KhojiRecord, type KhojiResearch, type KhojiStatus } from "@/lib/khoji/types";
import { useVerifiedServerRole } from "@/lib/verified-role-client";
import { forgetLevels } from "./khoji-reader";
import { Markdown } from "./markdown";
import "@/app/khoji/khoji.css";

type Tab = "overview" | "records" | "links" | "corrections" | "claims" | "sources" | "visuals" | "documents" | "gaps";
const TABS: [Tab, string][] = [["overview", "Overview"], ["records", "Records"], ["links", "Connections"], ["corrections", "Corrections"], ["claims", "Claims"], ["sources", "Sources"], ["visuals", "Images"], ["documents", "Files"], ["gaps", "Missing research"]];
const TYPE: Partial<Record<Tab, string>> = { records: "record", links: "link", corrections: "correction", visuals: "visual", documents: "document", gaps: "gap" };
const STATUSES = Object.keys(STATUS_LABEL) as KhojiStatus[];
const label = (s: string) => STATUS_LABEL[s as KhojiStatus] ?? (s === "open" ? "Open" : s === "resolved" ? "Resolved" : s);
type Row = { id: string; title: string; sub: string; status?: string; docId?: string | null; body: React.ReactNode; record?: KhojiRecord; find: string };
type Refused = { id: string; reason: string }[];

async function call(method: string, body?: BodyInit) {
  const res = await fetch("/api/khoji/research", { method, headers: { ...(await getFreshAuthHeaders()), ...(body ? { "Content-Type": "application/json" } : {}) }, cache: "no-store", body });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) throw Object.assign(new Error(data?.error || "That did not work. Try again."), { details: data?.details as string[] | undefined });
  return data;
}

function EditRecord({ record, onDone, onError }: { record: KhojiRecord; onDone: () => void; onError: (m: string) => void }) {
  const [form, setForm] = useState({ title: record.title, summary: record.summary, period: record.period ?? "", note: record.note ?? "", evidence: record.evidence as string });
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value });
  return (
    <form className="kj-edit" onSubmit={(e) => {
      e.preventDefault(); setBusy(true);
      const old: Record<string, string> = { title: record.title, summary: record.summary, period: record.period ?? "", note: record.note ?? "", evidence: record.evidence };
      const fields = Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== old[k]));
      call("PATCH", JSON.stringify({ action: "edit", id: record.id, fields })).then(onDone).catch((err: Error) => onError(err.message)).finally(() => setBusy(false));
    }}>
      <label>Title<input value={form.title} onChange={set("title")} required /></label>
      <label>Summary<textarea rows={5} value={form.summary} onChange={set("summary")} required /></label>
      <label>Date<input value={form.period} onChange={set("period")} /></label>
      <label>What is uncertain<textarea rows={3} value={form.note} onChange={set("note")} /></label>
      <label>Evidence label<select value={form.evidence} onChange={set("evidence")}>{Object.entries(EVIDENCE_META).map(([k, m]) => <option key={k} value={k}>{m.en}</option>)}</select></label>
      <button type="submit" className="kj-primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
      <p className="kj-quiet">Saving moves the record to Under review, so it needs approving again before visitors see it.</p>
    </form>
  );
}

function DocumentText({ id }: { id: string }) {
  const [text, setText] = useState<string | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void (async () => {
      const res = await fetch(`/api/khoji/research/text?id=${id}`, { headers: await getFreshAuthHeaders(), cache: "no-store" });
      const data = res.ok ? await res.json() : null;
      if (live) { if (data?.ok) setText(data.markdown); else setFailed(true); }
    })().catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [id]);
  return failed ? <p className="kj-quiet">This file has no text here.</p> : text === null ? <p className="kj-quiet" role="status">Opening the file…</p> : <Markdown text={text} />;
}

export function KhojiDesk() {
  const { user, authReady } = useAuth();
  const role = useVerifiedServerRole(user?.id ?? null);
  const [data, setData] = useState<KhojiResearch | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [query, setQuery] = useState(""), [status, setStatus] = useState(""), [doc, setDoc] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set()), [next, setNext] = useState("");
  const [open, setOpen] = useState<string | null>(null), [editing, setEditing] = useState<string | null>(null);
  const [limit, setLimit] = useState(50);
  const [message, setMessage] = useState(""), [problem, setProblem] = useState(""), [refused, setRefused] = useState<Refused>([]), [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null), confirm = useRef<HTMLDialogElement>(null);
  const load = useCallback(() => call("GET").then((d) => setData(d.research)).catch((e: Error) => setProblem(e.message)), []);
  const founder = Boolean(user && role.isFounder);
  useEffect(() => { if (founder) void load(); }, [founder, load]);

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const name = new Map(data.records.map((r) => [r.id, r.title])), file = new Map(data.documents.map((d) => [d.id, d.title]));
    const make = (r: Omit<Row, "find">, extra = ""): Row => ({ ...r, find: `${r.id} ${r.title} ${r.sub} ${extra}`.toLowerCase() });
    switch (tab) {
      case "records": return data.records.map((r) => make({ id: r.id, title: r.title, status: r.status, docId: r.docId, record: r, sub: [KIND_META[r.kind].en, r.period, EVIDENCE_META[r.evidence].en].filter(Boolean).join(" · "),
        body: <><p>{r.summary}</p>{r.note && <p><strong>Uncertain:</strong> {r.note}</p>}{r.coordNote && <p><strong>Position:</strong> {r.lat != null ? `${r.lat}, ${r.lon}. ` : ""}{r.coordNote}</p>}<p className="kj-quiet">Sources: {r.sourceIds?.length ? r.sourceIds.join(", ") : r.docId ? `register in ${file.get(r.docId) ?? r.docId}` : "none"}</p>{Boolean(r.blockers?.length) && <p><strong>Waiting on:</strong> {r.blockers!.join(", ")}</p>}</> }, r.summary));
      case "links": return data.links.map((l) => make({ id: l.id, title: `${name.get(l.from) ?? l.from} → ${name.get(l.to) ?? l.to}`, status: l.status, sub: l.label, body: <p>{l.cite || "No separate citation. It rests on the sources of its two records."}</p> }));
      case "corrections": return data.corrections.map((c) => make({ id: c.id, title: c.where.replace(/[*`]/g, ""), status: c.status, docId: c.docId, sub: `${c.id} · ${c.severity}${c.applied ? " · applied in the corrected copy" : ""}`, body: <>{c.original && <><h4>In the draft</h4><Markdown text={c.original} /></>}<h4>Finding</h4><Markdown text={c.finding} /><h4>Proposed correction</h4><Markdown text={c.correction} />{c.check && <><h4>Check against the edition</h4><p>{c.check}</p></>}</> }));
      case "claims": return data.claims.map((c) => make({ id: c.id, title: c.claim.replace(/[*`]/g, ""), docId: c.docId, sub: [c.id, c.classification].filter(Boolean).join(" · "), body: <>{c.basis && <><h4>Basis</h4><Markdown text={c.basis} /></>}{c.assessment && <><h4>Assessment</h4><Markdown text={c.assessment} /></>}</> }));
      case "sources": return data.sources.map((s) => make({ id: s.id, title: s.title, docId: s.docId, sub: [s.creator, s.locator?.replace(/[*`]/g, "")].filter(Boolean).join(" · "), body: <>{s.url && <p><a href={s.url} target="_blank" rel="noopener noreferrer">{s.url}</a></p>}{s.establishes && <><h4>Supports</h4><Markdown text={s.establishes} /></>}{s.limits && <><h4>Limits</h4><Markdown text={s.limits} /></>}{s.inspection && <><h4>How it was checked</h4><Markdown text={s.inspection} /></>}</> }));
      case "visuals": return data.visuals.map((v) => make({ id: v.id, title: v.title, status: v.status, docId: v.docId, sub: `${v.rights === "checked" ? "Licence recorded" : v.rights === "unrated" ? "Rights not rated" : `Rights class ${v.rights}`} · ${v.creator ?? "Creator not named"}`, body: <>{v.page && <p><a href={v.page} target="_blank" rel="noopener noreferrer">Open the source page</a></p>}{v.licence && <Markdown text={v.licence} />}{v.notes && <Markdown text={v.notes} />}</> }));
      case "documents": return data.documents.map((d) => make({ id: d.id, title: d.title, status: d.status, sub: `Batch ${d.batch}${d.words ? ` · ${d.words.toLocaleString("en-GB")} words` : ""}${d.corrected ? " · corrected working copy" : ""}`, body: <DocumentText id={d.id} /> }));
      case "gaps": return data.gaps.map((g) => make({ id: g.id, title: g.title, status: g.status, sub: g.kind === "visual" ? "Image not found" : "Research file", body: <Markdown text={g.detail || "No further detail."} /> }));
      default: return [];
    }
  }, [data, tab]);
  const shown = rows.filter((r) => (!query.trim() || query.toLowerCase().split(/\s+/).every((w) => r.find.includes(w))) && (!status || r.status === status) && (!doc || r.docId === doc));
  const type = TYPE[tab], options = tab === "corrections" || tab === "gaps" ? ["open", "resolved"] : STATUSES;

  const switchTab = (t: Tab, s = "") => { setTab(t); setStatus(s); setQuery(""); setDoc(""); setPicked(new Set()); setNext(""); setOpen(null); setEditing(null); setLimit(50); setMessage(""); setProblem(""); setRefused([]); };
  const apply = async () => {
    confirm.current?.close(); setBusy(true); setProblem(""); setMessage(""); setRefused([]);
    try {
      const r = await call("PATCH", JSON.stringify({ action: "status", type, ids: [...picked], status: next }));
      setMessage(r.changed.length ? `${r.changed.length} moved to ${label(next)}.` : "Nothing was changed."); setRefused(r.refused);
      setPicked(new Set(r.refused.map((x: { id: string }) => x.id))); forgetLevels(); await load();
    } catch (e) { setProblem((e as Error).message); } finally { setBusy(false); }
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setProblem(""); setMessage(""); setRefused([]);
    try {
      const r = await call("POST", await f.text());
      setMessage(`Research added: ${r.result.added} new, ${r.result.updated} updated, ${r.result.unchanged} already up to date.${r.result.kept.length ? ` ${r.result.kept.length} edited or approved entries were left as they are.` : ""} Nothing was published.`);
      forgetLevels(); await load();
    } catch (e) { const err = e as Error & { details?: string[] }; setProblem([err.message, ...(err.details ?? [])].join(" ")); } finally { setBusy(false); if (file.current) file.current.value = ""; }
  };

  if (!authReady || (user && !role.loaded)) return <div className="khoji kj-desk"><p className="kj-quiet" role="status">Checking your access…</p></div>;
  if (!founder) return <div className="khoji kj-desk"><h1>Research desk</h1><p>{user ? "This page is only for the Founder of LearnSikhi." : "Sign in with the Founder account to open the research desk."}</p><p><Link className="kj-link" href={user ? "/khoji" : "/login?next=/khoji/research"}>{user ? "Go to Khoji" : "Sign in"}</Link></p></div>;

  const count = (list: { status?: string }[], s: string) => list.filter((x) => x.status === s).length;
  const empty = data && !data.records.length;
  return (
    <div className="khoji kj-desk">
      <header className="kj-deskhead"><div><Link className="kj-link" href="/khoji"><ArrowLeft size={16} aria-hidden />Khoji</Link><h1>Research desk</h1><p>Every draft, source, correction and gap. Visitors see an entry only after you approve it and then publish it.</p></div>
        <div><input ref={file} id="kj-file" type="file" accept=".json,application/json" className="sr-only" onChange={(e) => void upload(e.target.files?.[0])} /><label htmlFor="kj-file" className={`kj-primary${busy ? " kj-busy" : ""}`}><FileUp size={17} aria-hidden />{busy ? "Working…" : "Add research package"}</label></div></header>
      <div role="status">{message && <p className="kj-ok">{message}</p>}</div>
      {problem && <p role="alert" className="kj-bad">{problem}</p>}
      {refused.length > 0 && <div className="kj-bad"><p>{refused.length} could not be moved:</p><ul>{refused.slice(0, 12).map((r) => <li key={r.id}><strong>{r.id}</strong>: {r.reason}</li>)}{refused.length > 12 && <li>and {refused.length - 12} more</li>}</ul></div>}
      <nav className="kj-views" aria-label="Research desk sections">{TABS.map(([id, text]) => <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => switchTab(id)}>{text}{data && id !== "overview" ? <small>{data[id].length}</small> : null}</button>)}</nav>

      {!data ? !problem && <p className="kj-quiet" role="status">Opening the collection…</p> : tab === "overview" ? (
        empty ? <div className="kj-emptydesk"><h2>The collection is empty</h2><p>Choose “Add research package” and pick the file named khoji-research-package.json. It adds the drafts, sources, corrections and location files. Nothing in it is published.</p></div> : (
          <div className="kj-overview">
            <dl className="kj-counts">{([["Records", data.records.length, "records"], ["Mapped locations", data.records.filter((r) => r.lat != null).length, "records"], ["Connections", data.links.length, "links"], ["Dated entries", data.records.filter((r) => r.yearStart != null).length, "records"], ["Sources", data.sources.length, "sources"], ["Claims", data.claims.length, "claims"], ["Open corrections", count(data.corrections, "open"), "corrections"], ["Images", data.visuals.length, "visuals"], ["Missing research", count(data.gaps, "open"), "gaps"]] as [string, number, Tab][]).map(([t, n, to]) => <div key={t}><dt><button type="button" onClick={() => switchTab(to)}>{t}</button></dt><dd>{n}</dd></div>)}</dl>
            <h2>Publication status</h2>
            <div className="kj-table"><table><thead><tr><th scope="col">Status</th><th scope="col">Records</th><th scope="col">Connections</th><th scope="col">Files</th><th scope="col">Images</th></tr></thead><tbody>{STATUSES.map((s) => <tr key={s}><th scope="row"><span className={`kj-status kj-s-${s}`}>{STATUS_LABEL[s]}</span></th>{([["records", data.records], ["links", data.links], ["documents", data.documents], ["visuals", data.visuals]] as [Tab, { status?: string }[]][]).map(([t, list]) => <td key={t}>{count(list, s) ? <button type="button" onClick={() => switchTab(t, s)}>{count(list, s)}</button> : 0}</td>)}</tr>)}</tbody></table></div>
            <h2>Corrections to settle first</h2>
            <ul className="kj-plain">{data.corrections.filter((c) => c.status === "open" && (c.severity === "critical" || c.severity === "high")).map((c) => <li key={c.id}><button type="button" onClick={() => { switchTab("corrections"); setOpen(c.id); setQuery(c.id); }}><span><span className={`kj-sev kj-sev-${c.severity}`}>{c.severity}</span> {c.where.replace(/[*`]/g, "")}</span><small>{c.id}</small></button></li>)}</ul>
          </div>)
      ) : (
        <>
          <div className="kj-filters">
            <label>Find<input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(50); }} /></label>
            {type && <label>Status<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any</option>{options.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>}
            {["records", "corrections", "claims", "sources", "visuals"].includes(tab) && <label>File<select value={doc} onChange={(e) => setDoc(e.target.value)}><option value="">Any</option>{data.documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select></label>}
            <p className="kj-quiet" role="status">{shown.length} shown{picked.size ? `, ${picked.size} selected` : ""}</p>
          </div>
          {type && <div className="kj-bulk"><button type="button" className="kj-tool" onClick={() => setPicked(picked.size === shown.length ? new Set() : new Set(shown.slice(0, 400).map((r) => r.id)))}>{picked.size && picked.size === shown.length ? "Clear selection" : `Select all ${shown.length}`}</button>
            <label>Move selected to<select value={next} onChange={(e) => setNext(e.target.value)}><option value="">Choose a status</option>{options.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select></label>
            <button type="button" className="kj-primary" disabled={!picked.size || !next || busy} onClick={() => (next === "published" || next === "resolved" ? confirm.current?.showModal() : void apply())}>Apply</button></div>}
          <ul className="kj-rows">{shown.slice(0, limit).map((r) => (
            <li key={r.id}>
              <div className="kj-row">{type && <input type="checkbox" aria-label={`Select ${r.title}`} checked={picked.has(r.id)} onChange={(e) => { const p = new Set(picked); if (e.target.checked) p.add(r.id); else p.delete(r.id); setPicked(p); }} />}
                <button type="button" aria-expanded={open === r.id} onClick={() => { setOpen(open === r.id ? null : r.id); setEditing(null); }}><strong>{r.title}</strong><small>{r.sub}</small></button>{r.status && <span className={`kj-status kj-s-${r.status}`}>{label(r.status)}</span>}</div>
              {open === r.id && <div className="kj-detail">{editing === r.id && r.record ? <EditRecord record={r.record} onError={setProblem} onDone={() => { setEditing(null); setMessage("Changes saved. The record is now under review."); void load(); }} /> : <>{r.body}{r.record && <button type="button" className="kj-tool" onClick={() => setEditing(r.id)}>Edit wording</button>}</>}</div>}
            </li>
          ))}</ul>
          {!shown.length && <p className="kj-quiet">Nothing matches these filters.</p>}
          {shown.length > limit && <button type="button" className="kj-tool" onClick={() => setLimit(limit + 100)}>Show more ({shown.length - limit} left)</button>}
        </>
      )}
      <dialog ref={confirm} className="kj-confirm"><h2>{next === "published" ? `Publish ${picked.size} to visitors?` : `Mark ${picked.size} as resolved?`}</h2>
        <p>{next === "published" ? "They will appear in Khoji for everyone within about a minute. You can take them back at any time by choosing another status." : "Entries that were waiting on these can then be approved. Do this only after checking the source yourself."}</p>
        <div><button type="button" className="kj-tool" onClick={() => confirm.current?.close()}>Cancel</button><button type="button" className="kj-primary" onClick={() => void apply()}>{next === "published" ? "Publish" : "Mark as resolved"}</button></div></dialog>
    </div>
  );
}
