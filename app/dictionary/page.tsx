import "./dictionary.css";
import type { Metadata } from "next";
import { GurbaniDictionaryExplorer } from "@/components/dictionary/gurbani-dictionary-explorer";

export const metadata: Metadata = {
  title: "Gurbani Dictionary & Vocabulary | Learn Sikhi",
  description:
    "Explore Sikh vocabulary in Gurmukhi and English, compare spellings, read the referenced Angs and save words to your personal vocabulary.",
};

export const revalidate = 300;

export default function DictionaryPage() {
  return <GurbaniDictionaryExplorer />;
}
