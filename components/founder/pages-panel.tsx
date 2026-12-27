"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PANEL, PanelBody, type PanelTab } from "@/components/cms/edit-panel";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { useAdminEditMode } from "@/components/editable-heritage-image";
import { setHiddenPages, useHiddenPages } from "@/components/cms/hidden-pages";
import { useCurrentUserRole } from "@/lib/admin-command";
import { HIDEABLE_PAGES, OTHER_PAGES } from "@/lib/page-visibility";
import { SITE_GROUPS } from "@/lib/site-structure";
import { founder, messageOf } from "./client";
import { useEditingHere } from "./collections-panel";
import "./founder.css";

const OTHER = [...OTHER_PAGES, { href: "/privacy", label: "Privacy" }];
const TABS: ("list" | PanelTab)[] = ["list", "menu", "pages", "look", "history", "backup", "editors"];

/** Every page of the website, and everything that belongs to all of them. */
export function PagesPanel() {
  const [tab, setTab] = useState<"list" | PanelTab>("list");
  return (
    <section className="fa fa-panel">
      <header className="fa-head"><div><h1>Pages and menu</h1><p className="fa-quiet">Edit a page to change its words, pictures and sections. Those changes are a draft until you press Publish. Hide takes a whole page off the website at once, and Show brings it back. Nothing in it is deleted.</p></div></header>
      <div className="fa-filter"><div className="fa-row" role="group" aria-label="Show">{TABS.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t === "list" ? "All pages" : PANEL[t]}</button>)}</div></div>
      {tab === "list" ? <PageList /> : <Settings tab={tab} />}
    </section>
  );
}
function Settings({ tab }: { tab: PanelTab }) { const { ready } = useEditingHere(); return <div className="fa-settings">{ready ? <PanelBody tab={tab} /> : <p role="status">Opening…</p>}</div>; }
function PageList() {
  const [older, setOlder] = useAdminEditMode(), cms = useVisualCms(), hidden = useHiddenPages(), { isAdmin } = useCurrentUserRole();
  const [busy, setBusy] = useState(""), [message, setMessage] = useState(""), [problem, setProblem] = useState("");
  useEffect(() => { if (isAdmin) founder<{ hidden: string[] }>("pages").then((d) => setHiddenPages(d.hidden)).catch((e) => setProblem(messageOf(e))); }, [isAdmin]);
  const turn = async (page: string, label: string, hide: boolean) => {
    setBusy(page); setMessage(""); setProblem("");
    try { setHiddenPages((await founder<{ hidden: string[] }>("pages", { method: "POST", body: { page, hide } })).hidden); setMessage(hide ? `${label} is hidden. Visitors cannot open it, and its links are gone from the menus.` : `${label} is back on the website.`); } catch (e) { setProblem(messageOf(e)); }
    setBusy("");
  };
  const row = (href: string, label: string, blurb = "") => {
    const off = hidden.includes(href);
    return <li key={href}><div>{off ? <span className="fa-name">{label}</span> : <Link className="fa-name" href={href}>{label}</Link>}{(off || blurb) && <p>{off && <span className="fa-pill" data-state="off">Hidden</span>}{blurb && <span>{blurb}</span>}</p>}</div><div className="fa-row fa-small">{!off && <Link className="fa-do" href={`${href}?edit`} aria-label={`Edit ${label}`}>Edit</Link>}{isAdmin && HIDEABLE_PAGES.includes(href) && <button type="button" disabled={!!busy} aria-label={`${off ? "Show" : "Hide"} ${label}`} onClick={() => void turn(href, label, !off)}>{busy === href ? "Saving…" : off ? "Show" : "Hide"}</button>}</div></li>;
  };
  return (
    <>
      <div aria-live="polite">{message && <p className="fa-toast">{message}</p>}{problem && <p role="alert" className="fa-problem">{problem}</p>}</div>
      <ul className="fa-list">{row("/", "Discover", "The front page")}</ul>
      {SITE_GROUPS.map((g) => <div key={g.id}><h2>{g.label}</h2><ul className="fa-list">{g.items.map((i) => row(i.href, i.label, i.blurb))}</ul></div>)}
      <div><h2>Other pages</h2><ul className="fa-list">{OTHER.map((o) => row(o.href, o.label))}</ul></div>
      <details className="fa-more"><summary>Older layout tools</summary><p className="fa-quiet">The previous row and card tools still work on Women of Sikh history and Sangat. New changes are easier to make with “Edit this page”.</p><div className="fa-row"><button type="button" onClick={() => { if (!older) cms.setEditMode(true); setOlder(!older); }}>{older ? "Turn them off" : "Turn them on"}</button>{older && <Link className="fa-do" href="/matriarchs">Open Women of Sikh history</Link>}</div></details>
    </>
  );
}
