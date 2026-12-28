"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Step } from "@/lib/gurus/store";
import { KIND_NAME, KINDS, NOTES, STATUSES, STATUS_NAME, type Kind, type Progress, type Settings, type Shown, type Status } from "@/lib/gurus/types";
import { api, many } from "./client";
import { entryHref, Marks } from "./parts";

type Ask = { step: Step; title: string; about: string; yes: string };
/** The Founder's desk: how far the research is, what is private, and what visitors can read. */
export function ManageGurus({ first, settings }: { first: Progress[]; settings: Settings }) {
  const router = useRouter(), [list, setList] = useState(first), [s, setS] = useState(settings), [slug, setSlug] = useState(first.at(-1)?.guru.slug ?? ""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState(""), [ask, setAsk] = useState<Ask | null>(null), [kind, setKind] = useState<Kind>("question"), [items, setItems] = useState<Shown[] | null>(null);
  const g = list.find((x) => x.guru.slug === slug), live = g ? g.by.published : 0;
  const open = async (guru: string, k: Kind) => { setKind(k); setItems(null); setItems((await api<{ records: Shown[] }>(new URLSearchParams({ guru, kind: k }).toString())).records); };
  const run = async (job: () => Promise<{ progress: Progress[]; done?: number; skipped?: number; settings?: Settings; added?: number }>, note: (r: { done?: number; skipped?: number; added?: number }) => string) => { setBusy(true); setError(""); setDone(""); try { const r = await job(); setList(r.progress); if (r.settings) { setS(r.settings); if (!slug) setSlug(r.progress.at(-1)?.guru.slug ?? ""); } setDone(note(r)); setAsk(null); if (items && slug) await open(slug, kind); router.refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const move = (step: Step, verb = "moved") => run(() => api("", { method: "POST", body: JSON.stringify(step) }), (r) => `${many(r.done ?? 0, "record")} ${verb}.${r.skipped ? ` ${many(r.skipped, "record")} left private, because they are not approved.` : ""}`);
  const publish = (what: string, step: Omit<Step, "guru">, waiting: boolean) => setAsk({ step: { guru: slug, to: "published", ...step, ...(waiting ? { override: true } : {}) }, title: `Publish ${what}?`, about: waiting ? "Some of it is not approved yet. Visitors will see “Draft: checks are still open” on those records. Claims, open questions, picture notes and paper ideas stay private." : "Everyone will be able to read it. Claims, open questions, picture notes and paper ideas stay private.", yes: waiting ? "Publish as a draft" : "Publish" });
  return (
    <div className="wd-manage gr-manage">
      <h1>Research on the Gurus</h1>
      <section className="gr-file"><p>{s.file ? `${many(s.entries, "record")}, uploaded ${new Date(s.uploadedAt!).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.` : list.length ? "The public edition is on the website, marked as a draft. You can hide or edit any part of it below. Upload the research file to add your private notes and the other chapters." : "Nothing has been uploaded yet. Everything you upload is private until you publish it."}</p>
        <label className="dr-button" data-main={!s.file || undefined} aria-disabled={busy}>{busy ? "Working…" : s.file ? "Upload a newer file" : "Choose the research file"}<input type="file" accept=".gz" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => api("", { method: "POST", body: await f.arrayBuffer(), type: "application/gzip" }), (r) => `Uploaded. ${many(r.added ?? 0, "record")} added. Nothing was published.`); }} /></label>
        {s.file && <p className="dr-small">A newer file adds records. Your edits and choices are kept. If the words of a published record change, it goes back to review.</p>}</section>
      <p role="status" className="wd-done">{done}</p>{error && <p role="alert" className="dr-error">{error}</p>}
      {list.length > 0 && <div className="wd-levels" role="group" aria-label="Choose a Guru">{list.map((x) => <button key={x.guru.slug} type="button" aria-pressed={x.guru.slug === slug} onClick={() => { setSlug(x.guru.slug); setItems(null); setAsk(null); }}>{x.guru.name}</button>)}</div>}
      {g && <>
        <section><h2>{g.guru.name}</h2>
          <ol className="gr-steps">{STATUSES.map((x) => <li key={x} data-live={x === "published" || undefined}><b>{g.by[x].toLocaleString("en-GB")}</b><span>{STATUS_NAME[x]}</span></li>)}</ol>
          <p>{live ? `${many(live - g.hidden, "record")} on the website.` : "Nothing is on the website."} {many(g.questions, "open question")}. {g.warnings > 0 && `${many(g.warnings, "chapter")} with a problem to check.`}</p>
          <div className="gr-row"><Link className="dr-button" href={`/gurus/${g.guru.slug}`}>Preview</Link>
            <button type="button" className="dr-button" disabled={busy} onClick={() => publish(`everything on ${g.guru.name}`, { all: true }, g.by.approved < g.total)}>Publish everything</button>
            <button type="button" className="dr-button" disabled={busy || !live} onClick={() => setAsk({ step: { guru: slug, all: true, to: "review" }, title: `Make everything on ${g.guru.name} private?`, about: "It leaves the website at once. Nothing is deleted.", yes: "Make private" })}>Make everything private</button></div>
        </section>
        {ask && <div className="gr-ask" role="alertdialog" aria-label={ask.title}><h3>{ask.title}</h3><p>{ask.about}</p><div className="gr-row"><button type="button" className="dr-button dr-main" disabled={busy} onClick={() => void move(ask.step, ask.step.to === "published" ? "published" : "made private")}>{busy ? "Working…" : ask.yes}</button><button type="button" className="dr-button" onClick={() => setAsk(null)}>Cancel</button></div></div>}
        <section><h2>Chapters</h2><p className="dr-muted">A choice here also moves the chapter’s sakhis, people, places, events and Gurbani.</p>
          <ul className="gr-chapters">{g.chapters.map((c) => <li key={c.id}>
            <div><Link href={`/gurus/${slug}/${c.id}`}>{c.title}</Link><small>{c.records > 0 && `${many(c.records, "record")}, ${c.live} on the website. `}{c.warn && <span className="dr-error">Has a problem to check</span>}{c.hidden && " Hidden"}{c.draft && " Shown as a draft"}</small></div>
            <label><span className="sr-only">Step for {c.title}</span><select value={c.status} disabled={busy} onChange={(e) => { const to = e.target.value as Status; if (to === "published") publish(`“${c.title}”`, { chapter: c.id }, c.status !== "approved" || Boolean(c.warn)); else void move({ guru: slug, chapter: c.id, to }); }}>{STATUSES.map((x) => <option key={x} value={x}>{STATUS_NAME[x]}</option>)}</select></label>
            <button type="button" className="dr-button" disabled={busy} aria-label={`${c.hidden ? "Unhide" : "Hide"} ${c.title}`} onClick={() => void move({ guru: slug, chapter: c.id, hide: !c.hidden }, c.hidden ? "no longer hidden" : "hidden")}>{c.hidden ? "Unhide" : "Hide"}</button>
          </li>)}</ul></section>
        <section><h2>Single records</h2><label>Show <select value={kind} onChange={(e) => void open(slug, e.target.value as Kind).catch((x: Error) => setError(x.message))}>{KINDS.filter((k) => k !== "chapter").map((k) => <option key={k} value={k}>{KIND_NAME[k][1]}{NOTES.includes(k) ? " (stay private)" : ""}</option>)}</select></label>
          {!items ? <button type="button" className="dr-button" disabled={busy} onClick={() => void open(slug, kind).catch((x: Error) => setError(x.message))}>Open the list</button> : <ul className="gr-list">{items.map((e) => <li key={e.id}><Link href={entryHref(e)}>{e.title}</Link><small>{e.kind === "question" ? e.f.map(([, v]) => v).join(" Priority: ") : ""}<Marks e={e} /></small></li>)}{!items.length && <li>There are none.</li>}</ul>}
        </section>
      </>}
    </div>
  );
}
