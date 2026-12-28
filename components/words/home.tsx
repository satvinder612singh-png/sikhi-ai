"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import type { Found, HomeData, WordCard } from "@/lib/words/types";
import { many, ROOT, useWordsText, wordHref } from "./client";
import { Cards, FoundCard } from "./parts";

export function WordsHome({ data, letter, list }: { data: HomeData; letter: string | null; list: { every: boolean; all: number; known: number; total: number; page: number; pages: number; words: WordCard[] } | null }) {
  const t = useWordsText(), chosen = data.letters.find((l) => l.id === letter), page = (n: number) => `${ROOT}?${new URLSearchParams({ letter: letter ?? "", ...(list?.every ? { every: "1" } : {}), ...(n ? { page: String(n + 1) } : {}) })}`;
  return (
    <>
      <h1 className="sr-only">{t("Sikh Dictionary", "ਸਿੱਖ ਸ਼ਬਦਕੋਸ਼")}</h1>
      {!chosen && data.day && <Link className="wd-day" href={wordHref(data.day.w)}><small>{t("Word of the day", "ਅੱਜ ਦਾ ਸ਼ਬਦ")}</small><b lang="pa" className="font-gurmukhi">{data.day.w}</b><span><strong>{data.day.r}</strong>{data.day.en}</span><ArrowRight size={20} aria-hidden /></Link>}
      <nav className="dr-letters" aria-label={t("Gurmukhi alphabet", "ਗੁਰਮੁਖੀ ਵਰਣਮਾਲਾ")}>
        {data.letters.map((l) => (l.count ? <Link key={l.id} href={l.id === letter ? ROOT : `${ROOT}?letter=${l.id}`} scroll={false} aria-current={l.id === letter ? "true" : undefined} aria-label={`${l.name}, ${l.count}`}><span lang="pa" className="font-gurmukhi">{l.letter}</span></Link> : <span key={l.id} data-empty aria-hidden="true" lang="pa" className="font-gurmukhi">{l.letter}</span>))}
      </nav>
      {chosen && list ? (
        <section aria-labelledby="letter-title">
          <div className="dr-head"><h2 id="letter-title"><span lang="pa" className="font-gurmukhi">{chosen.letter}</span> {chosen.name}</h2><p className="dr-muted">{t(`${list.total} words`, `${list.total} ਸ਼ਬਦ`)}</p></div>
          {list.all > list.known && <p className="dr-switch wd-which"><Link href={`${ROOT}?letter=${chosen.id}`} scroll={false} aria-current={list.every ? undefined : "true"}>{t(`With meanings (${list.known.toLocaleString("en-GB")})`, `ਅਰਥਾਂ ਵਾਲੇ (${list.known.toLocaleString("en-GB")})`)}</Link><Link href={`${ROOT}?letter=${chosen.id}&every=1`} scroll={false} aria-current={list.every ? "true" : undefined}>{t(`Every word (${list.all.toLocaleString("en-GB")})`, `ਹਰ ਸ਼ਬਦ (${list.all.toLocaleString("en-GB")})`)}</Link></p>}
          <Cards words={list.words} wide />
          {list.pages > 1 && <nav className="dr-pages" aria-label={t("Pages", "ਪੰਨੇ")}>{list.page > 0 ? <Link href={page(list.page - 1)}><ArrowLeft size={16} aria-hidden />{t("Earlier", "ਪਿੱਛੇ")}</Link> : <span />}<span>{t(`Page ${list.page + 1} of ${list.pages}`, `ਪੰਨਾ ${list.page + 1} / ${list.pages}`)}</span>{list.page + 1 < list.pages ? <Link href={page(list.page + 1)}>{t("Next", "ਅੱਗੇ")}<ArrowRight size={16} aria-hidden /></Link> : <span />}</nav>}
        </section>
      ) : (
        <>
          <section aria-labelledby="often"><div className="dr-head"><h2 id="often">{t("Start with these", "ਇਨ੍ਹਾਂ ਤੋਂ ਸ਼ੁਰੂ ਕਰੋ")}</h2><p className="dr-muted">{t("Words you will meet again and again in Gurbani", "ਗੁਰਬਾਣੀ ਵਿੱਚ ਵਾਰ-ਵਾਰ ਆਉਣ ਵਾਲੇ ਸ਼ਬਦ")}</p></div><Cards words={data.often} /></section>
          <section aria-labelledby="several"><div className="dr-head"><h2 id="several">{t("One spelling, more than one meaning", "ਇੱਕ ਸ਼ਬਦ, ਇੱਕ ਤੋਂ ਵੱਧ ਅਰਥ")}</h2></div><Cards words={data.several} /></section>
          <p className="dr-small dr-end">{t(`${data.all > data.count ? `Search finds all ${data.all.toLocaleString("en-GB")} spellings in Sri Guru Granth Sahib Ji. ${data.count.toLocaleString("en-GB")} of them have a written meaning so far.` : `${data.count.toLocaleString("en-GB")} words from Sri Guru Granth Sahib Ji.`} The meanings were written with AI help. A word that a person has checked says so on its page.`, `ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਦੇ ${data.count.toLocaleString("en-GB")} ਸ਼ਬਦ। ਅਰਥ AI ਦੀ ਮਦਦ ਨਾਲ ਲਿਖੇ ਗਏ ਹਨ।`)} <Link className="wd-link" href="/dictionary?word=simran">{t("Study notes on 24 key words", "24 ਮੁੱਖ ਸ਼ਬਦਾਂ ਦੇ ਨੋਟ")}</Link></p>
        </>
      )}
    </>
  );
}

/** Every word that a search found, as a wall of cards. */
export function WordsFound({ q, found }: { q: string; found: Found }) {
  const t = useWordsText(), n = found.hits.length;
  return (
    <section aria-labelledby="found-title">
      <div className="dr-head"><h1 id="found-title">{t(`Words for “${q}”`, `“${q}” ਲਈ ਸ਼ਬਦ`)}</h1><p className="dr-muted">{found.total > n ? t(`The first ${n} of ${found.total.toLocaleString("en-GB")} words`, `${found.total.toLocaleString("en-GB")} ਵਿੱਚੋਂ ਪਹਿਲੇ ${n}`) : t(many(n, "word"), `${n} ਸ਼ਬਦ`)}</p></div>
      {n ? <ul className="wd-wall">{found.hits.map((h) => <li key={h.w}><Link href={wordHref(h.w)} prefetch={false}><FoundCard h={h} /></Link></li>)}</ul> : <p>{t("No word found. Try fewer letters.", "ਕੋਈ ਸ਼ਬਦ ਨਹੀਂ ਮਿਲਿਆ। ਘੱਟ ਅੱਖਰ ਲਿਖੋ।")}</p>}
      {found.total > n && <p className="dr-small dr-end">{t("Add a letter to your search to narrow it.", "ਘੱਟ ਸ਼ਬਦ ਵੇਖਣ ਲਈ ਇੱਕ ਹੋਰ ਅੱਖਰ ਲਿਖੋ।")}</p>}
    </section>
  );
}
