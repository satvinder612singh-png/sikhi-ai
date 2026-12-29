"use client";

import { useState, type ReactNode } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import type { Node } from "@/lib/khoji-one/types";
import { fold } from "@/lib/khoji-one/text";
import { useKhoji } from "./state";

export function ChapterLink({ chapter, children }: { chapter: Node; children: ReactNode }) {
  const { pick } = useKhoji();
  if (!chapter.href || chapter.priv || chapter.hid)
    return <button className="kx-link" type="button" onClick={() => pick(chapter.id)}>{children}</button>;
  return <a className="kx-link ls-chapter-link" href={chapter.href} onClick={e => {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    pick(chapter.id);
  }}>{children}</a>;
}

export function ChapterIndex({ guru }: { guru: string }) {
  const { net } = useKhoji();
  const [query, filter] = useState("");
  const all = net.nodes.filter(n => n.kind === "chapter" && n.g?.includes(guru));
  const matches = all.map((n,i) => ({n,i})).filter(({n,i}) =>
    fold([String(i+1).padStart(2,"0"), n.label, n.pa, ...(n.alt ?? [])].join(" ")).includes(fold(query.trim())));
  if (!all.length) return <p>Research to come.</p>;
  return <section className="ls-index" aria-label="Chapters">
    <div><h2>Chapters <span>{all.length}</span></h2>
      <label><Search size={16} aria-hidden /><input type="search" aria-label="Find a chapter by title or number" value={query} placeholder="Find a chapter" onChange={e => filter(e.target.value)} /></label>
    </div>
    <ol>{matches.map(({n,i}) => <li key={n.id}>
      <ChapterLink chapter={n}><span>{String(i+1).padStart(2,"0")}</span><b>{n.label}</b><ArrowUpRight size={16} aria-hidden /></ChapterLink>
    </li>)}</ol>
    {!matches.length && <p role="status">No matching title. <button type="button" className="kx-link" onClick={() => filter("")}>Show every chapter</button></p>}
  </section>;
}
