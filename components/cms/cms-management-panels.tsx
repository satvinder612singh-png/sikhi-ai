"use client";

import React, { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Download, EyeOff, GripVertical, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import {
  CMS_PAGE_TEMPLATES,
  MAX_BLOCKS_PER_PAGE,
  MAX_CMS_PAGES,
  PAGE_SLUG_RE,
  type CmsBlock,
  type CmsBlockType,
  type CmsPage,
  type CmsPageTemplateId,
} from "@/lib/cms-pages";

const field =
  "w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs";
const smallBtn =
  "inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-semibold hover:bg-amber-400/15 disabled:opacity-40";

const BLOCK_LABELS: Record<CmsBlockType, string> = {
  heading: "Heading",
  paragraph: "Paragraph",
  image: "Image",
  button: "Button",
  callout: "Callout",
  list: "List",
  cards: "Cards",
  divider: "Divider",
};

function newBlock(type: CmsBlockType, existing: CmsBlock[]): CmsBlock {
  let n = existing.length + 1;
  const ids = new Set(existing.map((b) => b.id));
  while (ids.has(`b${n}`)) n += 1;
  const id = `b${n}`;
  switch (type) {
    case "heading": return { id, type, level: 2, text: "New heading" };
    case "paragraph": return { id, type, text: "Write here." };
    case "image": return { id, type, imageUrl: "", alt: "", text: "" };
    case "button": return { id, type, text: "Button", href: "/" };
    case "callout": return { id, type, tone: "info", text: "Note" };
    case "list": return { id, type, items: ["First item"] };
    case "cards": return { id, type, cards: [{ title: "Card title", text: "", href: "", imageUrl: "" }] };
    default: return { id, type };
  }
}

/* ---------------------------------------------------------- one block editor */
function BlockEditor({ block, onChange }: { block: CmsBlock; onChange: (b: CmsBlock) => void }) {
  const set = (patch: Partial<CmsBlock>) => onChange({ ...block, ...patch });
  switch (block.type) {
    case "heading":
      return (
        <div className="flex gap-2">
          <input className={field} aria-label="Heading text" value={block.text || ""} onChange={(e) => set({ text: e.target.value })} />
          <select className={`${field} w-20`} aria-label="Heading level" value={block.level || 2} onChange={(e) => set({ level: Number(e.target.value) === 3 ? 3 : 2 })}>
            <option value={2}>Large</option>
            <option value={3}>Small</option>
          </select>
        </div>
      );
    case "paragraph":
      return <textarea className={`${field} min-h-20`} aria-label="Paragraph text" value={block.text || ""} onChange={(e) => set({ text: e.target.value })} />;
    case "callout":
      return (
        <div className="space-y-1.5">
          <textarea className={`${field} min-h-14`} aria-label="Callout text" value={block.text || ""} onChange={(e) => set({ text: e.target.value })} />
          <select className={field} aria-label="Callout tone" value={block.tone || "info"} onChange={(e) => set({ tone: e.target.value as CmsBlock["tone"] })}>
            <option value="info">Information</option>
            <option value="note">Note</option>
            <option value="calm">Calm</option>
          </select>
        </div>
      );
    case "image":
      return (
        <div className="space-y-1.5">
          <input className={field} placeholder="Image address (https://… or /…)" aria-label="Image address" value={block.imageUrl || ""} onChange={(e) => set({ imageUrl: e.target.value })} />
          <input className={field} placeholder="Describe the image (for screen readers)" aria-label="Image description" value={block.alt || ""} onChange={(e) => set({ alt: e.target.value })} />
          <input className={field} placeholder="Caption (optional)" aria-label="Caption" value={block.text || ""} onChange={(e) => set({ text: e.target.value })} />
        </div>
      );
    case "button":
      return (
        <div className="flex gap-2">
          <input className={field} placeholder="Button label" aria-label="Button label" value={block.text || ""} onChange={(e) => set({ text: e.target.value })} />
          <input className={field} placeholder="/page or https://…" aria-label="Button link" value={block.href || ""} onChange={(e) => set({ href: e.target.value })} />
        </div>
      );
    case "list":
      return (
        <textarea
          className={`${field} min-h-20`}
          aria-label="List items, one per line"
          placeholder="One item per line"
          value={(block.items || []).join("\n")}
          onChange={(e) => set({ items: e.target.value.split("\n") })}
        />
      );
    case "cards":
      return (
        <div className="space-y-2">
          {(block.cards || []).map((c, i) => (
            <div key={i} className="space-y-1 rounded-lg border border-[var(--border-subtle)] p-2">
              <input className={field} placeholder="Title" aria-label={`Card ${i + 1} title`} value={c.title} onChange={(e) => set({ cards: (block.cards || []).map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
              <textarea className={`${field} min-h-12`} placeholder="Text" aria-label={`Card ${i + 1} text`} value={c.text} onChange={(e) => set({ cards: (block.cards || []).map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} />
              <div className="flex gap-2">
                <input className={field} placeholder="Link (optional)" aria-label={`Card ${i + 1} link`} value={c.href} onChange={(e) => set({ cards: (block.cards || []).map((x, j) => (j === i ? { ...x, href: e.target.value } : x)) })} />
                <input className={field} placeholder="Image (optional)" aria-label={`Card ${i + 1} image`} value={c.imageUrl} onChange={(e) => set({ cards: (block.cards || []).map((x, j) => (j === i ? { ...x, imageUrl: e.target.value } : x)) })} />
              </div>
              <button type="button" className={smallBtn} onClick={() => set({ cards: (block.cards || []).filter((_, j) => j !== i) })}>Remove card</button>
            </div>
          ))}
          <button type="button" className={smallBtn} disabled={(block.cards || []).length >= 12} onClick={() => set({ cards: [...(block.cards || []), { title: "New card", text: "", href: "", imageUrl: "" }] })}>
            <Plus className="h-3 w-3" /> Add card
          </button>
        </div>
      );
    default:
      return <p className="text-[11px] opacity-60">A visual divider line.</p>;
  }
}

/* ------------------------------------------------------------- pages panel */
export function CmsPagesPanel() {
  const { pages, updatePages, capabilities, mode } = useVisualCms();
  const isFounder = Boolean(capabilities?.isFounder);
  const [selected, setSelected] = useState<string | null>(null);
  const [newSlug, setNewSlug] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [template, setTemplate] = useState<CmsPageTemplateId>("landing");
  const [formError, setFormError] = useState<string | null>(null);
  const dragIndex = useRef<number | null>(null);

  const list = Object.values(pages).sort((a, b) => a.title.localeCompare(b.title));
  const current = selected ? pages[selected] : null;
  const canStructure = isFounder && mode === "management";

  const putPage = (page: CmsPage) => updatePages({ ...pages, [page.slug]: { ...page, updatedAt: new Date().toISOString() } });

  const createPage = () => {
    setFormError(null);
    const slug = newSlug.trim().toLowerCase();
    if (!PAGE_SLUG_RE.test(slug)) {
      setFormError("Use 2–60 lowercase letters, numbers or dashes for the address (for example: our-story).");
      return;
    }
    if (pages[slug]) {
      setFormError("A page with that address already exists.");
      return;
    }
    if (Object.keys(pages).length >= MAX_CMS_PAGES) {
      setFormError(`You can have up to ${MAX_CMS_PAGES} custom pages.`);
      return;
    }
    const tpl = CMS_PAGE_TEMPLATES.find((t) => t.id === template) || CMS_PAGE_TEMPLATES[0];
    const page: CmsPage = {
      id: `page-${slug}`,
      slug,
      title: newTitle.trim() || slug,
      description: "",
      template: tpl.id,
      blocks: JSON.parse(JSON.stringify(tpl.blocks)) as CmsBlock[],
      hidden: true, // new pages start hidden until you choose to show them
      updatedAt: new Date().toISOString(),
    };
    updatePages({ ...pages, [slug]: page });
    setSelected(slug);
    setNewSlug("");
    setNewTitle("");
  };

  const deletePage = (slug: string) => {
    if (!window.confirm(`Move "${pages[slug]?.title}" to the recycle bin? You can restore it later.`)) return;
    const next = { ...pages };
    delete next[slug];
    updatePages(next);
    if (selected === slug) setSelected(null);
  };

  const moveBlock = (from: number, to: number) => {
    if (!current || to < 0 || to >= current.blocks.length || from === to) return;
    const blocks = [...current.blocks];
    const [b] = blocks.splice(from, 1);
    blocks.splice(to, 0, b);
    putPage({ ...current, blocks });
  };

  return (
    <div className="space-y-3">
      {!isFounder && (
        <p className="rounded-xl border border-[var(--border-subtle)] p-3 text-[11px] opacity-80">
          You can edit the text of existing pages in Content mode. Creating, deleting and re-arranging pages is for Founders in Management mode.
        </p>
      )}

      {canStructure && (
        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide opacity-70">New page from a template</p>
          <input className={field} placeholder="Page title" aria-label="New page title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
          <input className={field} placeholder="address-in-url (e.g. our-story)" aria-label="New page address" value={newSlug} onChange={(e) => setNewSlug(e.target.value)} />
          <select className={field} aria-label="Template" value={template} onChange={(e) => setTemplate(e.target.value as CmsPageTemplateId)}>
            {CMS_PAGE_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>{t.label} — {t.description}</option>
            ))}
          </select>
          {formError && <p role="alert" className="text-[11px] text-red-500">{formError}</p>}
          <button type="button" className={smallBtn} onClick={createPage}><Plus className="h-3 w-3" /> Create page (hidden until shown)</button>
        </div>
      )}

      {list.length === 0 ? (
        <p className="rounded-xl border border-[var(--border-subtle)] p-3 text-[11px] opacity-75">No custom pages yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {list.map((p) => (
            <li key={p.slug} className={`flex items-center justify-between gap-2 rounded-xl border p-2 ${selected === p.slug ? "border-amber-400/60" : "border-[var(--border-subtle)]"}`}>
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelected(p.slug)}>
                <span className="block truncate font-semibold">{p.title}</span>
                <span className="block truncate text-[10px] opacity-60">/p/{p.slug}{p.hidden ? " · hidden" : ""}</span>
              </button>
              {canStructure && (
                <>
                  <button type="button" className={smallBtn} aria-label={p.hidden ? `Show ${p.title}` : `Hide ${p.title}`} onClick={() => putPage({ ...p, hidden: !p.hidden })}>
                    <EyeOff className="h-3 w-3" />{p.hidden ? "Show" : "Hide"}
                  </button>
                  <button type="button" className={smallBtn} aria-label={`Delete ${p.title}`} onClick={() => deletePage(p.slug)}><Trash2 className="h-3 w-3" /></button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {current && (
        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3">
          <input className={field} aria-label="Page title" value={current.title} onChange={(e) => putPage({ ...current, title: e.target.value })} />
          <input className={field} aria-label="Page description" placeholder="Short description (search results)" value={current.description} onChange={(e) => putPage({ ...current, description: e.target.value })} />
          <p className="text-[10px] opacity-60">Drag the handle, or use the arrows, to re-order blocks. Reordering and adding blocks is a Management-mode change.</p>
          <ol className="space-y-2">
            {current.blocks.map((b, i) => (
              <li
                key={b.id}
                draggable={canStructure}
                onDragStart={() => { dragIndex.current = i; }}
                onDragOver={(e) => { if (canStructure) e.preventDefault(); }}
                onDrop={() => { if (dragIndex.current !== null) moveBlock(dragIndex.current, i); dragIndex.current = null; }}
                className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] p-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1 text-[11px] font-bold">
                    {canStructure && <GripVertical className="h-3.5 w-3.5 cursor-grab opacity-60" aria-hidden />}
                    {BLOCK_LABELS[b.type]}
                  </span>
                  <span className="flex items-center gap-1">
                    <label className="flex items-center gap-1 text-[10px]"><input type="checkbox" checked={Boolean(b.hiddenOnMobile)} disabled={!canStructure} onChange={(e) => putPage({ ...current, blocks: current.blocks.map((x, j) => (j === i ? { ...x, hiddenOnMobile: e.target.checked || undefined } : x)) })} /> hide on phone</label>
                    <label className="flex items-center gap-1 text-[10px]"><input type="checkbox" checked={Boolean(b.hiddenOnDesktop)} disabled={!canStructure} onChange={(e) => putPage({ ...current, blocks: current.blocks.map((x, j) => (j === i ? { ...x, hiddenOnDesktop: e.target.checked || undefined } : x)) })} /> hide on desktop</label>
                    {canStructure && (
                      <>
                        <button type="button" className={smallBtn} aria-label="Move block up" disabled={i === 0} onClick={() => moveBlock(i, i - 1)}><ArrowUp className="h-3 w-3" /></button>
                        <button type="button" className={smallBtn} aria-label="Move block down" disabled={i === current.blocks.length - 1} onClick={() => moveBlock(i, i + 1)}><ArrowDown className="h-3 w-3" /></button>
                        <button type="button" className={smallBtn} aria-label="Delete block" onClick={() => putPage({ ...current, blocks: current.blocks.filter((_, j) => j !== i) })}><Trash2 className="h-3 w-3" /></button>
                      </>
                    )}
                  </span>
                </div>
                <BlockEditor block={b} onChange={(nb) => putPage({ ...current, blocks: current.blocks.map((x, j) => (j === i ? nb : x)) })} />
              </li>
            ))}
          </ol>
          {canStructure && (
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(BLOCK_LABELS) as CmsBlockType[]).map((t) => (
                <button key={t} type="button" className={smallBtn} disabled={current.blocks.length >= MAX_BLOCKS_PER_PAGE} onClick={() => putPage({ ...current, blocks: [...current.blocks, newBlock(t, current.blocks)] })}>
                  <Plus className="h-3 w-3" /> {BLOCK_LABELS[t]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------- tools panel */
export function CmsToolsPanel() {
  const { recycleBin, capabilities, exportConfig, importConfig, restoreRecycled, purgeRecycled, saving } = useVisualCms();
  const isFounder = Boolean(capabilities?.isFounder);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (!isFounder) {
    return <p className="rounded-xl border border-[var(--border-subtle)] p-3 text-[11px] opacity-80">Export, import and the recycle bin are for Founders.</p>;
  }

  const doExport = async () => {
    const config = await exportConfig();
    if (!config) return;
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `learnsikhi-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onFile = async (file: File | undefined) => {
    setMessage(null);
    if (!file) return;
    if (file.size > 800_000) {
      setMessage("That file is too large to be a LearnSikhi configuration.");
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      await importConfig(parsed);
    } catch {
      setMessage("That file is not valid JSON.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3">
        <p className="text-[11px] font-bold uppercase tracking-wide opacity-70">Configuration</p>
        <p className="text-[11px] opacity-75">Export contains content, pages, navigation and appearance only. It never contains permissions, accounts or secrets. Importing creates a draft; nothing goes live until you publish.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={smallBtn} disabled={saving} onClick={() => void doExport()}><Download className="h-3 w-3" /> Export</button>
          <button type="button" className={smallBtn} disabled={saving} onClick={() => fileRef.current?.click()}><Upload className="h-3 w-3" /> Import as draft</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Choose configuration file" onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
        {message && <p role="alert" className="text-[11px] text-red-500">{message}</p>}
      </div>

      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3">
        <p className="text-[11px] font-bold uppercase tracking-wide opacity-70">Recycle bin</p>
        <p className="text-[11px] opacity-75">Deleted pages and menu items are kept for 30 days. Permanent removal needs a typed confirmation.</p>
        {recycleBin.length === 0 ? (
          <p className="text-[11px] opacity-60">Nothing here.</p>
        ) : (
          <ul className="space-y-1.5">
            {recycleBin.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] p-2">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{item.label}</span>
                  <span className="block text-[10px] opacity-60">{item.kind === "page" ? "Page" : "Menu item"} · deleted {item.deletedAt ? new Date(item.deletedAt).toLocaleDateString() : ""} by {item.deletedBy}</span>
                </span>
                <span className="flex gap-1">
                  <button type="button" className={smallBtn} disabled={saving} onClick={() => void restoreRecycled(item.id)}><RotateCcw className="h-3 w-3" /> Restore</button>
                  <button
                    type="button"
                    className={smallBtn}
                    disabled={saving}
                    onClick={() => {
                      const typed = window.prompt(`Type DELETE-FOREVER to permanently remove "${item.label}". This cannot be undone.`);
                      if (typed) void purgeRecycled(item.id, typed);
                    }}
                  >
                    <Trash2 className="h-3 w-3" /> Remove
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
