"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil } from "lucide-react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { areaOf, blockText, editableText, originalPicture, originalWords } from "@/components/cms/page-words";
import { messageOf, uploadPicture } from "@/components/founder/client";
import { useCurrentUserRole } from "@/lib/admin-command";
import { applyRecords, collectionOf, recordKey, reorder, stateOf } from "@/lib/collections";
import { BLOCKS, blockKey, pictureAddress, pictureKey, squash, wordsKey } from "@/lib/page-words";
import { CollectionForm } from "./collection-form";
import { SidePanel } from "./side-panel";
import "@/components/founder/founder.css";
import "./edit.css";

type Box = { top: number; left: number; width: number; height: number };
type Spot =
  | { kind: "words"; node: Text; key: string; site: boolean } | { kind: "slot"; el: HTMLElement; key: string } | { kind: "picture"; el: HTMLImageElement; key: string; site: boolean; slot: boolean }
  | { kind: "entry"; el: HTMLElement; collection: string; id: string }
  /** Something with an editor of its own: the menu, the library catalogue or the learning questions. */
  | { kind: "place"; el: HTMLElement; to: "menu" | "library" | "learning" };
type Editable = Extract<Spot, { key: string }>;
const UI = "[data-cms-ui]";
const elementOf = (s: Spot): Element | null => (s.kind === "words" ? s.node.parentElement : s.el);
const boxOf = (s: Spot): Box => { let r: DOMRect; if (s.kind === "words") { const range = document.createRange(); range.selectNodeContents(s.node); r = range.getBoundingClientRect(); } else r = s.el.getBoundingClientRect(); return { top: r.top, left: r.left, width: r.width, height: r.height }; };
/** The words under the pointer, and only when it is really on them. */
function wordsAt(x: number, y: number): Text | null {
  const doc = document as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node } | null };
  const node = doc.caretPositionFromPoint?.(x, y)?.offsetNode ?? doc.caretRangeFromPoint?.(x, y)?.startContainer;
  if (node?.nodeType !== Node.TEXT_NODE) return null;
  const range = document.createRange(); range.selectNodeContents(node);
  return [...range.getClientRects()].some((r) => x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 3 && y <= r.bottom + 3) ? (node as Text) : null;
}
function find(target: Element, x: number, y: number, path: string, founder: boolean): Spot | null {
  const slot = target.closest<HTMLElement>("[data-cms-slot]");
  if (slot) return slot instanceof HTMLImageElement ? { kind: "picture", el: slot, key: slot.dataset.cmsSlot!, site: false, slot: true } : { kind: "slot", el: slot, key: slot.dataset.cmsSlot! };
  const card = target.closest<HTMLElement>("[data-edit-record]");
  if (card) { const [collection, id] = card.dataset.editRecord!.split(/:(.*)/s); return founder ? { kind: "entry", el: card, collection, id } : null; }
  const menu = target.closest<HTMLElement>("[data-edit-menu]"); if (menu) return { kind: "place", el: menu, to: "menu" };
  const locked = target.closest<HTMLElement>("[data-cms-locked]"), owner = locked?.dataset.cmsLocked;
  if (locked) return founder && (owner === "library" || owner === "learning") ? { kind: "place", el: target.closest<HTMLElement>("[data-record]") ?? target.closest<HTMLElement>("article,li") ?? locked, to: owner } : null;
  const words = wordsAt(x, y);
  if (words) { if (!editableText(words).ok) return null; const area = areaOf(words.parentElement!, path); return { kind: "words", node: words, key: wordsKey(area, originalWords(words)), site: area === "site" }; }
  const picture = target instanceof HTMLImageElement ? target : null, address = picture ? pictureAddress(originalPicture(picture), location.origin) : "";
  if (picture && address && picture.width >= 40) { const area = areaOf(picture, path); return { kind: "picture", el: picture, key: pictureKey(area, address), site: area === "site", slot: false }; }
  return null;
}
export const openEntry = (collection: string, id: string) => window.dispatchEvent(new CustomEvent("cms:open-entry", { detail: { collection, id } }));

