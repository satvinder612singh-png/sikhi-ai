"use client";

import { useState, type ReactNode } from "react";
import { ArrowUpRight, Bookmark, Check, Search } from "lucide-react";
import type { Node } from "@/lib/khoji-one/types";
import { fold } from "@/lib/khoji-one/text";
import { useBookmarks, useKhoji, useStops } from "./state";

export function ChapterLink({ chapter, children }: { chapter: Node; children: ReactNode }) {
  const { pick } = useKhoji();
  if (!chapter.href || chapter.priv || chapter.hid)
    return <button className="kx-link" type="button" onClick={() => pick(chapter.id)}>{children}</button>;
  return <a data-still className="kx-link ls-chapter-link" href={chapter.href} onClick={e => {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    pick(chapter.id);
  }}>{children}</a>;
}

export function ChapterIndex({ guru }: { guru: string }) {
  const { net } = useKhoji();
  const [query, filter] = useState("");
  const stops = useStops(), [saved] = useBookmarks();
  const all = net.nodes.filter(n => n.kind === "chapter" && n.g?.includes(guru));
  const read = all.filter(n => stops[n.id]?.done).length, begun = all.filter(n => stops[n.id] && !stops[n.id].done).sort((a,b) => stops[b.id].at - stops[a.id].at)[0];
  const matches = all.map((n,i) => ({n,i})).filter(({n,i}) =>
    fold([String(i+1).padStart(2,"0"), n.label, n.pa, ...(n.alt ?? [])].join(" ")).includes(fold(query.trim())));
  if (!all.length) return <p>Research to come.</p>;
  return <section className="ls-index" aria-label="Chapters">
    <div><h2>Chapters <span>{all.length}</span></h2>
      <label><Search size={16} aria-hidden /><input type="search" aria-label="Find a chapter by title or number" value={query} placeholder="Find a chapter" onChange={e => filter(e.target.value)} /></label>
    </div>
    {(read > 0 || begun) && <div className="ls-journey">
      <p><b>{read} of {all.length}</b> chapters read</p>
      <div role="img" aria-label={`${read} of ${all.length} chapters read`}>{all.map(n => <i key={n.id} style={{ "--p": `${stops[n.id]?.done ? 100 : stops[n.id]?.pct ?? 0}%` } as React.CSSProperties} />)}</div>
      {begun && <p>Continue: <ChapterLink chapter={begun}>{all.indexOf(begun)+1}. {begun.label}</ChapterLink> <small>{stops[begun.id].pct}% read</small></p>}
    </div>}
    <ol>{matches.map(({n,i}) => <li key={n.id}>
      <ChapterLink chapter={n}><span>{String(i+1).padStart(2,"0")}</span><b>{n.label}{(saved.includes(n.id) || stops[n.id]) && <small>{saved.includes(n.id) && <><Bookmark size={13} aria-hidden /> Bookmarked{stops[n.id] ? ". " : ""}</>}{stops[n.id]?.done ? "Read" : stops[n.id] ? `${stops[n.id].pct}% read` : ""}</small>}</b>{stops[n.id]?.done ? <Check size={16} aria-hidden /> : <ArrowUpRight size={16} aria-hidden />}</ChapterLink>
    </li>)}</ol>
    {!matches.length && <p role="status">No matching title. <button type="button" className="kx-link" onClick={() => filter("")}>Show every chapter</button></p>}
  </section>;
}
