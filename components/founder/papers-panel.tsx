"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { RichText } from "@/components/rich-text/rich-text";
import { PaperBody, paperDate } from "@/components/stories/papers";
import type { OpenPaper, OpenPoints, PaperListItem } from "@/lib/papers/store";
import type { PaperVersion, ReviewedSection } from "@/lib/papers/types";
import { Overlay } from "./article-editor";
import { founder, messageOf } from "./client";
import "./founder.css";
import "./papers-panel.css";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const STATE: Record<PaperListItem["state"], [string, string]> = { live: ["On the website", "live"], withdrawn: ["Taken off the website", "off"], started: ["Being prepared: only you can see it", "newer"], none: ["Not a paper yet", "draft"] };

export function PapersPanel() {
  const [list, setList] = useState<PaperListItem[] | null>(null), [open, setOpen] = useState<string | null>(null), [problem, setProblem] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false), [query, setQuery] = useState(""), [points, setPoints] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => { try { setList((await founder<{ papers: PaperListItem[] }>("papers")).papers); } catch (e) { setProblem(messageOf(e)); } }, []);
  useEffect(() => { void load(); }, [load]);
  const add = async (file?: File) => {
    if (!file) return;
    setBusy(true); setProblem(""); setMessage("");
    try { let body: unknown; try { body = JSON.parse(await file.text()); } catch { throw new Error("That file is not the private list."); } const { loaded } = await founder<{ loaded: { chapters: number; corrections: number; claims: number; general: number; gone: number } }>("papers", { method: "POST", body }); setMessage(`Added ${plural(loaded.corrections, "correction")} and ${plural(loaded.claims, "claim")} for ${plural(loaded.chapters, "chapter")}, and ${plural(loaded.general, "general correction")}. They stay private.${loaded.gone ? ` ${plural(loaded.gone, "earlier point is", "earlier points are")} not in this list, so nothing holds ${loaded.gone === 1 ? "it" : "them"} any more.` : ""}`); await load(); }
    catch (e) { setProblem(messageOf(e)); } finally { setBusy(false); }
  };
  if (open) return <PaperDesk slug={open} onBack={() => { setOpen(null); void load(); }} />;
  if (points) return <OpenPointsView onBack={() => { setPoints(false); void load(); }} onChapter={(slug) => { setPoints(false); setOpen(slug); }} />;
  const ready = list?.some((p) => p.checksReady), shown = (list ?? []).filter((p) => p.title.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => ["live", "withdrawn", "started", "none"].indexOf(a.state) - ["live", "withdrawn", "started", "none"].indexOf(b.state) || Number(b.canStart) - Number(a.canStart));
  return (
    <section className="fa fa-panel">
      <header className="fa-head"><div><h1>Research papers</h1><p className="fa-quiet">Turn one chapter at a time into an approved paper in SikhStacks. Nothing is published until you approve that paper yourself.</p></div>
        <div className="fa-row">{ready && <button type="button" onClick={() => setPoints(true)}>Everything still open</button>}<button type="button" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Adding…" : ready ? "Update the private list" : "Add the private list"}</button><input ref={input} type="file" className="sr-only" tabIndex={-1} aria-hidden accept=".json" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ""; }} /></div></header>
      <div aria-live="polite">{message && <p className="fa-toast">{message}</p>}{problem && <p role="alert" className="fa-problem">{problem}</p>}</div>
      {list && !ready && <div className="fa-empty"><p>Start by adding the private list of open corrections and claims (LearnSikhi-paper-checks.json). It tells this page what is still unresolved. Readers never see it.</p></div>}
      {list && <label className="fa-filter"><span className="sr-only">Search chapters</span><input type="search" placeholder="Search chapters" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}
      {!list && !problem ? <p role="status">Opening the chapters…</p> : <ul className="fa-list">{shown.map((p) => (
        <li key={p.slug}><div><button type="button" className="fa-name" onClick={() => setOpen(p.slug)}>{p.title}</button>
          <p><span className="fa-pill" data-state={STATE[p.state][1]}>{STATE[p.state][0]}</span>{p.current && <span>Version {p.current}</span>}{!p.canStart && <span>No academic part or references yet</span>}</p></div>
          <div className="fa-row fa-small">{p.state === "live" && <Link href={`/sikhstacks/papers/${p.slug}`} target="_blank">View</Link>}<button type="button" onClick={() => setOpen(p.slug)}>{p.state === "none" ? "Prepare" : "Open"}</button></div></li>))}</ul>}
    </section>
  );
}

