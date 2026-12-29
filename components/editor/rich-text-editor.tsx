"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { Bold, BookOpen, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Quote, Redo2, Superscript, Table2, Undo2 } from "lucide-react";
import { baseKeymap, chainCommands, exitCode, lift, setBlockType, toggleMark, wrapIn } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { history, redo, undo } from "prosemirror-history";
import { InputRule, inputRules, textblockTypeInputRule, wrappingInputRule } from "prosemirror-inputrules";
import { keymap } from "prosemirror-keymap";
import type { Mark, Node as Doc } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import { EditorState, Plugin, TextSelection, type Command } from "prosemirror-state";
import { addColumnAfter, addColumnBefore, addRowAfter, addRowBefore, deleteColumn, deleteRow, deleteTable, goToNextCell, isInTable, tableEditing } from "prosemirror-tables";
import { Decoration, DecorationSet, EditorView } from "prosemirror-view";
import { BaniDbCitationPicker } from "@/components/articles/banidb-citation-picker";
import { safePicture } from "@/components/rich-text/rich-text";
import { formatCitationHarvard, type StructuredCitation } from "@/lib/citations";
import { fontFamily, READ_FONTS, type ReadFont, WORD_SIZES, type WordSize } from "@/lib/reading-look";
import { KIND_NAME } from "@/lib/khoji-one/types";
import type { Picture } from "@/lib/rich-text/markdown";
import { fromMarkdown, schema, sliceOf, toMarkdown } from "@/lib/rich-text/schema";
import "@/components/rich-text/rich-text.css";
import "./editor.css";

const N = schema.nodes, M = schema.marks;
export type EditorHandle = { /** Something was changed that has not been reported yet. */ busy: () => boolean; markdown: () => string; selection: () => string; insert: (markdown: string) => void; note: (text: string) => void; focus: () => void };
type Props = {
  /** The text to start with. Give the editor a new `key` to load a different text. */
  value: string;
  /** Reports the text a moment after a change. `onTouch` is told at once that there is one. */
  onChange: (markdown: string) => void;
  onTouch?: () => void;
  label: string;
  placeholder?: string;
  sources?: StructuredCitation[];
  onSource?: (source: StructuredCitation) => void;
  /** Stores a picture and returns its address. Without it, pictures cannot be added. */
  onUpload?: (file: File) => Promise<string>;
  /** Finds pages of this site by name, to link to them. */
  onFind?: (words: string) => Promise<Page[]>;
  /** Extra buttons at the end of the toolbar. */
  children?: ReactNode;
};
export type Page = { href: string; name: string; what: string };
type Panel = { kind: "link"; href: string; has: boolean; /** The words to write when none were chosen. */ words?: string } | { kind: "picture"; at: number | null; picture: Picture; file: File | null } | { kind: "note"; at: number | null; text: string } | { kind: "gurbani" };
type Look = { font: ReadFont | null; size: WordSize | null };
const PLAIN: Look = { font: null, size: null };
const EMPTY_PICTURE: Picture = { src: "", alt: "", caption: "", credit: "" };

