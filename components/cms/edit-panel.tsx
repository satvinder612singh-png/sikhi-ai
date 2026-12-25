"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { CmsPagesPanel, CmsToolsPanel } from "@/components/cms/cms-management-panels";
import { StructureUpdatePanel } from "@/components/cms/structure-update-panel";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { when } from "@/components/founder/client";
import { useCurrentUserRole } from "@/lib/admin-command";
import { contrastWarnings, normalizeHex, type CmsColorOverrides } from "@/lib/design-tokens";
import { canonicalJson } from "@/lib/cms-modes";
import { DEFAULT_CMS_VISUAL_TOKENS, mainMenu, sanitizeVisualTokens, type CmsNavItem, type CmsVisualTokens, type VisualCmsState } from "@/lib/visual-cms";

export type PanelTab = "page" | "menu" | "pages" | "look" | "history" | "backup" | "editors";
export const PANEL: Record<PanelTab, string> = { page: "This page", menu: "Menu and banner", pages: "Pages you made", look: "Colours and type", history: "History", backup: "Backup and bin", editors: "Page editors" };
const swap = <T,>(list: T[], i: number, by: -1 | 1): T[] => { const j = i + by; if (j < 0 || j >= list.length) return list; const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; return next; };
const Arrows = ({ name, i, last, onMove }: { name: string; i: number; last: number; onMove: (by: -1 | 1) => void }) => <><button type="button" className="ce-icon" disabled={i === 0} aria-label={`Move ${name} up`} onClick={() => onMove(-1)}><ArrowUp size={15} aria-hidden /></button><button type="button" className="ce-icon" disabled={i === last} aria-label={`Move ${name} down`} onClick={() => onMove(1)}><ArrowDown size={15} aria-hidden /></button></>;

