"use client";

import { useEffect, useState } from "react";
import type { GuruProgress } from "@/lib/desk/progress";
import { STATES, type State } from "@/lib/desk/types";
import { useDesk } from "./desk";
import { founder, messageOf, post, save } from "./load";
import { csvLine } from "@/lib/desk/pack";

type Data = { gurus: GuruProgress[]; lists: { id: string; t: string; done: number }[] };
const ROWS: [string, string][] = [["chapter", "Chapters"], ["event", "Events"], ["person", "People"], ["place", "Places"], ["work", "Books and manuscripts"], ["source", "Sources"], ["sakhi", "Sakhis"], ["gurbani", "Gurbani references"], ["claim", "Claims"], ["question", "Open questions"], ["debate", "Disputed points"]];
const MISSING: [string, string][] = [["chapter", "chapters"], ["event", "events"], ["place", "places"], ["sakhi", "sakhis"], ["gurbani", "Gurbani references"]];
const deskOf = (g: GuruProgress, k: string) => (k === "work" ? 0 : k === "event" ? (g.desk.event ?? 0) + (g.desk.world ?? 0) : g.desk[k] ?? 0);

export function Progress() {
  const { go } = useDesk(), [d, setD] = useState<Data | null>(null), [bad, setBad] = useState(""), [n, setN] = useState<Record<string, string>>({});
  useEffect(() => { founder<Data>("desk/progress").then(setD).catch((e) => setBad(messageOf(e))); }, []);
  if (!d) return bad ? <p role="alert" className="fa-problem">{bad}</p> : <p role="status">Counting…</p>;
  const plan = async (g: GuruProgress) => { const v = Number(n[g.g]); try { await post("desk", { plan: g.g, count: v }); setD({ ...d, gurus: d.gurus.map((x) => (x.g === g.g ? { ...x, planned: v } : x)) }); setN((o) => { const c = { ...o }; delete c[g.g]; return c; }); } catch (e) { setBad(messageOf(e)); } };
  const csv = () => save("LearnSikhi research progress.csv", [["Guru", "What", "Public on the website", "Private on the desk"], ...d.gurus.flatMap((g) => ROWS.map(([k, t]) => [g.name, t, g.site[k] ?? 0, deskOf(g, k)]))].map(csvLine).join("\n"), "text/csv;charset=utf-8");
  return <section className="ds-progress" aria-label="Research progress"><div className="ds-actions"><div><h2>Research progress</h2><p>A draft is never counted as checked or approved. Only what you approve yourself counts as approved.</p></div><button type="button" onClick={csv}>Download as a table</button></div>{bad && <p role="alert" className="fa-problem">{bad}</p>}
    {d.gurus.map((g) => { const started = Object.keys(g.site).length + Object.keys(g.desk).length > 0, written = g.batches.length, ok = g.batches.filter((b) => b.approved).length, miss = MISSING.filter(([k]) => !(g.site[k] ?? 0) && !deskOf(g, k)).map(([, t]) => t);
      return <details key={g.g} className="ds-guru" open={started && g.g !== "general" ? true : undefined}><summary><b>{g.name}</b><small>{!started ? "Not started" : [`${written}${g.planned ? ` of ${g.planned}` : ""} ${written === 1 && !g.planned ? "batch" : "batches"} with a chapter`, `${g.site.chapter ?? 0} public chapters`, `${g.approvals} approved by you`].join(" · ")}</small></summary>
        {g.batches.length > 0 && <ol className="ds-batches" aria-label="Batches">{g.batches.map((b) => <li key={b.b} data-ok={b.approved || undefined} data-site={b.site > 0 || undefined}><b>{b.b}</b><small>{b.approved ? "Approved" : [b.site && "Public", b.desk && (b.step ? STATES[b.step] : "On the desk")].filter(Boolean).join(" · ")}</small></li>)}</ol>}
        <div className="ds-table"><table><thead><tr><th scope="col">What there is</th><th scope="col">Public</th><th scope="col">Private</th></tr></thead><tbody>{ROWS.filter(([k]) => (g.site[k] ?? 0) + deskOf(g, k) > 0).map(([k, t]) => <tr key={k}><th scope="row">{t}</th><td>{g.site[k] ?? 0}</td><td>{deskOf(g, k)}</td></tr>)}</tbody></table></div>
        {Object.keys(g.states).length > 0 && <p><b>Private records by step:</b> {(Object.keys(STATES) as State[]).filter((s) => g.states[s]).map((s) => `${STATES[s]} ${g.states[s]}`).join(", ")}.</p>}
        {g.drafts > 0 && <p><b>Still marked as a draft on the website:</b> {g.drafts} {g.drafts === 1 ? "chapter" : "chapters"}.</p>}{started && miss.length > 0 && g.g !== "general" && <p><b>Nothing yet:</b> {miss.join(", ")}.</p>}
        {g.g !== "general" && <form className="ds-inline" onSubmit={(e) => { e.preventDefault(); void plan(g); }}><label>Batches planned <input inputMode="numeric" pattern="\d{1,3}" value={n[g.g] ?? (g.planned === null ? "" : String(g.planned))} onChange={(e) => setN({ ...n, [g.g]: e.target.value })} placeholder="?" /></label>{n[g.g] !== undefined && <button type="submit">Save</button>}{ok > 0 && <span className="fa-quiet">{ok} approved</span>}</form>}</details>; })}
    {d.lists.length > 0 && <p>There are {d.lists.length} lists with proposed corrections or open points, and you answered {d.lists.reduce((x, l) => x + l.done, 0)} of their lines. <button type="button" className="fa-link" onClick={() => go({ tab: "check" })}>Open the lists</button></p>}
  </section>;
}
