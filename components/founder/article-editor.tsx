"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Eye, History, X } from "lucide-react";
import { ArticleView, type ShownArticle } from "@/components/articles/article-view";
import type { EditorHandle } from "@/components/editor/rich-text-editor";
import { SourceList } from "@/components/editor/source-list";
import { formatCitationHarvard, sanitizeSafeExternalUrl } from "@/lib/citations";
import { useCollection } from "@/components/cms/use-collection";
import { TOPIC_DEFAULTS } from "@/lib/collections";
import { slugify, type ArticleFields, type Version, type VersionKind } from "@/lib/founder/article-types";
import type { OpenArticle } from "@/lib/founder/articles-store";
import { getPublicKhojiLibrary } from "@/lib/khoji/public-library";
import { KIND_META } from "@/lib/khoji/types";
import { countWords } from "@/lib/rich-text/markdown";
import { founder, FounderError, messageOf, uploadPicture, when } from "./client";
import { PublishDialog } from "./publish-dialog";
import "./founder.css";

const RichTextEditor = dynamic(() => import("@/components/editor/rich-text-editor").then((m) => m.RichTextEditor), { ssr: false, loading: () => <p role="status" className="fa-quiet">Opening the editor…</p> });
const KEYS = ["title", "slug", "summary", "body", "excerpt", "cover_image_url", "cover_alt", "cover_credit", "author_name", "category", "tags", "citations", "source_name", "source_url", "mode", "verification", "reader_note", "khoji_ids"] as const;
const pick = (a: ArticleFields) => Object.fromEntries(KEYS.map((k) => [k, a[k]])) as ArticleFields;
const KIND: Record<VersionKind, string> = { created: "Started", autosave: "Saved automatically", saved: "Saved by you", published: "Published", unpublished: "Taken off the website", archived: "Archived", restored: "Restored" };
type Save = "saved" | "waiting" | "saving" | "failed" | "conflict";
/** Text that could not be saved is kept in this browser until it can be. */
const spare = (id: string) => ({
  key: `learnsikhi:unsaved-article:${id}`,
  read() { try { return JSON.parse(localStorage.getItem(this.key) || "null") as { rev: number; at: string; fields: Partial<ArticleFields> } | null; } catch { return null; } },
  write(value: unknown) { try { localStorage.setItem(this.key, JSON.stringify(value)); } catch { /* storage is full or off */ } },
  clear() { try { localStorage.removeItem(this.key); } catch { /* nothing to clear */ } },
});

