"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useKhojiBase } from "@/components/khoji/preview/design-context";
import { EvidenceBadge } from "@/components/khoji/preview/record-panel";
import type { EvidenceClassification } from "@/lib/knowledge/schema";

export interface EconomicsView {
  chapter: { slug: string; title: string; summary: string } | null;
  earlier: { slug: string; title: string } | null;
  flows: { id: string; name: string; html: string }[];
  groups: { title: string; caution: boolean; claims: { ref: string; text: string; evidence: EvidenceClassification; sources: { title: string; url: string | null }[] }[] }[];
}

const Text = ({ children }: { children: string }) => <>{children.split(/([\u0A00-\u0A7F][\u0A00-\u0A7F\s।॥]*)/).map((t, i) => (/[\u0A00-\u0A7F]/.test(t) ? <span key={i} lang="pa">{t}</span> : t))}</>;

export function Economics({ view }: { view: EconomicsView }) {
  const base = useKhojiBase();
  const [flow, setFlow] = useState(view.flows[0]?.id ?? ""), shown = view.flows.find((f) => f.id === flow);
  if (!view.chapter) return <div className="ks-page"><div className="ks-title"><h1>Economics of Sikhi</h1><p>The Kartarpur economics chapter is not in this research folder yet.</p></div></div>;
  return (
    <div className="ks-page">
      <div className="ks-title ks-hero"><h1>Economics of Sikhi</h1><p><Text>{view.chapter.summary}</Text></p><p className="ks-actions"><Link className="ks-button ks-primary" href={`${base}/research/${view.chapter.slug}`}>Read the chapter</Link>{view.earlier && <Link className="ks-button" href={`${base}/research/${view.earlier.slug}`}>{view.earlier.title}</Link>}</p></div>
      {shown && <section><h2>How things moved at Kartarpur</h2><p className="ks-lead">Every arrow has the same width, because no amounts survive. The numbers match the list under each drawing.</p>
        <div role="group" aria-label="Choose a flow" className="ks-tabs">{view.flows.map((f) => <button key={f.id} type="button" aria-pressed={f.id === flow} onClick={() => setFlow(f.id)}>{f.name}</button>)}</div>
        <div className="ks-article ks-flowstage" dangerouslySetInnerHTML={{ __html: shown.html }} /></section>}
      {view.groups.map((g) => <section key={g.title} className={g.caution ? "ks-econ ks-econ-caution" : "ks-econ"}><h2>{g.title}</h2><ul>{g.claims.map((c) => <li key={c.ref}><p><Text>{c.text}</Text></p><p className="ks-badges"><EvidenceBadge value={c.evidence} />{c.sources.length > 0 && <small>{c.sources.slice(0, 4).map((s, i) => <React.Fragment key={s.title}>{i > 0 && "; "}{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}</React.Fragment>)}</small>}</p></li>)}</ul></section>)}
    </div>
  );
}