type Step = "details" | "chapter" | "parts" | "references" | "links" | "decisions" | "approve";
type Send = (body: Record<string, unknown>, done?: string) => Promise<boolean>;

function PaperDesk({ slug, onBack }: { slug: string; onBack: () => void }) {
  const [paper, setPaper] = useState<OpenPaper | null>(null), [step, setStep] = useState<Step>("parts"), [problem, setProblem] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false), [preview, setPreview] = useState<PaperVersion | null>(null);
  const load = useCallback(async () => { try { const next = (await founder<{ paper: OpenPaper }>(`papers/${slug}`)).paper; setPaper(next); return next; } catch (e) { setProblem(messageOf(e)); return null; } }, [slug]);
  useEffect(() => { void load().then((p) => { if (p?.assessment && p.assessment.whole.length + p.general.length) setStep("chapter"); }); }, [load]);
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(""), 5000); return () => clearTimeout(t); }, [message]);
  const send: Send = async (body, done = "") => {
    if (!paper || busy) return false;
    setBusy(true); setProblem("");
    try { setPaper((await founder<{ paper: OpenPaper }>(`papers/${slug}`, { method: "POST", body: { rev: paper.rev, ...body } })).paper); setMessage(done); return true; }
    catch (e) { setProblem(messageOf(e)); if ((e as { data?: { conflict?: boolean } }).data?.conflict) void load(); return false; }
    finally { setBusy(false); }
  };
  const back = <button type="button" className="fa-link" onClick={onBack}><ArrowLeft size={17} aria-hidden />Research papers</button>;
  if (!paper) return <section className="fa fa-panel">{back}{problem ? <p role="alert" className="fa-problem">{problem}</p> : <p role="status">Opening the chapter…</p>}</section>;
  const a = paper.assessment, live = (paper.card as (OpenPaper["card"] & { live?: boolean }) | null)?.live, decided = paper.corrections.filter((c) => c.decided).length + paper.claims.filter((c) => c.decided && !c.settled).length;
  const STEPS: [Step, string][] = [["details", "Title and summary"], ...(a && a.whole.length + paper.general.length ? [["chapter", `Whole paper (${a.whole.length + paper.general.length} to decide)`] as [Step, string]] : []), ["parts", `Parts (${paper.ready} of ${a?.sections.length ?? 0} approved)`], ["references", a?.references.checked ? "References checked" : "References"], ["links", "Map, atlas, timeline"], ...(decided ? [["decisions", `Your decisions (${decided})`] as [Step, string]] : []), ["approve", "Approve"]];
  return (
    <section className="fa fa-panel">
      {back}
      <header className="fa-head"><div><h1>{paper.title}</h1><p className="fa-quiet">{paper.card ? (live ? `Version ${paper.card.current} is on the website.${paper.changed ? " Your changes here are not public yet." : ""}` : `Version ${paper.card.current} was taken off the website.`) : "Only you can see this."}</p></div>
        {!paper.problem && <div className="fa-row"><button type="button" onClick={() => void founder<{ version: PaperVersion }>(`papers/${slug}?preview`).then((d) => setPreview(d.version)).catch((e) => setProblem(messageOf(e)))}>Preview</button></div>}</header>
      <div aria-live="polite">{message && <p className="fa-toast">{message}</p>}{problem && <p role="alert" className="fa-problem">{problem}</p>}</div>
      {live && paper.alerts.length > 0 && <div className="fa-alert" role="alert"><div><p><b>The version on the website needs a new look.</b></p><ul>{paper.alerts.map((x) => <li key={x}>{x}</li>)}</ul></div><button type="button" disabled={busy} onClick={() => void send({ action: "live", on: false }, "Taken off the website. Nothing was deleted.")}>Take it off the website</button></div>}
      {paper.problem || !a ? <div className="fa-empty"><p>{paper.problem}</p></div> : <>
        <div className="fa-tabs" role="tablist" aria-label="Steps">{STEPS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={step === k} onClick={() => setStep(k)}>{label}</button>)}</div>
        {step === "details" && <Details paper={paper} send={send} busy={busy} />}
        {step === "chapter" && <div className="fp-list">{paper.general.length > 0 && <GeneralList points={paper.general} onDone={() => void load()} />}{a.whole.length > 0 && <p>These corrections are not tied to one part, so they hold the whole paper.</p>}{a.whole.map((c) => <CorrectionCard key={c.id} paper={paper} id={c.id} send={send} busy={busy} />)}{!a.whole.length && !paper.general.length && <p className="fa-good">All decided.</p>}</div>}
        {step === "parts" && <Parts paper={paper} send={send} busy={busy} />}
        {step === "references" && <References paper={paper} send={send} busy={busy} />}
        {step === "links" && <Links paper={paper} send={send} busy={busy} />}
        {step === "decisions" && <Decisions paper={paper} send={send} busy={busy} />}
        {step === "approve" && <Approve paper={paper} live={Boolean(live)} send={send} busy={busy} />}
      </>}
      {preview && <Overlay title="Preview: what readers would see" onClose={() => setPreview(null)}><div className="fp-preview discover-preview-root ss-root"><PaperBody preview card={{ slug, title: preview.title, byline: preview.byline, summary: "", current: preview.n, first_published: "", updated_at: "", versions: [], records: [], chapters: [] }} version={preview} cite="" /></div></Overlay>}
    </section>
  );
}

