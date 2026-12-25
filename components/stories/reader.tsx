"use client";

import { entry } from "@/components/cms/use-collection";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import "@/components/articles/article-view.css";
import { ArticleMarkdownRenderer } from "@/components/articles/markdown-renderer";
import { ScholarReviewsPanel } from "@/components/articles/scholar-reviews-panel";
import { ThreadedComments } from "@/components/sikhstacks/threaded-comments";
import type { ArticleRecord } from "@/lib/articles-store";
import { sanitizeSafeExternalUrl } from "@/lib/citations";
import { loginPath, ROOT, story } from "@/lib/story-feed";
import { Actions, Byline, Failure, Pending, useResource, useText } from "./shared";

const VoiceReaderBar = dynamic(() => import("@/components/interactive/voice-reader-bar").then((m) => m.VoiceReaderBar), { ssr: false });

/** Reading aloud stays folded away, and loads only when it is opened. */
function Listen({ a }: { a: ArticleRecord }) {
  const t = useText(), [open, setOpen] = useState(false);
  return <details className="ss-listen" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary>{t("Listen to this article", "ਇਹ ਲੇਖ ਸੁਣੋ")}</summary>
    {open && <VoiceReaderBar title={a.title} sourceKey={"article-" + a.slug} text={a.title + ". " + (a.summary_short || "") + " " + a.content_markdown} />}
  </details>;
}

export function Reader({ slug, focus, size = 0 }: { slug: string; focus: boolean; size?: number }) {
  const t = useText();
  const { user, authReady } = useAuth();
  const { value: a, failed, retry } = useResource(useCallback((signal: AbortSignal) => story(slug, signal), [slug]));
  const discussion = useRef<HTMLElement>(null);

  useEffect(() => {
    if (a && !location.hash) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [a]);

  useEffect(() => {
    if (!a || !authReady || focus || location.hash !== "#discussion") return;
    discussion.current?.focus({ preventScroll: true });
    discussion.current?.scrollIntoView();
  }, [a, authReady, focus]);

  if (failed) return <Failure retry={retry} />;
  if (a === undefined) return <Pending />;
  if (!a) return <div className="ss-empty">
    <h1>{t("This story is unavailable", "ਇਹ ਲੇਖ ਉਪਲਬਧ ਨਹੀਂ ਹੈ")}</h1>
    <Link className="ss-action" href={ROOT}>{t("Back to stories", "ਲੇਖਾਂ ’ਤੇ ਵਾਪਸ ਜਾਓ")}</Link>
  </div>;

  const source = sanitizeSafeExternalUrl(a.source_url);
  const reviewed = a.review_status === "independently_reviewed";
  return <div className="ss-reader" data-text={size || undefined}>
    <article {...entry("article", a.id)}>
      <header>
        <div className="ss-kicker">
          {a.publication_tier === "scholarly" ? t("Scholarly article", "ਖੋਜ ਲੇਖ") : t("Community writing", "ਸੰਗਤ ਦੀ ਲਿਖਤ")}
          {a.category && <> · {a.category}</>}
        </div>
        <h1 dir="auto">{a.title}</h1>
        {a.summary_short && <p dir="auto">{a.summary_short}</p>}
        <Byline a={a} />
        <div className="ss-tools">
          {!focus && <Actions a={a} reader />}
          <span className={reviewed ? "ss-reviewed" : ""}>
            {reviewed ? t("Independently reviewed", "ਸੁਤੰਤਰ ਸਮੀਖਿਆ ਹੋਈ") :
              a.verification === "sources_checked" ? t("Sources checked by the editor", "ਸੰਪਾਦਕ ਨੇ ਸਰੋਤ ਪੜਤਾਲੇ ਹਨ") :
              a.verification === "unverified" ? t("Not yet verified", "ਅਜੇ ਪੜਤਾਲ ਨਹੀਂ ਹੋਈ") :
              a.review_status === "pending_review" ? t("Awaiting review", "ਸਮੀਖਿਆ ਦੀ ਉਡੀਕ") :
              t("Not independently reviewed", "ਸੁਤੰਤਰ ਸਮੀਖਿਆ ਨਹੀਂ ਹੋਈ")}
            {reviewed && a.reviewed_by_name && " · " + a.reviewed_by_name}
          </span>
        </div>
      </header>
      {!focus && a.cover_image_url && <figure className="av-cover">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.cover_image_url} alt={a.cover_alt || ""} />
        {a.cover_credit && <figcaption>{a.cover_credit}</figcaption>}
      </figure>}
      {(a.verification || a.reader_note || (a.publication_mode && a.publication_mode !== "full")) && <div className="av-note" role="note">
        <p>{!reviewed && a.verification === "unverified" && t("Published before its sources were checked independently. Details may change.", "ਸਰੋਤਾਂ ਦੀ ਸੁਤੰਤਰ ਪੜਤਾਲ ਤੋਂ ਪਹਿਲਾਂ ਪ੍ਰਕਾਸ਼ਿਤ। ਵੇਰਵੇ ਬਦਲ ਸਕਦੇ ਹਨ।")}{" "}
          {a.publication_mode === "excerpt" && t("These are selected passages from a longer article.", "ਇਹ ਇੱਕ ਲੰਮੇ ਲੇਖ ਦੇ ਚੁਣੇ ਹੋਏ ਹਿੱਸੇ ਹਨ।")}
          {a.publication_mode === "reference" && t("Only the reference is published. The full text is not available here.", "ਸਿਰਫ਼ ਹਵਾਲਾ ਪ੍ਰਕਾਸ਼ਿਤ ਹੈ। ਪੂਰੀ ਲਿਖਤ ਇੱਥੇ ਨਹੀਂ ਹੈ।")}</p>
        {a.reader_note && <p dir="auto">{a.reader_note}</p>}
      </div>}
      {!focus && a.content_markdown.trim() && <Listen a={a} />}
      {a.content_markdown.trim() && <ArticleMarkdownRenderer content={a.content_markdown} contents={!a.publication_mode || a.publication_mode === "full"} />}
      {(a.source_name || source) && <footer>
        <strong>{t("Source", "ਸਰੋਤ")}</strong>{" "}
        {source ? <a target="_blank" rel="noreferrer noopener" href={source}>
          {a.source_name || source} <ArrowUpRight size={16} />
        </a> : a.source_name}
      </footer>}
    </article>
    {(!focus || !!a.citations?.length) && <ScholarReviewsPanel
      articleSlug={a.slug} articleAuthorId={a.author_id} citations={a.citations || []}
      currentRevision={a.current_revision_number || 1} checked={a.verification === "sources_checked"} />}
    <section hidden={focus} id="discussion" ref={discussion} tabIndex={-1}
      className={user ? "ss-discussion" : "ss-discussion ss-guest"}>
      <h2>{t("Join the conversation", "ਗੱਲਬਾਤ ਵਿੱਚ ਸ਼ਾਮਲ ਹੋਵੋ")}</h2>
      {authReady && !user && <Link className="ss-action" href={loginPath(slug)}>
        {t("Sign in to reply", "ਜਵਾਬ ਦੇਣ ਲਈ ਸਾਈਨ ਇਨ ਕਰੋ")} <ArrowUpRight />
      </Link>}
      {authReady && <ThreadedComments key={user?.id ?? "guest"} postId={a.id} />}
    </section>
  </div>;
}
