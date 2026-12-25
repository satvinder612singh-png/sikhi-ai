"use client";

import { entry } from "@/components/cms/use-collection";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, BookOpen, ChevronDown, Feather, MessageCircle, SlidersHorizontal, X } from "lucide-react";
import { conversations, discover, latest, readPath, authorPath, ROOT, savedPage, writer, type Page } from "@/lib/story-feed";
import type { ArticleRecord } from "@/lib/articles-store";
import type { SavedWorkspaceItem } from "@/lib/user-workspace";
import { Actions, Byline, Failure, Initial, Pending, useResource, useText } from "./shared";

function Empty({ saved, author }: { saved: boolean; author: string }) {
  const t = useText();
  if (saved || author) return <div className="ss-empty">
    <h2>{saved ? t("Your reading list is empty", "ਤੁਹਾਡੀ ਪੜ੍ਹਨ ਸੂਚੀ ਖਾਲੀ ਹੈ") :
      t("No published stories by this writer yet", "ਇਸ ਲੇਖਕ ਦਾ ਅਜੇ ਕੋਈ ਲੇਖ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਹੋਇਆ")}</h2>
    {saved && <p>{t("Tap Save on a story to keep it here for later.", "ਬਾਅਦ ਵਿੱਚ ਪੜ੍ਹਨ ਲਈ ਲੇਖ ’ਤੇ ਸੰਭਾਲੋ ਦਬਾਓ।")}</p>}
    <Link className="ss-action" href={ROOT}>{t("Browse latest", "ਨਵੇਂ ਲੇਖ ਵੇਖੋ")} <ArrowRight /></Link>
  </div>;

  return <div className="ss-empty">
    <h2>{t("What would you like to read about?", "ਤੁਸੀਂ ਕਿਸ ਬਾਰੇ ਪੜ੍ਹਨਾ ਚਾਹੋਗੇ?")}</h2>
    <p>{t("No stories have been published yet. Ask the Sangat or explore a topic while you wait.",
      "ਅਜੇ ਕੋਈ ਲੇਖ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਹੋਇਆ। ਸੰਗਤ ਨੂੰ ਪੁੱਛੋ ਜਾਂ ਕੋਈ ਵਿਸ਼ਾ ਚੁਣੋ।")}</p>
    <div className="ss-paths">
      <Link className="ss-tint-0" href="/qna"><MessageCircle />{t("Ask the Sangat", "ਸੰਗਤ ਨੂੰ ਪੁੱਛੋ")}<ArrowUpRight /></Link>
      <Link className="ss-tint-1" href="/gurmukhi"><Feather />{t("Learn Gurmukhi", "ਗੁਰਮੁਖੀ ਸਿੱਖੋ")}<ArrowUpRight /></Link>
      <Link className="ss-tint-2" href="/history"><BookOpen />{t("Read Sikh history", "ਸਿੱਖ ਇਤਿਹਾਸ ਪੜ੍ਹੋ")}<ArrowUpRight /></Link>
    </div>
  </div>;
}

function Teaser({ a, count }: { a: ArticleRecord; count?: number }) {
  const t = useText();
  return <article className="ss-row" {...entry("article", a.id)}>
    <Byline a={a} />
    <Link href={readPath(a.slug) + (count ? "#discussion" : "")} className="ss-title">
      <h2 dir="auto">{a.title}</h2>
      {a.summary_short && <p dir="auto">{a.summary_short}</p>}
    </Link>
    <div className="ss-tools">
      <Actions a={a} comments={count} />
      {a.review_status === "independently_reviewed"
        ? <span className="ss-reviewed">{t("Independently reviewed", "ਸੁਤੰਤਰ ਸਮੀਖਿਆ ਹੋਈ")}</span>
        : a.verification === "sources_checked" ? <span>{t("Sources checked by the editor", "ਸੰਪਾਦਕ ਨੇ ਸਰੋਤ ਪੜਤਾਲੇ ਹਨ")}</span>
        : a.verification === "unverified" ? <span>{t("Not yet verified", "ਅਜੇ ਪੜਤਾਲ ਨਹੀਂ ਹੋਈ")}</span>
        : a.category && <span>{a.category}</span>}
    </div>
  </article>;
}

type Browse = ReturnType<typeof discover>;

