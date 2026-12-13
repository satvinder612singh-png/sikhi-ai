"use client";

import React from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { CmsBlock } from "@/lib/cms-pages";

const TONE: Record<NonNullable<CmsBlock["tone"]>, string> = {
  info: "border-sky-400/40 bg-sky-500/5",
  note: "border-amber-400/50 bg-amber-400/10",
  calm: "border-emerald-400/40 bg-emerald-500/5",
};

function SmartLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  if (href.startsWith("/")) return <Link href={href} className={className}>{children}</Link>;
  return <a href={href} className={className} target="_blank" rel="noopener noreferrer">{children}</a>;
}

/** Plain-text, click-to-edit span. Commits on blur or Enter; Escape cancels. Pasting always inserts plain text. */
function Editable({ value, onCommit, multiline = false, className = "", placeholder = "Click to write" }: {
  value: string; onCommit: (next: string) => void; multiline?: boolean; className?: string; placeholder?: string;
}) {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  return (
    <span
      ref={ref}
      role="textbox"
      aria-label={placeholder}
      aria-multiline={multiline}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck
      data-placeholder={placeholder}
      className={`cms-editable cursor-text rounded-sm outline-none ring-0 hover:bg-amber-400/10 focus:bg-amber-400/15 focus:ring-2 focus:ring-amber-400/70 ${className}`}
      onKeyDown={(e) => {
        if (e.key === "Escape") { if (ref.current) ref.current.textContent = value; ref.current?.blur(); }
        else if (e.key === "Enter" && (!multiline || !e.shiftKey)) { e.preventDefault(); ref.current?.blur(); }
      }}
      onPaste={(e) => {
        e.preventDefault();
        const text = e.clipboardData.getData("text/plain");
        document.execCommand("insertText", false, multiline ? text : text.replace(/\s*\n\s*/g, " "));
      }}
      onBlur={() => {
        const next = (ref.current?.innerText ?? "").replace(/ /g, " ").trim();
        if (next !== value.trim()) onCommit(next);
      }}
    >
      {value}
    </span>
  );
}

/** What visitors see. Same markup the editor shows, minus the editing affordances. */
export function PublicBlocks({ blocks }: { blocks: CmsBlock[] }) {
  return (
    <div className="space-y-4">
      {blocks.map((block) => (
        <div key={block.id} className={`${block.hiddenOnMobile ? "hidden md:block" : ""} ${block.hiddenOnDesktop ? "md:hidden" : ""}`}>
          <BlockBody block={block} />
        </div>
      ))}
    </div>
  );
}

