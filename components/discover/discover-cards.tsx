"use client";

import { entry } from "@/components/cms/use-collection";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { readPath } from "@/lib/story-feed";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Compass,
  ExternalLink,
  MessageSquare,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import type {
  DiscoverArtworkItem,
  DiscoverDiscussionItem,
  DiscoverFeedItem,
  DiscoverHistoryLinkItem,
  DiscoverKirtanItem,
  DiscoverPracticeItem,
  DiscoverQuestionItem,
  DiscoverStoryItem,
} from "@/lib/discover-feed";
import type { DiscoverSaveInput } from "@/components/discover/use-discover-saves";

interface CardCommonProps {
  locale: "en" | "pa";
  isSaved: (id: string) => boolean;
  onToggleSave: (input: DiscoverSaveInput) => void;
}

function SaveBookmarkButton({
  locale,
  saved,
  label,
  onClick,
  overlay = true,
}: {
  locale: CardCommonProps["locale"];
  saved: boolean;
  label: string;
  onClick: (e: React.MouseEvent) => void;
  overlay?: boolean;
}) {
  const saveText = locale === "pa" ? "ਸੰਭਾਲੋ" : "Save";
  const removeText = locale === "pa" ? "ਸੰਭਾਲੀ ਸੂਚੀ ਵਿੱਚੋਂ ਹਟਾਓ" : "Remove saved item";
  const action = saved ? removeText : saveText;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={`${action} — ${label}`}
      title={action}
      style={{
        backgroundColor: saved ? "var(--dp-link)" : "var(--dp-save-bg)",
        color: saved ? "#ffffff" : "var(--dp-save-fg)",
        borderColor: saved ? "var(--dp-link)" : "var(--dp-border)",
      }}
      className={`discover-focus-ring inline-flex h-10 w-10 items-center justify-center rounded-full border shadow-sm backdrop-blur-sm transition hover:scale-105 ${
        overlay ? "absolute right-3 top-3 z-10" : ""
      }`}
    >
      <Bookmark
        className={`h-4 w-4 ${saved ? "fill-current" : ""}`}
        aria-hidden="true"
      />
    </button>
  );
}

function ResilientNaturalImage({
  src,
  alt,
  priority = false,
  onUnavailable,
}: {
  src: string;
  alt: string;
  priority?: boolean;
  onUnavailable?: () => void;
}) {
  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => onUnavailable?.()}
      className="block w-full h-auto"
    />
  );
}

