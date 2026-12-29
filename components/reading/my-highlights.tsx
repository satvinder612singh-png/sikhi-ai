"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Copy, Trash2 } from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { HL_COLOURS, HL_GO, type Highlight, type HlColour } from "@/lib/highlights";
import { useHighlights } from "./highlighter";

const day = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
/** Everything this person marked, page by page, the newest page first. Nobody else can open it. */
export function MyHighlights() {
  const { list, ready, uid, remove, recolour } = useHighlights(), [only, setOnly] = useState<HlColour | null>(null), [q, setQ] = useState(""), [say, setSay] = useState(""), [sure, setSure] = useState<string | null>(null);
  const pages = useMemo(() => { const w = q.trim().toLowerCase(), m = new Map<string, Highlight[]>(); for (const h of [...list].sort((a, b) => b.at.localeCompare(a.at))) if ((!only || h.colour === only) && (!w || `${h.quote} ${h.title}`.toLowerCase().includes(w))) m.set(h.page, [...(m.get(h.page) ?? []), h]); return [...m.values()]; }, [list, only, q]);
  const go = (id: string) => { try { sessionStorage.setItem(HL_GO, id); } catch { /* the page still opens, at its beginning */ } };
  const copy = async () => { try { await navigator.clipboard.writeText(pages.map((l) => `${l[0].title}\n${location.origin}${l[0].page}\n\n${l.map((h) => `“${h.quote}”`).join("\n\n")}`).join("\n\n\n")); setSay("Copied. You can paste them into your notes."); } catch { setSay("Your browser did not allow copying."); } };
  return <div className="min-h-screen flex flex-col"><Header solid /><main id="my-highlights" className="mh">
    <h1 className="font-serif">My highlights</h1><p className="mh-say">{uid ? "Only you can see these. They are kept on your profile, on every device where you sign in." : <>These are kept on this device only. <Link href="/login?next=%2Fprofile%2Fhighlights">Sign in</Link> to keep them on your profile.</>}</p>
    {!ready ? <p role="status">Opening your highlights…</p> : !list.length ? <div className="mh-none"><p>You have not marked anything yet.</p><p>Open something to read, select some words with your mouse or finger, and press a colour. The words are saved by themselves and you will find them here.</p><p><Link className="mh-btn" href="/khoji">Start reading</Link></p></div> : <>
      <div className="mh-tools"><label><span className="sr-only">Search in my highlights</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search in my highlights" /></label><div role="group" aria-label="Show one colour">{HL_COLOURS.map((c) => <button key={c.id} type="button" className="hl-dot" data-c={c.id} aria-label={`Only ${c.name.toLowerCase()}`} title={c.name} aria-pressed={only === c.id} onClick={() => setOnly(only === c.id ? null : c.id)} />)}</div><button type="button" className="mh-btn" onClick={() => void copy()}><Copy size={16} aria-hidden />Copy these</button></div>
      <p role="status" className="mh-say">{say || `${pages.reduce((n, l) => n + l.length, 0)} of ${list.length}`}</p>
      {pages.map((l) => <section key={l[0].page}><h2 className="font-serif"><Link href={l[0].page}>{l[0].title}</Link></h2><ul>{l.map((h) => <li key={h.id} data-c={h.colour}><blockquote className="read-text">{h.quote}</blockquote><div className="mh-row"><small>{day(h.at)}</small><Link href={h.page} onClick={() => go(h.id)}>Go to this place<ArrowRight size={15} aria-hidden /></Link>
        {sure === h.id ? <span>Take it away? <button type="button" onClick={() => { setSure(null); remove(h.id).then(() => setSay("Taken away."), (e: Error) => setSay(e.message)); }}>Yes</button><button type="button" onClick={() => setSure(null)}>No</button></span> : <span>{HL_COLOURS.filter((c) => c.id !== h.colour).map((c) => <button key={c.id} type="button" className="hl-dot" data-c={c.id} aria-label={`Make it ${c.name.toLowerCase()}`} title={c.name} onClick={() => void recolour(h.id, c.id).catch((e: Error) => setSay(e.message))} />)}<button type="button" aria-label="Take this highlight away" title="Take away" onClick={() => setSure(h.id)}><Trash2 size={16} /></button></span>}</div></li>)}</ul></section>)}
    </>}
  </main><Footer /></div>;
}
