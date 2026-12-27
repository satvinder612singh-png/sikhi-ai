"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Copy, Download, Globe2, History, Network, Quote } from "lucide-react";
import { DiscoverHeader } from "@/components/discover/discover-header";
import { useLocale } from "@/components/locale-provider";
import { RichText } from "@/components/rich-text/rich-text";
import { GRADES, gradesIn } from "@/lib/papers/grades";
import type { PaperCard, PaperRecord, PaperSection, PaperVersion } from "@/lib/papers/types";
import { paperPath, papersPath, ROOT, savedPath } from "@/lib/story-feed";
import { useText } from "./shared";
import "@/components/rich-text/rich-text.css";
import "./papers.css";

export const paperDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });
const pdfPath = (slug: string, n: number) => `${papersPath}/${encodeURIComponent(slug)}/pdf?version=${n}`;

/** The newest papers, above the stories. */
export function PaperStrip({ papers }: { papers: PaperCard[] }) {
  const t = useText();
  if (!papers.length) return null;
  return <section className="sp-strip" aria-label={t("Research papers", "ਖੋਜ ਪੱਤਰ")}>
    <h2>{t("Research papers", "ਖੋਜ ਪੱਤਰ")}</h2>
    <ul>{papers.slice(0, 3).map((p) => <li key={p.slug}><Link href={paperPath(p.slug)}><b>{p.title}</b><span>{paperDate(p.updated_at)}</span></Link></li>)}</ul>
    {papers.length > 3 && <Link className="ss-action" href={papersPath}>{t(`All ${papers.length} papers`, `ਸਾਰੇ ${papers.length} ਪੱਤਰ`)} <ArrowRight /></Link>}
  </section>;
}

function Shell({ home, children }: { home?: ReactNode; children: ReactNode }) {
  const { locale } = useLocale(), router = useRouter();
  return <div lang={locale} className="discover-preview-root ss-root">
    <DiscoverHeader activeSection="sikhstacks" savedCount={0} onOpenSaved={() => router.push(savedPath)} />
    <main className={home ? "ss-main ss-home" : "ss-main sp-main"}>{home}{home ? <div className="ss-content">{children}</div> : children}</main>
  </div>;
}

export function PaperList({ papers, navigation }: { papers: PaperCard[]; navigation: ReactNode }) {
  const t = useText();
  return <Shell home={navigation}>
    <div className="ss-heading"><h2 className="ss-list-title">{t("Research papers", "ਖੋਜ ਪੱਤਰ")}</h2><p>{t("Each paper was read and approved on its own before it was published. Every one has a plain summary, its references and its full history.", "ਹਰ ਪੱਤਰ ਪ੍ਰਕਾਸ਼ਿਤ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਵੱਖਰੇ ਤੌਰ ’ਤੇ ਪੜ੍ਹਿਆ ਤੇ ਮਨਜ਼ੂਰ ਕੀਤਾ ਗਿਆ ਹੈ।")}</p></div>
    {papers.length ? papers.map((p) => <article className="ss-row" key={p.slug}>
      <Link href={paperPath(p.slug)} className="ss-title"><h2>{p.title}</h2><p>{p.summary}</p></Link>
      <div className="ss-tools"><span>{p.byline} · {t(`Version ${p.current}`, `ਸੰਸਕਰਣ ${p.current}`)} · {paperDate(p.updated_at)}</span><a className="ss-action" href={pdfPath(p.slug, p.current)}><Download />PDF</a></div>
    </article>) : <div className="ss-empty"><h2>{t("No research paper has been published yet", "ਅਜੇ ਕੋਈ ਖੋਜ ਪੱਤਰ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਹੋਇਆ")}</h2><p>{t("Until then, you can read the draft chapters in Khoji.", "ਉਦੋਂ ਤੱਕ, ਤੁਸੀਂ ਖੋਜੀ ਵਿੱਚ ਖਰੜਾ ਅਧਿਆਇ ਪੜ੍ਹ ਸਕਦੇ ਹੋ।")}</p><Link className="ss-action" href="/khoji/library">{t("Open the chapters", "ਅਧਿਆਇ ਖੋਲ੍ਹੋ")} <ArrowRight /></Link></div>}
  </Shell>;
}

function Parts({ sections }: { sections: PaperSection[] }) {
  return <>{sections.map((s) => <section key={s.id} id={s.id}><h3>{s.heading}</h3><RichText source={s.markdown} /></section>)}</>;
}
function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(false), 2500); return () => clearTimeout(timer); }, [copied]);
  return <button type="button" className="ss-action" onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}><Copy /><span role="status">{copied ? done : label}</span></button>;
}

type View = "both" | "plain" | "research";
const KINDS: [PaperRecord["kind"], string, string][] = [["place", "Places", "ਥਾਵਾਂ"], ["event", "Events", "ਘਟਨਾਵਾਂ"], ["person", "People", "ਸ਼ਖ਼ਸੀਅਤਾਂ"], ["work", "Texts", "ਲਿਖਤਾਂ"], ["other", "Other", "ਹੋਰ"]];