export function ArtworkCard({
  item,
  locale,
  isSaved,
  onToggleSave,
  onOpenDetails,
  priority = false,
}: CardCommonProps & {
  item: DiscoverArtworkItem;
  onOpenDetails: (item: DiscoverArtworkItem) => void;
  priority?: boolean;
}) {
  const saved = isSaved(item.id);
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";
  const [imageUnavailable, setImageUnavailable] = useState(false);

  useEffect(() => {
    setImageUnavailable(false);
  }, [item.imageUrl]);

  const showClearedImage = Boolean(item.imageUrl) && !imageUnavailable;

  return (
    <article
      style={
        showClearedImage
          ? undefined
          : {
              backgroundColor: "var(--dp-sage-bg)",
              borderColor: "var(--dp-sage-border)",
              color: "var(--dp-ink)",
            }
      }
      className="discover-card overflow-hidden"
    >
      {showClearedImage && item.imageUrl && (
        <div className="relative">
          <button
            type="button"
            onClick={() => onOpenDetails(item)}
            aria-label={`${locale === "pa" ? "ਕਲਾਕ੍ਰਿਤੀ ਦੇ ਵੇਰਵੇ" : "Artwork details"} — ${item.title}`}
            className="discover-focus-ring block w-full overflow-hidden rounded-t-[19px] text-left focus-visible:outline-offset-[-2px]"
          >
            <ResilientNaturalImage
              src={item.imageUrl}
              alt={item.title}
              priority={priority}
              onUnavailable={() => setImageUnavailable(true)}
            />
          </button>

          <SaveBookmarkButton
            locale={locale}
            saved={saved}
            label={item.title}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave({
                id: item.id,
                kind: item.saveKind,
                title: item.title,
                href: item.href,
                subtitle: item.sourceCredit,
              });
            }}
          />
        </div>
      )}

      <div className="p-4 sm:p-5">
        {!showClearedImage && (
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span
              style={{
                backgroundColor: "rgba(255,255,255,0.65)",
                color: "var(--dp-ink)",
                borderColor: "var(--dp-border)",
              }}
              className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
            >
              {locale === "pa" ? "ਵਿਰਾਸਤੀ ਲੇਖ" : "Heritage text"}
            </span>
            <SaveBookmarkButton
              locale={locale}
              saved={saved}
              label={item.title}
              overlay={false}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave({
                  id: item.id,
                  kind: item.saveKind,
                  title: item.title,
                  href: item.href,
                  subtitle: item.sourceCredit,
                });
              }}
            />
          </div>
        )}

        <h2 className="font-serif text-[1.35rem] sm:text-[1.48rem] font-bold leading-[1.15] tracking-[-0.015em]">
          <button
            type="button"
            onClick={() => onOpenDetails(item)}
            lang={item.id.startsWith("exhibit-") ? "en" : undefined}
            className="discover-focus-ring rounded text-left hover:underline underline-offset-4"
          >
            {item.title}
          </button>
        </h2>

        {!showClearedImage && item.description && (
          <p
            style={{ color: "var(--dp-ink-muted)" }}
            className="mt-2 line-clamp-3 text-sm leading-relaxed"
          >
            {item.description}
          </p>
        )}

        {/* Keep the credit visible. The details dialog carries the full catalogue record. */}
        <p
          style={{ color: "var(--dp-ink-muted)" }}
          className="mt-2 text-[13px] leading-snug [overflow-wrap:anywhere]"
          lang={item.id.startsWith("exhibit-") ? "en" : undefined}
        >
          {item.sourceCredit || item.creator}
        </p>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenDetails(item)}
              style={{ color: "var(--dp-link)" }}
              className={`discover-focus-ring inline-flex items-center gap-1 rounded text-xs font-semibold hover:underline underline-offset-4 ${gurmukhiClass}`}
            >
              <span>{locale === "pa" ? "ਵੇਰਵੇ ਤੇ ਕ੍ਰੈਡਿਟ" : "Details & credits"}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--dp-link)" }}
                className="discover-focus-ring inline-flex items-center gap-1 rounded text-xs font-semibold hover:underline underline-offset-4"
              >
                <span>{locale === "pa" ? "ਸਰੋਤ" : "Source"}</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          {item.gurmukhiCalligraphy && (
            <span
              lang="pa"
              style={{ color: "var(--dp-ink-muted)" }}
              className="font-gurmukhi text-xs truncate max-w-[140px]"
              title={item.gurmukhiCalligraphy}
            >
              {item.gurmukhiCalligraphy}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export function QuestionCard({
  item,
  locale,
  onRetryQuestions,
}: {
  item: DiscoverQuestionItem;
  locale: "en" | "pa";
  onRetryQuestions?: () => void;
}) {
  const eyebrow = locale === "pa" ? item.eyebrowPa : item.eyebrowEn;
  const cta = locale === "pa" ? item.ctaLabelPa : item.ctaLabelEn;
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";
  const title =
    item.isEditorialPrompt && locale === "pa" && item.titlePa
      ? item.titlePa
      : item.title;
  const body =
    item.isEditorialPrompt && locale === "pa" && item.bodyPa
      ? item.bodyPa
      : item.body;

  return (
    <article
      style={{
        backgroundColor: "var(--dp-marigold-bg)",
        borderColor: "var(--dp-marigold-border)",
        color: "var(--dp-ink)",
      }}
      className="discover-card p-4 sm:p-5"
    >
      <div className="mb-2 flex items-center gap-2.5">
        <svg
          width="52"
          height="36"
          viewBox="0 0 74 52"
          fill="none"
          aria-hidden="true"
          className="h-8 w-11 sm:h-11 sm:w-16 shrink-0"
        >
          <path
            d="M36 4 L36 9 M28 7 L31 11 M44 7 L41 11"
            stroke="var(--dp-marigold-stroke)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M9 28 C9 20.8 16.2 15.5 25.5 15.5 C34.8 15.5 42 20.8 42 28 C42 35.2 34.8 40.5 25.5 40.5 C23.1 40.5 20.8 40.1 18.7 39.4 L11.5 43.2 L13.8 36.8 C10.8 34.5 9 31.4 9 28 Z"
            stroke="var(--dp-marigold-stroke)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            fill="rgba(255,255,255,0.22)"
          />
          <path
            d="M38 25 C40.5 22.8 44.3 21.5 48.5 21.5 C56.6 21.5 63 26.2 63 32.2 C63 35.1 61.5 37.7 59 39.6 L61 44.8 L54.8 41.8 C52.9 42.4 50.7 42.8 48.5 42.8 C41.6 42.8 35.9 39.4 34.4 34.8"
            stroke="var(--dp-marigold-stroke)"
            strokeWidth="2.2"
            strokeLinejoin="round"
            fill="rgba(255,255,255,0.16)"
          />
        </svg>

        <p
          style={{ color: "var(--dp-ink-muted)" }}
          className={`text-xs font-semibold ${gurmukhiClass}`}
        >
          {eyebrow}
        </p>
      </div>

      <h2
        className={`font-serif text-[1.35rem] sm:text-[1.6rem] font-bold leading-[1.12] tracking-[-0.02em] ${gurmukhiClass}`}
      >
        {title}
      </h2>

      {item.questionState === "error" && body && (
        <p
          style={{ color: "var(--dp-ink-muted)" }}
          className={`mt-1.5 text-xs leading-relaxed ${gurmukhiClass}`}
        >
          {body}
        </p>
      )}

      {item.questionState === "populated" && (
        <div
          style={{ color: "var(--dp-ink-muted)" }}
          className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
        >
          {item.authorName && <span>{item.authorName}</span>}
          {item.category && <span>· {item.category}</span>}
          {typeof item.answersCount === "number" && item.answersCount > 0 && (
            <span>
              · {item.answersCount}{" "}
              {locale === "pa" ? "ਜਵਾਬ" : item.answersCount === 1 ? "reply" : "replies"}
            </span>
          )}
          {item.hasScholarAnswer && (
            <span
              style={{
                backgroundColor: "rgba(255,255,255,0.65)",
                borderColor: "var(--dp-marigold-border)",
              }}
              className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
            >
              Scholar answer
            </span>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Link
          href={item.href}
          style={{ color: "var(--dp-link)" }}
          className={`discover-focus-ring inline-flex items-center gap-1.5 rounded text-sm font-semibold hover:underline underline-offset-4 ${gurmukhiClass}`}
        >
          <span>{cta}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>

        {item.questionState === "error" && onRetryQuestions && (
          <button
            type="button"
            onClick={onRetryQuestions}
            style={{
              borderColor: "var(--dp-marigold-border)",
              backgroundColor: "rgba(255,255,255,0.6)",
              color: "var(--dp-ink)",
            }}
            className="discover-focus-ring inline-flex min-h-[34px] items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>{locale === "pa" ? "ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼" : "Retry"}</span>
          </button>
        )}
      </div>
    </article>
  );
}

export function PracticeCard({
  item,
  locale,
}: {
  item: DiscoverPracticeItem;
  locale: "en" | "pa";
}) {
  const title = locale === "pa" ? item.titlePa : item.titleEn;
  const subtitle = locale === "pa" ? item.subtitlePa : item.subtitleEn;
  const cta = locale === "pa" ? item.ctaLabelPa : item.ctaLabelEn;
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";

  if (item.variant === "gurmukhi") {
    return (
      <article
        style={{
          backgroundColor: "var(--dp-lilac-bg)",
          borderColor: "var(--dp-lilac-border)",
          color: "var(--dp-ink)",
        }}
        className="discover-card p-4 sm:p-5"
      >
        <div className="grid grid-cols-[1fr_auto] items-center gap-3">
          <div>
            <h2
              className={`font-serif text-[1.35rem] sm:text-[1.58rem] font-bold leading-[1.12] tracking-[-0.02em] ${gurmukhiClass}`}
            >
              {title}
            </h2>
            <p
              style={{ color: "var(--dp-ink-muted)" }}
              className="mt-1.5 text-xs leading-relaxed"
            >
              {subtitle}
            </p>
            <div className="mt-3">
              <Link
                href={item.href}
                style={{ color: "var(--dp-link)" }}
                className={`discover-focus-ring inline-flex items-center gap-1.5 rounded text-sm font-semibold hover:underline underline-offset-4 ${gurmukhiClass}`}
              >
                <span>{cta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Notebook & pencil graphic displaying genuine Noto Sans Gurmukhi character */}
          <div
            className="relative w-[92px] sm:w-[104px] shrink-0 pt-2 select-none"
            aria-hidden="true"
          >
            <div className="mx-auto flex justify-between px-2 -mb-1.5 relative z-10">
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <span
                  key={n}
                  style={{
                    borderColor: "#8E8AA8",
                    backgroundColor: "var(--dp-lilac-bg)",
                  }}
                  className="h-2.5 w-1.5 rounded-full border-2"
                />
              ))}
            </div>
            <div
              style={{
                backgroundColor: "var(--dp-lilac-paper)",
                borderColor: "var(--dp-lilac-border)",
              }}
              className="relative rounded-xl border p-2 shadow-sm"
            >
              <div
                style={{
                  borderColor: "rgba(130, 118, 175, 0.28)",
                }}
                className="flex h-[62px] sm:h-[70px] items-center justify-center rounded-lg border border-dashed"
              >
                <span
                  lang="pa"
                  style={{ color: "var(--dp-ink)" }}
                  className="font-gurmukhi text-[36px] sm:text-[42px] font-medium leading-none opacity-85"
                >
                  {item.letterChar || "ੳ"}
                </span>
              </div>
            </div>
            <svg
              width="34"
              height="44"
              viewBox="0 0 36 46"
              fill="none"
              className="pointer-events-none absolute -left-2.5 bottom-0 drop-shadow-sm"
            >
              <path
                d="M10 38 L14 27 L27 7 L33 11 L20 31 L10 38 Z"
                fill="#F5A623"
                stroke="#3A3154"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M25 10 L31 14"
                stroke="#F472B6"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path d="M10 38 L14.5 34.5 L12 31.5 Z" fill="#3A3154" />
            </svg>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      style={{
        backgroundColor: "var(--dp-lilac-bg)",
        borderColor: "var(--dp-lilac-border)",
        color: "var(--dp-ink)",
      }}
      className="discover-card p-4 sm:p-5"
    >
      <div className="flex items-center gap-2 text-xs font-semibold">
        {item.variant === "foundations" ? (
          <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span style={{ color: "var(--dp-ink-muted)" }} className={gurmukhiClass}>
          {locale === "pa" ? "ਸ਼ੁਰੂਆਤੀ ਅਭਿਆਸ" : "Beginner pathway"}
        </span>
      </div>

      <h2
        className={`mt-2 font-serif text-[1.35rem] sm:text-[1.48rem] font-bold leading-[1.15] tracking-[-0.02em] ${gurmukhiClass}`}
      >
        {title}
      </h2>

      <p
        style={{ color: "var(--dp-ink-muted)" }}
        className={`mt-1.5 text-sm leading-relaxed ${gurmukhiClass}`}
      >
        {subtitle}
      </p>

      <div className="mt-3.5">
        <Link
          href={item.href}
          style={{ color: "var(--dp-link)" }}
          className={`discover-focus-ring inline-flex items-center gap-1.5 rounded text-sm font-semibold hover:underline underline-offset-4 ${gurmukhiClass}`}
        >
          <span>{cta}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

export function HistoryLinkCard({
  item,
  locale,
  isSaved,
  onToggleSave,
}: CardCommonProps & {
  item: DiscoverHistoryLinkItem;
  priority?: boolean;
}) {
  const saved = isSaved(item.id);
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";
  const eyebrow = locale === "pa" ? item.eyebrowPa : item.eyebrowEn;
  const title = locale === "pa" ? item.titlePa : item.titleEn;
  const description = locale === "pa" ? item.descriptionPa : item.descriptionEn;
  const cta = locale === "pa" ? item.ctaLabelPa : item.ctaLabelEn;

  return (
    <article
      style={{
        backgroundColor: "var(--dp-sage-bg)",
        borderColor: "var(--dp-sage-border)",
        color: "var(--dp-ink)",
      }}
      className="discover-card p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <p
          style={{ color: "var(--dp-ink-muted)" }}
          className={`pt-1 text-[11px] font-bold uppercase tracking-[0.14em] ${gurmukhiClass}`}
        >
          {eyebrow}
        </p>

        <SaveBookmarkButton
          locale={locale}
          saved={saved}
          label={title}
          overlay={false}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave({
              id: item.id,
              kind: item.saveKind,
              title: item.titleEn,
              href: item.href,
              subtitle: item.eyebrowEn,
            });
          }}
        />
      </div>

      <h2
        className={`mt-2.5 font-serif text-[1.42rem] sm:text-[1.58rem] font-bold leading-[1.14] tracking-[-0.02em] ${gurmukhiClass}`}
      >
        <Link
          href={item.href}
          className="discover-focus-ring rounded hover:underline underline-offset-4"
        >
          {title}
        </Link>
      </h2>

      <p
        style={{ color: "var(--dp-ink-muted)" }}
        className={`mt-2 text-sm leading-relaxed ${gurmukhiClass}`}
      >
        {description}
      </p>

      <div className="mt-4">
        <Link
          href={item.href}
          style={{ color: "var(--dp-link)" }}
          className={`discover-focus-ring inline-flex items-center gap-1.5 rounded text-sm font-semibold hover:underline underline-offset-4 ${gurmukhiClass}`}
        >
          <span>{cta}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

export function StoryCard({
  item,
  locale,
  isSaved,
  onToggleSave,
  priority = false,
}: CardCommonProps & {
  item: DiscoverStoryItem;
  priority?: boolean;
}) {
  const saved = isSaved(item.id);
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";
  const [coverUnavailable, setCoverUnavailable] = useState(false);

  useEffect(() => {
    setCoverUnavailable(false);
  }, [item.coverImageUrl]);

  const showCoverImage = Boolean(item.coverImageUrl) && !coverUnavailable;
  const reader = readPath(item.slug);

  return (
    <article
      {...entry("article", item.slug)}
      style={
        showCoverImage
          ? undefined
          : {
              backgroundColor: "var(--dp-sage-bg)",
              borderColor: "var(--dp-sage-border)",
              color: "var(--dp-ink)",
            }
      }
      className="discover-card overflow-hidden"
    >
      {showCoverImage && item.coverImageUrl && (
        <div className="relative">
          <Link
            href={reader}
            className="discover-focus-ring block overflow-hidden rounded-t-[19px]"
          >
            <ResilientNaturalImage
              src={item.coverImageUrl}
              alt={item.title}
              priority={priority}
              onUnavailable={() => setCoverUnavailable(true)}
            />
          </Link>
          <SaveBookmarkButton
            locale={locale}
            saved={saved}
            label={item.title}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave({
                id: item.id,
                kind: item.saveKind,
                title: item.title,
                href: item.href,
                subtitle: `${item.authorName} · ${item.sourceName}`,
                storyId: item.id.replace(/^story-/, ""),
              });
            }}
          />
        </div>
      )}

      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              style={{
                background:
                  "linear-gradient(135deg, #FBBF24 0%, #EA580C 100%)",
              }}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
            >
              {item.authorName.slice(0, 1).toUpperCase()}
            </span>
            <span className="truncate text-[13px] font-semibold">
              {item.authorName}
            </span>
          </div>

          {!showCoverImage && (
            <SaveBookmarkButton
              locale={locale}
              saved={saved}
              label={item.title}
              overlay={false}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave({
                  id: item.id,
                  kind: item.saveKind,
                  title: item.title,
                  href: item.href,
                  subtitle: `${item.authorName} · ${item.sourceName}`,
                  storyId: item.id.replace(/^story-/, ""),
                });
              }}
            />
          )}
        </div>

        <h2 className="mt-2.5 font-serif text-[1.42rem] sm:text-[1.58rem] font-bold leading-[1.12] tracking-[-0.02em]">
          <Link
            href={reader}
            className="discover-focus-ring rounded hover:underline underline-offset-4"
          >
            {item.title}
          </Link>
        </h2>

        {item.summary && (
          <p
            style={{ color: "var(--dp-ink-muted)" }}
            className="mt-2 line-clamp-3 text-sm leading-relaxed"
          >
            {item.summary}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
          <Link
            href={reader + "#discussion"}
            style={{ color: "var(--dp-link)" }}
            className={`discover-focus-ring inline-flex items-center gap-1.5 rounded text-sm font-semibold hover:underline underline-offset-4 ${gurmukhiClass}`}
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            <span>{locale === "pa" ? "ਪੜ੍ਹੋ ਤੇ ਵਿਚਾਰੋ" : "Discuss"}</span>
          </Link>

          <div className="flex items-center gap-1.5 text-[11px]">
            {item.reviewStatus === "independently_reviewed" && (
              <span
                style={{
                  backgroundColor: "var(--dp-surface-subtle)",
                  borderColor: "var(--dp-border)",
                }}
                className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold"
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>Reviewed</span>
              </span>
            )}
            {item.sourceName && (
              <span
                style={{ color: "var(--dp-ink-muted)" }}
                className="truncate max-w-[165px]"
              >
                {item.sourceName}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

const WAVE_BAR_HEIGHTS = [10, 18, 26, 14, 28, 34, 22, 16, 30, 38, 24, 15, 32, 26, 18, 12, 22, 14];

export function KirtanCard({
  item,
  locale,
  isSaved,
  onToggleSave,
  isTrackPlaying,
  onTogglePlay,
}: CardCommonProps & {
  item: DiscoverKirtanItem;
  isTrackPlaying: boolean;
  onTogglePlay: (item: DiscoverKirtanItem) => void;
}) {
  const saved = isSaved(item.id);
  const { track } = item;
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";

  return (
    <article
      style={{
        backgroundColor: "var(--dp-kirtan-bg)",
        borderColor: "var(--dp-kirtan-border)",
        color: "var(--dp-ink)",
      }}
      className="discover-card relative overflow-hidden p-5 sm:p-6 text-center"
    >
      <svg
        width="68"
        height="68"
        viewBox="0 0 68 68"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 opacity-75"
      >
        <path
          d="M4 60 C8 38, 20 18, 56 6 C36 22, 24 38, 18 62 Z"
          stroke="var(--dp-kirtan-crimson)"
          strokeWidth="1.5"
          fill="rgba(158, 27, 48, 0.14)"
        />
        <circle cx="24" cy="22" r="4" fill="var(--dp-kirtan-crimson)" opacity="0.35" />
      </svg>

      <SaveBookmarkButton
        locale={locale}
        saved={saved}
        label={track.title}
        onClick={(e) => {
          e.stopPropagation();
          onToggleSave({
            id: item.id,
            kind: item.saveKind,
            title: track.title,
            href: item.href,
            subtitle: `${track.ragi}${track.raag ? ` · ${track.raag}` : ""}`,
          });
        }}
      />

      <div className="mx-auto mt-2 mb-3 flex justify-center" aria-hidden="true">
        <svg width="160" height="72" viewBox="0 0 180 80" fill="none">
          <ellipse
            cx="54"
            cy="46"
            rx="34"
            ry="20"
            transform="rotate(-14 54 46)"
            fill="#8D491B"
            stroke="#4E250B"
            strokeWidth="2"
          />
          <ellipse
            cx="54"
            cy="46"
            rx="22"
            ry="13"
            transform="rotate(-14 54 46)"
            fill="#F6E5C0"
            stroke="#5D2D0E"
            strokeWidth="1.5"
          />
          <rect
            x="80"
            y="26"
            width="68"
            height="10"
            rx="4"
            transform="rotate(-14 80 26)"
            fill="#A65E28"
            stroke="#4E250B"
            strokeWidth="1.8"
          />
          <path
            d="M144 13 C153 10, 160 12, 164 18 C158 22, 150 22, 145 19 Z"
            fill="#783C14"
            stroke="#4E250B"
            strokeWidth="1.6"
          />
          <line x1="44" y1="48" x2="146" y2="17" stroke="#FFF4DA" strokeWidth="1.2" />
          <line x1="46" y1="52" x2="147" y2="21" stroke="#FFF4DA" strokeWidth="1.2" />
        </svg>
      </div>

      <p
        style={{ color: "var(--dp-kirtan-crimson)" }}
        className={`text-xs font-bold uppercase tracking-[0.12em] ${gurmukhiClass}`}
      >
        {locale === "pa" ? item.eyebrowPa : item.eyebrowEn}
      </p>

      <h2 className="mt-1.5 font-serif text-[1.5rem] sm:text-[1.65rem] font-bold leading-[1.14] tracking-[-0.02em]">
        {track.title}
      </h2>

      {track.gurmukhiTitle && (
        <p lang="pa" className="mt-1 font-gurmukhi text-sm leading-relaxed">
          {track.gurmukhiTitle}
        </p>
      )}

      <p style={{ color: "var(--dp-ink-muted)" }} className="mt-1 text-sm font-medium">
        {track.ragi}
        {track.raag ? ` · ${track.raag}` : ""}
      </p>

      <div className="mt-4 flex items-center justify-center gap-3.5">
        <button
          type="button"
          onClick={() => onTogglePlay(item)}
          aria-pressed={isTrackPlaying}
          aria-label={isTrackPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          style={{
            backgroundColor: "var(--dp-kirtan-play-bg)",
            color: "var(--dp-kirtan-play-fg)",
          }}
          className="discover-focus-ring inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-md transition hover:scale-105"
        >
          {isTrackPlaying ? (
            <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
          ) : (
            <Play className="h-5 w-5 fill-current ml-0.5" aria-hidden="true" />
          )}
        </button>

        <svg width="150" height="42" viewBox="0 0 150 42" fill="none" aria-hidden="true" className="shrink-0">
          {WAVE_BAR_HEIGHTS.map((h, idx) => (
            <rect
              key={idx}
              x={idx * 8 + 4}
              y={(42 - h) / 2}
              width="3.6"
              height={h}
              rx="1.8"
              fill="var(--dp-kirtan-crimson)"
              opacity={isTrackPlaying ? 0.95 : 0.72}
              style={isTrackPlaying ? { animationDelay: `${(idx % 5) * 110}ms` } : undefined}
              className={isTrackPlaying ? "dp-wave-bar-playing" : ""}
            />
          ))}
        </svg>
      </div>

      <div className="mt-3">
        <Link
          href={item.href}
          style={{ color: "var(--dp-link)" }}
          className={`discover-focus-ring inline-flex items-center gap-1 rounded text-xs font-semibold hover:underline underline-offset-4 ${gurmukhiClass}`}
        >
          <span>{locale === "pa" ? "ਕੀਰਤਨ ਲਾਇਬ੍ਰੇਰੀ" : "Open Kirtan library"}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

export function DiscussionCard({
  item,
  locale,
  isSaved,
  onToggleSave,
}: CardCommonProps & {
  item: DiscoverDiscussionItem;
}) {
  const saved = isSaved(item.id);
  const gurmukhiClass = locale === "pa" ? "font-gurmukhi" : "";

  return (
    <article className="discover-card p-5">
      <div className="flex items-start justify-between gap-2">
        <span
          style={{
            backgroundColor: "var(--dp-surface-subtle)",
            color: "var(--dp-ink-muted)",
            borderColor: "var(--dp-border)",
          }}
          className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
        >
          {item.category}
        </span>

        <SaveBookmarkButton
          locale={locale}
          saved={saved}
          label={item.title}
          overlay={false}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave({
              id: item.id,
              kind: item.saveKind,
              title: item.title,
              href: item.href,
              subtitle: item.category,
            });
          }}
        />
      </div>

      <h2 className="mt-3 font-serif text-[1.28rem] font-bold leading-[1.18] tracking-[-0.015em]">
        <Link
          href={item.href}
          className="discover-focus-ring rounded hover:underline underline-offset-4"
        >
          {item.title}
        </Link>
      </h2>

      {item.excerpt && (
        <p
          style={{ color: "var(--dp-ink-muted)" }}
          className="mt-2 line-clamp-3 text-sm leading-relaxed"
        >
          {item.excerpt}
        </p>
      )}

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
        <Link
          href={item.href}
          style={{ color: "var(--dp-link)" }}
          className={`discover-focus-ring inline-flex items-center gap-1 rounded text-sm font-semibold hover:underline underline-offset-4 ${gurmukhiClass}`}
        >
          <span>
            {item.sourceType === "circle"
              ? locale === "pa"
                ? "ਅਧਿਐਨ ਸਮੂਹ ਵੇਖੋ"
                : "View study circle"
              : locale === "pa"
                ? "ਵਿਚਾਰ ਵਿੱਚ ਸ਼ਾਮਲ ਹੋਵੋ"
                : "Join discussion"}
          </span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>

        <div
          style={{ color: "var(--dp-ink-muted)" }}
          className="flex items-center gap-1.5 text-xs"
        >
          {item.authorOrHost && <span>{item.authorOrHost}</span>}
          {typeof item.answersCount === "number" && item.answersCount > 0 && (
            <span>· {item.answersCount} {locale === "pa" ? "ਜਵਾਬ" : item.answersCount === 1 ? "reply" : "replies"}</span>
          )}
        </div>
      </div>
    </article>
  );
}

export function renderDiscoverCard(
  item: DiscoverFeedItem,
  opts: CardCommonProps & {
    onOpenArtwork: (artwork: DiscoverArtworkItem) => void;
    activePlayingTrackId: string | null;
    isPlaying: boolean;
    onTogglePlayKirtan: (kirtan: DiscoverKirtanItem) => void;
    onRetryQuestions?: () => void;
    priorityImage?: boolean;
  }
) {
  switch (item.kind) {
    case "artwork":
      return (
        <ArtworkCard
          key={item.id}
          item={item}
          locale={opts.locale}
          isSaved={opts.isSaved}
          onToggleSave={opts.onToggleSave}
          onOpenDetails={opts.onOpenArtwork}
          priority={opts.priorityImage}
        />
      );
    case "question":
      return (
        <QuestionCard
          key={item.id}
          item={item}
          locale={opts.locale}
          onRetryQuestions={opts.onRetryQuestions}
        />
      );
    case "practice":
      return <PracticeCard key={item.id} item={item} locale={opts.locale} />;
    case "history_link":
      return (
        <HistoryLinkCard
          key={item.id}
          item={item}
          locale={opts.locale}
          isSaved={opts.isSaved}
          onToggleSave={opts.onToggleSave}
          priority={opts.priorityImage}
        />
      );
    case "story":
      return (
        <StoryCard
          key={item.id}
          item={item}
          locale={opts.locale}
          isSaved={opts.isSaved}
          onToggleSave={opts.onToggleSave}
          priority={opts.priorityImage}
        />
      );
    case "kirtan":
      return (
        <KirtanCard
          key={item.id}
          item={item}
          locale={opts.locale}
          isSaved={opts.isSaved}
          onToggleSave={opts.onToggleSave}
          isTrackPlaying={
            Boolean(opts.isPlaying) && opts.activePlayingTrackId === item.track.id
          }
          onTogglePlay={opts.onTogglePlayKirtan}
        />
      );
    case "discussion":
      return (
        <DiscussionCard
          key={item.id}
          item={item}
          locale={opts.locale}
          isSaved={opts.isSaved}
          onToggleSave={opts.onToggleSave}
        />
      );
  }
}
