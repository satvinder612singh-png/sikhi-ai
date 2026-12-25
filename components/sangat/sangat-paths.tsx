"use client";

import Link from "next/link";
import { ArrowUpRight, BookOpen, MessagesSquare, Users } from "lucide-react";
import { useLocale } from "@/components/locale-provider";

const PATHS = [
  { href: "/qna", icon: MessagesSquare, en: "Questions & answers", pa: "ਸਵਾਲ ਪੁੱਛੋ", blurb: "Ask a question, or answer one from a source you trust." },
  { href: "/circles", icon: Users, en: "Study circles", pa: "ਅਧਿਐਨ ਗਰੁੱਪ", blurb: "Read and research in a small group." },
  { href: "/sikhstacks?view=discussions", icon: BookOpen, en: "Story discussions", pa: "ਵਿਚਾਰਾਂ", blurb: "Join the conversation under published essays." },
];

/** The Sangat page while the Lounge is archived: the research parts of the community. */
export function SangatPaths() {
  const { locale } = useLocale();
  const pa = locale === "pa";
  return (
    <ul className="grid gap-4 sm:grid-cols-3">
      {PATHS.map(({ href, icon: Icon, ...path }) => (
        <li key={href}>
          <Link
            href={href}
            style={{ backgroundColor: "var(--card-bg)", borderColor: "var(--card-border)" }}
            className="flex h-full flex-col gap-2 rounded-2xl border p-5 transition-colors hover:border-[var(--accent-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <span className="flex items-center justify-between" style={{ color: "var(--accent-text)" }}>
              <Icon aria-hidden size={20} />
              <ArrowUpRight aria-hidden size={16} />
            </span>
            <span className="font-serif text-xl font-semibold">{pa ? path.pa : path.en}</span>
            {!pa && <span className="text-sm leading-relaxed" style={{ color: "var(--theme-text-muted)" }}>{path.blurb}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
