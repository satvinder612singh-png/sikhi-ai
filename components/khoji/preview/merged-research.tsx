"use client";

import React from "react";
import Link from "next/link";
import type { MergeView } from "@/lib/knowledge/merge-view";

const n = (v: number) => v.toLocaleString("en-GB");
const Text = ({ children }: { children: string }) => <>{children.split(/([\u0A00-\u0A7F][\u0A00-\u0A7F\s।॥]*)/).map((t, i) => (/[\u0A00-\u0A7F]/.test(t) ? <span key={i} lang="pa">{t}</span> : t))}</>;
const Table = ({ head, rows, label }: { head: string[]; rows: React.ReactNode[][]; label: string }) => <div className="ks-article ks-mergetable"><div className="ks-table" tabIndex={0} role="region" aria-label={label}><table><thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div></div>;

export function MergedResearch({ view: v }: { view: MergeView | null }) {
  if (!v) return <p className="ks-empty">No whole graph has been added yet.</p>;
  const total = (k: "added") => ({ records: v.sets.reduce((s, x) => s + x.records[k], 0), links: v.sets.reduce((s, x) => s + x.links[k], 0) }), added = total("added");
  return (
    <section>
      <p className="ks-lead">{n(added.records)} records and {n(added.links)} connections were added from {v.sets.length} files. Nothing you already had was changed or removed, and everything added is a draft.</p>
      <h2>Where they came from</h2>
      <Table label="Files that were added" head={["File", "Records in it", "New", "Already here", "Connections in it", "New", "Already here"]} rows={v.sets.map((s) => { const held = s.records.matched + s.records["gained-position"], old = s.links["already-held"] + s.links["inside-one-record"]; return [s.rows ? `${s.label} (${s.rows} rows, split into single events)` : s.label, n(s.records.added + held), n(s.records.added), n(held), n(s.links.added + old), n(s.links.added), n(old)]; })} />
      <h2>Corrected copies waiting for approval</h2>
      <p>The original chapters are unchanged. A person has to check and approve these first.</p>
      <ul className="ks-links">{v.staging.map((s) => <li key={s.documentSlug}><Link href={`/khoji-preview/research/${s.documentSlug}?version=staged`}>{s.title}</Link><small>{s.awaiting.length} critical Gurbani {s.awaiting.length === 1 ? "correction" : "corrections"} waiting ({s.awaiting.join(", ")}); {s.removed} lines taken out, {s.added} put in</small></li>)}</ul>
      <h2>Positions that disagree</h2>
      <p>The map still uses the position you had. The new files put these places more than 2 km away, often because one marks a town and the other a shrine.</p>
      <Table label="Positions that disagree" head={["Place", "On the map now", "In the new file", "Apart"]} rows={v.positions.map((p) => [<Link key="l" href={`/khoji-preview/atlas?place=${encodeURIComponent(p.recordId)}`}>{p.label}</Link>, p.held, p.incoming, `${p.km} km`])} />
      {v.evidence > 0 && <p className="ks-meta">{n(v.evidence)} records have a different evidence label in the new files. Your label stays; the full list is in the exported graph.</p>}
      <details className="ks-details"><summary>The {v.groups.length} groups of corrections</summary><Table label="Groups of corrections" head={["Group", "What it is about", "Items", "Status in the register"]} rows={v.groups.map((g) => [g.id, <Text key="t">{g.issue}</Text>, n(g.items), g.status.replace(/_/g, " ").toLowerCase()])} /></details>
      <details className="ks-details"><summary>Records that might be the same ({v.duplicates.length})</summary><ul className="ks-links">{v.duplicates.map((d) => <li key={`${d.a}-${d.b}`}>{d.labels.join(" and ")}<small>They have {d.why}</small></li>)}</ul></details>
      <details className="ks-details"><summary>Pictures that must not be used yet ({v.pictures.length})</summary><ul className="ks-links">{v.pictures.map((p) => <li key={p.ref}>{p.title}<small>{p.ref}: {p.state === "blocked" ? "never use. " : ""}{p.note}</small></li>)}</ul></details>
      <details className="ks-details"><summary>Changes the import list asked for ({v.patches.length})</summary><p>They were made to the new files’ copy only, before it was added.</p><ul className="ks-links">{v.patches.map((p, i) => <li key={i}>{p.patchId}, {p.ref}<small>{p.after ? `${p.before} → ${p.after}` : p.note ?? ""}</small></li>)}</ul></details>
    </section>
  );
}
