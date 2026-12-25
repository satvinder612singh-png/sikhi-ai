"use client";

import Link from "next/link";
import { useState } from "react";
import { PANEL, PanelBody, type PanelTab } from "@/components/cms/edit-panel";
import { useVisualCms } from "@/components/cms/visual-cms-provider";
import { useAdminEditMode } from "@/components/editable-heritage-image";
import { SITE_GROUPS } from "@/lib/site-structure";
import { useEditingHere } from "./collections-panel";
import "./founder.css";

const OTHER = [{ href: "/ask", label: "Khoj AI" }, { href: "/digitisation", label: "Manuscript transcription" }, { href: "/games", label: "Games" }, { href: "/privacy", label: "Privacy" }];
const TABS: ("list" | PanelTab)[] = ["list", "menu", "pages", "look", "history", "backup", "editors"];

/** Every page of the website, and everything that belongs to all of them. */
export function PagesPanel() {
  const [tab, setTab] = useState<"list" | PanelTab>("list");
  return (
    <section className="fa fa-panel">
      <header className="fa-head"><div><h1>Pages and menu</h1><p className="fa-quiet">Open a page to change its words, pictures and sections where they are. Changes are saved as a draft until you press Publish.</p></div></header>
      <div className="fa-filter"><div className="fa-row" role="group" aria-label="Show">{TABS.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}>{t === "list" ? "All pages" : PANEL[t]}</button>)}</div></div>
      {tab === "list" ? <PageList /> : <Settings tab={tab} />}
    </section>
  );
}
function Settings({ tab }: { tab: PanelTab }) { const { ready } = useEditingHere(); return <div className="fa-settings">{ready ? <PanelBody tab={tab} /> : <p role="status">Opening…</p>}</div>; }
function PageList() {
  const [older, setOlder] = useAdminEditMode(), cms = useVisualCms();
  const row = (href: string, label: string, blurb = "") => <li key={href}><div><Link className="fa-name" href={href}>{label}</Link>{blurb && <p>{blurb}</p>}</div><div className="fa-row fa-small"><Link className="fa-do" href={`${href}?edit`}>Edit this page</Link></div></li>;
  return (
    <>
      <ul className="fa-list">{row("/", "Discover", "The front page")}</ul>
      {SITE_GROUPS.map((g) => <div key={g.id}><h2>{g.label}</h2><ul className="fa-list">{g.items.map((i) => row(i.href, i.label, i.blurb))}</ul></div>)}
      <div><h2>Other pages</h2><ul className="fa-list">{OTHER.map((o) => row(o.href, o.label))}</ul></div>
      <details className="fa-more"><summary>Older layout tools</summary><p className="fa-quiet">The previous row and card tools still work on Women of Sikh history and Sangat. New changes are easier to make with “Edit this page”.</p><div className="fa-row"><button type="button" onClick={() => { if (!older) cms.setEditMode(true); setOlder(!older); }}>{older ? "Turn them off" : "Turn them on"}</button>{older && <Link className="fa-do" href="/matriarchs">Open Women of Sikh history</Link>}</div></details>
    </>
  );
}