function Explore({ result, select }: { result: Browse; select: (key: string) => void }) {
  const t = useText();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const { topics, authors, key } = result;
  const labels = Array.from(topics);
  const title = t("Topics and writers", "ਵਿਸ਼ੇ ਅਤੇ ਲੇਖਕ");

  function choose(id: string) {
    select(id);
    if (open) {
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    }
  }
  return <div className="ss-explore" onKeyDown={e => {
    if (e.key === "Escape" && open) {
      setOpen(false);
      trigger.current?.focus();
    }
  }}>
    <button className="ss-toggle" aria-expanded={open} aria-controls="ss-discovery"
      ref={trigger} onClick={() => setOpen(!open)}>
      <SlidersHorizontal size={16} />{title}<ChevronDown size={17} />
    </button>
    <aside id="ss-discovery" className="ss-rail" aria-label={title}>
      {topics.size > 0 && <section className="ss-learn">
        <h2>{t("What would you like to learn?", "ਤੁਸੀਂ ਕੀ ਸਿੱਖਣਾ ਚਾਹੋਗੇ?")}</h2>
        <div className="ss-chips">
          <button aria-pressed={!key} onClick={() => choose("")}>{t("All topics", "ਸਾਰੇ ਵਿਸ਼ੇ")}</button>
          {labels.map(([id, label], index) => (expanded || index < 6 || id === key) &&
            <button key={id} dir="auto" aria-pressed={id === key} className={"ss-tint-" + index % 3}
              onClick={() => choose(id === key ? "" : id)}>{label}</button>)}
        </div>
        {labels.length > 6 && <button className="ss-action" aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}>
          {expanded ? t("Show fewer", "ਘੱਟ ਵੇਖੋ") : t("More topics", "ਹੋਰ ਵਿਸ਼ੇ")}
        </button>}
      </section>}
      {authors.size > 0 && <section className="ss-writers">
        <h2>{key ? t("Writers on this topic", "ਇਸ ਵਿਸ਼ੇ ਦੇ ਲੇਖਕ") : t("Meet the writers", "ਲੇਖਕਾਂ ਨੂੰ ਮਿਲੋ")}</h2>
        {Array.from(authors).slice(0, 5).map(([id, name]) =>
          <Link href={authorPath(id)} key={id}><Initial name={name} /><b dir="auto">{name}</b><ArrowRight /></Link>)}
      </section>}
      <Link className="ss-invite ss-tint-0" href="/qna">
        <MessageCircle size={20} />{t("Ask the Sangat", "ਸੰਗਤ ਨੂੰ ਪੁੱਛੋ")}<ArrowRight size={17} />
      </Link>
    </aside>
  </div>;
}

export function Author({ id }: { id: string }) {
  const t = useText();
  const profile = useResource(useCallback((s: AbortSignal) => writer(id, s), [id]));
  if (profile.failed) return <Failure retry={profile.retry} />;
  if (profile.value === undefined) return <Pending />;
  const person = profile.value;
  if (!person) return <div className="ss-empty">
    <h2>{t("This writer’s public profile is unavailable", "ਇਸ ਲੇਖਕ ਦਾ ਜਨਤਕ ਪ੍ਰੋਫ਼ਾਈਲ ਉਪਲਬਧ ਨਹੀਂ ਹੈ")}</h2>
    <Link href={ROOT} className="ss-action">{t("Back to stories", "ਲੇਖਾਂ ’ਤੇ ਵਾਪਸ ਜਾਓ")} <ArrowRight /></Link>
  </div>;
  return <div className="ss-column">
    <section className="ss-person">
      <Initial name={person.display_name} />
      <h2 dir="auto">{person.display_name}</h2>
      {person.bio && <p dir="auto">{person.bio}</p>}
      <Link href={"/u/" + encodeURIComponent(id)} className="ss-action">{t("Public profile", "ਜਨਤਕ ਪ੍ਰੋਫ਼ਾਈਲ")} <ArrowUpRight /></Link>
    </section>
    <Feed author={id} />
  </div>;
}

