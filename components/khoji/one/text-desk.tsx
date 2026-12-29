"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Lock, Pencil, Plus } from "lucide-react";
import { Markdown } from "@/components/khoji/markdown";
import type { EditorHandle } from "@/components/editor/rich-text-editor";
import { type Block, blocksOf, joinBlocks, keepsGurmukhi, locked, notesInPlace } from "@/lib/khoji-one/ease";
import { readJson, useKhoji } from "./state";

const RichTextEditor = dynamic(() => import("@/components/editor/rich-text-editor").then((m) => m.RichTextEditor), { ssr: false, loading: () => <p role="status">Opening the writing tools…</p> });
type Sent = { key: string; name: string; at: string; text: string; note: string; stale: boolean };
type Read = { id: string; label: string; may: "founder" | "scholar"; text: string; base: string; seed: string; changed: boolean; draft: { text: string; at: string; state: "draft" | "sent" | "declined"; stale: boolean; answer?: string } | null; sent: Sent[]; old: { v: string; at: string; name: string }[] };
type Row = Block & { key: number };
let count = 0;
const rows = (text: string): Row[] => blocksOf(text).filter((b) => b.text).map((b) => ({ ...b, key: (count += 1) })), when = (s: string) => new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const shown = (s: string) => s.replace(/[\uE001\uE002]/g, " (known mistake) ");

let flash: { id: string; t: string; at: number } | null = null;
/** Says on the page itself that it was saved. The page may be drawn anew in between, so the words wait here. */
export function Saved({ id }: { id: string }) {
  const [say, set] = useState(""); useEffect(() => { if (flash?.id !== id || Date.now() - flash.at > 9000) return; set(flash.t); const t = setTimeout(() => { set(""); flash = null; }, 7000); return () => clearTimeout(t); }, [id]);
  return say ? <p className="td-say td-flash" role="status">{say}</p> : null;
}

