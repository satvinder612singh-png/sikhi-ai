"use client";

import { useEffect, useMemo, useState } from "react";
import type { Answer } from "@/lib/desk/store";
import { csvLine, tableOf, type Table } from "@/lib/desk/pack";
import { STATES, type Content, type Item } from "@/lib/desk/types";
import { useDesk } from "./desk";
import { Row } from "./library";
import { founder, messageOf, post, save } from "./load";
import { Decide } from "./paper";

export function ToCheck() {
  const { desk, place, go, reload } = useDesk(), [say, setSay] = useState(""), [all, setAll] = useState(false);
  if (place.list) return <List id={place.list} />;
  const asks = desk.items.filter((i) => i.ask), wait = desk.items.filter((i) => i.kind !== "register" && (i.s === "verify" || i.s === "review")), lists = desk.items.filter((i) => i.kind === "register" && i.s !== "archived").sort((a, b) => Number(/gurbani|author|salok|quotation/i.test(b.t)) - Number(/gurbani|author|salok|quotation/i.test(a.t)) || a.t.localeCompare(b.t));
  return <section aria-label="To check" className="ds-check"><h2>To check</h2>{say && <p role="status" className="fa-good">{say}</p>}
    {!asks.length && !wait.length && !lists.length && <p className="fa-empty">Nothing is waiting for you.</p>}
    {asks.length > 0 && <section><h3>Two texts for one record <small>{asks.length}</small></h3>{asks.slice(0, 5).map((i) => <div key={i.id}><Row i={i} /><Decide i={i} done={(t) => { setSay(t); void reload(); }} /></div>)}{asks.length > 5 && <p className="fa-quiet">And {asks.length - 5} more after these.</p>}</section>}
    {lists.length > 0 && <section><h3>Lists with proposed corrections and open points <small>{lists.length}</small></h3><p>You can go through a list and write your answer beside each line. An answer is only written down. It never changes Gurbani, the dictionary or a page on the website.</p><ul className="ds-rows">{lists.map((i) => <li key={i.id} className="ds-row"><div><button type="button" className="fa-link" onClick={() => go({ list: i.id })}>{i.t}</button><p className="fa-quiet">{[i.dir, i.src].filter(Boolean).join(" · ")}</p></div><div className="ds-pills"><button type="button" onClick={() => go({ list: i.id })}>Open the list</button></div></li>)}</ul></section>}
    {wait.length > 0 && <section><h3>Records that need checking <small>{wait.length}</small></h3><ul className="ds-rows">{wait.slice(0, all ? 1000 : 20).map((i) => <Row key={i.id} i={i} />)}</ul>{wait.length > 20 && !all && <button type="button" className="ds-next" onClick={() => setAll(true)}>Show all {wait.length}</button>}<p className="fa-quiet">A record stands here while its step is “{STATES.verify}” or “{STATES.review}”.</p></section>}
  </section>;
}
const SAY = { yes: "I agree", no: "I do not agree", later: "Ask somebody" } as const;
function List({ id }: { id: string }) {
  const { go } = useDesk(), [d, setD] = useState<{ item: Item; content: Content } | null>(null), [ans, setAns] = useState<Record<string, Answer>>({}), [bad, setBad] = useState(""), [q, setQ] = useState(""), [show, setShow] = useState<"open" | "all" | keyof typeof SAY>("open"), [most, setMost] = useState(20), [fresh, setFresh] = useState<Set<string>>(new Set()), [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => { Promise.all([founder<{ item: Item; content: Content }>(`desk/item?id=${encodeURIComponent(id)}`), founder<{ answers: Record<string, Answer> }>(`desk/check?id=${encodeURIComponent(id)}`)]).then(([a, b]) => { setD(a); setAns(b.answers); }).catch((e) => setBad(messageOf(e))); }, [id]);
  const table = useMemo<Table | null>(() => (d ? tableOf(d.content) : null), [d]), rows = useMemo(() => { const w = q.trim().toLowerCase(); return (table?.rows ?? []).filter((r) => (show === "all" || (show === "open" ? !ans[r.key] || fresh.has(r.key) : ans[r.key]?.a === show)) && (!w || r.cells.some((c) => c.toLowerCase().includes(w)))); }, [table, q, show, ans, fresh]);
  if (!d || !table) return <section><button type="button" className="fa-link" onClick={() => go({ list: null })}>Back to all lists</button>{bad ? <p role="alert" className="fa-problem">{bad}</p> : d ? <p>This list has no lines that can be answered one by one. <button type="button" className="fa-link" onClick={() => go({ open: id, list: null })}>Read it</button></p> : <p role="status">Opening the list…</p>}</section>;
  const answer = async (key: string, a: keyof typeof SAY | "none", note = notes[key] ?? ans[key]?.note ?? "") => { setBad(""); try { const r = await post<{ answer: Answer | null }>("desk/check", { id, row: key, a, note }); setFresh((s) => new Set(s).add(key)); setAns((x) => { const n = { ...x }; if (r.answer) n[key] = r.answer; else delete n[key]; return n; }); } catch (e) { setBad(messageOf(e)); } }, done = Object.keys(ans).length;
  return <section aria-label={d.item.t} className="ds-check"><button type="button" className="fa-link" onClick={() => go({ list: null })}>Back to all lists</button><h2>{d.item.t}</h2><p>{table.rows.length.toLocaleString("en-GB")} lines, {done} answered. Your answer is only written down here. It changes nothing in Gurbani, the dictionary or the website.</p>{bad && <p role="alert" className="fa-problem">{bad}</p>}
    <div className="ds-filters"><label className="ds-pick"><span>Show</span><select value={show} onChange={(e) => { setShow(e.target.value as typeof show); setMost(20); setFresh(new Set()); }}><option value="open">Not answered yet</option><option value="all">Every line</option>{(Object.keys(SAY) as (keyof typeof SAY)[]).map((k) => <option key={k} value={k}>{SAY[k]}</option>)}</select></label><label className="ds-pick"><span>Find a line</span><input type="search" value={q} onChange={(e) => { setQ(e.target.value); setMost(20); }} /></label>
      <button type="button" onClick={() => save(`${d.item.t.replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, " ").slice(0, 70)} with answers.csv`, [[...table.head, "answer", "note", "answered"], ...table.rows.map((r) => [...r.cells, ans[r.key] ? SAY[ans[r.key].a] : "", ans[r.key]?.note, ans[r.key]?.at])].map(csvLine).join("\n"), "text/csv;charset=utf-8")}>Download with my answers</button></div>
    <ul className="ds-cards">{rows.slice(0, most).map((r) => { const a = ans[r.key]; return <li key={r.key} data-done={a?.a}><dl>{table.head.map((h, k) => (r.cells[k]?.trim() ? <div key={k}><dt>{h.replace(/_/g, " ")}</dt><dd>{r.cells[k]}</dd></div> : null))}</dl>
      <label className="fa-field">Your note, if you like<textarea rows={1} maxLength={1000} value={notes[r.key] ?? a?.note ?? ""} onChange={(e) => setNotes({ ...notes, [r.key]: e.target.value })} onBlur={() => { if (a && notes[r.key] !== undefined && notes[r.key] !== (a.note ?? "")) void answer(r.key, a.a); }} /></label>
      <div className="fa-row" role="group" aria-label="Your answer">{(Object.keys(SAY) as (keyof typeof SAY)[]).map((k) => <button key={k} type="button" aria-pressed={a?.a === k} onClick={() => void answer(r.key, a?.a === k ? "none" : k)}>{SAY[k]}</button>)}</div></li>; })}</ul>
    {rows.length > most && <button type="button" className="ds-next" onClick={() => setMost(most + 20)}>Show 20 more</button>}{!rows.length && <p className="fa-empty">{show === "open" && !q ? "You answered every line." : "No line fits."}</p>}
  </section>;
}
