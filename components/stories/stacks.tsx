"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Bookmark, Clock3, PenLine, Compass, FileText, Maximize2, MessagesSquare, Minimize2, Type } from "lucide-react";
import { DiscoverHeader } from "@/components/discover/discover-header";
import { useDiscoverSaves } from "@/components/discover/use-discover-saves";
import { useLocale } from "@/components/locale-provider";
import { articleSaves, discussionPath, papersPath, ROOT, savedPath } from "@/lib/story-feed";
import { Author, Feed } from "./feed";
import type { PaperCard } from "@/lib/papers/types";
import { PaperStrip } from "./papers";
import { Reader } from "./reader";
import { Failure, Pending, Saves, useText } from "./shared";

type Props = { slug?: string; author?: string; saved?: boolean; discussions?: boolean; papers?: PaperCard[]; shelf?: ReactNode };

export function Navigation({ author, saved, discussions, papers = [], onPapers = false }: Props & { onPapers?: boolean }) {
  const t = useText();
  return <div className="ss-left">
    <h1 className="ss-mast" lang="en"><Link href={ROOT}>Sikh<span>Stacks</span></Link></h1>
    <nav className="ss-tabs" aria-label={t("Stories", "ਲੇਖ")}>
      <Link href={ROOT} aria-current={!author && !saved && !discussions && !onPapers ? "page" : undefined}>
        <Clock3 />{t("Latest", "ਨਵੇਂ ਲੇਖ")}
      </Link>
      {(papers.length > 0 || onPapers) && <Link href={papersPath} aria-current={onPapers ? "page" : undefined}>
        <FileText />{t("Research papers", "ਖੋਜ ਪੱਤਰ")}
      </Link>}
      <Link href={savedPath} aria-current={saved ? "page" : undefined}>
        <Bookmark />{t("Saved", "ਸੰਭਾਲੇ ਹੋਏ")}
      </Link>
      <Link href={discussionPath} aria-current={discussions ? "page" : undefined}>
        <MessagesSquare />{t("Discussions", "ਵਿਚਾਰਾਂ")}
      </Link>
      <Link href="/studio"><PenLine />{t("Write", "ਲਿਖੋ")}</Link>
      <Link href="/" aria-label={t("Discover", "ਖੋਜੋ")}>
        <Compass /><span>{t("Discover", "ਖੋਜੋ")}</span>
      </Link>
    </nav>
  </div>;
}

export function Stacks({ slug, author, saved, discussions, papers = [], shelf }: Props) {
  const { locale } = useLocale();
  const t = useText();
  const router = useRouter();
  const saves = useDiscoverSaves();
  const items = useMemo(() => articleSaves(saves.savedItems), [saves.savedItems]);
  const [focus, setFocus] = useState(false);
  const [size, setSize] = useState(0);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!focus) return;
    function escape(e: KeyboardEvent) { if (e.key === "Escape") setFocus(false); }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [focus]);
  useEffect(() => {
    setNotice(saves.statusMessage ?? "");
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [saves.statusMessage]);

  return <Saves.Provider value={saves}>
    <div lang={locale} className="discover-preview-root ss-root">
      {!focus && <DiscoverHeader activeSection="sikhstacks" savedCount={items.length} onOpenSaved={() => router.push(savedPath)} />}
      <main className={slug ? "ss-main" : "ss-main ss-home"}>
        {slug ? <nav className="ss-bar ss-column">
          <Link href={ROOT} className="ss-action"><ArrowLeft /> SikhStacks</Link>
          <button className="ss-action ss-size" onClick={() => setSize((size + 1) % 3)}>
            <Type />{[t("Text: normal", "ਅੱਖਰ: ਆਮ"), t("Text: large", "ਅੱਖਰ: ਵੱਡੇ"), t("Text: largest", "ਅੱਖਰ: ਸਭ ਤੋਂ ਵੱਡੇ")][size]}
          </button>
          <button className="ss-action" aria-pressed={focus} onClick={() => setFocus(!focus)}>
            {focus ? <Minimize2 /> : <Maximize2 />}
            {focus ? t("Exit focus", "ਧਿਆਨ ਮੋਡ ਬੰਦ ਕਰੋ") : t("Focus mode", "ਧਿਆਨ ਮੋਡ")}
          </button>
        </nav> : <Navigation author={author} saved={saved} discussions={discussions} papers={papers} />}
        <div className="ss-content">
        {saves.loadState === "error" && <Failure retry={saves.retryLoad} />}
        {saves.capacityMessage && <div role="alert" className="ss-note">{saves.capacityMessage}{" "}
          <Link className="ss-action" href="/#saved">{t("Manage in Discover", "ਖੋਜੋ ਵਿੱਚ ਪ੍ਰਬੰਧ ਕਰੋ")}</Link>
        </div>}
        {!slug && !saved && !author && !discussions && <>{shelf}<PaperStrip papers={papers} /></>}
        {slug ? <Reader slug={slug} focus={focus} size={size} /> :
          saved ? saves.loadingSaves ? <Pending /> : saves.loadState === "ready" &&
            <Feed key={JSON.stringify(items.map(i => [i.id, i.href]))} savedItems={items} /> :
          author ? <Author key={author} id={author} /> :
            <Feed key={discussions ? "discussions" : "latest"} discussions={discussions} />}
        </div>
        <div role="status" className="ss-toast">{notice}</div>
      </main>
    </div>
  </Saves.Provider>;
}
