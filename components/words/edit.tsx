"use client";

import { Eye, EyeOff, Mic, Square, Undo2 } from "lucide-react";
import { useRef, useState } from "react";
import type { WordChange, WordView } from "@/lib/words/types";
import { api } from "./client";

const NAMES: Record<string, string> = { en: "English meanings", pa: "Punjabi meanings", r: "Pronunciation", read: "Easy to misread", now: "In Punjabi today", hide: "Hidden", checked: "Checked by", t: "Meaning", x: "Explanation", p: "Punjabi" };
/** For page editors and the Founder. The uploaded record is kept: this wording is shown over it and can be put back. */
export function EditWord({ view, onView }: { view: WordView; onView: (v: WordView) => void }) {
  const o = view.original!, e = view.edit!, several = view.m.length + (view.hiddenSenses?.length ?? 0) > 1;
  const start = (): Record<string, string> => ({ ...(several ? Object.fromEntries(Object.entries(o.senses).flatMap(([id, s]) => (["t", "x", "p"] as const).map((k) => [`senses.${id}.${k}`, e.senses?.[id]?.[k] ?? s[k]]))) : { en: e.en ?? o.en, pa: e.pa ?? o.pa }), r: e.r ?? o.r, read: e.read ?? o.read, now: e.now ?? o.now, checked: e.checked ?? "" });
  const [text, setText] = useState(start), [error, setError] = useState(""), [done, setDone] = useState(""), [busy, setBusy] = useState(false), [by, setBy] = useState(""), [sound, setSound] = useState<{ blob: Blob; url: string } | null>(null), [recording, setRecording] = useState<MediaRecorder | null>(null), chunks = useRef<Blob[]>([]);
  const original = (f: string) => { const [a, id, k] = f.split("."); return a === "senses" ? o.senses[id][k as "t" | "x" | "p"] : f === "checked" ? "" : o[f as "en" | "pa" | "r" | "read" | "now"]; }, now = start(), changed = Object.keys(text).filter((f) => text[f].trim() !== now[f].trim());
  const run = async (job: () => Promise<{ view: WordView }>, note: string) => { setBusy(true); setDone(""); try { onView((await job()).view); setError(""); setDone(note); return true; } catch (x) { setError((x as Error).message); return false; } finally { setBusy(false); } };
  const put = (set: Record<string, string | null>, note: string) => run(() => api<{ view: WordView }>("", { method: "PUT", body: JSON.stringify({ word: view.w, set }) }), note);
  const undo = (c: WordChange) => void put({ [c.field]: c.before }, "Put back").then((ok) => ok && setText((x) => (c.field in x ? { ...x, [c.field]: c.before ?? original(c.field) } : x)));
  const field = (f: string, label: string, rowsShown: number, pa = false) => <label key={f} className="wd-field"><span>{label}</span><textarea rows={rowsShown} lang={pa ? "pa" : undefined} className={pa ? "font-gurmukhi" : undefined} maxLength={3000} value={text[f]} onChange={(x) => setText({ ...text, [f]: x.target.value })} />{text[f].trim() !== original(f).trim() && f !== "checked" && <button type="button" onClick={() => setText({ ...text, [f]: original(f) })}>Use the original wording</button>}</label>;
  const hideSense = (id: string) => Boolean(e.senses?.[id]?.hide);
  const record = async () => {
    try { const mic = await navigator.mediaDevices.getUserMedia({ audio: true }), rec = new MediaRecorder(mic); chunks.current = []; rec.ondataavailable = (x) => chunks.current.push(x.data); rec.onstop = () => { mic.getTracks().forEach((x) => x.stop()); const blob = new Blob(chunks.current, { type: rec.mimeType }); setSound({ blob, url: URL.createObjectURL(blob) }); setRecording(null); }; rec.start(); setRecording(rec); setTimeout(() => rec.state === "recording" && rec.stop(), 8000); } catch { setError("The microphone could not be used. You can choose a sound file instead."); }
  };
  return (
    <section className="wd-edit" aria-label="Edit this word">
      <div className="dr-head"><h2>Edit this word</h2><button type="button" className="dr-button" aria-pressed={Boolean(view.hidden)} disabled={busy} onClick={() => void put({ hide: view.hidden ? null : "yes" }, view.hidden ? "Visitors can see this word again" : "Hidden from visitors")}>{view.hidden ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}{view.hidden ? "Show this word" : "Hide this word"}</button></div>
      <form onSubmit={(x) => { x.preventDefault(); void put(Object.fromEntries(changed.map((f) => [f, text[f].trim() && text[f].trim() !== original(f).trim() ? text[f] : null])), "Saved"); }}>
        {several ? Object.keys(o.senses).map((id, i) => <fieldset key={id}><legend>Meaning {i + 1}{hideSense(id) && ", hidden"}</legend>{field(`senses.${id}.t`, "Meaning", 1)}{field(`senses.${id}.x`, "Explanation", 2)}{field(`senses.${id}.p`, "Punjabi", 1, true)}<button type="button" className="dr-button" disabled={busy} onClick={() => void put({ [`senses.${id}.hide`]: hideSense(id) ? null : "yes" }, hideSense(id) ? "This meaning shows again" : "This meaning is hidden")}>{hideSense(id) ? "Show this meaning" : "Hide this meaning"}</button></fieldset>) : <>{field("en", "English meanings, one on each line", 3)}{field("pa", "Punjabi meanings, one on each line", 2, true)}</>}
        {field("r", "Pronunciation", 1)}{field("read", "Easy to misread", 2)}{field("now", "In Punjabi today", 2)}
        {field("checked", "Checked by: write the name of the person who has checked this word. Leave it empty if nobody has.", 1)}
        <p className="wd-actions"><button className="dr-button dr-main" disabled={busy || !changed.length}>Save changes</button><span role="status">{done}</span></p>
      </form>
      <h3>Pronunciation recording</h3>
      <p className="dr-muted">Add a recording only after someone who knows the pronunciation has listened to it. Their name is shown beside it.</p>
      <div className="wd-actions">
        <button type="button" className="dr-button" onClick={() => (recording ? recording.stop() : void record())}>{recording ? <Square size={16} aria-hidden /> : <Mic size={16} aria-hidden />}{recording ? "Stop" : "Record"}</button>
        <label className="dr-button">Choose a sound file<input type="file" accept="audio/*" className="sr-only" onChange={(x) => { const f = x.target.files?.[0]; if (f) setSound({ blob: f, url: URL.createObjectURL(f) }); }} /></label>
        {view.audio && <button type="button" className="dr-button" disabled={busy} onClick={() => void run(() => api<{ view: WordView }>(new URLSearchParams({ word: view.w }).toString(), { method: "DELETE", path: "/audio" }), "Recording removed")}>Remove the recording</button>}
      </div>
      {sound && <div className="wd-actions"><audio controls src={sound.url} aria-label="Your recording" /><label className="wd-field"><span>Who checked it?</span><input value={by} maxLength={80} onChange={(x) => setBy(x.target.value)} /></label><button type="button" className="dr-button dr-main" disabled={busy || !by.trim()} onClick={() => void run(() => api<{ view: WordView }>(new URLSearchParams({ word: view.w, by }).toString(), { method: "PUT", path: "/audio", body: sound.blob, type: sound.blob.type || "audio/mpeg" }), "Recording added").then((ok) => ok && setSound(null))}>Add this recording</button></div>}
      {error && <p role="alert" className="dr-error">{error}</p>}
      {e.history.length > 0 && <details className="dr-more"><summary>History</summary><ol className="wd-history">{[...e.history].reverse().map((c, i) => <li key={e.history.length - i}><p><b>{NAMES[c.field.split(".").pop()!] ?? c.field}</b> <small>{c.by}, {new Date(c.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small></p><p><del>{c.before ?? "Original"}</del> <ins>{c.after ?? "Original"}</ins></p><button type="button" className="dr-button" disabled={busy} onClick={() => undo(c)}><Undo2 size={15} aria-hidden />Put back</button></li>)}</ol></details>}
    </section>
  );
}
