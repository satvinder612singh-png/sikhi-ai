"use client";

import Link from "next/link";
import { ArrowRight, BookOpenText, Images, Languages, Map, MessagesSquare, Search, type LucideIcon } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

type Way = { href: string; icon: LucideIcon; tone: "marigold" | "lilac" | "sage"; en: [string, string]; pa: [string, string] };
/** The six things a new visitor can do here, each said in plain words, each leading to its own page. */
export const WAYS: Way[] = [
  { href: "/khoji", icon: Map, tone: "marigold", en: ["Learn Sikh history", "Follow the life of Guru Nanak Dev Ji on a map and a timeline."], pa: ["ਸਿੱਖ ਇਤਿਹਾਸ ਸਿੱਖੋ", "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਦਾ ਜੀਵਨ ਨਕਸ਼ੇ ਤੇ ਸਮਾਂ-ਰੇਖਾ ਉੱਤੇ ਵੇਖੋ।"] },
  { href: "/dictionary", icon: Search, tone: "lilac", en: ["Look up a word", "Find what a word in Gurbani means, in simple English and Punjabi."], pa: ["ਸ਼ਬਦ ਲੱਭੋ", "ਗੁਰਬਾਣੀ ਦੇ ਸ਼ਬਦ ਦਾ ਅਰਥ ਸੌਖੀ ਅੰਗਰੇਜ਼ੀ ਤੇ ਪੰਜਾਬੀ ਵਿੱਚ ਪੜ੍ਹੋ।"] },
  { href: "/gurmukhi", icon: Languages, tone: "sage", en: ["Learn to read Gurmukhi", "Start with the letters. See, hear and practise each one."], pa: ["ਗੁਰਮੁਖੀ ਪੜ੍ਹਨੀ ਸਿੱਖੋ", "ਅੱਖਰਾਂ ਤੋਂ ਸ਼ੁਰੂ ਕਰੋ ਤੇ ਅਭਿਆਸ ਕਰੋ।"] },
  { href: "/sikhstacks", icon: BookOpenText, tone: "sage", en: ["Read articles and research", "SikhStacks has stories and studies, with their sources."], pa: ["ਲੇਖ ਤੇ ਖੋਜ ਪੜ੍ਹੋ", "ਸਿੱਖਸਟੈਕਸ ਉੱਤੇ ਲੇਖ ਤੇ ਖੋਜ, ਸਰੋਤਾਂ ਸਮੇਤ।"] },
  { href: "/sikhinterest", icon: Images, tone: "marigold", en: ["See Sikh art", "SikhInterest shows paintings and manuscripts, with credits."], pa: ["ਸਿੱਖ ਕਲਾ ਵੇਖੋ", "ਸਿੱਖ-ਇੰਟਰਸਟ ਉੱਤੇ ਚਿੱਤਰ ਤੇ ਹੱਥ-ਲਿਖਤਾਂ ਵੇਖੋ।"] },
  { href: "/qna", icon: MessagesSquare, tone: "lilac", en: ["Ask a question", "Ask the Sangat anything about Sikhi, or read earlier answers."], pa: ["ਸਵਾਲ ਪੁੱਛੋ", "ਸੰਗਤ ਤੋਂ ਸਿੱਖੀ ਬਾਰੇ ਪੁੱਛੋ, ਜਾਂ ਪਹਿਲੇ ਜਵਾਬ ਪੜ੍ਹੋ।"] },
];

export function StartHere() {
  const pa = useLocale().locale === "pa";
  return (
    <nav aria-label={pa ? "ਇੱਥੋਂ ਸ਼ੁਰੂ ਕਰੋ" : "Start here"} className="dp-ways">
      {WAYS.map(({ href, icon: Icon, tone, en, pa: p }) => {
        const [title, line] = pa ? p : en;
        return <Link key={href} href={href} lang={pa ? "pa" : undefined} className={`discover-focus-ring ${pa ? "font-gurmukhi" : ""}`}><i data-tone={tone} aria-hidden="true"><Icon /></i><span><b>{title}</b><small>{line}</small></span><ArrowRight aria-hidden="true" className="dp-go" /></Link>;
      })}
    </nav>
  );
}
