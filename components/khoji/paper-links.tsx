"use client";

import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";

export type PaperLink = { slug: string; title: string; records: string[]; chapters: string[] };
const Papers = createContext<PaperLink[]>([]);
export const PapersProvider = ({ papers, children }: { papers: PaperLink[]; children: ReactNode }) => <Papers.Provider value={papers}>{children}</Papers.Provider>;

/** The approved papers about one record or chapter. The private preview has none, so nothing is shown there. */
export function PaperLinks({ record, chapter, section = false }: { record?: string; chapter?: string; section?: boolean }) {
  const list = useContext(Papers).filter((p) => (record ? p.records.includes(record) : chapter ? p.chapters.includes(chapter) : false)), href = (slug: string) => `/sikhstacks/papers/${slug}`;
  if (!list.length) return null;
  if (section) return <section><h3>Research papers</h3><ul className="ks-links">{list.map((p) => <li key={p.slug}><Link href={href(p.slug)}>{p.title}</Link></li>)}</ul></section>;
  if (chapter) return <p className="ks-note">{list.map((p) => <span key={p.slug}>An approved paper has been published from this chapter: <Link href={href(p.slug)}>{p.title}</Link>. </span>)}</p>;
  return <>{list.map((p) => <Link key={p.slug} href={href(p.slug)}>Paper: {p.title}</Link>)}</>;
}