/** Editing directly on the page. Loaded only while the Founder, or a page editor, is editing. */
export function EditLayer() {
  const cms = useVisualCms(), path = usePathname() || "/", { isAdmin } = useCurrentUserRole();
  const [spot, setSpot] = useState<Spot | null>(null), [box, setBox] = useState<Box | null>(null), [open, setOpen] = useState<Editable | null>(null), [form, setForm] = useState<{ collection: string; id: string } | null>(null);
  const opened = useRef(false); opened.current = Boolean(open || form);
  const look = useCallback((s: Spot | null) => { setSpot(s); setBox(s && elementOf(s)?.isConnected ? boxOf(s) : null); }, []);

  useEffect(() => {
    let frame = 0, rest: ReturnType<typeof setTimeout>, last: { x: number; y: number; touch: boolean } | null = null;
    // Always what is under the pointer now: of several moves in one frame only the last one counts.
    const settle = () => { frame = 0; if (opened.current || !last) return; const target = document.elementFromPoint(last.x, last.y); if (target && !target.closest(UI)) look(find(target, last.x, last.y, path, isAdmin)); };
    const over = (e: PointerEvent) => { last = { x: e.clientX, y: e.clientY, touch: e.pointerType === "touch" }; if (!opened.current && !frame) frame = requestAnimationFrame(settle); };
    const track = (e: PointerEvent) => { if (last) { last.x = e.clientX; last.y = e.clientY; } };
    const click = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target || target.closest(UI) || target.closest('[role="toolbar"],[data-cms-edit-pill],dialog') || opened.current) return;
      const found = find(target, e.clientX, e.clientY, path, isAdmin);
      look(found);
      // Buttons, tabs and menus keep working, so hidden parts of a page can be opened. Their words are changed with the pencil.
      const control = target.closest("button,summary,label,[role='tab'],[role='button'],[role='menuitem'],input,select,textarea");
      if (!found || !("key" in found) || (control && found.kind !== "picture")) { if (target.closest("a[href]") && !control && !(e.ctrlKey || e.metaKey)) { e.preventDefault(); e.stopPropagation(); } return; }
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault(); e.stopPropagation(); setOpen(found);
    };
    // The controls leave while the page moves, and come back when it rests under a still pointer.
    const move = () => { if (opened.current) return; look(null); clearTimeout(rest); if (last && !last.touch) rest = setTimeout(settle, 140); };
    const entry = (e: Event) => setForm((e as CustomEvent<{ collection: string; id: string }>).detail);
    document.addEventListener("pointerover", over); document.addEventListener("pointermove", track, { passive: true }); document.addEventListener("click", click, true); window.addEventListener("scroll", move, { passive: true }); window.addEventListener("resize", move); window.addEventListener("cms:open-entry", entry);
    return () => { cancelAnimationFrame(frame); clearTimeout(rest); document.removeEventListener("pointerover", over); document.removeEventListener("pointermove", track); document.removeEventListener("click", click, true); window.removeEventListener("scroll", move); window.removeEventListener("resize", move); window.removeEventListener("cms:open-entry", entry); };
  }, [path, look, isAdmin]);
  useEffect(() => { look(null); setOpen(null); setForm(null); }, [path, look]);

  // Hidden entries stay visible while editing, marked so they are not mistaken for live ones.
  useEffect(() => { document.querySelectorAll<HTMLElement>("[data-edit-record]").forEach((el) => { const [c, id] = el.dataset.editRecord!.split(/:(.*)/s), state = stateOf(cms.records[recordKey(c, id)]); if (state === "shown") el.removeAttribute("data-edit-state"); else el.setAttribute("data-edit-state", state); }); });

  const chip = spot && box && !open && !form ? spot : null, at = box && { top: Math.max(4, box.top - 30), left: Math.min(Math.max(4, box.left), window.innerWidth - 230) };
  return (
    <div data-cms-ui className="fa ce">
      {chip && box && <div aria-hidden className="ce-outline" style={{ top: box.top - 4, left: box.left - 4, width: box.width + 8, height: box.height + 8 }} />}
      {chip?.kind === "place" && at && (chip.to === "menu" ? <button type="button" className="ce-chip" style={at} onClick={() => window.dispatchEvent(new CustomEvent("cms:open-panel", { detail: { tab: "navigation" } }))}><Pencil size={14} aria-hidden />Edit the menu</button>
        : <Link className="ce-chip" style={at} href={`/admin?tab=${chip.to}${chip.el.dataset.record ? `&record=${encodeURIComponent(chip.el.dataset.record)}` : ""}`}><Pencil size={14} aria-hidden />{chip.to === "library" ? "Edit in Library catalogue" : "Edit in Learning questions"}</Link>)}
      {chip && chip.kind !== "place" && at && (chip.kind === "entry" ? <EntryTools spot={chip} style={{ top: box!.height < 60 ? box!.top + box!.height - 4 : Math.max(4, box!.top - 14), left: Math.min(at.left + 8, window.innerWidth - 300) }} onEdit={() => setForm({ collection: chip.collection, id: chip.id })} />
        : <button type="button" className="ce-chip" style={at} onClick={() => setOpen(chip)}><Pencil size={14} aria-hidden />{chip.kind === "picture" ? "Change picture" : "Edit words"}</button>)}
      {open && <Editor key={open.kind + ("key" in open ? open.key : "")} spot={open} box={boxOf(open)} onClose={() => { setOpen(null); look(null); }} />}
      {form && <EntryForm {...form} onClose={() => { setForm(null); look(null); }} />}
    </div>
  );
}