const isMark = (state: EditorState, mark: Mark["type"]) => { const { from, $from, to, empty } = state.selection; return empty ? Boolean(mark.isInSet(state.storedMarks || $from.marks())) : state.doc.rangeHasMark(from, to, mark); };
const inside = (state: EditorState, name: string) => { const { $from } = state.selection; for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === name) return $from.node(d); return null; };
const line: Command = chainCommands(exitCode, (state, dispatch) => { if (dispatch) dispatch(state.tr.replaceSelectionWith(N.hard_break.create()).scrollIntoView()); return true; });
const list = (type: "bullet_list" | "ordered_list"): Command => (state, dispatch, view) => {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type === N[type]) return liftListItem(N.list_item)(state, dispatch, view);
    if (node.type === N.bullet_list || node.type === N.ordered_list) { if (dispatch) dispatch(state.tr.setNodeMarkup($from.before(d), N[type], { tight: node.attrs.tight })); return true; }
  }
  return wrapInList(N[type])(state, dispatch, view);
};
const quote: Command = (state, dispatch, view) => (inside(state, "blockquote") ? lift(state, dispatch, view) : wrapIn(N.blockquote)(state, dispatch, view));
const divider: Command = (state, dispatch) => { if (dispatch) dispatch(state.tr.replaceSelectionWith(N.horizontal_rule.create()).scrollIntoView()); return true; };
const table: Command = (state, dispatch) => {
  if (isInTable(state)) return false;
  const row = (type: "table_header" | "table_cell") => N.table_row.create(null, [0, 1, 2].map(() => N[type].createAndFill()!));
  if (dispatch) {
    // A table goes after the line the cursor is in (or takes the place of an empty one), and writing starts in its first cell.
    const { $from } = state.selection, empty = $from.depth === 1 && $from.parent.type === N.paragraph && !$from.parent.content.size, at = empty ? $from.before(1) : $from.depth ? $from.after(1) : $from.pos;
    const node = N.table.create(null, [row("table_header"), row("table_cell"), row("table_cell")]), after = N.paragraph.create();
    const tr = state.tr.replaceWith(at, empty ? $from.after(1) : at, [node, after]);
    dispatch(tr.setSelection(TextSelection.near(tr.doc.resolve(at + 3))).scrollIntoView());
  }
  return true;
};
/** Tab in the last cell adds a row, as in other writing programs. */
const nextCell: Command = (state, dispatch, view) => {
  if (!isInTable(state)) return false;
  if (goToNextCell(1)(state, dispatch)) return true;
  if (!dispatch || !view) return true;
  addRowAfter(state, dispatch);
  return goToNextCell(1)(view.state, view.dispatch);
};
/** The font and size of the words that are chosen. Where they differ, nothing is named. */
const lookNow = (state: EditorState): Look => {
  const { from, to, empty, $from } = state.selection, of = (marks: readonly Mark[]) => (M.look.isInSet(marks)?.attrs ?? PLAIN) as Look; if (empty) return of(state.storedMarks ?? $from.marks());
  let out: Look | null = null; state.doc.nodesBetween(from, to, (node) => { if (!node.isText) return; const l = of(node.marks); out = out ? { font: out.font === l.font ? l.font : null, size: out.size === l.size ? l.size : null } : { ...l }; }); return out ?? PLAIN;
};
/** Puts a font or a size on the chosen words, or on the whole paragraph when no words are chosen. What the words had besides stays. */
const setLook = (part: Partial<Look>): Command => (state, dispatch) => {
  const { $from, empty } = state.selection, from = empty ? $from.start() : state.selection.from, to = empty ? $from.end() : state.selection.to, tr = state.tr;
  state.doc.nodesBetween(from, to, (node, pos) => {
    // Punjabi letters keep the Gurmukhi font of the site.
    if (!node.isText || !node.text) return; const a = Math.max(from, pos), z = Math.min(to, pos + node.nodeSize), next = { ...((M.look.isInSet(node.marks)?.attrs ?? PLAIN) as Look), ...part };
    tr.removeMark(a, z, M.look); if (next.font || next.size) tr.addMark(a, z, M.look.create(next));
  });
  if (from === to || !tr.docChanged) { const next = { ...lookNow(state), ...part }; if (next.font || next.size) tr.addStoredMark(M.look.create(next)); else tr.removeStoredMark(M.look); }
  if (dispatch) dispatch(tr.scrollIntoView()); return true;
};
const level = (n: number): Command => (n ? setBlockType(N.heading, { level: n }) : setBlockType(N.paragraph));
const inEmptyLine: Command = (state, dispatch) => { const { $from, empty } = state.selection; if (!empty || $from.parent.content.size || $from.parent.type !== N.heading) return false; if (dispatch) dispatch(state.tr.setBlockType($from.pos, $from.pos, N.paragraph)); return true; };

const placeholderPlugin = (text: string) => new Plugin({ props: { decorations: ({ doc }) => (doc.childCount === 1 && doc.firstChild!.isTextblock && !doc.firstChild!.content.size ? DecorationSet.create(doc, [Decoration.node(0, doc.firstChild!.nodeSize, { class: "ed-empty", "data-placeholder": text })]) : null) } });