export function Feed({ author = "", savedItems, discussions }: {
  author?: string; savedItems?: SavedWorkspaceItem[]; discussions?: boolean;
}) {
  const t = useText();
  const saved = !!savedItems;
  const query = useSearchParams();
  const load = useCallback((cursor: string, signal: AbortSignal) => {
    if (discussions) return conversations(signal);
    return savedItems ? savedPage(savedItems, cursor, signal) : latest(author, cursor, signal);
  }, [savedItems, author, discussions]);
  const initial = useResource(useCallback((signal: AbortSignal) => load("", signal), [load]));
  const [more, setMore] = useState<Page[]>([]);
  const [status, setStatus] = useState<"ready" | "loading" | "error">("ready");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  if (initial.failed) return <Failure retry={initial.retry} />;
  if (!initial.value) return <Pending />;
  const pages = [initial.value, ...more];
  const next = pages.at(-1)?.next;
  const articles = Array.from(new Map(pages.flatMap(p => p.articles).map(a => [a.id, a])).values());
  const missing = pages.some(p => p.unavailable);
  if (!articles.length && !next && !missing) {
    if (discussions) return <div className="ss-empty">
      <h2>{t("No discussions on recent stories yet", "ਨਵੇਂ ਲੇਖਾਂ ’ਤੇ ਅਜੇ ਕੋਈ ਚਰਚਾ ਨਹੀਂ ਹੋਈ")}</h2>
      <Link className="ss-action" href={ROOT}>{t("Pick a story to discuss", "ਵਿਚਾਰ ਲਈ ਲੇਖ ਚੁਣੋ")} <ArrowRight /></Link>
    </div>;
    return <Empty saved={saved} author={author} />;
  }

  async function loadMore() {
    if (!next || status === "loading") return;
    const controller = new AbortController();
    request.current = controller;
    setStatus("loading");
    try {
      const page = await load(next, controller.signal);
      if (controller.signal.aborted) return;
      setMore(prev => [...prev, page]);
      setStatus("ready");
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    }
  }

  const result = discover(articles, author ? "" : query.get("topic") || "");
  const { topics, key, matches } = result;
  const showExplore = !author && (topics.size > 0 || result.authors.size > 0);
  function select(id: string) {
    if (key === id) return;
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("topic", id);
    else url.searchParams.delete("topic");
    // Change only the filter. Keep already loaded pages in memory for Back.
    window.history.pushState(null, "", url.pathname + url.search);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  return <div className={showExplore ? "ss-grid" : "ss-column"}>
    {showExplore && <Explore result={result} select={select} />}
    <div className="ss-stream">
      {!author && <div className="ss-heading">
        <h2 className="ss-list-title">{saved ? t("Your reading list", "ਤੁਹਾਡੀ ਪੜ੍ਹਨ ਸੂਚੀ") :
          discussions ? t("Discussions", "ਵਿਚਾਰਾਂ") : t("Latest stories", "ਨਵੇਂ ਲੇਖ")}</h2>
        {key && <button className="ss-clear" onClick={() => select("")}>
          {topics.get(key) || t("Clear topic", "ਵਿਸ਼ਾ ਹਟਾਓ")}<X size={15} />
        </button>}
        {discussions && <p>{t("Conversations on recent stories", "ਨਵੇਂ ਲੇਖਾਂ ਉੱਤੇ ਗੱਲਬਾਤ")}</p>}
      </div>}
      <div className="sr-only" role="status">{key &&
        t(matches.length + " matching stories", matches.length + " ਮਿਲਦੇ ਲੇਖ")}</div>
      {missing && <p role="status" className="ss-note">{t("Some saved stories are no longer available.", "ਕੁਝ ਸੰਭਾਲੇ ਲੇਖ ਹੁਣ ਉਪਲਬਧ ਨਹੀਂ ਹਨ।")}</p>}
      {key && !matches.length && <p className="ss-note">
        {t("No stories on this topic in the current list.", "ਇਸ ਸੂਚੀ ਵਿੱਚ ਇਸ ਵਿਸ਼ੇ ਦਾ ਕੋਈ ਲੇਖ ਨਹੀਂ ਹੈ।")}{" "}
        <button className="ss-action" onClick={() => select("")}>{t("Show all", "ਸਾਰੇ ਵੇਖੋ")}</button>
      </p>}
      {matches.map(a => <Teaser key={a.id} a={a} count={initial.value?.comments?.get(a.id)} />)}
      {status === "error" ? <Failure retry={loadMore} /> : next &&
        <button className="ss-action ss-more" disabled={status === "loading"} onClick={loadMore}>
          {status === "loading" ? t("Loading…", "ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ…") : t("Load more stories", "ਹੋਰ ਲੇਖ ਵੇਖੋ")} <ArrowRight />
        </button>}
    </div>
  </div>;
}
