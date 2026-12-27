"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, Eye, EyeOff, Monitor, Pencil, Redo2, Settings2, Smartphone, Undo2, X } from "lucide-react";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { when } from "@/components/founder/client";
import { useCurrentUserRole } from "@/lib/admin-command";
import { applyRecords, collectionOf, missingFields } from "@/lib/collections";
import { founder, messageOf } from "@/components/founder/client";
import { hideablePage } from "@/lib/page-visibility";
import type { PanelTab } from "./edit-panel";
import "@/components/founder/founder.css";
import "./edit.css";

const EditLayer = dynamic(() => import("./edit-layer").then((m) => m.EditLayer), { ssr: false });
const EditPanel = dynamic(() => import("./edit-panel").then((m) => m.EditPanel), { ssr: false });
const TAB: Record<string, PanelTab> = { navigation: "menu", design: "look", pages: "pages", element: "page", revisions: "history", tools: "backup", permissions: "editors" };
const FOLDED = "learnsikhi:founder-bar-folded";

/** The one place to start editing, on every page. Only people the server lets edit ever receive it. */
export function FounderBar() {
  const cms = useVisualCms(), path = usePathname() || "/", { isAdmin } = useCurrentUserRole();
  const [panel, setPanel] = useState<PanelTab | null>(null), [folded, setFolded] = useState(false), [check, setCheck] = useState(false);
  const admin = path.startsWith("/admin"), hidden = path.startsWith("/admin/articles") || path === "/login" || path === "/auth";
  const { editing, conflict } = cms;
  useEffect(() => { try { setFolded(localStorage.getItem(FOLDED) === "1"); } catch { /* not remembered */ } }, []);
  const fold = (next: boolean) => { setFolded(next); try { localStorage.setItem(FOLDED, next ? "1" : "0"); } catch { /* not remembered */ } };
  useEffect(() => { const open = (e: Event) => { const t = (e as CustomEvent<{ tab?: string }>).detail?.tab; setPanel(TAB[t ?? ""] ?? "page"); }; window.addEventListener("cms:open-panel", open); return () => window.removeEventListener("cms:open-panel", open); }, []);
  useEffect(() => { document.documentElement.setAttribute("data-cms-sidebar", editing && panel && !admin ? "open" : "closed"); return () => document.documentElement.removeAttribute("data-cms-sidebar"); }, [editing, panel, admin]);
  useEffect(() => { if (!editing) { setPanel(null); setCheck(false); } }, [editing]);
  useEffect(() => { // “Edit this page” in Admin opens the page with editing already on.
    if (!cms.canEdit || editing || !new URLSearchParams(window.location.search).has("edit")) return;
    const url = new URL(window.location.href); url.searchParams.delete("edit"); window.history.replaceState(window.history.state, "", url); cms.setEditMode(true);
    // Only when a page is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cms.canEdit, path]);
  const { statusMessage, errorMessage, clearMessages } = cms;
  useEffect(() => { if (!statusMessage || errorMessage) return; const t = setTimeout(clearMessages, 7000); return () => clearTimeout(t); }, [statusMessage, errorMessage, clearMessages]);
  if (!cms.canEdit || hidden) return null;

  const pending = cms.differs, can = Boolean(cms.capabilities?.canPublish);
  const unfinished = Object.entries(cms.records).filter(([key, r]) => { const [name, id] = key.split(/:(.*)/s), c = collectionOf(name); if (!r.added || r.archived || r.hidden || !c) return false; const e = applyRecords(name, [] as { id: string }[], { [key]: r }, "all").find((x) => x.id === id); return !e || missingFields(c, e).length > 0; }).length;
  if (admin && !(pending || conflict || errorMessage || statusMessage || cms.canRedo)) return null;
  const state = !cms.ready ? (errorMessage ? "Your draft did not open" : "Opening your draft…") : conflict ? "Changed somewhere else" : cms.saving ? "Saving…" : cms.errorMessage ? "Not saved yet" : !pending ? "Nothing to publish" : cms.hasUnsavedChanges ? "Saving soon…" : `Draft saved ${when(cms.draft?.updatedAt ?? new Date().toISOString())}`;

  if (!editing) {
    if (admin) return null;
    if (folded) return <button type="button" data-cms-ui className="fa ce-fold" aria-label="Show the editing bar" onClick={() => fold(false)}><Pencil size={18} aria-hidden /></button>;
    return (
      <div data-cms-ui role="region" aria-label="Editing" className="fa ce-bar">
        <button type="button" className="fa-primary" onClick={() => cms.setEditMode(true)}><Pencil size={16} aria-hidden />Edit this page</button>
        {isAdmin && hideablePage(path) && <HidePage key={path} page={hideablePage(path)!} />}
        {isAdmin && <Link href="/admin?tab=articles">Articles</Link>}<Link href="/admin">Admin</Link>
        <button type="button" className="ce-icon" aria-label="Fold this bar away" title="Fold away" onClick={() => fold(true)}><ChevronDown size={17} aria-hidden /></button>
      </div>
    );
  }
  return (
    <>
      {!admin && cms.editMode && <EditLayer />}
      {panel && !admin && !cms.peek && <EditPanel tab={panel} onTab={setPanel} onClose={() => setPanel(null)} />}
      <div data-cms-ui role="region" aria-label="Editing" className="fa ce-bar" data-editing>
        {conflict && <div role="alert" className="ce-notice"><p><b>This was changed somewhere else.</b> {conflict.message} Your changes are still here.</p><div className="fa-row fa-small"><button type="button" className="fa-primary" disabled={!conflict.mergeBase} onClick={cms.rebaseOntoLatest}>Put mine on top of the latest</button><button type="button" onClick={cms.downloadMyEdits}>Keep a copy of mine</button><button type="button" onClick={() => void cms.loadLatestAfterConflict()}>Use the latest, drop mine</button></div></div>}
        {!conflict && (cms.errorMessage || cms.statusMessage) && <div role={cms.errorMessage ? "alert" : "status"} className="ce-notice ce-line"><p>{cms.errorMessage || cms.statusMessage}</p>{!cms.ready && cms.errorMessage && <button type="button" onClick={() => { cms.clearMessages(); void cms.reloadEditorState(); }}>Try again</button>}<button type="button" className="ce-icon" aria-label="Close this message" onClick={cms.clearMessages}><X size={17} aria-hidden /></button></div>}
        {check && <div role="alertdialog" aria-label="Publish" className="ce-notice"><p><b>Publish your changes to the website?</b> Visitors will see them at once. The present version is kept in History.{unfinished ? ` ${unfinished} new ${unfinished === 1 ? "entry is" : "entries are"} unfinished and will stay hidden.` : ""}</p><div className="fa-row fa-small"><button type="button" className="fa-primary" autoFocus disabled={cms.saving} onClick={() => { setCheck(false); void cms.publish(); }}>Publish now</button><button type="button" onClick={() => setCheck(false)}>Not yet</button>{pending && <button type="button" onClick={() => { setCheck(false); void cms.discardDraft(); }}>Drop these changes</button>}</div></div>}
        <button type="button" className="ce-icon" aria-label="Undo" title="Undo" disabled={!cms.canUndo} onClick={cms.undo}><Undo2 size={18} aria-hidden /></button>
        <button type="button" className="ce-icon" aria-label="Redo" title="Redo" disabled={!cms.canRedo} onClick={cms.redo}><Redo2 size={18} aria-hidden /></button>
        <span className="ce-state" role="status">{state}</span>
        {!admin && <><button type="button" className="ce-wide" aria-pressed={cms.peek} onClick={() => cms.setPeek(!cms.peek)}><Eye size={17} aria-hidden /><span>{cms.peek ? "Back to editing" : "Preview"}</span></button>
          <button type="button" className="ce-icon ce-desk" aria-pressed={cms.viewportPreview === "mobile"} aria-label={cms.viewportPreview === "mobile" ? "Show the wide page" : "Show it as on a phone"} title="As on a phone" onClick={() => cms.setViewportPreview(cms.viewportPreview === "mobile" ? "desktop" : "mobile")}>{cms.viewportPreview === "mobile" ? <Monitor size={17} aria-hidden /> : <Smartphone size={17} aria-hidden />}</button>
          <button type="button" className="ce-wide" aria-expanded={Boolean(panel)} onClick={() => setPanel(panel ? null : "page")}><Settings2 size={17} aria-hidden /><span>Settings</span></button></>}
        <button type="button" className="fa-primary" disabled={!cms.ready || !pending || !can || Boolean(conflict)} title={can ? undefined : "The Founder publishes these changes"} onClick={() => setCheck(true)}>Publish</button>
        {!admin && <button type="button" onClick={() => void cms.finishEditing()}>Done</button>}
      </div>
    </>
  );
}

/** Takes the whole page off the website, after one question. */
function HidePage({ page }: { page: string }) {
  const [step, setStep] = useState<"" | "ask" | "busy">(""), [problem, setProblem] = useState("");
  const hide = async () => { setStep("busy"); setProblem(""); try { await founder("pages", { method: "POST", body: { page, hide: true } }); window.location.assign("/admin?tab=pages"); } catch (e) { setProblem(messageOf(e)); setStep("ask"); } };
  if (!step) return <button type="button" onClick={() => setStep("ask")}><EyeOff size={16} aria-hidden />Hide this page</button>;
  return <span role="group" aria-label="Hide this page" className="ce-hide"><span role="status">{problem || "Hide it from visitors? You can show it again in Admin."}</span><button type="button" className="fa-primary" disabled={step === "busy"} onClick={() => void hide()}>{step === "busy" ? "Hiding…" : "Hide"}</button><button type="button" onClick={() => setStep("")}>Keep it</button></span>;
}
