"use client";

import { BookOpen, Bookmark, GraduationCap, PenLine, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import type { Hit } from "@/lib/words/types";
import { api, ROOT, useDictionaryAccess, useWordsText, wordHref } from "./client";
import { WordPanel } from "./panel";
import { FoundCard } from "./parts";

const PanelContext = createContext<(word: string) => void>(() => {});
export const useWordPanel = () => useContext(PanelContext);

function WordSearch() {
  const t = useWordsText(), router = useRouter(), id = useId(), box = useRef<HTMLDivElement>(null), [text, setText] = useState(""), [found, setFound] = useState<{ q: string; hits: Hit[]; total: number } | null>(null), [at, setAt] = useState(-1), [open, setOpen] = useState(false), [error, setError] = useState(""), q = text.trim();
  useEffect(() => {
    if (!q) { setFound(null); return; }
    const stop = new AbortController(), wait = setTimeout(() => api<{ hits: Hit[]; total: number }>(new URLSearchParams({ q }).toString(), undefined, stop.signal).then((d) => { setFound({ q, hits: d.hits, total: d.total }); setAt(-1); setError(""); }, (e: Error) => { if (e.name !== "AbortError") setError(e.message); }), 130);
    return () => { stop.abort(); clearTimeout(wait); };
  }, [q]);
  useEffect(() => { const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener("pointerdown", away); return () => document.removeEventListener("pointerdown", away); }, []);
  const hits = found?.hits ?? [], show = open && Boolean(q) && Boolean(found || error), more = Boolean(found && found.total > hits.length), last = hits.length - 1 + (more ? 1 : 0), all = () => { setOpen(false); router.push(`${ROOT}?${new URLSearchParams({ q: found?.q ?? q })}`); }, go = (h?: Hit) => { if (!h) return; setOpen(false); setText(""); router.push(wordHref(h.w)); };
  return (
    <div className="dr-find" ref={box}>
      <label className="ws-search"><Search aria-hidden size={21} />
        <input id="word-search" type="search" role="combobox" aria-expanded={show} aria-controls={id} aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined} aria-autocomplete="list" aria-label={t("Search the dictionary", "ਸ਼ਬਦ ਲੱਭੋ")} autoComplete="off" spellCheck={false} placeholder={t("ਨਾਮੁ, naam or name", "ਨਾਮੁ, naam ਜਾਂ name")} value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setAt(Math.min(at + 1, last)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(at - 1, -1)); } else if (e.key === "Enter" && found?.q === q) { if (at === hits.length) all(); else go(hits[Math.max(at, 0)]); } else if (e.key === "Escape") setOpen(false); }} />
        {text && <button type="button" aria-label={t("Clear search", "ਖੋਜ ਮਿਟਾਓ")} onClick={() => { setText(""); setOpen(false); }}><X size={18} /></button>}
      </label>
      <p role="status" className="sr-only">{show ? error || `${found?.total ?? 0} ${t("results", "ਨਤੀਜੇ")}` : ""}</p>
      <ul id={id} role="listbox" aria-label={t("Results", "ਨਤੀਜੇ")} className="dr-hits wd-pictures" hidden={!show}>
        {hits.map((h, i) => <li key={h.w} id={`${id}-${i}`} role="option" aria-selected={i === at} onClick={() => go(h)}><FoundCard h={h} /></li>)}
        {more && <li id={`${id}-${hits.length}`} role="option" aria-selected={at === hits.length} className="wd-all" onClick={all}>{t(`See all ${found!.total.toLocaleString("en-GB")} words`, `ਸਾਰੇ ${found!.total.toLocaleString("en-GB")} ਸ਼ਬਦ ਵੇਖੋ`)}</li>}
        {!hits.length && <li role="option" aria-selected={false} aria-disabled className="dr-none">{error || t("No word found. Try fewer letters.", "ਕੋਈ ਸ਼ਬਦ ਨਹੀਂ ਮਿਲਿਆ। ਘੱਟ ਅੱਖਰ ਲਿਖੋ।")}</li>}
      </ul>
    </div>
  );
}

export function WordsShell({ children, live, founder }: { children: React.ReactNode; live: boolean; founder: boolean }) {
  const { editor } = useDictionaryAccess(), t = useWordsText(), path = usePathname(), [word, setWord] = useState<string | null>(null), close = useCallback(() => setWord(null), []);
  useEffect(() => setWord(null), [path]);
  const tabs = [[ROOT, t("Words", "ਸ਼ਬਦ"), BookOpen], [`${ROOT}/learn`, t("Learn", "ਸਿੱਖੋ"), GraduationCap], [`${ROOT}/saved`, t("Saved", "ਸੰਭਾਲੇ"), Bookmark]] as const;
  const here = (href: string) => (href === ROOT ? path === "/dictionary" || (path.startsWith(ROOT) && !/\/(learn|saved|manage|fill)$/.test(path)) : path === href);
  const find = () => { window.scrollTo({ top: 0 }); document.getElementById("word-search")?.focus(); };
  return (
    <PanelContext.Provider value={setWord}>
      <div className="min-h-screen flex flex-col">
        <Header solid />
        <main className="dictionary-study dr wd flex-1">
          <div className="word-study" data-cms-locked="gurbani">
            <div className="ws-top"><p className="dr-title"><Link href={live ? "/dictionary" : ROOT}>{t("Sikh Dictionary", "ਸਿੱਖ ਸ਼ਬਦਕੋਸ਼")}</Link></p><WordSearch /></div>
            <nav className="dr-tabs" aria-label={t("Dictionary", "ਸ਼ਬਦਕੋਸ਼")}>
              {tabs.map(([href, label, Icon], i) => <Link key={href} href={href} data-order={i} aria-current={here(href) ? "page" : undefined}><Icon size={19} aria-hidden />{label}</Link>)}
              <button type="button" className="wd-find" onClick={find}><Search size={19} aria-hidden />{t("Search", "ਖੋਜ")}</button>
              {editor && <Link href={`${ROOT}/fill`} data-order="3" aria-current={here(`${ROOT}/fill`) ? "page" : undefined}><PenLine size={19} aria-hidden />{t("Missing meanings", "ਬਾਕੀ ਅਰਥ")}</Link>}
              {founder && <Link href={`${ROOT}/manage`} data-order="4" aria-current={here(`${ROOT}/manage`) ? "page" : undefined}><SlidersHorizontal size={19} aria-hidden />{t("Settings", "ਸੈਟਿੰਗ")}</Link>}
            </nav>
            {!live && <p className="wd-hidden">{t("Hidden from visitors. Only you and your page editors can see this.", "ਲੋਕਾਂ ਤੋਂ ਲੁਕਿਆ ਹੋਇਆ ਹੈ। ਕੇਵਲ ਤੁਸੀਂ ਅਤੇ ਤੁਹਾਡੇ ਪੇਜ ਐਡੀਟਰ ਵੇਖ ਸਕਦੇ ਹਨ।")}</p>}
            {children}
          </div>
        </main>
        <Footer />
      </div>
      <WordPanel word={word} onClose={close} onWord={setWord} />
    </PanelContext.Provider>
  );
}