type StepProps = { paper: OpenPaper; send: Send; busy: boolean };
const GURBANI = "I compared every line of Gurbani here with Sri Guru Granth Sahib Ji, in a printed copy or another source I trust.";

function Details({ paper, send, busy }: StepProps) {
  const [title, setTitle] = useState(paper.title), [byline, setByline] = useState(paper.byline), [plain, setPlain] = useState(paper.plain), [own, setOwn] = useState(Boolean(paper.plain)), [others, setOthers] = useState(paper.with);
  const has = paper.assessment!.sections.some((s) => s.level < 3 && s.id !== "own-1");
  return <form className="fp-form" onSubmit={(e) => { e.preventDefault(); void send({ action: "details", title, byline, plain: own ? plain : "", with: others }, "Saved."); }}>
    <label className="fa-field">Title<input value={title} maxLength={220} onChange={(e) => setTitle(e.target.value)} /></label>
    <label className="fa-field">Author shown to readers<input value={byline} maxLength={120} onChange={(e) => setByline(e.target.value)} /></label>
    <fieldset><legend>Summary in plain words</legend>
      <label className="fa-choice"><input type="radio" name="plain" checked={!own} onChange={() => setOwn(false)} /><span><b>Use the chapter’s own</b><small>{has || !paper.plain ? "The “Quick discovery” and “Understand the story” parts." : "The chapter’s easier reading parts."}</small></span></label>
      <label className="fa-choice"><input type="radio" name="plain" checked={own} onChange={() => setOwn(true)} /><span><b>Write my own</b><small>It replaces them in this paper. You still read and approve it as a part.</small></span></label>
      {own && <label className="fa-field">Your summary<textarea rows={8} value={plain} onChange={(e) => setPlain(e.target.value)} /></label>}
    </fieldset>
    <fieldset><legend>Academic parts from other chapters</legend>
      {others.map((o) => <p key={o} className="fa-row"><span>{paper.chapterOptions.find((c) => c.slug === o)?.title ?? o}</span><button type="button" onClick={() => setOthers(others.filter((x) => x !== o))}>Remove</button></p>)}
      {others.length < 3 && <label className="fa-field">Add a chapter<select value="" onChange={(e) => { if (e.target.value) setOthers([...others, e.target.value]); }}><option value="">Choose one</option>{paper.chapterOptions.filter((c) => c.slug !== paper.slug && !others.includes(c.slug)).map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}</select><small>Its corrections and claims then hold this paper too. You still approve each part.</small></label>}
    </fieldset>
    <div className="fa-row"><button type="submit" className="fa-primary" disabled={busy}>Save</button></div>
  </form>;
}

