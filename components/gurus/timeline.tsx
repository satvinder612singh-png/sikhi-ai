"use client";

import Link from "next/link";
import { useState } from "react";
import type { Shown } from "@/lib/gurus/types";
import { entryHref, evidence, Marks } from "./parts";

const NAMES = { life: "Life of the Gurus", region: "Punjab and its rulers", world: "Elsewhere in the world" } as const;
type Con = keyof typeof NAMES;
/** The life and the world side by side. The label says whether two events are connected or only share a date. */
export function Timeline({ items }: { items: Shown[] }) {
  const have = (Object.keys(NAMES) as Con[]).filter((c) => items.some((e) => (e.con ?? "life") === c)), [off, setOff] = useState<Con[]>([]);
  const seen = new Set<string>(), list = items.filter((e) => !off.includes(e.con ?? "life")).sort((a, b) => (a.y ?? 9999) - (b.y ?? 9999) || a.n - b.n).filter((e) => { const k = `${e.date} ${e.title}`; return seen.has(k) ? false : Boolean(seen.add(k)); });
  return (
    <>
      {have.length > 1 && <fieldset className="gr-filter"><legend>Show</legend>{have.map((c) => <label key={c} data-con={c}><input type="checkbox" checked={!off.includes(c)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== c) : [...off, c])} />{NAMES[c]}</label>)}</fieldset>}
      {have.includes("world") && <p className="dr-muted">Events elsewhere are here because they share a date. That does not mean they were connected.</p>}
      <ol className="gr-time">{list.map((e) => <li key={e.id} data-con={e.con ?? "life"}><span>{e.date}</span><div><Link href={entryHref(e)} prefetch={false}>{e.title}</Link><small>{NAMES[e.con ?? "life"]}{evidence(e.ev) && `. ${evidence(e.ev)}`} <Marks e={e} /></small></div></li>)}</ol>
    </>
  );
}
