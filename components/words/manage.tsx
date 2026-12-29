"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Settings } from "@/lib/words/types";
import { api, many, ROOT } from "./client";

function Switch({ on, title, about, disabled, onChange }: { on: boolean; title: string; about: string; disabled: boolean; onChange: (on: boolean) => void }) {
  return <li className="wd-switch"><div><h2>{title}</h2><p>{about}</p></div><button type="button" role="switch" aria-checked={on} aria-label={title} disabled={disabled} onClick={() => onChange(!on)}><i aria-hidden="true" /><span>{on ? "On" : "Off"}</span></button></li>;
}
/** The Founder's own page: who can see the dictionary, and which file it uses. */
export function ManageWords({ first }: { first: Settings }) {
  const router = useRouter(), [s, setS] = useState(first), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  const run = async (job: () => Promise<{ settings: Settings; added?: number }>, note: (r: { settings: Settings; added?: number }) => string) => { setBusy(true); setDone(""); setError(""); try { const r = await job(); setS(r.settings); setDone(note(r)); router.refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const set = (change: object, note: string) => run(() => api("", { method: "POST", body: JSON.stringify(change) }), () => note);
  return (
    <div className="wd-manage">
      <h1>Dictionary settings</h1>
      <ul>
        <Switch on={s.live} disabled={busy || !s.file} title="Show the new dictionary to everyone" about={!s.file ? "Upload the dictionary file below first." : s.live ? "Anyone who opens the website can see it. Turn it off to hide it again." : "Only you and your page editors can see it. Visitors still see the earlier dictionary."} onChange={(live) => void set({ live }, live ? "The dictionary is live" : "The dictionary is hidden")} />
        <Switch on={s.scholars} disabled={busy || !s.file} title="Show “What the scholars say”" about="These notes describe or quote modern commentaries and translations, which other people may own. Turn this on when you are happy that you can publish them." onChange={(scholars) => void set({ scholars }, scholars ? "Visitors can see the scholars’ notes when the dictionary is live" : "The scholars’ notes are hidden")} />
      </ul>
      <section><h2>Dictionary file</h2>
        <p>{s.file && !s.uploadedAt ? `${many(s.words, "word")} and ${many(s.meanings, "meaning")}. They come with the website. The other words say that their meaning is not written yet.` : s.file ? `${many(s.words, "word")} and ${many(s.meanings, "meaning")}, uploaded ${new Date(s.uploadedAt!).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.` : "Nothing has been uploaded yet."}</p>
        <p className="dr-muted">A new file adds words. Your corrections and hidden words are kept, and a file that would lose words is refused.</p>
        <label className="dr-button dr-main" aria-disabled={busy}>{busy ? "Working…" : s.file ? "Upload a newer file" : "Choose the dictionary file"}<input type="file" accept=".gz" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => api("", { method: "POST", body: await f.arrayBuffer(), type: "application/gzip" }), (r) => `Uploaded. ${many(r.added ?? 0, "word")} added.`); }} /></label>
      </section>
      <p role="status" className="wd-done">{done}</p>{error && <p role="alert" className="dr-error">{error}</p>}
      <section><h2>Correct or hide one word</h2><p>Open any word and choose “Edit or hide”. People you have given the page editor role can do this too. They cannot change the two switches above.</p>{s.file && <p className="wd-actions"><Link className="dr-button dr-main" href={`${ROOT}/fill`}>Write the missing meanings</Link><Link className="dr-button" href={ROOT}>Open the dictionary</Link></p>}</section>
    </div>
  );
}