/** The controls of one entry, on the entry itself. */
function EntryTools({ spot, style, onEdit }: { spot: Extract<Spot, { kind: "entry" }>; style: React.CSSProperties; onEdit: () => void }) {
  const cms = useVisualCms(), collection = collectionOf(spot.collection), record = cms.records[recordKey(spot.collection, spot.id)], hidden = Boolean(record?.hidden);
  if (spot.collection === "article") return <div className="ce-tools" style={style} role="toolbar" aria-label="Article"><Link href={`/admin/articles/${encodeURIComponent(spot.id)}`}><Pencil size={14} aria-hidden />Edit article</Link></div>;
  if (!collection) return null;
  const move = async (by: -1 | 1) => {
    // Only the entries in view change places. Others, on another page or behind a filter, stay where they are.
    const { collectionDefaults } = await import("@/lib/collection-defaults"), all = applyRecords(spot.collection, collectionDefaults(spot.collection), cms.records, "all").map((e) => e.id);
    const list = spot.el.parentElement?.closest("[data-edit-list]") ?? document, ids = [...new Set([...list.querySelectorAll<HTMLElement>(`[data-edit-record^="${spot.collection}:"]`)].map((el) => el.dataset.editRecord!.split(/:(.*)/s)[1]))];
    const from = ids.indexOf(spot.id), to = from + by; if (to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]]; cms.orderRecords(spot.collection, reorder(all, ids));
  };
  return (
    <div className="ce-tools" style={style} role="toolbar" aria-label={collection.one}>
      <button type="button" onClick={onEdit}><Pencil size={14} aria-hidden />Edit {collection.one}</button>
      {!collection.sortBy && collection.canAdd && <><button type="button" aria-label="Move earlier" title="Move earlier" onClick={() => void move(-1)}><ArrowUp size={15} aria-hidden /></button><button type="button" aria-label="Move later" title="Move later" onClick={() => void move(1)}><ArrowDown size={15} aria-hidden /></button></>}
      <button type="button" onClick={() => cms.updateRecord(spot.collection, spot.id, { hidden: !hidden })}>{hidden ? <Eye size={15} aria-hidden /> : <EyeOff size={15} aria-hidden />}{hidden ? "Show" : "Hide"}</button>
    </div>
  );
}

