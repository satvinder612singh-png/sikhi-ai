"use client";

import React, { useEffect } from "react";
import { DiscoveryLink as Link } from "@/components/discover/discovery-link";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import type { CmsBlock, CmsPage } from "@/lib/cms-pages";

function SmartLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  if (href.startsWith("/")) {
    return <Link href={href} className={className}>{children}</Link>;
  }
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const TONE: Record<NonNullable<CmsBlock["tone"]>, string> = {
  info: "border-sky-400/40 bg-sky-500/5",
  note: "border-amber-400/50 bg-amber-400/10",
  calm: "border-emerald-400/40 bg-emerald-500/5",
};

function BlockView({ block }: { block: CmsBlock }) {
  switch (block.type) {
    case "heading":
      return block.level === 3 ? (
        <h3 className="mt-6 text-xl font-semibold">{block.text}</h3>
      ) : (
        <h2 className="mt-8 text-2xl font-bold sm:text-3xl">{block.text}</h2>
      );
    case "paragraph":
      return <p className="whitespace-pre-line text-base leading-relaxed">{block.text}</p>;
    case "callout":
      return (
        <p className={`whitespace-pre-line rounded-2xl border p-4 leading-relaxed ${TONE[block.tone || "info"]}`}>
          {block.text}
        </p>
      );
    case "image":
      return (
        <figure className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.imageUrl} alt={block.alt || ""} loading="lazy" className="h-auto w-full rounded-2xl" />
          {block.text && <figcaption className="text-sm opacity-70">{block.text}</figcaption>}
        </figure>
      );
    case "button":
      return (
        <p>
          <SmartLink
            href={block.href || "/"}
            className="inline-flex min-h-11 items-center rounded-full border border-amber-400/60 bg-amber-400/15 px-5 py-2 font-semibold hover:bg-amber-400/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {block.text}
          </SmartLink>
        </p>
      );
    case "list":
      return (
        <ul className="list-disc space-y-1 pl-6">
          {(block.items || []).map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ul>
      );
    case "cards":
      return (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(block.cards || []).map((c, i) => {
            const inner = (
              <>
                {c.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.imageUrl} alt="" loading="lazy" className="mb-3 h-40 w-full rounded-xl object-cover" />
                )}
                <span className="block text-lg font-semibold">{c.title}</span>
                {c.text && <span className="mt-1 block text-sm leading-relaxed opacity-80">{c.text}</span>}
              </>
            );
            return (
              <li key={i} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                {c.href ? <SmartLink href={c.href} className="block focus-visible:outline focus-visible:outline-2">{inner}</SmartLink> : inner}
              </li>
            );
          })}
        </ul>
      );
    case "divider":
      return <hr className="my-6 border-[var(--border-subtle)]" />;
    default:
      return null;
  }
}

/**
 * Renders a Founder-built page. In the editor the phone/tablet/desktop preview
 * decides which blocks are hidden; for visitors, CSS breakpoints decide.
 */
export function CmsPageRenderer({ slug, previewPage }: { slug: string; previewPage?: CmsPage }) {
  const { pages, editMode, viewportPreview } = useVisualCms();
  const page: CmsPage | undefined = previewPage ?? pages[slug];

  useEffect(() => {
    if (page?.title) document.title = `${page.title} · LearnSikhi`;
  }, [page?.title]);

  if (!page || (page.hidden && !editMode && !previewPage)) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p className="mt-3 opacity-75">This page does not exist or is not published yet.</p>
        <p className="mt-6">
          <Link href="/" className="underline">Return home</Link>
        </p>
      </div>
    );
  }

  const phone = editMode && viewportPreview === "mobile";
  return (
    <article className="mx-auto max-w-3xl space-y-5 px-4 py-10 sm:py-14">
      {previewPage && (
        <p role="status" className="rounded-xl border border-amber-400/50 bg-amber-400/10 p-3 text-sm">
          Editor preview (signed in): this page is not published. Visitors cannot see it.
        </p>
      )}
      {page.hidden && editMode && !previewPage && (
        <p role="status" className="rounded-xl border border-amber-400/50 bg-amber-400/10 p-3 text-sm">
          This page is hidden from visitors. Show it in Management mode when you are ready.
        </p>
      )}
      <h1 className="text-3xl font-bold sm:text-4xl">{page.title}</h1>
      {page.description && <p className="text-lg opacity-75">{page.description}</p>}
      {page.blocks.map((b) => {
        if (editMode) {
          if (phone && b.hiddenOnMobile) return null;
          if (!phone && viewportPreview !== "mobile" && b.hiddenOnDesktop) return null;
          return <BlockView key={b.id} block={b} />;
        }
        const cls = [b.hiddenOnMobile ? "max-md:hidden" : "", b.hiddenOnDesktop ? "md:hidden" : ""].filter(Boolean).join(" ");
        return (
          <div key={b.id} className={cls || undefined}>
            <BlockView block={b} />
          </div>
        );
      })}
    </article>
  );
}
