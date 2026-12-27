import { notFound } from "next/navigation";
import { WordsHome } from "@/components/words/home";
import { LETTERS } from "@/lib/words/gurmukhi";
import { home, letterWords, mayOpen } from "@/lib/words/store";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const who = await mayOpen();
  if (!who) notFound();
  const { letter, page } = await searchParams, chosen = LETTERS.find(([id]) => id === letter)?.[0] ?? null;
  return <WordsHome data={await home(who)} letter={chosen} list={chosen ? await letterWords(who, chosen, Math.max(0, (Number(page) || 1) - 1)) : null} />;
}
