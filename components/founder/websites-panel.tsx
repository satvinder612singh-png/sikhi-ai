"use client";

import { useCallback, useEffect, useState } from "react";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { messageOf } from "./client";
import "./founder.css";

type Website = { id: string; name: string; domain: string; url: string; description: string; is_active: boolean };

async function call<T>(query = "", method = "GET", body?: object): Promise<T> {
  const res = await fetch(`/api/approved-sources${query}`, { method, cache: "no-store", headers: { ...(await getFreshAuthHeaders()), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) throw new Error(data?.error || "That did not work. Try again.");
  return data as T;
}

/** Websites that LearnSikhi names as sources. Removing one takes effect at once and can always be undone. */
export function WebsitesPanel() {
  const [list, setList] = useState<Website[] | null>(null), [busy, setBusy] = useState(""), [message, setMessage] = useState(""), [problem, setProblem] = useState(""), [name, setName] = useState(""), [url, setUrl] = useState(""), [note, setNote] = useState("");
  const load = useCallback(async () => { try { setList((await call<{ sources: Website[] }>("?all=1")).sources); } catch (e) { setProblem(messageOf(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const run = async (key: string, work: () => Promise<unknown>, done: string) => { setBusy(key); setProblem(""); setMessage(""); try { await work(); setMessage(done); await load(); return true; } catch (e) { setProblem(messageOf(e)); return false; } finally { setBusy(""); } };
  const add = async (e: React.FormEvent) => { e.preventDefault(); if (await run("add", () => call("", "POST", { name, url, description: note }), `${name} is on the list.`)) { setName(""); setUrl(""); setNote(""); } };
  const on = (list ?? []).filter((s) => s.is_active), off = (list ?? []).filter((s) => !s.is_active);
  const row = (s: Website) => (
    <li key={s.id}><div><a className="fa-name" href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a><p><span>{s.domain}</span><span>{s.description}</span></p></div>
      <div className="fa-row fa-small">{s.is_active
        ? <button type="button" disabled={!!busy} aria-label={`Remove ${s.name}`} onClick={() => void run(s.id, () => call(`?id=${encodeURIComponent(s.id)}`, "DELETE"), `${s.name} is off the website. You can put it back below.`)}>{busy === s.id ? "Removing…" : "Remove"}</button>
        : <button type="button" disabled={!!busy} aria-label={`Put back ${s.name}`} onClick={() => void run(s.id, () => call("", "PATCH", { id: s.id }), `${s.name} is back.`)}>{busy === s.id ? "Putting back…" : "Put back"}</button>}</div></li>
  );
  return (
    <section className="fa fa-panel">
      <header className="fa-head"><div><h1>Outside websites</h1><p className="fa-quiet">Writers can choose these websites as the source of an article, and Ask uses them as preferred sources. Changes show at once.</p></div></header>
      <div aria-live="polite">{message && <p className="fa-toast">{message}</p>}{problem && <p role="alert" className="fa-problem">{problem}</p>}</div>
      {!list ? !problem && <p role="status">Opening the list…</p> : <>
        {on.length ? <ul className="fa-list">{on.map(row)}</ul> : <p className="fa-empty">No websites are on the list.</p>}
        {off.length > 0 && <div><h2>Removed</h2><p className="fa-quiet">Visitors and writers do not see these.</p><ul className="fa-list">{off.map(row)}</ul></div>}
      </>}
      <form className="fa-website" onSubmit={(e) => void add(e)}>
        <h2>Add a website</h2>
        <label><span>Name</span><input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label><span>Address</span><input required maxLength={1000} placeholder="example.org" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
        <label><span>What it is good for (optional)</span><input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <button type="submit" className="fa-primary" disabled={!!busy}>{busy === "add" ? "Adding…" : "Add"}</button>
      </form>
    </section>
  );
}
