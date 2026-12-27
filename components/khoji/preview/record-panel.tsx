"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { PaperLinks } from "@/components/khoji/paper-links";
import { useKhojiBase } from "@/components/khoji/preview/design-context";
import { CATEGORIES, categoryOf } from "@/lib/khoji-design/settings";
import { EDITORIAL_APPROVAL_META, EVIDENCE_CLASSIFICATION_META, type CanonicalEntity, type CanonicalSource, type HistoricalClaim, type KnowledgeRelation } from "@/lib/knowledge/schema";
import type { DocumentCard } from "@/lib/knowledge/views";

export type RecordData = { entities: CanonicalEntity[]; relations: KnowledgeRelation[]; claims: HistoricalClaim[]; sources: CanonicalSource[]; documents: DocumentCard[] };

export const EvidenceBadge = ({ value }: { value: CanonicalEntity["evidenceClassification"] }) => <span className="ks-evidence" data-evidence={value}>{EVIDENCE_CLASSIFICATION_META[value].label}</span>;

/** Everything the research holds about one record. Used by the map and the atlas. */
export function RecordPanel({ id, data, onSelect, onClose, from, actions }: { id: string; data: RecordData; onSelect: (id: string) => void; onClose: () => void; from: "map" | "atlas"; actions?: React.ReactNode }) {
  const base = useKhojiBase();
  const [all, setAll] = useState<string | null>(null);
  const byId = useMemo(() => new Map(data.entities.map((e) => [e.id, e])), [data.entities]);
  const e = byId.get(id);
  const links = useMemo(() => {
    const out = new Map<string, { entity: CanonicalEntity; labels: string[] }>();
    for (const r of data.relations) {
      const other = r.sourceId === id ? r.targetId : r.targetId === id ? r.sourceId : null, entity = other && byId.get(other);
      if (!entity) continue;
      const item = out.get(entity.id) ?? { entity, labels: [] };
      if (!item.labels.includes(r.label)) item.labels.push(r.label);
      out.set(entity.id, item);
    }
    return [...out.values()].sort((a, b) => a.entity.label.localeCompare(b.entity.label));
  }, [data.relations, byId, id]);
  if (!e) return null;
  const docs = data.documents.filter((d) => e.documentSlugs.includes(d.slug));
  const claims = data.claims.filter((c) => c.entityIds.includes(id));
  const chapterSources = new Set(docs.slice(0, 3).flatMap((d) => d.sourceIds));
  const sources = data.sources.filter((s) => e.sourceIds.includes(s.id) || (docs.length <= 3 && chapterSources.has(s.id)));
  const groups = CATEGORIES.map((c) => ({ ...c, items: links.filter((l) => categoryOf(l.entity) === c.id) })).filter((g) => g.items.length);
  const some = <T,>(key: string, list: T[], n: number) => (all === key ? list : list.slice(0, n));
  const More = ({ k, total, n }: { k: string; total: number; n: number }) => (total > n ? <button type="button" className="ks-textbutton" onClick={() => setAll(all === k ? null : k)}>{all === k ? "Show fewer" : `Show all ${total}`}</button> : null);
  const at = e.coordinates;
  return (
    <aside className="ks-panel" aria-label={e.label} key={id}>
      <button type="button" className="ks-icon ks-panel-close" aria-label="Close" onClick={onClose}><X /></button>
      <p className="ks-kind">{CATEGORIES.find((c) => c.id === categoryOf(e))!.label}{e.eraOrDate ? `, ${e.eraOrDate}` : ""}</p>
      <h2>{e.label}</h2>
      {e.labelPa && <p lang="pa" className="ks-pa">{e.labelPa}</p>}
      <p className="ks-badges"><EvidenceBadge value={e.evidenceClassification} /><span className="ks-status">{EDITORIAL_APPROVAL_META[e.editorialApproval].shortLabel}</span></p>
      <p>{e.summary}</p>
      {(e.modernSiteName || at?.modernName) && <dl className="ks-facts"><dt>Modern name</dt><dd>{e.modernSiteName || at?.modernName}</dd>{e.aliases.length > 0 && <><dt>Also recorded as</dt><dd>{e.aliases.slice(0, 5).join("; ")}</dd></>}</dl>}
      {at?.uncertaintyNote && <p className="ks-note">{at.uncertaintyNote}</p>}
      <p className="ks-actions">
        {from === "map" && at && <Link href={`${base}/atlas?place=${encodeURIComponent(id)}`} className="ks-button">See on the atlas</Link>}
        {from === "atlas" && <Link href={`${base}/map?node=${encodeURIComponent(id)}`} className="ks-button">See on the map</Link>}
        {actions}
      </p>
      <PaperLinks record={id} section />
      {docs.length > 0 && <section><h3>Chapters</h3><ul className="ks-links">{some("docs", docs, 5).map((d) => <li key={d.slug}><Link href={`${base}/research/${d.slug}`}>{d.title}</Link></li>)}</ul><More k="docs" total={docs.length} n={5} /></section>}
      {groups.length > 0 && <section><h3>Connected to</h3>{groups.map((g) => <div key={g.id}><h4>{g.label}</h4><ul className="ks-links">{some(g.id, g.items, 5).map((l) => <li key={l.entity.id}><button type="button" className="ks-textbutton" onClick={() => onSelect(l.entity.id)}>{l.entity.label}</button><small>{l.labels.slice(0, 2).join("; ")}</small></li>)}</ul><More k={g.id} total={g.items.length} n={5} /></div>)}</section>}
      {claims.length > 0 && <section><h3>Claims</h3><ul className="ks-claims">{some("claims", claims, 3).map((c) => <li key={c.id}><p>{c.assertion}</p><EvidenceBadge value={c.evidenceClassification} /></li>)}</ul><More k="claims" total={claims.length} n={3} /></section>}
      {sources.length > 0 && <section><h3>Sources</h3><ul className="ks-links">{some("sources", sources, 5).map((s) => <li key={s.id}>{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}{s.author && <small>{s.author}</small>}</li>)}</ul><More k="sources" total={sources.length} n={5} /></section>}
    </aside>
  );
}