function BlockBody({ block, edit }: { block: CmsBlock; edit?: (patch: Partial<CmsBlock>) => void }) {
  const E = (v: string, key: "text", cls = "", multiline = false, ph?: string) =>
    edit ? <Editable value={v} multiline={multiline} className={cls} placeholder={ph} onCommit={(t) => edit({ [key]: t } as Partial<CmsBlock>)} /> : <>{v}</>;
  switch (block.type) {
    case "heading":
      return block.level === 3
        ? <h3 className="text-xl font-semibold">{E(block.text || "", "text", "", false, "Heading")}</h3>
        : <h2 className="text-2xl font-bold sm:text-3xl">{E(block.text || "", "text", "", false, "Heading")}</h2>;
    case "paragraph":
      return <p className="whitespace-pre-line text-base leading-relaxed">{E(block.text || "", "text", "block min-h-[1.5em]", true, "Write your text")}</p>;
    case "callout":
      return <p className={`whitespace-pre-line rounded-2xl border p-4 leading-relaxed ${TONE[block.tone || "info"]}`}>{E(block.text || "", "text", "block", true, "Write a note")}</p>;
    case "image":
      return (
        <figure className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={block.imageUrl} alt={block.alt || ""} loading="lazy" className="h-auto w-full rounded-2xl" />
          {block.text && <figcaption className="text-sm opacity-70">{block.text}</figcaption>}
        </figure>
      );
    case "button": {
      const cls = "inline-flex min-h-11 items-center rounded-full border border-amber-400/60 bg-amber-400/15 px-5 py-2 font-semibold";
      return edit ? (
        <span className="flex flex-wrap items-center gap-2">
          <span className={cls}>{E(block.text || "", "text", "", false, "Button label")}</span>
          <label className="flex items-center gap-1 text-xs opacity-80">
            Links to
            <input
              aria-label="Button link"
              defaultValue={block.href || ""}
              placeholder="/learn or https://…"
              onBlur={(e) => { const v = e.target.value.trim(); if (v !== (block.href || "")) edit({ href: v }); }}
              className="w-44 rounded border border-[var(--border-subtle)] bg-transparent px-2 py-1"
            />
          </label>
        </span>
      ) : (
        <SmartLink href={block.href || "/"} className={`${cls} hover:bg-amber-400/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2`}>{block.text}</SmartLink>
      );
    }
    case "list":
      return (
        <ul className="list-disc space-y-1 pl-6">
          {(block.items || []).map((it, i) => (
            <li key={i}>
              {edit ? (
                <Editable value={it} placeholder="List item" onCommit={(t) => {
                  const items = [...(block.items || [])];
                  if (t) items[i] = t; else items.splice(i, 1);
                  edit({ items });
                }} />
              ) : it}
            </li>
          ))}
          {edit && (
            <li className="list-none">
              <button type="button" onClick={() => edit({ items: [...(block.items || []), "New item"] })} className="text-xs font-semibold underline">+ Add item</button>
            </li>
          )}
        </ul>
      );
    case "cards":
      return (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(block.cards || []).map((c, i) => {
            const patchCard = (p: Partial<typeof c>) => {
              const cards = (block.cards || []).map((x, j) => (j === i ? { ...x, ...p } : x));
              edit?.({ cards });
            };
            return (
              <li key={i} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                {edit ? (
                  <>
                    <span className="block text-lg font-semibold"><Editable value={c.title} placeholder="Card title" onCommit={(t) => patchCard({ title: t })} /></span>
                    <span className="mt-1 block text-sm leading-relaxed opacity-80"><Editable value={c.text} multiline placeholder="Card text" onCommit={(t) => patchCard({ text: t })} /></span>
                    <label className="mt-2 flex items-center gap-1 text-xs opacity-80">Links to
                      <input aria-label="Card link" defaultValue={c.href} placeholder="/page" onBlur={(e) => patchCard({ href: e.target.value.trim() })} className="w-full rounded border border-[var(--border-subtle)] bg-transparent px-2 py-1" />
                    </label>
                  </>
                ) : (
                  (() => {
                    const inner = (<><span className="block text-lg font-semibold">{c.title}</span>{c.text && <span className="mt-1 block text-sm leading-relaxed opacity-80">{c.text}</span>}</>);
                    return c.href ? <SmartLink href={c.href} className="block focus-visible:outline focus-visible:outline-2">{inner}</SmartLink> : inner;
                  })()
                )}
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

const ADD_BLOCKS: { label: string; make: () => CmsBlock }[] = [
  { label: "Heading", make: () => ({ id: "", type: "heading", level: 2, text: "New heading" }) },
  { label: "Text", make: () => ({ id: "", type: "paragraph", text: "Write your text here." }) },
  { label: "Button", make: () => ({ id: "", type: "button", text: "Learn more", href: "/learn" }) },
  { label: "List", make: () => ({ id: "", type: "list", items: ["First point", "Second point"] }) },
  { label: "Note", make: () => ({ id: "", type: "callout", tone: "calm", text: "Write a note." }) },
  { label: "Divider", make: () => ({ id: "", type: "divider" }) },
];

/** Click-to-edit view of an added section's blocks, with per-block move/delete and an Add menu. */
export function EditableBlocks({ blocks, onChange }: { blocks: CmsBlock[]; onChange: (next: CmsBlock[]) => void }) {
  const nextId = () => `b${Math.random().toString(36).slice(2, 7)}`;
  const move = (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= blocks.length) return;
    const next = [...blocks]; [next[i], next[j]] = [next[j], next[i]]; onChange(next);
  };
  return (
    <div className="space-y-4">
      {blocks.length === 0 && <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-sm opacity-70">This section is empty. Use “Add” below.</p>}
      {blocks.map((block, i) => (
        <div key={block.id} className="group/block relative rounded-lg">
          <div className="absolute -top-3 right-0 z-10 hidden items-center gap-0.5 rounded-md bg-[#1c1a17] p-0.5 text-white shadow group-hover/block:flex group-focus-within/block:flex">
            <button type="button" aria-label="Move block up" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 hover:bg-white/15 disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
            <button type="button" aria-label="Move block down" disabled={i === blocks.length - 1} onClick={() => move(i, 1)} className="rounded p-1 hover:bg-white/15 disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
            <button type="button" aria-label="Delete block" onClick={() => onChange(blocks.filter((_, j) => j !== i))} className="rounded p-1 hover:bg-rose-500/60"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
          <BlockBody block={block} edit={(patch) => onChange(blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)))} />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-dashed border-[var(--border-subtle)] pt-3 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold opacity-70"><Plus className="h-3.5 w-3.5" /> Add</span>
        {ADD_BLOCKS.map((a) => (
          <button key={a.label} type="button" onClick={() => onChange([...blocks, { ...a.make(), id: nextId() }])} className="rounded-full border border-[var(--border-subtle)] px-2.5 py-1 font-semibold hover:bg-amber-400/15">{a.label}</button>
        ))}
      </div>
    </div>
  );
}