function plugins(placeholder: string, openLink: Command) {
  const mark = navigator.platform.includes("Mac") ? "Mod-Shift-x" : "Alt-Shift-5";
  return [
    inputRules({ rules: [
      wrappingInputRule(/^\s*>\s$/, N.blockquote), wrappingInputRule(/^\s*([-*•])\s$/, N.bullet_list), textblockTypeInputRule(/^(#{2,4})\s$/, N.heading, (m) => ({ level: m[1].length })),
      wrappingInputRule(/^(\d+)\.\s$/, N.ordered_list, (m) => ({ order: +m[1] }), (m, node) => node.childCount + (node.attrs.order as number) === +m[1]),
      new InputRule(/^---$/, (state, _m, start, end) => state.tr.replaceRangeWith(start - 1, end, N.horizontal_rule.create())),
    ] }),
    keymap({ "Mod-z": undo, "Shift-Mod-z": redo, "Mod-y": redo, "Mod-b": toggleMark(M.strong), "Mod-i": toggleMark(M.em), [mark]: toggleMark(M.strike), "Mod-k": openLink, "Shift-Enter": line, "Mod-Alt-0": level(0), "Mod-Alt-2": level(2), "Mod-Alt-3": level(3), "Mod-Alt-4": level(4), Enter: splitListItem(N.list_item), Backspace: inEmptyLine, Tab: chainCommands(nextCell, sinkListItem(N.list_item)), "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(N.list_item)) }),
    keymap(baseKeymap), dropCursor({ width: 2 }), gapCursor(), history({ newGroupDelay: 700 }), tableEditing(), placeholderPlugin(placeholder),
  ];
}

export const RichTextEditor = forwardRef<EditorHandle, Props>(function RichTextEditor({ value, onChange, onTouch, label, placeholder = "Start writing…", sources = [], onSource, onUpload, onFind = findPages, children }, ref) {
  const host = useRef<HTMLDivElement>(null), view = useRef<EditorView | null>(null), change = useRef(onChange), touch = useRef(onTouch), timer = useRef<ReturnType<typeof setTimeout>>(undefined), pending = useRef(false);
  const [state, setState] = useState<EditorState | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState("");
  const canUpload = useRef(Boolean(onUpload));
  change.current = onChange; touch.current = onTouch; canUpload.current = Boolean(onUpload);

  const flush = useCallback(() => { clearTimeout(timer.current); if (pending.current && view.current) { pending.current = false; change.current(toMarkdown(view.current.state.doc)); } }, []);
  const openLink = useCallback<Command>((s) => {
    const mark = M.link.isInSet(s.selection.$from.marks()) || (s.selection.empty ? undefined : s.doc.nodeAt(s.selection.from)?.marks.find((m) => m.type === M.link));
    setPanel({ kind: "link", href: mark ? String(mark.attrs.href) : "", has: Boolean(mark) });
    return true;
  }, []);

  useEffect(() => {
    if (!host.current) return;
    const editor: EditorView = new EditorView(host.current, {
      state: EditorState.create({ doc: fromMarkdown(value), plugins: plugins(placeholder, openLink) }),
      attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label, class: "rt ed-text", spellcheck: "true" },
      dispatchTransaction(tr) {
        const next = editor.state.apply(tr);
        editor.updateState(next);
        setState(next);
        if (tr.docChanged) { if (!pending.current) touch.current?.(); pending.current = true; clearTimeout(timer.current); timer.current = setTimeout(flush, 500); }
      },
      // Text copied from a chat, a note or a research file is read as Markdown, so its headings and tables arrive whole.
      clipboardTextParser: (raw, $context, plain) => (plain || $context.parent.type.spec.code ? sliceOf(raw.replace(/([\\`*_[\]#>~|-])/g, "\\$1")) : sliceOf(raw)),
      transformPastedHTML: (html) => { if (/<img\b/i.test(html)) setNotice("Pictures are not copied when you paste. Add each one with the picture button, so its permission and description are recorded."); return html.replace(/<img\b[^>]*>/gi, ""); },
      handlePaste: (_v, event) => takeFile(event.clipboardData?.files, event),
      handleDrop: (_v, event) => takeFile(event.dataTransfer?.files, event),
      handleDOMEvents: { blur: () => { flush(); return false; } },
      handleClickOn: (_v, _pos, node, at) => {
        if (node.type === N.note) { setPanel({ kind: "note", at, text: String(node.attrs.text) }); return true; }
        return false;
      },
      handleDoubleClickOn: (_v, _pos, node, at) => { if (node.type !== N.figure) return false; setPanel({ kind: "picture", at, picture: { ...(node.attrs as Picture) }, file: null }); return true; },
      nodeViews: {
        figure: (node, v, at) => {
          const dom = document.createElement("figure"), img = document.createElement("img"), caption = document.createElement("figcaption"), edit = document.createElement("button");
          img.src = safePicture(String(node.attrs.src)) ?? ""; img.alt = String(node.attrs.alt);
          caption.textContent = [node.attrs.caption, node.attrs.credit && `Credit: ${node.attrs.credit}`].filter(Boolean).join(" · ") || "No caption yet";
          edit.type = "button"; edit.textContent = "Edit picture"; edit.className = "ed-figedit";
          edit.addEventListener("click", (e) => { e.preventDefault(); const pos = at(); const now = pos === undefined ? null : v.state.doc.nodeAt(pos); if (pos !== undefined && now) setPanel({ kind: "picture", at: pos, picture: { ...(now.attrs as Picture) }, file: null }); });
          dom.append(img, caption, edit);
          return { dom, stopEvent: (e) => e.target === edit };
        },
      },
    });
    function takeFile(files: FileList | undefined, event: Event): boolean {
      const file = [...(files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!file || !canUpload.current) return false;
      event.preventDefault();
      setPanel({ kind: "picture", at: null, picture: EMPTY_PICTURE, file });
      return true;
    }
    view.current = editor;
    setState(editor.state);
    return () => { flush(); editor.destroy(); view.current = null; };
    // A different text is loaded by giving the editor a new key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = (command: Command) => { const v = view.current; if (v) { command(v.state, v.dispatch, v); v.focus(); } };
  const close = () => { setPanel(null); view.current?.focus(); };
  const insert = useCallback((markdown: string) => {
    const v = view.current; if (!v) return;
    const { $to } = v.state.selection, content = fromMarkdown(markdown).content;
    // Whole passages go after the paragraph the cursor is in, never into the middle of a sentence.
    const at = $to.depth ? $to.after(1) : $to.pos;
    v.dispatch(v.state.tr.insert(at, content).scrollIntoView());
    v.focus();
  }, []);
  useImperativeHandle(ref, () => ({
    busy: () => pending.current,
    markdown: () => { clearTimeout(timer.current); pending.current = false; return view.current ? toMarkdown(view.current.state.doc) : value; },
    selection: () => { const v = view.current; if (!v || v.state.selection.empty) return ""; const { $from, $to } = v.state.selection; const from = $from.depth ? $from.before(1) : $from.pos, to = $to.depth ? $to.after(1) : $to.pos; return toMarkdown(schema.topNodeType.create(null, v.state.doc.slice(from, to).content) as Doc); },
    insert, note: (text) => { const v = view.current; if (v) { v.dispatch(v.state.tr.insert(v.state.selection.to, N.note.create({ text })).scrollIntoView()); v.focus(); } }, focus: () => view.current?.focus(),
  }), [insert, value]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(""), 7000); return () => clearTimeout(t); }, [notice]);

  const save = (next: Panel) => {
    const v = view.current; if (!v) return;
    let tr = v.state.tr;
    if (next.kind === "link") {
      const { from, to, $from, empty } = v.state.selection; let a = from, z = to;
      if (empty) { const mark = M.link.isInSet($from.marks()); const parent = $from.parent, base = $from.start(); parent.forEach((child, offset) => { if (mark && mark.isInSet(child.marks) && base + offset <= from && base + offset + child.nodeSize >= from) { a = base + offset; z = a + child.nodeSize; } }); }
      if (a === z && next.href) { const words = next.words || next.href; tr = tr.insertText(words, a); z = a + words.length; }
      tr = tr.removeMark(a, z, M.link); if (next.href) tr = tr.addMark(a, z, M.link.create({ href: next.href }));
    } else if (next.kind === "picture") {
      const node = N.figure.create(next.picture);
      tr = next.at === null ? tr.insert(v.state.selection.$to.depth ? v.state.selection.$to.after(1) : v.state.selection.to, node) : tr.setNodeMarkup(next.at, undefined, next.picture);
    } else if (next.kind === "note") tr = next.at === null ? tr.insert(v.state.selection.to, N.note.create({ text: next.text.trim() })) : tr.setNodeMarkup(next.at, undefined, { id: "", text: next.text.trim() });
    v.dispatch(tr.scrollIntoView());
    close();
  };
  const remove = (at: number) => { const v = view.current; const node = v?.state.doc.nodeAt(at); if (v && node) v.dispatch(v.state.tr.delete(at, at + node.nodeSize)); close(); };

  const look = state ? lookNow(state) : PLAIN, heading = state ? inside(state, "heading") : null, inTable = state ? isInTable(state) : false;
  const tool = (name: string, Icon: typeof Bold, onClick: () => void, on = false, off = false) => <button key={name} type="button" className="ed-tool" aria-label={name} title={name} aria-pressed={on || undefined} disabled={off} onMouseDown={(e) => e.preventDefault()} onClick={onClick}><Icon size={18} aria-hidden /></button>;
  return (
    <div className="ed">
      <div className="ed-bar" role="toolbar" aria-label={`${label}: formatting`}>
        <label className="ed-style"><span className="sr-only">Paragraph style</span>
          <select value={heading ? String(heading.attrs.level) : "0"} onChange={(e) => run(level(Number(e.target.value)))}>
            <option value="0">Text</option>{heading?.attrs.level === 1 && <option value="1">Title</option>}<option value="2">Heading</option><option value="3">Subheading</option><option value="4">Small heading</option>{Number(heading?.attrs.level) > 4 && <option value={String(heading?.attrs.level)}>Minor heading</option>}
          </select></label>
        {state && <>
          <label className="ed-style ed-font"><span className="sr-only">Font</span><select value={look.font ?? ""} title="Font" style={look.font ? { fontFamily: fontFamily(look.font) } : undefined} onChange={(e) => run(setLook({ font: (e.target.value || null) as ReadFont | null }))}><option value="">Font</option>{READ_FONTS.map((f) => <option key={f.id} value={f.id} style={{ fontFamily: fontFamily(f.id) }}>{f.name}</option>)}</select></label>
          <label className="ed-style ed-size"><span className="sr-only">Text size</span><select value={look.size ?? ""} title="Text size" onChange={(e) => run(setLook({ size: (e.target.value || null) as WordSize | null }))}><option value="">Size</option>{WORD_SIZES.map((s) => <option key={s.id} value={s.id}>{s.say}</option>)}</select></label>
          <span className="ed-group">{tool("Bold (Ctrl+B)", Bold, () => run(toggleMark(M.strong)), isMark(state, M.strong))}{tool("Italic (Ctrl+I)", Italic, () => run(toggleMark(M.em)), isMark(state, M.em))}{tool("Link (Ctrl+K)", Link2, () => run(openLink), isMark(state, M.link))}</span>
          <span className="ed-group">{tool("Bulleted list", List, () => run(list("bullet_list")), Boolean(inside(state, "bullet_list")))}{tool("Numbered list", ListOrdered, () => run(list("ordered_list")), Boolean(inside(state, "ordered_list")))}{tool("Quotation", Quote, () => run(quote), Boolean(inside(state, "blockquote")))}</span>
          <span className="ed-group">{tool("Footnote or source", Superscript, () => setPanel({ kind: "note", at: null, text: "" }))}{onUpload && tool("Picture", ImagePlus, () => setPanel({ kind: "picture", at: null, picture: EMPTY_PICTURE, file: null }))}{tool("Table", Table2, () => run(table), inTable, inTable)}{onSource && tool("Gurbani from BaniDB", BookOpen, () => setPanel({ kind: "gurbani" }))}{tool("Divider", Minus, () => run(divider))}</span>
          <span className="ed-group">{tool("Undo (Ctrl+Z)", Undo2, () => run(undo), false, !undo(state))}{tool("Redo (Ctrl+Y)", Redo2, () => run(redo), false, !redo(state))}</span>
        </>}
        {children}
      </div>
      {inTable && <div className="ed-bar ed-tablebar" role="toolbar" aria-label="Table">{([["Row above", addRowBefore], ["Row below", addRowAfter], ["Column left", addColumnBefore], ["Column right", addColumnAfter], ["Delete row", deleteRow], ["Delete column", deleteColumn], ["Delete table", deleteTable]] as [string, Command][]).map(([name, command]) => <button key={name} type="button" className="ed-word" onMouseDown={(e) => e.preventDefault()} onClick={() => run(command)}>{name}</button>)}</div>}
      {notice && <p className="ed-notice" role="status">{notice}</p>}
      {panel && <EditorPanel key={panel.kind + ("at" in panel ? panel.at : "")} panel={panel} sources={sources} onUpload={onUpload} onFind={onFind} onSave={save} onRemove={remove} onClose={close} onGurbani={(source, markdown) => { onSource?.(source); insert(markdown); setPanel(null); }} />}
      <div ref={host} className="ed-host" onClick={(e) => { if (e.target === host.current) view.current?.focus(); }} />
    </div>
  );
});

function EditorPanel({ panel, sources, onUpload, onFind, onSave, onRemove, onClose, onGurbani }: { panel: Panel; sources: StructuredCitation[]; onUpload?: (file: File) => Promise<string>; onFind: (words: string) => Promise<Page[]>; onSave: (p: Panel) => void; onRemove: (at: number) => void; onClose: () => void; onGurbani: (s: StructuredCitation, markdown: string) => void }) {
  const [form, setForm] = useState(panel), [allowed, setAllowed] = useState(panel.kind === "picture" && Boolean(panel.picture.src)), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLElement>("input:not([type=checkbox]), textarea")?.focus(); }, []);
  const [preview, setPreview] = useState<string | null>(null);
  const file = form.kind === "picture" ? form.file : null;
  useEffect(() => { if (!file) return; const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url); }, [file]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setProblem("");
    if (form.kind === "link") {
      const raw = form.href.trim(), href = !raw || /^(https?:\/\/|\/(?!\/))/i.test(raw) ? raw : /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(raw) ? `https://${raw}` : null;
      if (href === null) return setProblem("Enter a web address, such as https://example.org, or a page on this site, such as /history.");
      return onSave({ ...form, href });
    }
    if (form.kind === "note") return form.text.trim() ? onSave(form) : setProblem("Write the note, or choose one of the sources.");
    if (form.kind !== "picture") return;
    if (!form.picture.alt.trim()) return setProblem("Describe the picture for people who cannot see it.");
    if (!allowed) return setProblem("Confirm that the picture may be used here.");
    let src = form.picture.src;
    if (form.file && onUpload) { setBusy(true); try { src = await onUpload(form.file); } catch (err) { setBusy(false); return setProblem(err instanceof Error ? err.message : "The picture was not added. Try again."); } }
    if (!src) { setBusy(false); return setProblem("Choose a picture first."); }
    onSave({ ...form, picture: { ...form.picture, src } });
  };
  const picture = (key: keyof Picture) => ({ value: form.kind === "picture" ? form.picture[key] : "", onChange: (e: React.ChangeEvent<HTMLInputElement>) => form.kind === "picture" && setForm({ ...form, picture: { ...form.picture, [key]: e.target.value } }) });
  const at = "at" in panel ? panel.at : null;
  return (
    <form ref={box} className="ed-panel" onSubmit={(e) => void submit(e)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      {form.kind === "link" && <><h3>Link</h3><PageFinder find={onFind} onPick={(href, words) => onSave({ ...form, href, words })} /><label>Or a web address<input value={form.href} onChange={(e) => setForm({ ...form, href: e.target.value })} placeholder="https://… or /history" /></label></>}
      {form.kind === "note" && <><h3>{at === null ? "Add a footnote" : "Footnote"}</h3><label>Note<textarea rows={3} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} /></label>
        {sources.length > 0 && <label>Or cite a source of this article<select value="" onChange={(e) => { const s = sources.find((x) => x.id === e.target.value); if (s) setForm({ ...form, text: formatCitationHarvard(s) }); }}><option value="">Choose a source</option>{sources.map((s) => <option key={s.id} value={s.id}>{s.title}{s.year ? ` (${s.year})` : ""}</option>)}</select></label>}</>}
      {form.kind === "picture" && <><h3>{at === null ? "Add a picture" : "Picture"}</h3>
        {(preview || safePicture(form.picture.src)) && <img src={preview || form.picture.src} alt="" className="ed-preview" />}
        <label>{form.picture.src || form.file ? "Use a different picture" : "Picture file"}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? form.file })} /></label>
        <label>What it shows, for people who cannot see it<input {...picture("alt")} /></label><label>Caption<input {...picture("caption")} /></label><label>Credit or licence<input {...picture("credit")} placeholder="Photographer, archive or licence" /></label>
        <label className="ed-check"><input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} />This picture is mine, openly licensed, or used with permission.</label></>}
      {form.kind === "gurbani" && <><h3>Gurbani from BaniDB</h3><p>The lines are copied exactly as BaniDB gives them, with their Ang.</p><BaniDbCitationPicker onSelectCitation={onGurbani} /></>}
      {problem && <p role="alert" className="ed-problem">{problem}</p>}
      <div className="ed-actions">{form.kind !== "gurbani" && <button type="submit" className="ed-primary" disabled={busy}>{busy ? "Adding…" : at === null && form.kind !== "link" ? "Add" : "Save"}</button>}
        {form.kind === "link" && form.has && <button type="button" onClick={() => onSave({ ...form, href: "" })}>Remove link</button>}{at !== null && <button type="button" onClick={() => onRemove(at)}>Remove</button>}<button type="button" onClick={onClose}>Cancel</button></div>
    </form>
  );
}

let known: Promise<{ find: (q: string) => { n: { id: string; label: string; kind: keyof typeof KIND_NAME; date?: string; priv?: boolean; hid?: boolean } }[] }> | null = null;
/** Records of Khoji that visitors can open. They are read once, when someone first looks for a page to link to. */
export async function findPages(words: string): Promise<Page[]> {
  known ??= Promise.all([import("@/components/khoji/one/state"), fetch("/api/khoji/one?as=visitor").then((r) => { if (!r.ok) throw new Error("closed"); return r.json(); })]).then(([m, raw]) => m.prepare(raw)); known.catch(() => { known = null; });
  return (await known).find(words).filter(({ n }) => !n.priv && !n.hid && !["topic", "work", "gurbani"].includes(n.kind)).slice(0, 8).map(({ n }) => ({ href: n.kind === "guru" ? `/khoji?id=${encodeURIComponent(n.id)}` : `/khoji?read=${encodeURIComponent(n.id)}`, name: n.label, what: [KIND_NAME[n.kind], n.date].filter(Boolean).join(", ") }));
}
function PageFinder({ find, onPick }: { find: (words: string) => Promise<Page[]>; onPick: (href: string, words: string) => void }) {
  const [q, setQ] = useState(""), [list, setList] = useState<Page[] | null>(null), [bad, setBad] = useState(false);
  useEffect(() => { const w = q.trim(); if (w.length < 2) { setList(null); return; } let live = true; const t = setTimeout(() => { find(w).then((l) => { if (live) { setList(l); setBad(false); } }).catch(() => { if (live) setBad(true); }); }, 200); return () => { live = false; clearTimeout(t); }; }, [q, find]);
  return <div className="ed-find"><label>Find a page on LearnSikhi<input type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (list?.[0]) onPick(list[0].href, list[0].name); } }} placeholder="A person, place, event or chapter" autoComplete="off" /></label>
    {bad ? <p role="status">The pages could not be read just now. You can still paste an address below.</p> : list && (list.length ? <ul>{list.map((p) => <li key={p.href}><button type="button" onClick={() => onPick(p.href, p.name)}><b>{p.name}</b><small>{p.what}</small></button></li>)}</ul> : <p role="status">No page has this name.</p>)}</div>;
}
