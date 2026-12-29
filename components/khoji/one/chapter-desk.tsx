"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Reading } from "@/components/gurus/reading";
import { DebateBox } from "@/components/gurus/debate";
import { Reader, type ReaderProps } from "@/components/khoji/preview/reader";
import { KhojiDesignProvider } from "@/components/khoji/preview/design-context";
import type { Debate } from "@/lib/gurus/types";
import type { DesignState } from "@/lib/khoji-design/settings";
import type { Node } from "@/lib/khoji-one/types";
import { neighbours, readJson, useKhoji } from "./state";
import "@/app/gurus/gurus.css";
import "@/app/khoji-preview/khoji-preview.css";
import "@/app/khoji-preview/khoji-studio.css";
import "./chapter-desk.css";

type Body = { reader: ReaderProps; design: DesignState } | { text: string; debate?: Debate };

function Chapter({ node }: { node: Node }) {
  const [body, show] = useState<Body | null>(null);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readJson<Body>("/api/khoji/one?read=" + encodeURIComponent(node.id), { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) show(data); })
      .catch(() => { if (!controller.signal.aborted) fail(true); });
    return () => controller.abort();
  }, [node.id, attempt]);
  if (failed) return <p role="alert">This chapter could not be loaded. <button className="kx-link" onClick={() => { fail(false); retry(a => a + 1); }}>Try again</button> or <a href={node.href}>open its own page</a>.</p>;
  if (!body) return <p role="status">Opening {node.label}…</p>;
  if ("reader" in body) return <KhojiDesignProvider state={body.design} base="/khoji" follow><Reader {...body.reader} /></KhojiDesignProvider>;
  return <article className="gr">
    <h1>{node.label}</h1>
    {node.draft && <p className="gr-note">Research draft prepared with AI assistance. A scholar has yet to check it.</p>}
    <Reading text={body.text} />
    {body.debate && <DebateBox d={body.debate} />}
  </article>;
}

export default function ChapterDesk({ id }: { id: string }) {
  const { net, set } = useKhoji();
  const dialog = useRef<HTMLDialogElement>(null);
  const available = (n: Node) => n.kind === "chapter" && n.href && !n.hid && !n.priv;
  const chapters = net.nodes.filter(available);
  const current = chapters.find(n => n.id === id);
  const owner = current?.g?.[0];
  const list = chapters.filter(n => n.g?.[0] === owner);
  const index = list.findIndex(n => n.id === id);
  const previous = list[index-1], next = list[index+1];
  const followingGuru = owner && net.gurus[net.gurus.indexOf(owner) + 1];
  const onwards = next ?? (followingGuru ? chapters.find(n => n.g?.[0] === followingGuru) : undefined);
  const forward = next ? "Next chapter" : net.byId.get(followingGuru ?? "")?.label;
  const go = (n: Node) => set({ read: n.id }, true);
  const close = () => set({ read: null });
  const links = neighbours(net, id, t => !["person","place","event","teaching"].includes(t.to.kind) || !!t.to.priv || !!t.to.hid).slice(0,4);
  useEffect(() => {
    const el = dialog.current!, root = document.documentElement, old = root.style.overflow;
    el.showModal();
    root.style.overflow = "hidden";
    return () => { root.style.overflow = old; el.close(); };
  }, []);
  useEffect(() => {
    const el = dialog.current!;
    el.scrollTop = 0;
    el.querySelector<HTMLElement>(".ls-count")?.focus({preventScroll:true});
  }, [id]);
  return <dialog ref={dialog} className="ls-dialog" aria-label={current?.label ?? "Chapter"} onCancel={e => { e.preventDefault(); close(); }}>
    <div className="ls-toolbar">
      <button type="button" aria-label="Close chapter" onClick={close}><X size={20} /></button>
      <div className="ls-count" tabIndex={-1}>{current && <><small>{net.byId.get(owner ?? "")?.label}</small><label>
        Chapter {index+1} of {list.length} <ChevronDown size={15} aria-hidden />
        <select value={id} aria-label="Jump to chapter" onChange={e => set({ read:e.target.value },true)}>
          {list.map((n,i) => <option key={n.id} value={n.id}>{i+1}. {n.label}</option>)}
        </select>
      </label></>}</div>
      {previous && <button type="button" aria-label="Previous chapter" title={previous.label} onClick={() => go(previous)}><ChevronLeft size={20} /></button>}
      {onwards && <button type="button" className="ls-forward" aria-label={forward} title={onwards.label} onClick={() => go(onwards)}>Next<ChevronRight size={18} /></button>}
    </div>
    <div className="ls-page" key={id} onClickCapture={e => {
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const href = (e.target as Element).closest("a")?.getAttribute("href");
      const dest = href && chapters.find(n => n.href === href);
      if (dest) { e.preventDefault(); e.stopPropagation(); go(dest); }
    }}>
      {!current ? <p role="status">This chapter is unavailable.</p> : <>
        <Chapter node={current} />
        <nav className="ls-turn" aria-label="Chapters in order">
          {previous && <a rel="prev" href={previous.href}><small>← Previous chapter</small>{previous.label}</a>}
          {onwards && <a rel="next" href={onwards.href}><small>{forward} →</small>{onwards.label}</a>}
        </nav>
        {!!links.length && <nav className="ls-related" aria-label="Related records"><h2>Explore connections</h2>
          {links.map(({to}) => <button type="button" key={to.id} onClick={() => set({read:null,id:to.id},true)}>{to.label} ↗</button>)}
        </nav>}
      </>}
    </div>
  </dialog>;
}