function CorrectionCard({ paper, id, send, busy }: StepProps & { id: string }) {
  const c = paper.corrections.find((x) => x.id === id)!, [gurbani, setGurbani] = useState(false), [witness, setWitness] = useState(""), wait = busy || (c.gurbani && !gurbani) || (c.critical && witness.trim().length < 8);
  const go = (choice: "keep" | "use") => void send({ action: "correction", id, choice, gurbani, witness }, choice === "use" ? "The corrected wording is used in this paper." : "The wording stays as it is.");
  return <article className="fp-card" data-kind="correction">
    <p><b>{c.critical ? "Critical correction to Gurbani" : c.gurbani ? "Correction to Gurbani" : "Correction"}</b> <small>{c.id}{c.severity && ` · ${c.severity}`}</small></p>
    <p>{c.finding}</p>
    {c.passages.length > 0 && <p><small>In the text</small><br />{c.passages.map((p) => <q key={p}>{p}</q>)}</p>}
    {c.change && <p><small>What the audit suggests</small><br />{c.change}</p>}
    {c.gurbani && <label className="fa-tick"><input type="checkbox" checked={gurbani} onChange={(e) => setGurbani(e.target.checked)} /><span>I compared this with Sri Guru Granth Sahib Ji, in a printed copy or another source I trust.</span></label>}
    {c.critical && <label className="fa-field">Who compared it, and in which printed copy?<input value={witness} maxLength={300} onChange={(e) => setWitness(e.target.value)} /><small>This correction is confirmed on its own, by a named person.</small></label>}
    <div className="fa-row">{c.canUse && <button type="button" disabled={wait} onClick={() => go("use")}>Use the corrected wording</button>}<button type="button" disabled={wait} onClick={() => go("keep")}>I checked it: keep the wording</button></div>
    <p className="fa-quiet">Until you decide, {paper.assessment!.whole.some((x) => x.id === id) ? "this paper cannot be approved" : "this part stays out of the paper"}.</p>
  </article>;
}
function ClaimCard({ paper, id, send, busy }: StepProps & { id: string }) {
  const c = paper.claims.find((x) => x.id === id)!, [basis, setBasis] = useState("");
  return <article className="fp-card" data-kind="claim">
    <p><b>{c.held ? "Held claim" : "Unresolved claim"}</b> <small>{c.ref ?? ""}</small></p>
    <p>{c.text}</p>{c.note && <p className="fa-quiet">{c.note}</p>}
    <label className="fa-field">Which source did you check it in?<input value={basis} onChange={(e) => setBasis(e.target.value)} placeholder="For example: McLeod 1968, page 144" /></label>
    <div className="fa-row"><button type="button" disabled={busy || basis.trim().length < 8} onClick={() => void send({ action: "claim", id, basis }, "Claim marked as checked.")}>I checked this claim</button></div>
  </article>;
}

