import Link from "next/link";
import { STATUS_NAME, type Entry, type Shown } from "@/lib/gurus/types";

const EVIDENCE: Record<string, string> = { E1: "Document of the time", E2: "Gurbani", E3: "Near the time", E4: "Later Sikh history", E5: "Told in tradition", E6: "Modern scholarship", E7: "Disputed or not supported", E8: "Our own estimate" };
export const evidence = (ev?: string) => [...new Set((ev ?? "").match(/E[1-8]/g) ?? [])].map((c) => EVIDENCE[c]).join(", ");
export const entryHref = (e: Pick<Entry, "guru" | "id">) => `/gurus/${e.guru}/${e.id}`;
const LINK = /^https?:\/\/\S+$/;
/** Tells the Founder where a record stands. Visitors only ever see the draft label. */
export function Marks({ e }: { e: Shown }) {
  const s = e.status;
  return <>{e.draft && <span className="gr-pill" data-draft>Draft: checks are still open</span>}{s && s !== "published" && <span className="gr-pill">{STATUS_NAME[s]}</span>}{s === "published" && !e.hidden && <span className="gr-pill" data-live>Published</span>}{e.hidden && <span className="gr-pill" data-draft>Hidden</span>}</>;
}
export function Facts({ e, skip = [] }: { e: Shown; skip?: string[] }) {
  const rows = e.f.filter(([a]) => !skip.includes(a)), ev = evidence(e.ev);
  if (!rows.length && !ev) return null;
  return <dl className="dr-facts">{rows.map(([a, v]) => <div key={a}><dt>{a}</dt><dd>{LINK.test(v) ? <a className="wd-link" href={v} target="_blank" rel="noopener noreferrer">{v}</a> : v}</dd></div>)}{ev && <div><dt>Kind of evidence</dt><dd>{ev}</dd></div>}</dl>;
}
const first = (e: Shown) => (e.kind === "gurbani" ? e.f.find(([a]) => a === "Plain sense")?.[1] : e.kind === "story" ? e.text : e.f[0]?.[1]) ?? "";
export function Cards({ items }: { items: Shown[] }) {
  return <ul className="gr-cards">{items.map((e) => <li key={e.id}><Link href={entryHref(e)} prefetch={false}>{e.kind === "gurbani" ? <b lang="pa" className="font-gurmukhi">{e.title}</b> : <b>{e.title}</b>}<span>{first(e)}</span><small>{evidence(e.ev)} <Marks e={e} /></small></Link></li>)}</ul>;
}
