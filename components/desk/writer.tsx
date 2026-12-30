"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Lock, Pencil, Plus, StickyNote } from "lucide-react";
import { FounderError } from "@/components/founder/client";
import { findPages, type EditorHandle, type Page } from "@/components/editor/rich-text-editor";
import { type Block, blocksOf, joinBlocks, keepsGurmukhi, locked, notesInPlace } from "@/lib/khoji-one/ease";
import { shaOf, type Content, type Fact, type Item } from "@/lib/desk/types";
import { useDesk } from "./desk";
import { messageOf, post, sendFile } from "./load";
import { Words } from "./words";

const RichTextEditor = dynamic(() => import("@/components/editor/rich-text-editor").then((m) => m.RichTextEditor), { ssr: false, loading: () => <p role="status">Opening the writing tools…</p> });
type Row = Block & { key: number; /** A research note, until its words are written. */ note?: true };
type State = { t: string; list: Row[]; facts: Fact[] };
let count = 0;
const rows = (text: string): Row[] => blocksOf(text).filter((b) => b.text).map((b) => ({ ...b, key: (count += 1) })), clock = (s: string) => new Date(s).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
/** A table or a data file is one piece. Taking it apart into paragraphs would damage it. */
export const onePiece = (i: Item, c: Content) => i.kind === "data" || i.kind === "register" || /^\s*[[{]/.test(c.text);
const DISPUTED = "> **Disputed.** ", NOTE = "> **Research note.** ";

/** Writing, one paragraph at a time. What is not opened stays exactly as it is, letter for letter. Everything is kept as a private draft while you write. */
export function Writer({ item, content, draft, done }: { item: Item; content: Content; draft: { text: string; facts?: Fact[]; t: string; base: number; at: string } | null; done: (saved: Item | null) => void }) {
  const { hold, desk } = useDesk(), whole = onePiece(item, content), first = draft && draft.base === item.n ? draft : null, [s, setS] = useState<State>(() => ({ t: first?.t || item.t, list: whole ? [{ text: first?.text ?? content.text, gap: "", key: 0 }] : rows(first?.text ?? content.text), facts: first?.facts ?? content.facts ?? [] })), [past, setPast] = useState<State[]>([]), [at, setAt] = useState<number | null>(null), [busy, setBusy] = useState(false), [say, setSay] = useState<{ bad?: boolean; t: string } | null>(first ? { t: `Your private draft from ${clock(first.at)} is open.` } : null), [ask, setAsk] = useState<"punjabi" | "drop" | null>(null), [kept, setKept] = useState(first?.at ?? "");
  const editor = useRef<EditorHandle>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), sent = useRef<string | null>(null), bar = useRef<HTMLDivElement>(null);
  const gurbani = item.kind === "gurbani", text = joinBlocks(s.list), body = JSON.stringify([s.t, text, s.facts]), start = useMemo(() => JSON.stringify([item.t, whole ? content.text : joinBlocks(rows(content.text)), content.facts ?? []]), [item.t, content, whole]), differs = body !== start, was = useMemo(() => new Set(blocksOf(content.text).map((b) => b.text)), [content.text]);
  if (sent.current === null) sent.current = first ? body : "";
  const change = useCallback((f: (x: State) => State) => setS((x) => { setPast((p) => [...p.slice(-60), x]); return f(x); }), []);
  // The words are kept two seconds after the last change. A draft is private and is not a version yet.
  useEffect(() => { clearTimeout(timer.current); if (!differs || body === sent.current || !s.t.trim()) return; timer.current = setTimeout(() => { post<{ at: string }>("desk/item", { do: "draft", id: item.id, text, facts: s.facts, t: s.t, base: item.n }).then((r) => { sent.current = body; setKept(r.at); }).catch((e) => setSay({ bad: true, t: `Your words could not be kept just now. ${messageOf(e)}` })); }, 2000); return () => clearTimeout(timer.current); }, [body, differs, item.id, item.n, s.facts, s.t, text]);
  const risky = differs || at !== null; useEffect(() => { hold(risky); return () => hold(false); }, [risky, hold]);
  useEffect(() => { if (!risky) return; const stop = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", stop); return () => window.removeEventListener("beforeunload", stop); }, [risky]);
  /** Takes the words out of the open paragraph. */
  const finish = (): State | null => {
    if (at === null) return s; const row = s.list.find((b) => b.key === at), raw = notesInPlace(editor.current?.markdown() ?? "").trim(), now = row?.note && raw ? NOTE + raw.replace(/\n/g, "\n> ") : raw; if (!row) { setAt(null); return s; }
    if (row.text && !keepsGurmukhi(row.text, now)) { setSay({ bad: true, t: "Some Punjabi words in this paragraph are changed or gone. Press Cancel to bring them back. If you want to change them, take the paragraph out and write a new one." }); return null; }
    setSay(null); setAt(null); if (now === row.text) return s; const next = { ...s, list: s.list.flatMap((b) => (b.key !== at ? [b] : now ? rows(now).map((x, i) => ({ ...x, gap: "\n\n", key: i ? x.key : b.key })) : [])) }; setPast((p) => [...p.slice(-60), s]); setS(next); return next;
  };
  const add = (i: number, note?: true) => { const x = finish(); if (!x) return; const key = (count += 1); setS({ ...x, list: [...x.list.slice(0, i), { text: "", gap: "\n\n", key, ...(note ? { note } : {}) }, ...x.list.slice(i)] }); setAt(key); };
  const cancel = () => { setSay(null); setS((x) => ({ ...x, list: x.list.filter((b) => b.key !== at || b.text) })); setAt(null); };
  const move = (i: number, by: number) => { const head = /^(#{1,6}) /.exec(s.list[i].text)?.[1].length ?? 0; let end = i + 1; if (head) while (end < s.list.length && !((/^(#{1,6}) /.exec(s.list[end].text)?.[1].length ?? 9) <= head)) end += 1;
    // A heading takes its whole section with it.
    const part = s.list.slice(i, end), rest = [...s.list.slice(0, i), ...s.list.slice(end)]; let to = i + by; if (head && by < 0) { to = i - 1; while (to > 0 && !((/^(#{1,6}) /.exec(rest[to].text)?.[1].length ?? 9) <= head)) to -= 1; } else if (head) { to = i + 1; while (to < rest.length && !((/^(#{1,6}) /.exec(rest[to].text)?.[1].length ?? 9) <= head)) to += 1; }
    to = Math.max(0, Math.min(rest.length, to)); change((x) => ({ ...x, list: [...rest.slice(0, to), ...part, ...rest.slice(to)] })); };
  const undo = () => { const p = past[past.length - 1]; if (!p) return; setPast(past.slice(0, -1)); setS(p); setAt(null); setSay(null); };
  const save = async (punjabi = false) => {
    const x = finish(); if (!x) return; if (!x.t.trim()) { setSay({ bad: true, t: "Write a title first." }); return; } setBusy(true); setAsk(null); clearTimeout(timer.current);
    try { const r = await post<{ item: Item }>("desk/item", { do: "save", id: item.id, base: item.n, text: joinBlocks(x.list), facts: x.facts, t: x.t.trim(), ...(punjabi ? { punjabi: true } : {}) }); hold(false); done(r.item); return; }
    catch (e) { if (e instanceof FounderError && e.data.punjabi) setAsk("punjabi"); else setSay({ bad: true, t: messageOf(e) }); } setBusy(false); requestAnimationFrame(() => bar.current?.scrollIntoView({ block: "nearest" }));
  };
  const drop = async () => { setBusy(true); clearTimeout(timer.current); try { await post("desk/item", { do: "forget", id: item.id }); hold(false); done(null); } catch (e) { setSay({ bad: true, t: messageOf(e) }); setBusy(false); } };
  const picture = async (f: File) => { const data = new Uint8Array(await f.arrayBuffer()), sha = await shaOf(data); await sendFile(f.name, sha, data); return `/api/founder/desk/file?sha=${sha}&name=${encodeURIComponent(f.name.replace(/[()\s]+/g, "-"))}`; };
  const find = async (q: string): Promise<Page[]> => { const w = q.toLowerCase(); return [...desk.items.filter((i) => i.id !== item.id && i.t.toLowerCase().includes(w)).slice(0, 6).map((i) => ({ href: `/admin/research?open=${encodeURIComponent(i.id)}`, name: i.t, what: "On your desk, private" })), ...(await findPages(q).catch(() => []))]; };

  return <div className="ds-write">
    <label className="fa-field ds-title">Title<input value={s.t} maxLength={300} onChange={(e) => { const t = e.target.value; setS((x) => ({ ...x, t })); }} /></label>
    {gurbani ? <p className="ds-lock"><Lock size={16} aria-hidden />Gurbani and its reference stay as they are. You can change the title and the details.</p> : <>
      {s.facts.length > 0 && <fieldset className="ds-factedit"><legend>Details</legend>{s.facts.map(([a, b], i) => <label key={i} className="fa-field">{a}<textarea rows={Math.min(6, Math.ceil(b.length / 90) + 1)} value={b} onChange={(e) => { const v = e.target.value; setS((x) => ({ ...x, facts: x.facts.map((f, k) => (k === i ? [a, v] : f)) })); }} /></label>)}</fieldset>}
      {whole ? <label className="fa-field">{/^\s*[[{]/.test(content.text) ? "Data (JSON)" : "Table (CSV): one line for each row, with commas between the cells"}<textarea className="ds-plain" rows={24} spellCheck={false} value={text} onChange={(e) => { const v = e.target.value; setS((x) => ({ ...x, list: [{ text: v, gap: "", key: 0 }] })); }} /></label> : <><p className="fa-quiet">Press a paragraph to change it. Press a plus to write something new. You can paste your own research in.</p>
      <div className="td-list gr-text">
        <button type="button" className="td-plus" onClick={() => add(0)}><Plus size={17} aria-hidden /><span>Write here</span></button>
        {s.list.map((b, i) => { const shut = locked(b.text), head = /^#{1,6} /.test(b.text), disputed = b.text.startsWith(DISPUTED); return <div key={b.key}>
          {at === b.key ? <div className="td-open" role="group" aria-label="Your paragraph"><RichTextEditor ref={editor} value={b.text} onChange={() => {}} label={b.note ? "Research note" : "Paragraph"} placeholder={b.note ? "Write your research note…" : "Write or paste here…"} onUpload={picture} onFind={find} /><div className="td-acts"><button type="button" className="fa-primary" onClick={() => finish()}>Done with this paragraph</button><button type="button" onClick={cancel}>Cancel</button>{b.text && <button type="button" onClick={() => { change((x) => ({ ...x, list: x.list.filter((y) => y.key !== b.key) })); setAt(null); }}>Take it out</button>}</div></div>
          : <div className="td-row" data-new={!was.has(b.text) || undefined} data-shut={shut ?? undefined}><div className="td-words" onClick={(e) => { if (shut || (e.target as Element).closest("a, button")) return; if (finish()) setAt(b.key); }}><Words text={b.text} /></div>
            <div className="td-side">{shut ? <span className="td-lock"><Lock size={15} aria-hidden />{shut === "gurbani" ? "Gurbani stays as it is" : "A drawing"}</span> : <button type="button" aria-label={`Edit this paragraph: ${b.text.replace(/[*_#>]/g, "").trim().slice(0, 40)}`} onClick={() => { if (finish()) setAt(b.key); }}><Pencil size={15} aria-hidden />Edit</button>}
              <details className="ds-dots"><summary>More<span className="sr-only"> for this paragraph</span></summary><div onClick={(e) => { (e.currentTarget.parentElement as HTMLDetailsElement).open = false; }}><button type="button" disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={16} aria-hidden />{head ? "Move this section up" : "Move up"}</button><button type="button" disabled={i === s.list.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} aria-hidden />{head ? "Move this section down" : "Move down"}</button>
                {!shut && !head && (disputed || !/^\s*(>|\||[-*+]\s|\d+\.|!\[)/.test(b.text)) && <button type="button" onClick={() => change((x) => ({ ...x, list: x.list.map((y) => (y.key === b.key ? { ...y, text: disputed ? y.text.slice(DISPUTED.length).replace(/\n> /g, "\n") : DISPUTED + y.text.replace(/\n/g, "\n> ") } : y)) }))}><AlertTriangle size={16} aria-hidden />{disputed ? "No longer disputed" : "Mark as disputed"}</button>}<button type="button" onClick={() => add(i + 1, true)}><StickyNote size={16} aria-hidden />Add a research note</button></div></details></div></div>}
          <button type="button" className="td-plus" onClick={() => add(i + 1)}><Plus size={17} aria-hidden /><span>Write here</span></button></div>; })}
      </div></>}</>}
    <div className="td-bar" ref={bar} role="region" aria-label="Save your work">
      {say && <p role="status" data-bad={say.bad || undefined}>{say.t}</p>}
      {ask === "punjabi" ? <p>Some Punjabi words from the old text are changed or gone. Is that what you want? The old version is kept. <button type="button" className="fa-primary" disabled={busy} onClick={() => void save(true)}>Yes, save it</button> <button type="button" onClick={() => setAsk(null)}>No, go back</button></p>
      : ask === "drop" ? <p>Forget the changes that you have not saved? The last saved version stays. <button type="button" disabled={busy} onClick={() => void drop()}>Yes, forget them</button> <button type="button" className="fa-primary" onClick={() => setAsk(null)}>No, keep them</button></p>
      : <div className="td-acts"><span role="status">{!differs ? "Nothing changed" : body === sent.current && kept ? `Kept as a private draft, ${clock(kept)}` : "Keeping your words…"}</span><button type="button" disabled={!past.length || at !== null} onClick={undo}>Undo</button><button type="button" disabled={busy} onClick={() => (differs || draft ? setAsk("drop") : done(null))}>{differs || draft ? "Forget changes" : "Close"}</button><button type="button" className="fa-primary" disabled={busy || (!differs && at === null)} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button></div>}
    </div>
  </div>;
}
