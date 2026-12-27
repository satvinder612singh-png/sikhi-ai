import "./dictionary.css";
import "./words.css";
import type { Metadata } from "next";
import { GurbaniDictionaryExplorer } from "@/components/dictionary/gurbani-dictionary-explorer";
import { WordsHome } from "@/components/words/home";
import { WordsShell } from "@/components/words/shell";
import { home, isLive, whoAsks } from "@/lib/words/store";

export const metadata: Metadata = {
  title: "Gurbani Dictionary & Vocabulary | Learn Sikhi",
  description:
    "Explore Sikh vocabulary in Gurmukhi and English, compare spellings, read the referenced Angs and save words to your personal vocabulary.",
};

/** The new dictionary once the Founder shows it. Links to the earlier study notes (?word=…) always open the notes. */
export default async function DictionaryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await searchParams).word && (await isLive())) {
    const who = await whoAsks(), data = await home(who).catch(() => null);
    if (data) return <WordsShell live founder={who.founder}><WordsHome data={data} letter={null} list={null} /></WordsShell>;
  }
  return <GurbaniDictionaryExplorer />;
}