/** Write on a page, one paragraph at a time. A paragraph that nobody opens stays exactly as it is, letter for letter. */
export function TextDesk({ id, done, warn }: { id: string; done: (changed: boolean) => void; /** Tells the window around it that something is not kept yet. */ warn: (open: boolean) => void }) {
  const { reload } = useKhoji(), [d, setD] = useState<Read | null>(null), [list, setList] = useState<Row[]>([]), [at, setAt] = useState<number | null>(null), [say, setSay] = useState<{ bad: boolean; t: string } | null>(null), [busy, setBusy] = useState(false), [from, setFrom] = useState<Sent | null>(null), [note, setNote] = useState(""), [sure, setSure] = useState<"first" | "leave" | "public" | null>(null), [kept, setKept] = useState("");
  const editor = useRef<EditorHandle>(null), bar = useRef<HTMLDivElement>(null), saved = useRef(false);
  const start = useCallback((r: Read, text: string) => { setList(rows(text)); setKept(joinBlocks(rows(text))); setAt(null); setSure(null); setD(r); }, []);
  const load = useCallback(async (fresh = false) => { const r = await readJson<Read>(`/api/khoji/text?id=${encodeURIComponent(id)}`); start(r, !fresh && r.draft ? r.draft.text : r.text || r.seed); setFrom(null); }, [id, start]);
  useEffect(() => { load().catch((e: Error) => setSay({ bad: true, t: e.message })); }, [load]);
  const text = joinBlocks(list), live = d ? d.text || d.seed : "", was = useMemo(() => new Set(blocksOf(live).map((b) => b.text)), [live]), liveText = useMemo(() => joinBlocks(rows(live)), [live]), changed = list.filter((b) => !was.has(b.text)).length, differs = text.trim() !== liveText.trim(), open = at !== null || text !== kept;
  useEffect(() => { warn(open); return () => warn(false); }, [open, warn]);
  useEffect(() => { if (!open) return; const stop = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", stop); return () => window.removeEventListener("beforeunload", stop); }, [open]);

  const send = async (what: "save" | "draft" | "send" | "forget" | "first" | "decline") => {
    if (!d) return; setBusy(true); setSay(null); setSure(null);
    try {
      const r = await readJson<{ say: string }>("/api/khoji/text", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: what, id, text: differs ? text : live, base: d.base, ...(note ? { note } : {}), ...(from && ["save", "decline"].includes(what) ? { from: from.key } : {}) }) });
      if (what === "save" || what === "first") { flash = { id, t: r.say, at: Date.now() }; warn(false); reload(); done(true); return; } setNote("");
      if (what === "draft") { setKept(text); setD(await readJson<Read>(`/api/khoji/text?id=${encodeURIComponent(id)}`)); } else await load(what !== "send"); setSay({ bad: false, t: r.say });
    } catch (e) { setSay({ bad: true, t: (e as Error).message }); } finally { setBusy(false); bar.current?.scrollIntoView({ block: "nearest" }); }
  };
  /** Takes the words out of the open editor. Nothing is taken when Punjabi letters are missing. */
  const finish = (): boolean => {
    if (at === null) return true; const row = list.find((b) => b.key === at), now = notesInPlace(editor.current?.markdown() ?? "").trim(); if (!row) { setAt(null); return true; }
    if (!keepsGurmukhi(row.text, now)) { setSay({ bad: true, t: "The Punjabi words in this paragraph must stay as they were. Press Cancel to bring them back." }); return false; }
    setSay(null); setList((l) => l.flatMap((b) => (b.key !== at ? [b] : now ? blocksOf(now).filter((x) => x.text).map((x, i) => ({ ...x, gap: "\n\n", key: i ? (count += 1) : b.key })) : []))); setAt(null); return true;
  };
  const add = (i: number) => { if (!finish()) return; const key = (count += 1); setList((l) => { const n = [...l]; n.splice(i, 0, { text: "", gap: "\n\n", key }); return n; }); setAt(key); };
  const cancel = () => { setSay(null); setList((l) => l.filter((b) => b.text || b.key !== at)); setAt(null); };
  const move = (i: number, by: number) => setList((l) => { const n = [...l], z = i + by; if (z < 0 || z >= n.length) return l; [n[i], n[z]] = [n[z], n[i]]; return n; });
  const leave = () => { if (open && sure !== "leave") { setSure("leave"); return; } done(saved.current); };
  if (!d) return <div className="td"><p role="status">{say?.t ?? "Opening the page for writing…"}</p>{say && <button type="button" className="kx-btn" onClick={() => done(false)}>Go back</button>}</div>;
  const founder = d.may === "founder";
  return <div className="td">
    <header className="td-head"><h1>{d.label}</h1><p>Press a paragraph to change it or make it longer. Press a plus to write something new. You can paste your own research in.</p>
      {d.draft && !from && <p className="td-say">{d.draft.state === "sent" ? "The Founder has your text from" : d.draft.state === "declined" ? "The Founder set aside your text from" : "This is your private draft from"} {when(d.draft.at)}.{d.draft.answer && ` They wrote: “${d.draft.answer}”`}{d.draft.stale && " The page was changed after you began."} <button type="button" className="kx-link" onClick={() => void send("forget")} disabled={busy}>Throw it away</button></p>}
      {!d.text && !d.draft && d.seed && <p className="td-say">This page has no text of its own yet. It begins with the words that visitors see today.</p>}
      {founder && d.sent.map((s) => <div key={s.key} className="td-say"><p><b>{s.name}</b> sent a text for this page, {when(s.at)}.{s.note && ` “${s.note}”`}{s.stale && " The page was changed since then."}</p>{from?.key === s.key ? <p>You are looking at it now. Changed paragraphs have a line beside them. <button type="button" className="kx-link" onClick={() => void load(true)}>Back to the page</button> <button type="button" className="kx-link" disabled={busy} onClick={() => void send("decline")}>Set it aside</button></p> : <button type="button" className="kx-btn" disabled={open} onClick={() => { start(d, s.text); setFrom(s); }}>Look at it</button>}</div>)}
    </header>
    <div className="td-list gr-text">
      <button type="button" className="td-plus" onClick={() => add(0)}><Plus size={17} aria-hidden /><span>Write here</span></button>
      {list.map((b, i) => { const shut = locked(b.text); return <div key={b.key}>
        {at === b.key ? <div className="td-open" role="group" aria-label="Your paragraph"><RichTextEditor ref={editor} value={b.text} onChange={() => {}} label="Paragraph" placeholder="Write or paste here…" /><div className="td-acts"><button type="button" className="kx-btn" data-main onClick={finish}>Done with this paragraph</button><button type="button" className="kx-btn" onClick={cancel}>Cancel</button>{b.text && <button type="button" className="kx-btn" onClick={() => { if (!keepsGurmukhi(b.text, "")) { setSay({ bad: true, t: "This paragraph has Punjabi words, so it cannot be taken out." }); return; } setSay(null); setList((l) => l.filter((x) => x.key !== b.key)); setAt(null); }}>Take it out</button>}</div>{say?.bad && <p className="td-say" data-bad role="alert">{say.t}</p>}</div>
        : <div className="td-row" data-new={!was.has(b.text) || undefined} data-shut={shut ?? undefined}><div className="td-words" onClick={(e) => { if (shut || (e.target as Element).closest("a, button")) return; if (finish()) setAt(b.key); }}><Markdown text={shown(b.text)} /></div>
          <div className="td-side">{shut ? <span className="td-lock"><Lock size={15} aria-hidden />{shut === "gurbani" ? "Gurbani stays as it is" : "A drawing"}</span> : <button type="button" className="kx-btn" aria-label={`Change this paragraph: ${b.text.replace(/[*_#>]/g, "").trim().slice(0, 40)}`} onClick={() => { if (finish()) setAt(b.key); }}><Pencil size={15} />Edit</button>}{!shut && !was.has(b.text) && <><button type="button" className="kx-icon" aria-label="Move up" disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={16} /></button><button type="button" className="kx-icon" aria-label="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button></>}</div></div>}
        <button type="button" className="td-plus" onClick={() => add(i + 1)}><Plus size={17} aria-hidden /><span>Write here</span></button></div>; })}
    </div>
    {founder && (d.changed || d.old.length > 0) && <details className="rd-more"><summary>Earlier versions <small>Nothing is ever lost</small></summary><ul className="kx-items">{d.old.map((o) => <li key={o.v}><button type="button" className="kx-link" disabled={open} onClick={() => { readJson<{ text: string }>(`/api/khoji/text?id=${encodeURIComponent(id)}&v=${encodeURIComponent(o.v)}`).then((r) => { start(d, r.text); setSay({ bad: false, t: `You are looking at the version of ${when(o.at)}. Press “Show to everyone” to use it.` }); }).catch((e: Error) => setSay({ bad: true, t: e.message })); }}>{when(o.at)}{o.name && `, ${o.name}`}</button></li>)}</ul>
      {d.changed && (sure === "first" ? <p className="td-say">Put the first text back on the page? Your versions stay in this list. <button type="button" className="kx-btn" data-main disabled={busy} onClick={() => void send("first")}>Yes, put it back</button> <button type="button" className="kx-btn" onClick={() => setSure(null)}>No</button></p> : <button type="button" className="kx-btn" disabled={open} onClick={() => setSure("first")}>Put the first text back</button>)}</details>}
    <div className="td-bar" ref={bar} role="region" aria-label="Keep your work">
      {say && !(say.bad && at !== null) && <p role="status" data-bad={say.bad || undefined}>{say.t}</p>}
      {sure === "leave" ? <p>Some of your words are not kept yet. <button type="button" className="kx-btn" onClick={() => setSure(null)}>Stay here</button> <button type="button" className="kx-btn" onClick={() => done(saved.current)}>Leave without them</button></p>
      : sure === "public" ? <p>{changed} {changed === 1 ? "paragraph is" : "paragraphs are"} new or changed. Everyone will read this text. <button type="button" className="kx-btn" data-main disabled={busy} onClick={() => void send("save")}>Yes, show it</button> <button type="button" className="kx-btn" onClick={() => setSure(null)}>Not yet</button></p>
      : <>{!founder && differs && <label>A word to the Founder, if you like<input value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} /></label>}
        <div className="td-acts"><span>{!differs ? "Nothing changed" : `${changed || "Some"} changed`}</span><button type="button" className="kx-btn" onClick={leave}>Close</button><button type="button" className="kx-btn" disabled={busy || at !== null || !differs || text === kept && Boolean(d.draft)} onClick={() => void send("draft")}>Keep it private</button><button type="button" className="kx-btn" data-main disabled={busy || at !== null || !differs} onClick={() => (founder ? setSure("public") : void send("send"))}>{founder ? "Show to everyone" : "Send to the Founder"}</button></div></>}
    </div>
  </div>;
}
