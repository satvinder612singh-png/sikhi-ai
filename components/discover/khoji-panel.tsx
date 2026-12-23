"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

/** The way into Khoji from the homepage. Learn lists it under “Start here”. */
export function KhojiPanel({ className = "" }: { className?: string }) {
  const pa = useLocale().locale === "pa";
  return (
    <Link href="/khoji" className={`discover-focus-ring group relative isolate flex flex-wrap items-center justify-between gap-x-8 gap-y-3 overflow-hidden rounded-3xl bg-[#141a3f] px-5 py-5 text-[#fdf8ec] sm:px-8 sm:py-6 ${className}`}>
      <svg aria-hidden viewBox="0 0 420 200" preserveAspectRatio="xMidYMid slice" className="absolute bottom-0 right-0 -z-10 h-[46%] w-[46%] opacity-90 [mask-image:linear-gradient(to_right,transparent,black_45%)] sm:inset-y-0 sm:right-[7%] sm:h-full sm:w-[40%]">
        <g fill="none" stroke="#f0b64a" strokeOpacity=".38">{[34, 66, 100, 138, 180].map((r) => <ellipse key={r} cx="235" cy="100" rx={r * 1.35} ry={r * 0.72} />)}</g>
        <g stroke="#f0b64a" strokeOpacity=".7" strokeWidth="1.4"><path d="M235 100 145 58M235 100 330 52M235 100 366 128M235 100 160 150M235 100 262 172" /><path d="M235 100 92 112" strokeDasharray="5 5" /></g>
        <circle cx="235" cy="100" r="17" fill="#f0b64a" />
        {[[145, 58, "#bfe3d6"], [330, 52, "#cfc0ff"], [366, 128, "#f7c5a8"], [160, 150, "#bcd0ff"], [262, 172, "#f5b9cf"], [92, 112, "#bfe3d6"]].map(([x, y, c]) => <circle key={`${x}`} cx={x} cy={y} r="8" fill={String(c)} />)}
      </svg>
      <span className="max-w-xl sm:max-w-[21rem] md:max-w-[27rem] xl:max-w-xl">
        <span className="block font-serif text-2xl font-semibold leading-tight sm:text-[1.75rem]">{pa ? "ਖੋਜੀ: ਸਿੱਖੀ ਦਾ ਜੀਵੰਤ ਇਤਿਹਾਸ" : "Khoji: The Living History of Sikhi"}</span>
        <span className="mt-1 block text-[0.95rem] leading-relaxed text-[#e4e1ee]">{pa ? "ਗੁਰੂ ਨਾਨਕ ਦੇਵ ਜੀ ਤੋਂ ਸ਼ੁਰੂ ਕਰੋ ਤੇ ਲੋਕਾਂ, ਅਸਥਾਨਾਂ ਤੇ ਘਟਨਾਵਾਂ ਨੂੰ ਨਕਸ਼ੇ ਤੇ ਸਮਾਂ-ਰੇਖਾ ਉੱਤੇ ਖੋਜੋ।" : "Start with Guru Nanak Dev Ji and follow the people, places and events on a map and a timeline."}</span>
      </span>
      <span className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#fdf8ec] px-5 text-[0.95rem] font-semibold text-[#141a3f]">{pa ? "ਖੋਜ ਸ਼ੁਰੂ ਕਰੋ" : "Start exploring"}<ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" /></span>
    </Link>
  );
}
