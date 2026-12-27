"use client";

import React from "react";
import Link from "next/link";
import { useKhojiBase, useKhojiDesign } from "@/components/khoji/preview/design-context";
import type { DocumentCard } from "@/lib/knowledge/views";

export interface OverviewTotals { chapters: number; words: number; people: number; places: number; connections: number; events: number; sources: number; claims: number; corrections: number; toVerify: number }

export function Overview({ totals: t, latest, waiting }: { totals: OverviewTotals; latest: DocumentCard[]; waiting: number }) {
  const base = useKhojiBase(), { open } = useKhojiDesign();
  const n = (v: number) => v.toLocaleString("en-GB");
  const doors = [
    { href: `${base}/library`, title: "Library", text: `Read ${n(t.chapters)} chapters, ${open ? "from a quick look to the full story." : "from a quick look to the full research desk."}` },
    { href: `${base}/map`, title: "Knowledge Map", text: `See how ${n(t.people)} people, ${n(t.places)} places and the sources connect.` },
    { href: `${base}/atlas`, title: "World Atlas", text: "Find each place, and see which journeys are tradition and which are disputed." },
    { href: `${base}/timeline`, title: "Timeline", text: "Follow Sikh history from 1469 to today, year by year." },
    { href: `${base}/economics`, title: "Economics of Sikhi", text: "See how work, sharing and Langar supported Kartarpur, and what the evidence cannot say." },
    { href: `${base}/population`, title: "Population", text: "Compare official census counts, with a link to each source." },
    { href: `${base}/parallel`, title: "Parallel History", text: "Compare Guru Nanak Dev Ji’s years with events across the world." },
    ...(open ? [] : [{ href: `${base}/studio`, title: "Editorial Studio", text: waiting ? `${n(waiting)} corrections wait for your decision. Add new research here too.` : "Every correction has a decision. Add new research here." },
    { href: `${base}/design`, title: "Design Studio", text: "Change colours, type, the map and the atlas yourself." }]),
  ];
  return (
    <div className="ks-page">
      <div className="ks-title ks-hero"><h1>The Living History of Sikhi</h1>{open ? <p>Explore the people, places and events of Sikh history from Guru Nanak Dev Ji onwards, and the sources behind them.</p> : <p>Your private research, {n(t.words)} words of it. Nothing on these pages is published.</p>}</div>
      {open && <section className="ks-caution" aria-label="Before you read"><p><strong>These chapters are research drafts.</strong> No editor has checked them yet, and some have known mistakes, which are marked. Please check a claim before you quote it, and read Gurbani in a verified source.</p><p><Link href="/khoji?view=connections">Open the earlier Khoji</Link></p></section>}
      <ul className="ks-doors">{doors.map((d) => <li key={d.href}><h2><Link href={d.href}>{d.title}</Link></h2><p>{d.text}</p></li>)}</ul>
      {latest.length > 0 && <section><h2>Newest research</h2><ul className="ks-chapters">{latest.map((d) => <li key={d.slug} className="ks-chapter"><h3><Link href={`${base}/research/${d.slug}`}>{d.title}</Link></h3><p>{d.summary}</p></li>)}</ul></section>}
      <section><h2>What the collection holds</h2><dl className="ks-totals">{[["People", t.people], ["Places", t.places], ["Dated events", t.events], ["Connections", t.connections], ["Sources", t.sources], ...(open ? [] : [["Claims", t.claims], ["Corrections", t.corrections], ["Still to verify", t.toVerify]])].map(([k, v]) => <div key={k as string}><dt>{k}</dt><dd>{n(v as number)}</dd></div>)}</dl></section>
    </div>
  );
}