const PART: Record<ReviewedSection["state"], [string, string]> = { ready: ["Approved", "live"], held: ["Held", "off"], unread: ["To read", "newer"], out: ["Left out", "draft"] };
function Parts(props: StepProps) {
  const { paper, send, busy } = props, list = paper.assessment!.sections, [at, setAt] = useState(() => Math.max(0, list.findIndex((s) => s.state === "unread"))), [read, setRead] = useState(false), [gurbani, setGurbani] = useState(false), top = useRef<HTMLHeadingElement>(null);
  const s = list[Math.min(at, list.length - 1)];
  useEffect(() => { setRead(false); setGurbani(false); }, [s?.id, s?.hash]);
  if (!s) return <p className="fa-empty">This chapter has no parts to read.</p>;
  const go = (i: number) => { setAt(i); requestAnimationFrame(() => top.current?.focus()); };
  return <div className="fp-parts">
    <ol aria-label="Parts of the chapter">{list.map((x, i) => <li key={x.id}><button type="button" aria-current={x === s ? "true" : undefined} onClick={() => go(i)}><span>{x.heading}</span><small><span className="fa-pill" data-state={PART[x.state][1]}>{PART[x.state][0]}</span> {x.level < 3 ? "Plain words" : "Academic"}</small></button></li>)}</ol>
    <div>
      <h2 ref={top} tabIndex={-1}>{s.heading}</h2>
      {s.holds.length > 0 && s.state !== "out" && <div className="fp-list"><p><b>{plural(s.holds.length, "point")} to settle before this part can go in.</b> You can also leave the part out.</p>{s.holds.map((h) => h.kind === "correction" ? <CorrectionCard key={h.id} {...props} id={h.id} /> : h.kind === "claim" ? <ClaimCard key={h.id} {...props} id={h.id} /> : <article key={h.id} className="fp-card"><p>{h.text}</p><p className="fa-quiet">This part stays out of the paper until the research itself is corrected.</p></article>)}</div>}
      <div className="fp-text"><RichText source={s.markdown} /></div>
      {s.state === "ready" ? <div className="fa-row"><p className="fa-good">You approved this part.</p><button type="button" disabled={busy} onClick={() => void send({ action: "section", id: s.id, choice: "clear" })}>Undo</button></div>
        : s.state === "out" ? <div className="fa-row"><p>This part is left out of the paper.</p><button type="button" disabled={busy} onClick={() => void send({ action: "section", id: s.id, choice: "clear" })}>Consider it again</button></div>
        : <div className="fp-decide">{!s.holds.length && <>
            <label className="fa-tick"><input type="checkbox" checked={read} onChange={(e) => setRead(e.target.checked)} /><span>I read this part. It says nothing that is still unresolved.</span></label>
            {s.hasGurbani && <label className="fa-tick"><input type="checkbox" checked={gurbani} onChange={(e) => setGurbani(e.target.checked)} /><span>{GURBANI}</span></label>}</>}
          <div className="fa-row">{!s.holds.length && <button type="button" className="fa-primary" disabled={busy || !read || (s.hasGurbani && !gurbani)} onClick={() => void send({ action: "section", id: s.id, choice: "in", hash: s.hash, gurbani }, "Part approved.").then((ok) => { if (ok && at < list.length - 1) go(at + 1); })}>Approve this part</button>}<button type="button" disabled={busy} onClick={() => void send({ action: "section", id: s.id, choice: "out" }, "Left out of the paper.").then((ok) => { if (ok && at < list.length - 1) go(at + 1); })}>Leave it out</button></div></div>}
    </div>
  </div>;
}

function References(props: StepProps) {
  const { paper, send, busy } = props, r = paper.assessment!.references, [opened, setOpened] = useState(false), [gurbani, setGurbani] = useState(false);
  return <div className="fp-list">
    {r.holds.map((h) => <CorrectionCard key={h.id} {...props} id={h.id} />)}
    {paper.references.length ? <ol className="fp-refs">{paper.references.map((x) => <li key={x.n}>{[x.author, x.title, x.locator].filter(Boolean).join(". ")}{x.url && <> <a href={x.url} target="_blank" rel="noopener noreferrer">Open</a></>}</li>)}</ol> : <p className="fa-empty">This chapter has no references yet.</p>}
    {r.checked ? <p className="fa-good">You checked these references.</p> : paper.references.length > 0 && !r.holds.length && <div className="fp-decide"><label className="fa-tick"><input type="checkbox" checked={opened} onChange={(e) => setOpened(e.target.checked)} /><span>I checked these references. Each source exists and is described correctly.</span></label>{r.hasGurbani && <label className="fa-tick"><input type="checkbox" checked={gurbani} onChange={(e) => setGurbani(e.target.checked)} /><span>{GURBANI}</span></label>}<div className="fa-row"><button type="button" className="fa-primary" disabled={busy || !opened || (r.hasGurbani && !gurbani)} onClick={() => void send({ action: "references", hash: r.hash, gurbani }, "References checked.")}>References are checked</button></div></div>}
  </div>;
}

