"use client";

import { PapersProvider, type PaperLink } from "@/components/khoji/paper-links";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ClipboardCheck, Clock, Compass, Globe2, History, Lock, Moon, Network, Palette, PanelLeftClose, PanelLeftOpen, Sun, Users, Wheat } from "lucide-react";
import "@/app/khoji-preview/khoji-preview.css";
import "@/app/khoji-preview/khoji-studio.css";
import { BrandLogo } from "@/components/brand-logo";
import { KhojiDesignProvider, useKhojiDesign } from "@/components/khoji/preview/design-context";
import type { DesignState } from "@/lib/khoji-design/settings";

/** The frame of the public pages. The site’s own header and footer stay around it. */
export function PublicKhojiFrame({ design, papers = [], menu = true, children }: { design: DesignState; papers?: PaperLink[]; menu?: boolean; children: React.ReactNode }) {
  return (
    <KhojiDesignProvider state={design} base="/khoji" follow>
      <div className="ks-frame"><div className="ks-header">{menu && <PublicMenu />}<p className="ks-draftline">Research drafts. No editor has checked them yet, so please check a claim before you quote it.</p></div><div className="ks-main"><PapersProvider papers={papers}>{children}</PapersProvider></div></div>
    </KhojiDesignProvider>
  );
}
function PublicMenu() {
  const path = usePathname() ?? "", pages = [{ href: "/khoji", label: "Overview", icon: Compass }, ...GROUPS.slice(0, 2).flatMap((g) => g.pages.map((p) => ({ ...p, href: p.href.replace("/khoji-preview", "/khoji") })))];
  return <nav className="ks-nav" aria-label="Khoji">{pages.map((p) => { const on = p.href === "/khoji" ? path === "/khoji" : path.startsWith(p.href) || (p.label === "Library" && path.startsWith("/khoji/research/")); return <Link key={p.href} href={p.href} aria-current={on ? "page" : undefined}><p.icon aria-hidden="true" /><span>{p.label}</span></Link>; })}</nav>;
}

const GROUPS = [
  { label: "Explore", pages: [{ href: "/khoji-preview/map", label: "Knowledge Map", icon: Network }, { href: "/khoji-preview/atlas", label: "World Atlas", icon: Globe2 }, { href: "/khoji-preview/timeline", label: "Timeline", icon: History }, { href: "/khoji-preview/parallel", label: "Parallel History", icon: Clock }] },
  { label: "Study", pages: [{ href: "/khoji-preview/library", label: "Library", icon: BookOpen }, { href: "/khoji-preview/economics", label: "Economics of Sikhi", icon: Wheat }, { href: "/khoji-preview/population", label: "Population", icon: Users }] },
  { label: "Your desk", pages: [{ href: "/khoji-preview/studio", label: "Editorial Studio", icon: ClipboardCheck }, { href: "/khoji-preview/design", label: "Design Studio", icon: Palette }] },
];
const FOLD_KEY = "khoji-menu-folded";

export function KhojiShell({ design, children }: { design: DesignState; children: React.ReactNode }) {
  return (
    <KhojiDesignProvider state={design}>
      <Frame>{children}</Frame>
    </KhojiDesignProvider>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "", { side, setSide } = useKhojiDesign(), [folded, setFolded] = useState(false);
  useEffect(() => { try { setFolded(localStorage.getItem(FOLD_KEY) === "1"); } catch { /* private window */ } }, []);
  const fold = () => { setFolded(!folded); try { localStorage.setItem(FOLD_KEY, folded ? "0" : "1"); } catch { /* private window */ } };
  const lock = async () => { await fetch("/api/khoji/access", { method: "DELETE" }); window.location.href = "/khoji-preview"; };
  return (
    <div className="ks-frame" data-folded={folded || undefined}>
      <header className="ks-header">
        <div className="ks-bar">
          <Link href="/khoji-preview" className="ks-brand"><BrandLogo size="sm" adaptiveBackdrop={false} /><span>Khoji</span><span lang="pa">ਖੋਜੀ</span></Link>
          <span className="ks-private">Private preview</span>
          <div className="ks-bar-end">
            <button type="button" className="ks-icon" aria-label={side === "dark" ? "Use light colours" : "Use dark colours"} title={side === "dark" ? "Light" : "Dark"} onClick={() => setSide(side === "dark" ? "light" : "dark")}>{side === "dark" ? <Sun /> : <Moon />}</button>
            <button type="button" className="ks-icon" aria-label="Lock the preview" title="Lock" onClick={lock}><Lock /></button>
            <button type="button" className="ks-icon ks-fold" aria-label={folded ? "Widen the menu" : "Narrow the menu"} title={folded ? "Widen the menu" : "Narrow the menu"} onClick={fold}>{folded ? <PanelLeftOpen /> : <PanelLeftClose />}</button>
          </div>
        </div>
        <nav className="ks-nav" aria-label="Khoji">
          {GROUPS.map((g) => <div key={g.label} className="ks-navgroup" role="group" aria-label={g.label}><p aria-hidden="true">{g.label}</p>{g.pages.map((p) => { const on = path.startsWith(p.href) || (p.label === "Library" && path.startsWith("/khoji-preview/research")); return <Link key={p.href} href={p.href} title={p.label} aria-current={on ? "page" : undefined}><p.icon aria-hidden="true" /><span>{p.label}</span></Link>; })}</div>)}
        </nav>
      </header>
      <main id="khoji-main" className="ks-main">{children}</main>
    </div>
  );
}