/** Section names were written for developers: “… Hero” is the top of a page. */
const plain = (label: string) => label.replace(/\s*Hero\b/, " (top)").trim();
/** The sections of the open page: their order, and which are shown. */
function ThisPage() {
  const cms = useVisualCms(), path = usePathname();
  const list = Object.values(cms.sectionRegistry).filter((s) => typeof document === "undefined" || document.querySelector(`[data-cms-section="${CSS.escape(s.sectionKey)}"]`)).sort((a, b) => (cms.sections[a.sectionKey]?.order ?? a.defaultOrder) - (cms.sections[b.sectionKey]?.order ?? b.defaultOrder));
  const changed = Object.entries(cms.activeSlots).filter(([k]) => k.startsWith(`auto.${(path || "/").split("/")[1] || "home"}.`) || k.startsWith("auto.site."));
  return (
    <div className="ce-group">
      <p className="fa-quiet">Press any words or picture on the page to change them. Point at an entry, such as an event, for its own controls.</p>
      <h3>Sections</h3>
      {!list.length ? <p className="fa-quiet">This page is a single piece.</p> : <ul className="ce-list">{list.map((s, i) => { const cfg = cms.sections[s.sectionKey], hidden = Boolean(cfg?.removed || (cfg?.hidden ?? s.defaultHidden)); return (
        <li key={s.sectionKey}><button type="button" className="ce-name" onClick={() => document.querySelector(`[data-cms-section="${CSS.escape(s.sectionKey)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })}>{plain(s.label)}{hidden && <small>Hidden</small>}</button>
          <span><Arrows name={s.label} i={i} last={list.length - 1} onMove={(by) => cms.reorderSections(swap(list, i, by).map((x) => x.sectionKey))} />{!document.querySelector(`[data-cms-fixed][data-cms-section="${CSS.escape(s.sectionKey)}"]`) && <button type="button" onClick={() => (hidden ? cms.restoreSection(s.sectionKey) : cms.updateSection(s.sectionKey, { hidden: true }))}>{hidden ? "Show" : "Hide"}</button>}</span></li>); })}</ul>}
      {changed.length > 0 && <><h3>Words and pictures you changed here</h3><ul className="ce-list">{changed.map(([key, slot]) => <li key={key}><span className="ce-name">{slot.hidden ? "Something hidden" : slot.imageUrl ? "A picture" : slot.text}</span><span><button type="button" onClick={() => cms.resetSlot(key)}>Undo</button></span></li>)}</ul></>}
    </div>
  );
}

const PLACES = [["main", "Main menu", "At the top of every page."], ["header", "More links", "Under the menu button at the top."], ["footer", "Footer", "At the bottom of every page."]] as const;
/** Every menu on the site. Taking an item out of a menu does not remove its page. */
export function MenuEditor() {
  const cms = useVisualCms(), [open, setOpen] = useState<string | null>(null);
  const all = cms.navigation, main = mainMenu(all);
  const inPlace = (place: string) => (place === "main" ? main : all.filter((n) => n.location === place || n.location === "both"));
  // The built-in main menu is written down the first time it is changed.
  const write = (next: CmsNavItem[], place: string) => { const others = all.filter((n) => (place === "main" ? n.location !== "main" : !inPlace(place).includes(n))); cms.updateNavigation(place === "main" ? [...next, ...others] : [...others.filter((n) => n.location === "main"), ...next, ...others.filter((n) => n.location !== "main")]); };
  const edit = (place: string, id: string, patch: Partial<CmsNavItem>) => write(inPlace(place).map((n) => (n.id === id ? { ...n, ...patch } : n)), place);
  return (
    <div className="ce-group">
      {PLACES.map(([place, label, help]) => { const list = inPlace(place); return (
        <section key={place}><h3>{label}</h3><p className="fa-quiet">{help}</p>
          <ul className="ce-list">{list.map((n, i) => (
            <li key={n.id} data-open={open === place + n.id || undefined}><button type="button" className="ce-name" aria-expanded={open === place + n.id} onClick={() => setOpen(open === place + n.id ? null : place + n.id)}>{n.label}{!n.visible && <small>Hidden</small>}</button>
              <span><Arrows name={n.label} i={i} last={list.length - 1} onMove={(by) => write(swap(list, i, by), place)} /></span>
              {open === place + n.id && <div className="ce-more">
                <TextField label="Words" value={n.label} onSave={(label) => label && edit(place, n.id, { label })} /><TextField label="Words in Punjabi" lang="pa" value={n.labelPa ?? ""} onSave={(labelPa) => edit(place, n.id, { labelPa })} />
                <TextField label="Where it leads" value={n.href} onSave={(href) => href && edit(place, n.id, { href })} />
                <div className="fa-row fa-small"><button type="button" onClick={() => edit(place, n.id, { visible: !n.visible })}>{n.visible ? "Hide" : "Show"}</button><button type="button" onClick={() => write(list.filter((x) => x.id !== n.id), place)}>Take out of the menu</button></div></div>}
            </li>))}</ul>
          <button type="button" onClick={() => { const id = `item-${Date.now().toString(36)}`; write([...list, { id, label: "New link", href: "/", location: place, visible: false, order: 0 }], place); setOpen(place + id); }}>Add a link</button></section>); })}
      <section><h3>Links under each menu item</h3><p className="fa-quiet">Point at a link in the row under the main menu to change it there, or open the <Link href="/admin?tab=collections&collection=links">whole list</Link>.</p></section>
      <section><h3>Banner</h3><p className="fa-quiet">A single line shown at the top of the site.</p>
        <label className="fa-tick"><input type="checkbox" checked={cms.announcement.enabled} onChange={(e) => cms.updateAnnouncement({ enabled: e.target.checked })} /><span>Show the banner</span></label>
        <TextField label="Words" value={cms.announcement.text} onSave={(text) => cms.updateAnnouncement({ text })} /><TextField label="Where it leads (optional)" value={cms.announcement.href} onSave={(href) => cms.updateAnnouncement({ href })} /></section>
      <StructureUpdatePanel />
    </div>
  );
}
/** Saves when the field is left, so a whole word is one step in Undo. */
function TextField({ label, value, onSave, lang }: { label: string; value: string; onSave: (v: string) => void; lang?: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return <label className="fa-field">{label}<input lang={lang} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { if (text.trim() !== value) onSave(text.trim()); }} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>;
}

const LOOK: [keyof CmsVisualTokens, string, [string, string][]][] = [
  ["fontScale", "Text size", [["compact", "Smaller"], ["standard", "Standard"], ["comfortable", "Larger"]]], ["headingScale", "Heading size", [["compact", "Smaller"], ["standard", "Standard"], ["large", "Larger"]]], ["lineHeight", "Space between lines", [["snug", "Close"], ["standard", "Standard"], ["relaxed", "Open"]]],
  ["headingFont", "Heading typeface", [["theme", "As the theme"], ["serif", "Serif"], ["sans", "Plain"]]], ["bodyFont", "Text typeface", [["theme", "As the theme"], ["serif", "Serif"], ["sans", "Plain"]]], ["contentWidth", "Page width", [["narrow", "Narrow"], ["standard", "Standard"], ["wide", "Wide"]]],
  ["sectionSpacing", "Space between sections", [["compact", "Close"], ["standard", "Standard"], ["airy", "Open"]]], ["accentPreset", "Accent colour", [["theme", "As the theme"], ["gold", "Gold"], ["indigo", "Indigo"], ["emerald", "Emerald"], ["saffron", "Saffron"], ["crimson", "Crimson"]]], ["backgroundStyle", "Background", [["theme", "As the theme"], ["plain", "Plain"], ["soft-glow", "Soft glow"]]],
  ["cardSurface", "Cards", [["glass", "See-through"], ["solid", "Solid"], ["subtle-border", "Outline only"]]], ["cardRadius", "Card corners", [["md", "Slightly round"], ["lg", "Round"], ["xl", "Rounder"], ["2xl", "Roundest"]]], ["cardShadow", "Card shadow", [["none", "None"], ["soft", "Soft"], ["elevated", "Strong"]]], ["cardDensity", "Space inside cards", [["compact", "Close"], ["comfortable", "Standard"], ["spacious", "Open"]]],
  ["borderStyle", "Lines and borders", [["none", "None"], ["subtle", "Faint"], ["defined", "Clear"]]], ["gridStyle", "Card layout", [["standard", "Even"], ["bento", "Mixed sizes"], ["editorial", "Magazine"]]], ["motion", "Movement", [["none", "None"], ["subtle", "A little"], ["standard", "Standard"]]], ["hoverAnimation", "When pointing at a card", [["none", "Nothing"], ["lift", "Lift"], ["glow", "Glow"], ["magnetic", "Tilt"]]], ["magneticIntensity", "How much cards tilt", [["subtle", "A little"], ["medium", "Medium"], ["strong", "A lot"]]],
];
function Look() {
  const cms = useVisualCms(), tokens = cms.visualTokens, off = !cms.capabilities?.canEditDesignTokens;
  return (
    <div className="ce-group">
      {off && <p className="fa-quiet">Only the Founder can change these.</p>}
      <Colours disabled={off} colors={tokens.colors || {}} onChange={(colors) => cms.updateVisualTokens({ colors })} />
      {LOOK.map(([key, label, options]) => <label key={key} className="fa-field">{label}<select disabled={off} value={String(tokens[key])} onChange={(e) => cms.updateVisualTokens({ [key]: e.target.value } as Partial<CmsVisualTokens>)}>{options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>)}
      <button type="button" disabled={off} onClick={() => cms.updateVisualTokens(sanitizeVisualTokens(DEFAULT_CMS_VISUAL_TOKENS))}>Put all of these back to standard</button>
    </div>
  );
}
const COLOURS = [["accent", "Links and buttons", "--brand-gold"], ["background", "Page", "--bg-primary"], ["surface", "Cards", "--bg-surface"], ["text", "Text", "--text-primary"]] as const;
function Colours({ colors, onChange, disabled }: { colors: CmsColorOverrides; onChange: (next: CmsColorOverrides) => void; disabled: boolean }) {
  const theme = (name: string) => { const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim(), m = /^rgb\(/i.test(raw) ? raw.match(/\d+/g) : null; return normalizeHex(m && m.length >= 3 ? `#${m.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, "0")).join("")}` : raw); };
  const warnings = contrastWarnings({ text: colors.text || theme("--text-primary"), background: colors.background || theme("--bg-primary"), accent: colors.accent || theme("--brand-gold") });
  return (
    <fieldset className="ce-colours"><legend>Colours</legend><p className="fa-quiet">Your own colour is used in every theme. Without one, each theme keeps its own.</p>
      {COLOURS.map(([key, label, name]) => <div key={key}><input type="color" aria-label={label} disabled={disabled} value={colors[key] || theme(name) || "#888888"} onChange={(e) => onChange({ ...colors, [key]: e.target.value })} /><span>{label}</span>{colors[key] && <button type="button" disabled={disabled} onClick={() => { const next = { ...colors }; delete next[key]; onChange(next); }}>As the theme</button>}</div>)}
      {warnings.map((w) => <p key={w.id} role="alert" className="fa-problem">{w.message}</p>)}</fieldset>
  );
}

type SiteState = Pick<VisualCmsState, "slots" | "navigation" | "sections" | "announcement" | "visualTokens" | "pages" | "records">;
const differing = (a: object = {}, b: object = {}) => { const x = a as Record<string, unknown>, y = b as Record<string, unknown>; return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => canonicalJson(x[k] ?? null) !== canonicalJson(y[k] ?? null)).length; };
const count = (n: number, one: string, many = `${one}s`) => (n ? [`${n} ${n === 1 ? one : many}`] : []);
/** What publishing changed, in a few words. */
function whatChanged(before: SiteState, after: SiteState): string {
  const same = (k: "navigation" | "announcement" | "visualTokens") => canonicalJson(before[k] ?? null) === canonicalJson(after[k] ?? null);
  const parts = [...count(differing(before.slots, after.slots), "text or picture", "texts or pictures"), ...count(differing(before.records, after.records), "collection entry", "collection entries"), ...count(differing(before.sections, after.sections), "section"), ...count(differing(before.pages, after.pages), "page of your own", "pages of your own"), ...(same("navigation") ? [] : ["the menu"]), ...(same("announcement") ? [] : ["the banner"]), ...(same("visualTokens") ? [] : ["colours or type"])];
  return parts.length ? `Changed after it: ${parts.join(", ")}` : "The same as the version after it";
}
/** Every published version of the pages, menu, design and collections. */
export function HistoryList() {
  const cms = useVisualCms(), [ask, setAsk] = useState<number | null>(null), can = Boolean(cms.capabilities?.canPublish);
  const changes = useMemo(() => new Map(cms.revisions.map((r, i) => [r.version, whatChanged(r.state, i ? cms.revisions[i - 1].state : cms.published)])), [cms.revisions, cms.published]);
  return (
    <div className="ce-group">
      <p className="fa-quiet">Each time you publish, the version before it is kept here. Going back publishes that version again; the present one is kept too. Articles have their own history.</p>
      {!cms.revisions.length ? <p className="fa-quiet">Nothing has been published from here yet.</p> : <ul className="ce-list">{cms.revisions.map((r) => (
        <li key={r.version} data-open={ask === r.version || undefined}><span className="ce-name">{r.savedAt ? `Until ${when(r.savedAt, true).replace("Today", "today")}` : `Version ${r.version}`}<small>{changes.get(r.version)}</small></span>
          <span>{can && ask !== r.version && <button type="button" disabled={cms.saving} onClick={() => setAsk(r.version)}>Go back to this</button>}</span>
          {ask === r.version && <div className="ce-more"><p>Put the whole site’s pages, menu, design and collections back to this version? Visitors will see it at once.{cms.draft || cms.hasUnsavedChanges ? " Your unpublished changes will be dropped." : ""}</p><div className="fa-row fa-small"><button type="button" className="fa-primary" onClick={() => { setAsk(null); void cms.rollback(r.version); }}>Go back</button><button type="button" onClick={() => setAsk(null)}>Keep the present version</button></div></div>}</li>))}</ul>}
    </div>
  );
}
export function EditorRights() {
  const cms = useVisualCms();
  if (!cms.capabilities?.canManagePermissions) return <p className="fa-quiet">Only the Founder can change what page editors may do.</p>;
  return (
    <div className="ce-group"><p className="fa-quiet">Page editors can always change words and pictures, and save them as a draft. Research files, collections and articles stay with you. Give someone this role in <Link href="/admin?tab=users">Members and roles</Link>.</p>
      {([["pageEditorCanPublish", "They may publish", "Otherwise you publish their drafts."], ["pageEditorCanEditNavigation", "They may change the menu", ""], ["pageEditorCanEditDesignTokens", "They may change colours and type", ""]] as const).map(([key, label, help]) => <label key={key} className="fa-choice"><input type="checkbox" disabled={cms.saving} checked={cms.published.editorPermissions[key]} onChange={(e) => void cms.updatePermissions({ [key]: e.target.checked })} /><span><b>{label}</b>{help && <small>{help}</small>}</span></label>)}</div>
  );
}
export function PanelBody({ tab }: { tab: PanelTab }) {
  switch (tab) {
    case "page": return <ThisPage />; case "menu": return <MenuEditor />; case "pages": return <CmsPagesPanel />; case "look": return <Look />; case "history": return <HistoryList />; case "backup": return <CmsToolsPanel />; case "editors": return <EditorRights />;
  }
}

export function EditPanel({ tab, onTab, onClose }: { tab: PanelTab; onTab: (tab: PanelTab) => void; onClose: () => void }) {
  const { isAdmin } = useCurrentUserRole(), cms = useVisualCms(), box = useRef<HTMLElement>(null);
  const tabs = useMemo(() => (Object.keys(PANEL) as PanelTab[]).filter((t) => isAdmin || t === "page" || (t === "menu" && cms.capabilities?.canEditNavigation) || (t === "look" && cms.capabilities?.canEditDesignTokens) || t === "pages"), [isAdmin, cms.capabilities]);
  useEffect(() => { box.current?.focus(); }, []);
  return (
    <aside ref={box} tabIndex={-1} data-cms-ui className="fa ce-side" aria-label="Page settings" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <header><label className="ce-tab"><span className="sr-only">Settings for</span><select value={tab} onChange={(e) => onTab(e.target.value as PanelTab)}>{tabs.map((t) => <option key={t} value={t}>{PANEL[t]}</option>)}</select></label><button type="button" onClick={onClose} aria-label="Close"><X size={18} aria-hidden /></button></header>
      <PanelBody tab={tab} />
    </aside>
  );
}