function Links({ paper, send, busy }: StepProps) {
  const [query, setQuery] = useState(""), here = useMemo(() => new Set(paper.records.map((r) => r.id)), [paper.records]), q = query.trim().toLowerCase();
  const found = q.length > 1 ? paper.options.filter((o) => !here.has(o.id) && o.label.toLowerCase().includes(q)).slice(0, 12) : [], where = (r: OpenPaper["records"][number]) => ["Map", r.onAtlas && "Atlas", r.onTimeline && "Timeline"].filter(Boolean).join(", ");
  return <div className="fp-list"><p>Readers can go from the paper to these records, and from each record back to the paper.{!paper.records.some((r) => r.onTimeline) && " The chapter names no dated event yet, so add one to connect the paper to the Timeline."}</p>
    <label className="fa-field">Add a place, person or event<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a name" /></label>
    {q.length > 1 && <ul className="fa-list">{found.map((o) => <li key={o.id}><div><b>{o.label}</b><p>{[o.kind, o.when, where(o)].filter(Boolean).join(" · ")}</p></div><div className="fa-row fa-small"><button type="button" disabled={busy} onClick={() => void send({ action: "record", id: o.id, on: true }, `Added ${o.label}.`)}>Add</button></div></li>)}{!found.length && <li>No record has that name.</li>}</ul>}
    <h2>Connected now ({paper.records.length})</h2>
    <ul className="fa-list">{paper.records.map((r) => <li key={r.id}><div><b>{r.label}</b><p>{[r.kind, r.when, where(r)].filter(Boolean).join(" · ")}</p></div><div className="fa-row fa-small"><button type="button" disabled={busy} aria-label={`Remove ${r.label}`} onClick={() => void send({ action: "record", id: r.id, on: false }, `Removed ${r.label}.`)}>Remove</button></div></li>)}</ul></div>;
}

function Decisions({ paper, send, busy }: StepProps) {
  return <ul className="fa-list">{paper.corrections.filter((c) => c.decided).map((c) => <li key={c.id}><div><b>{c.decided === "use" ? "Corrected wording used" : "Wording kept"}</b> <small>{c.id}</small><p>{c.finding}</p></div><div className="fa-row fa-small"><button type="button" disabled={busy} onClick={() => void send({ action: "correction", id: c.id, choice: "clear" })}>Undo</button></div></li>)}
    {paper.claims.filter((c) => c.decided && !c.settled).map((c) => <li key={c.id}><div><b>Claim checked</b> <small>{c.ref}</small><p>{c.text}</p><p>Checked in: {c.decided}</p></div><div className="fa-row fa-small"><button type="button" disabled={busy} onClick={() => void send({ action: "claim", id: c.id, choice: "clear" })}>Undo</button></div></li>)}</ul>;
}