export function ArticleEditor({ id }: { id: string }) {
  const router = useRouter();
  const [data, setData] = useState<OpenArticle | null>(null), [form, setForm] = useState<ArticleFields | null>(null);
  const [save, setSave] = useState<Save>("saved"), [savedAt, setSavedAt] = useState(""), [problem, setProblem] = useState(""), [failed, setFailed] = useState("");
  const [load, setLoad] = useState(0), [tab, setTab] = useState<"body" | "excerpt">("body");
  const [panel, setPanel] = useState<"history" | "preview" | "publish" | null>(null), [message, setMessage] = useState(""), [found, setFound] = useState<ReturnType<ReturnType<typeof spare>["read"]>>(null), [confirm, setConfirm] = useState<"unpublish" | "archive" | null>(null);
  const categories = useCollection("topics", TOPIC_DEFAULTS).map((t) => t.label);
  const latest = useRef<ArticleFields | null>(null), stored = useRef<ArticleFields | null>(null), rev = useRef(0), timer = useRef<ReturnType<typeof setTimeout>>(undefined), running = useRef<Promise<number> | null>(null);
  const body = useRef<EditorHandle>(null), excerpt = useRef<EditorHandle>(null), keep = useRef(spare(id));

  const show = useCallback((next: OpenArticle, reset = true) => {
    setData(next); rev.current = next.article.rev; setSavedAt(next.article.updated_at);
    if (reset) { const fields = pick(next.article); latest.current = fields; stored.current = fields; setForm(fields); setLoad((n) => n + 1); setSave("saved"); }
  }, []);
  useEffect(() => {
    const stop = new AbortController();
    founder<OpenArticle>(`articles/${encodeURIComponent(id)}`, { signal: stop.signal }).then((next) => {
      // Links from the website use the article's public address. From here on its own number is used.
      if (next.article.id !== id) return router.replace(`/admin/articles/${next.article.id}`);
      show(next);
      const left = keep.current.read();
      if (left?.fields && Object.keys(left.fields).length) setFound(left);
    }).catch((e) => { if (!stop.signal.aborted) setFailed(messageOf(e)); });
    return () => { stop.abort(); clearTimeout(timer.current); };
  }, [id, show, router]);

  const changes = () => { const now = latest.current, before = stored.current; return now && before ? (Object.fromEntries(KEYS.filter((k) => JSON.stringify(now[k]) !== JSON.stringify(before[k])).map((k) => [k, now[k]])) as Partial<ArticleFields>) : {}; };
  const more = () => Boolean(Object.keys(changes()).length || body.current?.busy() || excerpt.current?.busy());
  const read = () => { // The editors report a moment after typing stops. This takes their text now.
    if (!latest.current) return;
    const next = { ...latest.current };
    if (body.current) next.body = body.current.markdown(); if (excerpt.current) next.excerpt = excerpt.current.markdown();
    if (next.body !== latest.current.body || next.excerpt !== latest.current.excerpt) { latest.current = next; setForm(next); }
  };
  const push = useCallback(async (options: { autosave?: boolean; note?: string } = { autosave: true }): Promise<number> => {
    clearTimeout(timer.current);
    if (running.current) { await running.current.catch(() => {}); }
    const work = (async () => {
      const fields = changes(), sent = { ...latest.current! };
      if (options.autosave && !Object.keys(fields).length) { setSave(more() ? "waiting" : "saved"); return rev.current; }
      setSave("saving");
      try {
        const done = await founder<{ rev: number; updated_at: string }>(`articles/${id}`, { method: "PATCH", body: { rev: rev.current, fields, ...options } });
        if (done.rev !== rev.current) setData((d) => (d?.live ? { ...d, live: { ...d.live, changed: true } } : d));
        rev.current = done.rev; stored.current = sent; setSavedAt(done.updated_at); setProblem(""); keep.current.clear();
        setSave(more() ? "waiting" : "saved");
        return done.rev;
      } catch (error) {
        keep.current.write({ rev: rev.current, at: new Date().toISOString(), fields });
        const conflict = error instanceof FounderError && error.data.conflict === true;
        setSave(conflict ? "conflict" : "failed"); setProblem(messageOf(error));
        throw error;
      }
    })();
    running.current = work;
    try { return await work; } finally { if (running.current === work) running.current = null; }
  }, [id]);
  const set = useCallback((change: Partial<ArticleFields>) => {
    if (!latest.current) return;
    latest.current = { ...latest.current, ...change };
    setForm(latest.current); setSave((s) => (s === "conflict" ? s : "waiting"));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void push().catch(() => {}), 1200);
  }, [push]);
  const touched = useCallback(() => setSave((s) => (s === "conflict" || s === "failed" ? s : "waiting")), []);
  const flush = useCallback(async (change?: Partial<ArticleFields>) => { read(); if (change && latest.current) { latest.current = { ...latest.current, ...change }; setForm(latest.current); } return push(); }, [push]);

  // Try again by itself after a lost connection, and never close the page on unsaved words without asking.
  useEffect(() => { if (save !== "failed") return; const again = setInterval(() => void push().catch(() => {}), 15_000); return () => clearInterval(again); }, [save, push]);
  useEffect(() => {
    const leave = (e: BeforeUnloadEvent) => { read(); const fields = changes(); if (!Object.keys(fields).length) return; keep.current.write({ rev: rev.current, at: new Date().toISOString(), fields }); e.preventDefault(); };
    const keys = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") { e.preventDefault(); read(); void push({ note: "" }).then(() => { setMessage("Version saved. The website has not changed."); void refresh(false); }).catch(() => {}); } };
    window.addEventListener("beforeunload", leave); window.addEventListener("keydown", keys);
    return () => { window.removeEventListener("beforeunload", leave); window.removeEventListener("keydown", keys); };
  });
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(""), 6000); return () => clearTimeout(t); }, [message]);

  const refresh = async (reset = true) => show(await founder<OpenArticle>(`articles/${id}`), reset);
  const act = async (action: string, extra: object, done: string) => {
    setConfirm(null);
    try { await flush(); show(await founder<OpenArticle>(`articles/${id}`, { method: "POST", body: { action, rev: rev.current, ...extra } })); setPanel(null); setMessage(done); }
    catch (error) { setProblem(messageOf(error)); }
  };
  const keepMine = async () => { // The other window's text is stored as a version first, so neither is lost.
    try {
      const mine = changes(), other = await founder<OpenArticle>(`articles/${id}`), kept = await founder<{ rev: number }>(`articles/${id}`, { method: "PATCH", body: { rev: other.article.rev, fields: {}, note: "Text from the other window" } });
      rev.current = kept.rev; stored.current = pick(other.article); latest.current = { ...latest.current!, ...mine }; await push({ note: "Kept instead of the other window’s text" }); await refresh(false);
    } catch (error) { setProblem(messageOf(error)); }
  };

  if (failed) return <main className="fa fa-gate"><h1>The article could not be opened</h1><p role="alert">{failed}</p><Link className="fa-primary" href="/admin?tab=articles">All articles</Link></main>;
  if (!data || !form) return <main className="fa fa-gate"><p role="status">Opening the article…</p></main>;
  const { article, live } = data, isLive = live?.status === "published", dirty = isLive && (live.changed || Object.keys(changes()).length > 0);
  const status = article.archived ? ["Archived", "off"] : isLive ? (dirty ? ["On the website, with newer changes here", "newer"] : ["On the website", "live"]) : live?.status === "pending_review" ? ["Waiting for review", "newer"] : ["Draft: only you can see it", "draft"];
  const saving = { saved: savedAt ? `Saved ${when(savedAt)}` : "Saved", waiting: "Typing…", saving: "Saving…", failed: "Not saved yet", conflict: "Not saved" }[save];
  const words = countWords(form.body), autoSlug = !live && (!form.slug || form.slug === slugify(form.title));
  const shown: ShownArticle = { ...form, summary_short: form.summary, content_markdown: form.mode === "full" ? form.body : form.mode === "excerpt" ? form.excerpt : "", created_at: live?.published_at ?? new Date().toISOString(), publication_mode: form.mode, author_name: form.author_name || "LearnSikhi", source_name: form.source_name || "LearnSikhi", review_status: live?.reviewed ? "independently_reviewed" : "unreviewed", reviewed_by_name: live?.reviewed_by ?? null, status: "published" };
  const addExcerpt = () => { const text = body.current?.selection() ?? ""; if (!text.trim()) return setMessage("Select the passage first, then press “Add to excerpt”."); read(); set({ excerpt: [latest.current!.excerpt.trim(), text.trim()].filter(Boolean).join("\n\n") }); setMessage("Added to the excerpt."); };

  return (
    <div className="fa fa-write">
      <header className="fa-top">
        <Link href="/admin?tab=articles" aria-label="All articles" className="fa-back"><ArrowLeft size={20} aria-hidden /><span>Articles</span></Link>
        <p className="fa-state"><span className="fa-pill" data-state={status[1]}>{status[0]}</span><span role="status" data-save={save}>{saving}</span></p>
        <div className="fa-row">
          <button type="button" onClick={() => { void flush().catch(() => {}); setPanel("history"); void refresh(false).catch(() => {}); }}><History size={17} aria-hidden /><span>History</span></button>
          <button type="button" onClick={() => { read(); setPanel("preview"); }}><Eye size={17} aria-hidden /><span>Preview</span></button>
          {article.archived ? <button type="button" className="fa-primary" onClick={() => void act("restore", {}, "Restored as a draft.")}>Restore</button>
            : <button type="button" className="fa-primary" onClick={() => { read(); setPanel("publish"); }}>{isLive ? "Publish changes" : "Publish"}</button>}
        </div>
      </header>

      <div className="fa-notices" aria-live="polite">
        {message && <p className="fa-toast">{message}</p>}
        {save === "conflict" ? <div role="alert" className="fa-alert"><p>This article was changed in another window. Your text here is safe but not saved.</p><div className="fa-row"><button type="button" onClick={() => void keepMine()}>Keep the text in this window</button><button type="button" onClick={() => { keep.current.clear(); void refresh(); }}>Use the other window’s text</button></div></div>
          : problem && <div role="alert" className="fa-alert"><p>{problem}</p>{save === "failed" && <div className="fa-row"><button type="button" onClick={() => void push().catch(() => {})}>Save now</button></div>}</div>}
        {found && <div className="fa-alert"><p>This browser has words from {when(found.at, true)} that were not saved.</p><div className="fa-row"><button type="button" onClick={() => { const fields = found.fields; setFound(null); set(fields); setLoad((n) => n + 1); }}>Bring them back</button><button type="button" onClick={() => { keep.current.clear(); setFound(null); }}>Discard them</button></div></div>}
        {data.changedElsewhere && <div className="fa-alert"><p>The author changed this article on {when(data.changedElsewhere, true)}, after you opened your copy.</p><div className="fa-row"><button type="button" onClick={() => void act("take_live", {}, "The author’s newer text is loaded. Your text is in the history.")}>Load the author’s text</button></div></div>}
      </div>

      <div className="fa-desk">
        <main>
          <label className="fa-title fa-grow" data-value={form.title || "Title"}><span className="sr-only">Title</span><textarea rows={1} value={form.title} placeholder="Title" onChange={(e) => { const title = e.target.value.replace(/\n/g, " "); set({ title, ...(autoSlug ? { slug: slugify(title) } : {}) }); }} /></label>
          <label className="fa-lead fa-grow" data-value={form.summary || "A short summary, shown in lists and search results"}><span className="sr-only">Summary</span><textarea rows={1} value={form.summary} maxLength={600} placeholder="A short summary, shown in lists and search results" onChange={(e) => set({ summary: e.target.value })} /></label>
          {(form.excerpt || form.mode === "excerpt") && <div className="fa-tabs" role="tablist" aria-label="Which text"><button type="button" role="tab" aria-selected={tab === "body"} onClick={() => { read(); setTab("body"); }}>Full text</button><button type="button" role="tab" aria-selected={tab === "excerpt"} onClick={() => { read(); setTab("excerpt"); }}>Excerpt for readers ({countWords(form.excerpt)} words)</button></div>}
          {tab === "body" ? <RichTextEditor key={`b${load}`} ref={body} value={form.body} label="Article text" placeholder="Write or paste the article here" onChange={(v) => set({ body: v })} onTouch={touched} sources={form.citations} onSource={(s) => set({ citations: [...latest.current!.citations, s] })} onUpload={(file) => uploadPicture(file, "articles", id)}>
            <button type="button" className="ed-word" onMouseDown={(e) => e.preventDefault()} onClick={addExcerpt} title="Copies the selected passage to the excerpt">Add to excerpt</button>
          </RichTextEditor> : <RichTextEditor key={`e${load}`} ref={excerpt} value={form.excerpt} label="Excerpt for readers" placeholder="Select passages in the full text and press “Add to excerpt”, or write here" onChange={(v) => set({ excerpt: v })} onTouch={touched} sources={form.citations} onUpload={(file) => uploadPicture(file, "articles", id)} />}
          <p className="fa-quiet">{words.toLocaleString("en-GB")} words{words > 250 ? `, about ${Math.round(words / 220)} minutes to read` : ""}{article.origin ? ` · From the research file “${article.origin.title}”` : ""}</p>
        </main>

        <aside aria-label="Article details">
          <h2>Details</h2>
          <label className="fa-field">Category<input list="fa-categories" value={form.category} onChange={(e) => set({ category: e.target.value })} placeholder="Choose or type one" /><datalist id="fa-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist></label>
          <label className="fa-field">Author shown to readers<input value={form.author_name} onChange={(e) => set({ author_name: e.target.value })} placeholder="LearnSikhi" /></label>
          <Cover form={form} set={set} id={id} />
          <label className="fa-field">Topics<TagInput value={form.tags} onChange={(tags) => set({ tags })} /><small>Separate them with commas.</small></label>
          <label className="fa-field">Note for readers<textarea rows={3} value={form.reader_note} maxLength={600} onChange={(e) => set({ reader_note: e.target.value })} placeholder="For example, what is still uncertain" /></label>
          <label className="fa-field">Web address<input value={form.slug} onChange={(e) => set({ slug: e.target.value })} onBlur={(e) => set({ slug: slugify(e.target.value) })} spellCheck={false} /><small>learnsikhi.com/articles/{form.slug || "…"}</small></label>
          <details className="fa-more" open={(form.khoji_ids?.length ?? 0) > 0}><summary>Connected Khoji entries ({form.khoji_ids?.length ?? 0})</summary><KhojiLinksPicker value={form.khoji_ids ?? []} onChange={(khoji_ids) => set({ khoji_ids })} /></details>
          <details className="fa-more" open={form.citations.length > 0}><summary>Sources ({form.citations.length})</summary><SourceList sources={form.citations} onChange={(citations) => set({ citations })} onCite={(s) => { if (tab !== "body") setTab("body"); body.current?.note(formatCitationHarvard(s)); setMessage("Added as a footnote where the cursor was."); }} /></details>
          <div className="fa-more fa-stack">
            {isLive && <Link href={`/articles/${live.slug}`} target="_blank">View it on the website</Link>}
            {isLive && <button type="button" onClick={() => void act("feature", { on: !live.featured }, live.featured ? "No longer featured." : "Featured.")}>{live.featured ? "Stop featuring" : "Feature this article"}</button>}
            {isLive && (confirm === "unpublish" ? <Confirm text="Take it off the website? The text, history and comments are kept." yes="Take it down" onYes={() => void act("unpublish", {}, "Taken off the website. You can publish it again at any time.")} onNo={() => setConfirm(null)} /> : <button type="button" onClick={() => setConfirm("unpublish")}>Take it off the website</button>)}
            {!article.archived && (confirm === "archive" ? <Confirm text={isLive ? "Archive it? It also comes off the website." : "Archive it? You can restore it later."} yes="Archive" onYes={() => void act("archive", {}, "Archived. Nothing was deleted.")} onNo={() => setConfirm(null)} /> : <button type="button" onClick={() => setConfirm("archive")}>Archive</button>)}
          </div>
        </aside>
      </div>

      {panel === "publish" && <PublishDialog id={id} fields={form} live={isLive} onSave={flush} onClose={() => { setPanel(null); void refresh(false).catch(() => {}); }} onExcerpt={() => { setPanel(null); setTab(form.excerpt ? "excerpt" : "body"); setMessage(form.excerpt ? "" : "Select a passage and press “Add to excerpt”."); }} onDone={(next) => { show(next as OpenArticle, false); setPanel(null); setMessage("Published. Readers can see it now."); }} />}
      {panel === "preview" && <Overlay title="Preview: what readers will see" onClose={() => setPanel(null)}><div className="fa-paper"><ArticleView article={shown} />{form.citations.length > 0 && <section className="fa-preview-sources"><h2>Sources</h2><ol>{form.citations.map((c) => { const url = sanitizeSafeExternalUrl(c.url); return <li key={c.id}>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{formatCitationHarvard(c)}</a> : formatCitationHarvard(c)}</li>; })}</ol></section>}</div></Overlay>}
      {panel === "history" && <Overlay title="History" onClose={() => setPanel(null)}><VersionList id={id} versions={data.versions} onRestore={(v) => void act("restore_version", { version: v.id }, `Version ${v.n} is back. The text you had is kept in the history.`)} /></Overlay>}
    </div>
  );
}