/** The form for an entry, beside the page. */
export function EntryForm({ collection: name, id, onClose }: { collection: string; id: string; onClose: () => void }) {
  const cms = useVisualCms(), collection = collectionOf(name), record = cms.records[recordKey(name, id)], base = useDefaults(name);
  const found = useMemo(() => (base ? applyRecords(name, base, cms.records, "all").find((x) => x.id === id) : undefined), [base, name, id, cms.records]);
  const original = base?.find((x) => x.id === id), onSite = !(usePathname() || "/").startsWith("/admin");
  // The page makes room for the form, and the entry being edited stays in view.
  useEffect(() => {
    if (!onSite) return;
    const root = document.documentElement; root.setAttribute("data-cms-sidebar", "open");
    const frame = requestAnimationFrame(() => document.querySelector(`[data-edit-record="${CSS.escape(`${name}:${id}`)}"]`)?.scrollIntoView({ block: "center" }));
    return () => { cancelAnimationFrame(frame); root.setAttribute("data-cms-sidebar", document.querySelector(".ce-side") ? "open" : "closed"); };
  }, [onSite, name, id]);
  if (!collection) return null;
  return (
    <SidePanel title={`${record?.added && !record.values ? "New" : "Edit"} ${collection.one}`} label={`Edit ${collection.one}`} onClose={onClose}>
      {!base ? <p role="status">Opening…</p> : !found ? <p>This entry is no longer here.</p> : (
        <CollectionForm key={`${name}:${id}`} collection={collection} entry={found as never} original={original as never} onCancel={onClose} onSave={(values) => { if (Object.keys(values).length) cms.updateRecord(name, id, { values }); onClose(); }}>
          {original && record && <button type="button" onClick={() => { cms.resetRecord(name, id); onClose(); }}>Put the original back</button>}
          {!record?.archived && <button type="button" onClick={() => { if (record?.added && !cms.published.records?.[recordKey(name, id)]) cms.resetRecord(name, id); else cms.updateRecord(name, id, { archived: true }); onClose(); }}>{record?.added && !cms.published.records?.[recordKey(name, id)] ? "Delete" : "Archive"}</button>}
        </CollectionForm>
      )}
    </SidePanel>
  );
}
/** The entries that ship with the site, loaded only when a form needs them. */
export function useDefaults(name: string): { id: string }[] | null {
  const [list, setList] = useState<{ id: string }[] | null>(null);
  useEffect(() => { let live = true; void import("@/lib/collection-defaults").then((m) => live && setList(m.collectionDefaults(name))); return () => { live = false; }; }, [name]);
  return list;
}
/** Adds an entry to a collection and opens its form. Shown only while the Founder is editing. */
export function newEntryId(name: string) { return `${name}-${Date.now().toString(36)}`; }