function Approve({ paper, live, send, busy }: StepProps & { live: boolean }) {
  const [approved, setApproved] = useState(false), [note, setNote] = useState(""), [down, setDown] = useState(false), again = Boolean(paper.card), a = paper.assessment!;
  const nothing = live && !paper.changed;
  return <div className="fp-list">
    {paper.blocked.length > 0 ? <div className="fa-checks" data-level="stop"><h3>Needed first</h3><ul>{paper.blocked.map((b) => <li key={b}>{b}</li>)}</ul></div>
      : nothing ? <p className="fa-good">The website shows exactly what you have here.</p>
      : <form className="fp-form" onSubmit={(e) => { e.preventDefault(); void send({ action: "approve", approved, note }, "Approved and published. Readers can see it now.").then((ok) => { if (ok) { setApproved(false); setNote(""); } }); }}>
        <p><b>{plural(paper.ready, "part")} will be published.</b>{paper.leftOut > 0 && ` ${plural(paper.leftOut, "part")} will stay private. Readers see only that number, not what or why.`}</p>
        {a.loose.length > 0 && <details><summary>{plural(a.loose.length, "unresolved claim")} not found in any part</summary><ul>{a.loose.map((c) => <li key={c.id}>{c.text}</li>)}</ul></details>}
        {again && <label className="fa-field">What changed since version {paper.card!.current}?<textarea rows={2} value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} /><small>Readers see this in the revision history.</small></label>}
        <label className="fa-tick"><input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} /><span>I approve this paper, “{paper.title}”, for publication.</span></label>
        <div className="fa-row"><button type="submit" className="fa-primary" disabled={busy || !approved || (again && note.trim().length < 8)}>{again ? "Approve and publish a new version" : "Approve and publish"}</button></div></form>}
    {paper.card && <><h2>Versions</h2><ul className="fa-list">{[...paper.card.versions].reverse().map((v) => <li key={v.n}><div><b>Version {v.n}</b><p>{paperDate(v.approved_at)} · {v.note}{!v.readable && " · Text hidden"}</p></div><div className="fa-row fa-small">{v.n !== paper.card!.current && <button type="button" disabled={busy} onClick={() => void send({ action: "version", n: v.n, on: !v.readable })}>{v.readable ? "Hide its text" : "Show its text"}</button>}</div></li>)}</ul>
      <div className="fa-row">{live && <Link href={`/sikhstacks/papers/${paper.slug}`} target="_blank">View it on the website</Link>}
        {live ? (down ? <><span>Take it off the website? Nothing is deleted.</span><button type="button" className="fa-primary" disabled={busy} onClick={() => void send({ action: "live", on: false }, "Taken off the website.").then(() => setDown(false))}>Take it down</button><button type="button" onClick={() => setDown(false)}>Keep it</button></> : <button type="button" onClick={() => setDown(true)}>Take it off the website</button>) : <button type="button" disabled={busy} onClick={() => void send({ action: "live", on: true }, "Back on the website.")}>Put version {paper.card.current} back on the website</button>}</div></>}
  </div>;
}

