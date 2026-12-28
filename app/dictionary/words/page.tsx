import { notFound } from "next/navigation";
import { WordsFound, WordsHome } from "@/components/words/home";
import { LETTERS } from "@/lib/words/gurmukhi";
import { home, letterWords, mayOpen, search } from "@/lib/words/store";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const who = await mayOpen();
  if (!who) notFound();
  const { letter, page, q, every } = await searchParams;
  if (typeof q === "string" && q.trim()) return <WordsFound q={q.trim().slice(0, 80)} found={await search(who, q, 60)} />;
  const chosen = LETTERS.find(([id]) => id === letter)?.[0] ?? null;
  return <WordsHome data={await home(who)} letter={chosen} list={chosen ? await letterWords(who, chosen, Math.max(0, (Number(page) || 1) - 1), every === "1") : null} />;
}