/** One version of a paper, whole. The plain summary and the research stand side by side, or one at a time on a phone. */
export function PaperBody({ card, version: v, cite, links = true, preview = false }: { card: PaperCard; version: PaperVersion; cite: string; links?: boolean; preview?: boolean }) {
  const t = useText(), [view, setView] = useState<View>("both"), grades = gradesIn([...v.plain, ...v.academic]), old = v.n !== card.current && !preview;
  const base = `${papersPath}/${encodeURIComponent(v.slug)}`, held = v.left_out;
  // A link to a reference or a part has to open the side it is on.
  useEffect(() => { const go = () => { if (v.academic.some((s) => `#${s.id}` === location.hash)) setView((now) => (now === "plain" ? "research" : now)); }; go(); window.addEventListener("hashchange", go); return () => window.removeEventListener("hashchange", go); }, [v]);
  return <article className="sp" data-view={view}>
    <header className="sp-head">
      <p className="ss-kicker">{t("Research paper", "ਖੋਜ ਪੱਤਰ")}</p>
      <h1>{v.title}</h1>
      <p className="sp-by">{v.byline} · {t(`Version ${v.n}, approved ${paperDate(v.approved_at)}`, `ਸੰਸਕਰਣ ${v.n}, ਮਨਜ਼ੂਰੀ ${paperDate(v.approved_at)}`)}</p>
      {old && <p className="sp-note" role="note">{t("This is an earlier version.", "ਇਹ ਪੁਰਾਣਾ ਸੰਸਕਰਣ ਹੈ।")} <Link href={paperPath(v.slug)}>{t("Read the current one", "ਮੌਜੂਦਾ ਸੰਸਕਰਣ ਪੜ੍ਹੋ")}</Link></p>}
      {!preview && <div className="sp-tools"><a className="sp-button" href={pdfPath(v.slug, v.n)}><Download />{t("Download PDF", "PDF ਡਾਊਨਲੋਡ ਕਰੋ")}</a><a className="ss-action" href="#cite"><Quote />{t("Cite", "ਹਵਾਲਾ ਦਿਓ")}</a><a className="ss-action" href="#history"><History />{t("History", "ਇਤਿਹਾਸ")}</a></div>}
      {held > 0 && <p className="sp-held">{t(`${held} ${held === 1 ? "part of this chapter is" : "parts of this chapter are"} not here, because ${held === 1 ? "it has" : "they have"} not been approved.`, `ਇਸ ਅਧਿਆਇ ਦੇ ${held} ਹਿੱਸੇ ਇੱਥੇ ਨਹੀਂ ਹਨ, ਕਿਉਂਕਿ ਉਹ ਅਜੇ ਮਨਜ਼ੂਰ ਨਹੀਂ ਹੋਏ।`)}</p>}
    </header>
    <div className="sp-switch" role="group" aria-label={t("What to show", "ਕੀ ਵਿਖਾਉਣਾ ਹੈ")}>{([["both", t("Side by side", "ਨਾਲੋ-ਨਾਲ")], ["plain", t("In plain words", "ਸੌਖੇ ਸ਼ਬਦਾਂ ਵਿੱਚ")], ["research", t("The research", "ਖੋਜ")]] as [View, string][]).map(([k, label]) => <button key={k} type="button" data-k={k} aria-pressed={view === k} onClick={() => setView(k)}>{label}</button>)}</div>
    <div className="sp-pair">
      <section className="sp-plain" aria-label={t("In plain words", "ਸੌਖੇ ਸ਼ਬਦਾਂ ਵਿੱਚ")}><h2>{t("In plain words", "ਸੌਖੇ ਸ਼ਬਦਾਂ ਵਿੱਚ")}</h2><Parts sections={v.plain} /></section>
      <section className="sp-research" aria-label={t("The research", "ਖੋਜ")}><h2>{t("The research", "ਖੋਜ")}</h2>
        {v.academic.length > 3 && <details className="rt-contents"><summary>{t("In this paper", "ਇਸ ਪੱਤਰ ਵਿੱਚ")}</summary><ol>{v.academic.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.heading}</a></li>)}</ol></details>}
        <Parts sections={v.academic} /></section>
    </div>
    {grades.length > 0 && <section className="sp-block"><h2>{t("What the evidence grades mean", "ਸਬੂਤ ਦੇ ਦਰਜਿਆਂ ਦਾ ਅਰਥ")}</h2><dl className="sp-grades">{grades.map((g) => <div key={g}><dt>{g}</dt><dd>{GRADES[g]}</dd></div>)}</dl></section>}
    <section className="sp-block" id="references"><h2>{t("References", "ਹਵਾਲੇ")}</h2>
      <ol className="sp-refs">{v.references.map((r) => <li key={r.n} id={`ref-${r.n}`} value={r.n}>{r.author && <>{r.author}. </>}<cite>{r.title}</cite>.{r.locator && <> {r.locator.replace(/\.$/, "")}.</>}{r.url && <> <a href={r.url} target="_blank" rel="noopener noreferrer nofollow">{hostOf(r.url)}</a></>}</li>)}</ol></section>
    {links && v.records.length > 0 && <section className="sp-block" id="links"><h2>{t("See it on the map, atlas and timeline", "ਨਕਸ਼ੇ, ਐਟਲਸ ਅਤੇ ਸਮਾਂ-ਰੇਖਾ ’ਤੇ ਵੇਖੋ")}</h2>
      <div className="sp-links">{KINDS.map(([kind, en, pa]) => { const list = v.records.filter((r) => r.kind === kind); return list.length ? <div key={kind}><h3>{t(en, pa)}</h3><ul>{list.map((r) => <li key={r.id}><span>{r.label}{r.when && <small> {r.when}</small>}</span>
        <span className="sp-go"><Link href={`/khoji/map?node=${encodeURIComponent(r.id)}`} aria-label={`${r.label}: ${t("Knowledge Map", "ਗਿਆਨ ਨਕਸ਼ਾ")}`}><Network />{t("Map", "ਨਕਸ਼ਾ")}</Link>{r.onAtlas && <Link href={`/khoji/atlas?place=${encodeURIComponent(r.id)}`} aria-label={`${r.label}: ${t("World Atlas", "ਐਟਲਸ")}`}><Globe2 />{t("Atlas", "ਐਟਲਸ")}</Link>}{r.onTimeline && <Link href={`/khoji/timeline#ev-${encodeURIComponent(r.id)}`} aria-label={`${r.label}: ${t("Timeline", "ਸਮਾਂ-ਰੇਖਾ")}`}><History />{t("Timeline", "ਸਮਾਂ-ਰੇਖਾ")}</Link>}</span></li>)}</ul></div> : null; })}</div></section>}
    {!preview && <><section className="sp-block" id="cite"><h2>{t("Cite this paper", "ਇਸ ਪੱਤਰ ਦਾ ਹਵਾਲਾ")}</h2><p className="sp-cite">{cite}</p>
      <div className="sp-tools"><CopyButton text={cite} label={t("Copy", "ਕਾਪੀ ਕਰੋ")} done={t("Copied", "ਕਾਪੀ ਹੋ ਗਿਆ")} /><a className="ss-action" href={`${base}/cite?as=bib&version=${v.n}`}><Download />BibTeX</a><a className="ss-action" href={`${base}/cite?as=ris&version=${v.n}`}><Download />RIS</a></div>
      <p className="sp-small">{t("The reference list on its own:", "ਸਿਰਫ਼ ਹਵਾਲਿਆਂ ਦੀ ਸੂਚੀ:")} <a href={`${base}/cite?as=bib&of=references&version=${v.n}`}>BibTeX</a>, <a href={`${base}/cite?as=ris&of=references&version=${v.n}`}>RIS</a></p></section>
    <section className="sp-block" id="history"><h2>{t("Revision history", "ਸੋਧਾਂ ਦਾ ਇਤਿਹਾਸ")}</h2>
      <ol className="sp-history">{[...card.versions].reverse().map((e) => <li key={e.n} aria-current={e.n === v.n ? "true" : undefined}><b>{t(`Version ${e.n}`, `ਸੰਸਕਰਣ ${e.n}`)}</b><span>{paperDate(e.approved_at)}</span><p>{e.note}</p>{e.readable ? <p className="sp-go">{e.n === v.n ? <span>{t("You are reading this version", "ਤੁਸੀਂ ਇਹੀ ਸੰਸਕਰਣ ਪੜ੍ਹ ਰਹੇ ਹੋ")}</span> : <Link href={paperPath(v.slug, e.n === card.current ? undefined : e.n)}>{t("Read", "ਪੜ੍ਹੋ")}</Link>}<a href={pdfPath(v.slug, e.n)}>PDF</a></p> : <p className="sp-small">{t("The text of this version has been withdrawn.", "ਇਸ ਸੰਸਕਰਣ ਦੀ ਲਿਖਤ ਵਾਪਸ ਲੈ ਲਈ ਗਈ ਹੈ।")}</p>}</li>)}</ol></section></>}
  </article>;
}
function hostOf(url: string) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } }

export function PaperPage(props: { card: PaperCard; version: PaperVersion; cite: string; links: boolean }) {
  const t = useText();
  return <Shell><nav className="ss-bar sp-bar"><Link href={papersPath} className="ss-action"><ArrowLeft /> {t("Research papers", "ਖੋਜ ਪੱਤਰ")}</Link><Link href={ROOT} className="ss-action">SikhStacks</Link></nav><PaperBody {...props} /></Shell>;
}
