"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen, MessagesSquare, Search } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { studyPaths } from "@/lib/dictionary-passages";

export function KhojPaths({ section }: { section: "learn" | "sangat" | "research" }) {
  const { locale } = useLocale();
  const pa = locale === "pa";
  if (section === "learn") return (
    <aside className="khoj-paths" aria-label="Khoj">
      <h2><Search aria-hidden size={19} />{pa ? "ਖੋਜ" : "Khoj · Explore a word"}</h2>
      <p>{pa ? "ਸ਼ਬਦ ਚੁਣੋ ਤੇ ਵੱਖ-ਵੱਖ ਅੰਗਾਂ ਉੱਤੇ ਪੜ੍ਹੋ।" : "Pick a word to compare its spellings and read it in context."}</p>
      <div>{studyPaths.map(({id, name, forms}) =>
        <Link key={id} href={"/dictionary?word=" + id.slice(5)}>
          <span lang="pa" className="font-gurmukhi">{forms[0]}</span>
          {!pa && name} <ArrowUpRight size={15} aria-hidden />
        </Link>)}</div>
    </aside>
  );
  if (section === "sangat") return (
    <div className="khoj-actions">
      <Link href="/qna?ask=1"><MessagesSquare aria-hidden size={16} />{pa ? "ਸਵਾਲ ਪੁੱਛੋ" : "Ask the Sangat"}</Link>
      <Link href="/circles">{pa ? "ਅਧਿਐਨ ਗਰੁੱਪ" : "Find a study circle"}<ArrowUpRight aria-hidden size={16} /></Link>
      <Link href="/sikhstacks?view=discussions">{pa ? "ਵਿਚਾਰਾਂ" : "Story discussions"}<ArrowUpRight aria-hidden size={16} /></Link>
    </div>
  );
  return (
    <div className="khoj-actions">
      <Link href="/dictionary"><BookOpen size={16} aria-hidden />{pa ? "ਸ਼ਬਦ ਕੋਸ਼" : "Look up a word"}</Link>
      <Link href="/khoji">{pa ? "ਖੋਜੀ ਇਤਿਹਾਸ" : "Khoji History"}<ArrowUpRight size={16} aria-hidden /></Link>
      <Link href="/history">{pa ? "ਇਤਿਹਾਸ ਸਮਾਂ-ਰੇਖਾ" : "History timeline"}<ArrowUpRight size={16} aria-hidden /></Link>
    </div>
  );
}
