"use client";

import Link from "next/link";
import { Bookmark, Check, MessageCircle, RotateCw } from "lucide-react";
import { createContext, useContext, useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import type { useDiscoverSaves } from "@/components/discover/use-discover-saves";
import type { ArticleRecord } from "@/lib/articles-store";
import { authorPath, bookmark, readPath } from "@/lib/story-feed";

export const Saves = createContext<ReturnType<typeof useDiscoverSaves> | null>(null);

export function useText() {
  const { locale } = useLocale();
  return (english: string, punjabi: string) => locale === "pa" ? punjabi : english;
}

export function useResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ value?: T; failed?: boolean }>({});
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setState({});
    load(signal).then(
      value => { if (!signal.aborted) setState({ value }); },
      () => { if (!signal.aborted) setState({ failed: true }); }
    );
    return () => controller.abort();
  }, [load, attempt]);
  return { ...state, retry: () => setAttempt(n => n + 1) };
}

export function Pending() {
  const t = useText();
  return <p role="status" className="ss-note">{t("Loading…", "ਲੋਡ ਹੋ ਰਿਹਾ ਹੈ…")}</p>;
}

export function Failure({ retry }: { retry: () => void }) {
  const t = useText();
  return <div role="alert" className="ss-note">
    {t("We couldn’t load this right now.", "ਇਸ ਵੇਲੇ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕਿਆ।")}{" "}
    <button onClick={retry} className="ss-action"><RotateCw />{t("Try again", "ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ")}</button>
  </div>;
}

export function Initial({ name }: { name: string }) {
  const initial = name.trim().match(/^\P{Mark}\p{Mark}*/u)?.[0] ?? "";
  return <span aria-hidden="true" className={"ss-initial ss-tint-" + (name.length % 3)}>{initial}</span>;
}

// Some browsers return CLDR fallback codes such as M12 for pa-IN.
const punjabiMonths = [
  "ਜਨਵਰੀ", "ਫ਼ਰਵਰੀ", "ਮਾਰਚ", "ਅਪ੍ਰੈਲ", "ਮਈ", "ਜੂਨ",
  "ਜੁਲਾਈ", "ਅਗਸਤ", "ਸਤੰਬਰ", "ਅਕਤੂਬਰ", "ਨਵੰਬਰ", "ਦਸੰਬਰ",
];

export function Byline({ a }: { a: ArticleRecord }) {
  const { locale } = useLocale();
  const date = new Date(a.created_at);
  const label = <><Initial name={a.author_name} /><b dir="auto">{a.author_name}</b></>;
  return <div className="ss-by">
    {a.author_id ? <Link href={authorPath(a.author_id)}>{label}</Link> : <span>{label}</span>}
    {Number.isFinite(date.valueOf()) && <time dateTime={a.created_at}>
      {locale === "pa"
        ? [date.getDate(), punjabiMonths[date.getMonth()], date.getFullYear()].join(" ")
        : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
    </time>}
  </div>;
}

export function Actions({ a, reader = false, comments }: {
  a: ArticleRecord; reader?: boolean; comments?: number;
}) {
  const saves = useContext(Saves)!;
  const t = useText();
  const input = bookmark(a);
  const active = saves.isSaved(input.id);
  const [busy, setBusy] = useState(false);
  return <div className="ss-actions">
    <button className="ss-action" aria-pressed={active} disabled={busy || saves.loadState !== "ready"}
      onClick={async () => {
        setBusy(true);
        try { await saves.toggleSave(input); } finally { setBusy(false); }
      }}>
      {active ? <Check /> : <Bookmark />}{active ? t("Saved", "ਸੰਭਾਲਿਆ") : t("Save", "ਸੰਭਾਲੋ")}
    </button>
    <a className="ss-action" href={(reader ? "" : readPath(a.slug)) + "#discussion"}>
      <MessageCircle />{comments
        ? t(comments + (comments === 1 ? " comment" : " comments"), comments + " ਟਿੱਪਣੀਆਂ")
        : t("Discuss", "ਵਿਚਾਰ ਕਰੋ")}
    </a>
  </div>;
}