function Editor({ spot, box, onClose }: { spot: Editable; box: Box; onClose: () => void }) {
  const cms = useVisualCms(), slot = cms.activeSlots[spot.key], meta = cms.slotRegistry[spot.key], ref = useRef<HTMLFormElement>(null);
  const original = spot.kind === "words" ? squash(originalWords(spot.node)) : spot.kind === "slot" ? meta?.defaultText ?? spot.el.textContent ?? "" : spot.el.alt;
  const link = spot.kind === "words" ? spot.node.parentElement?.closest("a") : null, was = link?.dataset.cmsWas ?? link?.getAttribute("href") ?? "";
  const [text, setText] = useState(slot?.text || original), [pa, setPa] = useState(slot?.textPa ?? meta?.defaultTextPa ?? ""), [href, setHref] = useState(slot?.href || was), [image, setImage] = useState(slot?.imageUrl ?? ""), [allowed, setAllowed] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  useEffect(() => { const field = ref.current?.querySelector<HTMLElement>("textarea, input"); field?.focus(); if (field instanceof HTMLTextAreaElement) field.select(); }, []);
  // What “Hide” would hide: the words' own line, or the card around them.
  const blocks = useMemo(() => {
    const el = elementOf(spot), own = el?.closest(BLOCKS), card = own?.parentElement?.closest("li,article,a,figure,[data-cms-card]");
    return [own, card].filter((x, i, all): x is Element => Boolean(x && all.indexOf(x) === i && !x.querySelector("h1,main,form") && blockText(x).length < 1500)).map((x, i) => ({ key: blockKey(areaOf(x, window.location.pathname), x.tagName, blockText(x)), label: i ? "the card around it" : spot.kind === "picture" ? "this picture" : "these words" }));
  }, [spot]);
  const locked = meta?.lockedCanonical;
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (spot.kind === "picture") { cms.updateSlot(spot.key, { ...(image ? { imageUrl: image } : {}), text: text.trim() }); return onClose(); }
    if (!text.trim()) return setProblem("Write something, or use Hide.");
    const to = href.trim();
    if (link && to !== was && !/^(https:\/\/|\/(?!\/)|#|mailto:)/i.test(to)) return setProblem("Enter a page such as /history, or a full address starting with https://.");
    if (text.trim() === original && (!link || to === was) && pa === (meta?.defaultTextPa ?? "") && !slot?.hidden) cms.resetSlot(spot.key);
    else cms.updateSlot(spot.key, { text: text.trim(), ...(spot.kind === "slot" ? { textPa: pa.trim() } : {}), ...(link && to !== was ? { href: to } : {}) });
    onClose();
  };
  const narrow = window.innerWidth < 640, below = box.top + box.height + 360 < window.innerHeight || box.top < 380;
  const place: React.CSSProperties = narrow ? {} : { left: Math.min(Math.max(12, box.left), window.innerWidth - 432), ...(below ? { top: Math.min(Math.max(12, box.top + box.height + 10), window.innerHeight - 320) } : { bottom: window.innerHeight - box.top + 10 }) };
  return (
    <form ref={ref} className="ce-pop" style={place} data-narrow={narrow || undefined} onSubmit={save} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save(e); }}>
      <h2>{locked ? "Protected words" : spot.kind === "picture" ? "Picture" : meta?.label ?? "Words"}</h2>
      {"site" in spot && spot.site && <p className="fa-quiet">This is in the header or footer, so it changes on every page.</p>}
      {locked ? <p>Gurbani and verified source text are not edited here.</p> : spot.kind === "picture" ? <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image || spot.el.currentSrc || spot.el.src} alt="" className="ce-picture" />
        <label className="fa-tick"><input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} /><span>The new picture is mine, openly licensed, or used with permission.</span></label>
        <label className="fa-file" aria-disabled={!allowed || busy}>{busy ? "Adding…" : "Choose a picture"}<input type="file" className="sr-only" disabled={!allowed || busy} accept="image/jpeg,image/png,image/webp,image/avif" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; setBusy(true); setProblem(""); try { setImage(await uploadPicture(file, "pages", "picture")); } catch (err) { setProblem(messageOf(err)); } setBusy(false); }} /></label>
        <label className="fa-field">What it shows, for people who cannot see it<input value={text} onChange={(e) => setText(e.target.value)} /></label>
      </> : <>
        <label className="fa-field"><span className={spot.kind === "slot" ? "" : "sr-only"}>English</span><textarea rows={Math.min(8, 2 + Math.ceil(text.length / 48))} value={text} onChange={(e) => setText(e.target.value)} /></label>
        {spot.kind === "slot" && <label className="fa-field">Punjabi<textarea lang="pa" rows={2} value={pa} onChange={(e) => setPa(e.target.value)} /></label>}
        {link && <label className="fa-field">Where it leads<input value={href} onChange={(e) => setHref(e.target.value)} /></label>}
      </>}
      {problem && <p role="alert" className="fa-problem">{problem}</p>}
      <div className="fa-row">{!locked && <button type="submit" className="fa-primary" disabled={busy}>Save</button>}<button type="button" onClick={onClose}>Cancel</button>{slot && !locked && <button type="button" onClick={() => { cms.resetSlot(spot.key); onClose(); }}>Original</button>}</div>
      {!locked && <div className="fa-row fa-small ce-hide">{spot.kind === "slot" || (spot.kind === "picture" && spot.slot) ? <button type="button" onClick={() => { cms.updateSlot(spot.key, { hidden: !slot?.hidden }); onClose(); }}>{slot?.hidden ? "Show again" : "Hide"}</button>
        : blocks.map((b) => { const hidden = Boolean(cms.activeSlots[b.key]?.hidden); return <button key={b.key} type="button" onClick={() => { if (hidden) cms.resetSlot(b.key); else cms.updateSlot(b.key, { hidden: true }); onClose(); }}>{hidden ? "Show" : "Hide"} {b.label}</button>; })}</div>}
    </form>
  );
}