function Confirm({ text, yes, onYes, onNo }: { text: string; yes: string; onYes: () => void; onNo: () => void }) {
  return <div className="fa-confirm" role="group" aria-label={text}><p>{text}</p><div className="fa-row"><button type="button" className="fa-primary" autoFocus onClick={onYes}>{yes}</button><button type="button" onClick={onNo}>Keep it</button></div></div>;
}
function KhojiLinksPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const [query, setQuery] = useState("");
  const entries = useMemo(() => {
    const lib = getPublicKhojiLibrary();
    return [...lib.records].sort((a, b) => (a.yearStart ?? 9999) - (b.yearStart ?? 9999) || a.title.localeCompare(b.title));
  }, []);
  const selected = new Set(value);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((r) => selected.has(r.id) || (q ? `${r.title} ${r.period ?? ""} ${KIND_META[r.kind].en}`.toLowerCase().includes(q) : ["event", "journey", "place"].includes(r.kind))).slice(0, q ? 20 : 12);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, query, value.join(",")]);
  const toggle = (id: string) => onChange(selected.has(id) ? value.filter((x) => x !== id) : [...value, id].slice(0, 24));
  return (
    <div style={{ display: "grid", gap: "0.45rem", marginTop: "0.5rem" }}>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events, places, people…" aria-label="Search Khoji entries to connect" />
      <div style={{ display: "grid", gap: "0.25rem", maxHeight: "13rem", overflow: "auto" }}>
        {shown.map((r) => (
          <label key={r.id} style={{ display: "flex", gap: "0.45rem", alignItems: "flex-start", fontSize: "0.84rem", cursor: "pointer" }}>
            <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
            <span>{r.title}{r.period ? ` (${r.period})` : ""}</span>
          </label>
        ))}
      </div>
      <small className="fa-quiet">Published articles appear automatically inside these Khoji timeline events and records.</small>
    </div>
  );
}
function TagInput({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState(value.join(", "));
  return <input value={text} onChange={(e) => { setText(e.target.value); onChange(e.target.value.split(",").map((t) => t.trim()).filter(Boolean)); }} onBlur={() => setText(value.join(", "))} />;
}
function Cover({ form, set, id }: { form: ArticleFields; set: (change: Partial<ArticleFields>) => void; id: string }) {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  return (
    <fieldset className="fa-cover"><legend>Cover picture</legend>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {form.cover_image_url && <img src={form.cover_image_url} alt="" />}
      <label className="fa-file">{busy ? "Adding…" : form.cover_image_url ? "Use a different picture" : "Choose a picture"}<input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; setBusy(true); setProblem(""); try { set({ cover_image_url: await uploadPicture(file, "articles", `${id}-cover`) }); } catch (err) { setProblem(messageOf(err)); } setBusy(false); }} /></label>
      {form.cover_image_url && <><label className="fa-field">What it shows<input value={form.cover_alt} onChange={(e) => set({ cover_alt: e.target.value })} /></label><label className="fa-field">Credit or licence<input value={form.cover_credit} onChange={(e) => set({ cover_credit: e.target.value })} /></label><button type="button" onClick={() => set({ cover_image_url: null, cover_alt: "", cover_credit: "" })}>Remove the picture</button></>}
      {problem && <p role="alert" className="fa-problem">{problem}</p>}
    </fieldset>
  );
}
export function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  return <dialog ref={box} className="fa fa-overlay" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}><header><h2>{title}</h2><button type="button" onClick={onClose}><X size={18} aria-hidden />Close</button></header><div className="fa-overlay-body">{children}</div></dialog>;
}
function VersionList({ id, versions, onRestore }: { id: string; versions: Version[]; onRestore: (v: Version) => void }) {
  const [open, setOpen] = useState<Version | null>(null), [text, setText] = useState<ArticleFields | null>(null), [problem, setProblem] = useState("");
  const look = (v: Version) => { setOpen(v); setText(null); setProblem(""); founder<{ fields: ArticleFields }>(`articles/${id}?version=${v.id}`).then((d) => setText(d.fields)).catch((e) => setProblem(messageOf(e))); };
  return (
    <div className="fa-history">
      <ol>{versions.map((v) => <li key={v.id}><button type="button" aria-pressed={open?.id === v.id} onClick={() => look(v)}><b>{KIND[v.kind]}</b><small>{when(v.at, true)} · {v.words.toLocaleString("en-GB")} words</small>{v.note && <small>{v.note}</small>}</button></li>)}</ol>
      <div>{!open ? <p className="fa-quiet">Choose a version to read it. Restoring one keeps your present text in the history.</p> : problem ? <p role="alert" className="fa-problem">{problem}</p> : !text ? <p role="status">Opening version {open.n}…</p>
        : <><div className="fa-row"><button type="button" className="fa-primary" onClick={() => onRestore(open)}>Restore version {open.n}</button></div><div className="fa-paper"><ArticleView article={{ ...text, summary_short: text.summary, content_markdown: text.body || text.excerpt, created_at: open.at, publication_mode: "full", review_status: "unreviewed", reviewed_by_name: null, status: "published" }} /></div></>}</div>
    </div>
  );
}