const HOLDS: Record<string, string> = { papers: "Holds every paper", gurbani: "Holds every paper that quotes Gurbani", chapters: "Holds the papers it names", records: "About the map, pictures or data: holds no paper" };
/** Decided once, for the whole website. The list is read again first, so an older window cannot undo a newer decision. */
function GeneralList({ points, onDone }: { points: OpenPaper["general"]; onDone: (open: OpenPoints) => void }) {
  return <div className="fp-list"><p>These corrections are about the research as a whole. You decide each one once.</p>{points.map((g) => <GeneralCard key={g.id} point={g} onDone={onDone} />)}</div>;
}
function GeneralCard({ point: g, decided, onDone }: { point: OpenPaper["general"][number]; decided?: OpenPoints["general"][number]["decided"]; onDone: (open: OpenPoints) => void }) {
  const [note, setNote] = useState(""), [gurbani, setGurbani] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const send = async (choice: "done" | "clear") => {
    setBusy(true); setProblem("");
    try { const { open } = await founder<{ open: OpenPoints }>("papers?open"); onDone((await founder<{ open: OpenPoints }>("papers", { method: "POST", body: { action: "general", id: g.id, rev: open.rev, choice, note, gurbani } })).open); }
    catch (e) { setProblem(messageOf(e)); } finally { setBusy(false); }
  };
  return <article className="fp-card">
    <p><b>General correction</b> <small>{g.id} · {HOLDS[g.scope]}</small></p><p>{g.finding}</p>{g.change && <p><small>What the audit suggests</small><br />{g.change}</p>}
    {decided ? <><p className="fa-good">Decided {paperDate(decided.at)}: {decided.note}</p><div className="fa-row"><button type="button" disabled={busy} onClick={() => void send("clear")}>Take the decision back</button></div></> : <>
      {g.gurbani && <label className="fa-tick"><input type="checkbox" checked={gurbani} onChange={(e) => setGurbani(e.target.checked)} /><span>This is about Gurbani. I compared it with Sri Guru Granth Sahib Ji, in a printed copy or another source I trust.</span></label>}
      <label className="fa-field">What did you decide, and how did you check it?<textarea rows={2} value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="fa-row"><button type="button" disabled={busy || note.trim().length < 8 || (g.gurbani && !gurbani)} onClick={() => void send("done")}>Save my decision</button></div></>}
    {problem && <p role="alert" className="fa-problem">{problem}</p>}
  </article>;
}
type Kind = "general" | "corrections" | "claims";
function OpenPointsView({ onBack, onChapter }: { onBack: () => void; onChapter: (slug: string) => void }) {
  const [open, setOpen] = useState<OpenPoints | null>(null), [tab, setTab] = useState<Kind>("general"), [query, setQuery] = useState(""), [most, setMost] = useState(50), [problem, setProblem] = useState("");
  useEffect(() => { founder<{ open: OpenPoints }>("papers?open").then((d) => setOpen(d.open)).catch((e) => setProblem(messageOf(e))); }, []);
  const back = <button type="button" className="fa-link" onClick={onBack}><ArrowLeft size={17} aria-hidden />Research papers</button>;
  if (!open) return <section className="fa fa-panel">{back}{problem ? <p role="alert" className="fa-problem">{problem}</p> : <p role="status">Opening the list…</p>}</section>;
  const q = query.trim().toLowerCase(), claims = open.claims.filter((c) => c.state !== "approved"), rows = (tab === "claims" ? claims.map((c) => ({ ...c, kind: c.state === "held" ? "Held" : "Unresolved", gurbani: false })) : open.corrections.map((c) => ({ ...c, note: null, ref: c.id, kind: c.critical ? "Critical, Gurbani" : c.gurbani ? "Gurbani" : "Correction" }))).filter((r) => !q || `${r.ref} ${r.text} ${r.chapterTitle}`.toLowerCase().includes(q));
  return <section className="fa fa-panel">{back}
    <header className="fa-head"><div><h1>Everything still open</h1><p className="fa-quiet">Only you can see this. Nothing has been deleted from the research.</p></div></header>
    <div className="fa-tabs" role="tablist" aria-label="Kinds">{([["general", `General corrections (${open.general.filter((g) => !g.decided).length})`], ["corrections", `Chapter corrections (${open.corrections.length})`], ["claims", `Claims (${claims.length})`]] as [Kind, string][]).map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setMost(50); }}>{label}</button>)}</div>
    {tab === "general" ? <div className="fp-list">{open.general.map((g) => <GeneralCard key={g.id} point={g} decided={g.decided} onDone={setOpen} />)}</div> : <>
      <label className="fa-filter"><span className="sr-only">Search</span><input type="search" placeholder="Search" value={query} onChange={(e) => { setQuery(e.target.value); setMost(50); }} /></label>
      <ul className="fa-list">{rows.slice(0, most).map((r) => <li key={r.id}><div><p><span className="fa-pill" data-state={r.kind === "Correction" || r.kind === "Unresolved" ? "newer" : "off"}>{r.kind}</span><span>{r.ref}</span><span>{r.chapterTitle ?? "No single chapter"}</span></p><p className="fp-point">{r.text}</p>{r.note && <p>{r.note}</p>}</div>{r.chapter && <div className="fa-row fa-small"><button type="button" onClick={() => onChapter(r.chapter!)}>Open the chapter</button></div>}</li>)}</ul>
      {!rows.length && <p className="fa-empty">Nothing matches.</p>}{rows.length > most && <div className="fa-row"><button type="button" onClick={() => setMost(most + 100)}>Show more ({rows.length - most} left)</button></div>}</>}
  </section>;
}
