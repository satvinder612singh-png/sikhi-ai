import type { Metadata } from "next";
import { GurbaniDictionaryExplorer } from "@/components/dictionary/gurbani-dictionary-explorer";

export const metadata: Metadata = {
  title: "Gurbani Dictionary & Vocabulary | Learn Sikhi",
  description:
    "Explore referenced Gurbani vocabulary grounded in Bhai Kahn Singh Nabha's Mahan Kosh and Prof. Sahib Singh's Gurbani grammar, with private Personal Workspace saving.",
};

export const revalidate = 300;

export default function DictionaryPage() {
  return <GurbaniDictionaryExplorer />;
}
