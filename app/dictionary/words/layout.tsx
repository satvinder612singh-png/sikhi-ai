import "../dictionary.css";
import "../words.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WordsShell } from "@/components/words/shell";
import { mayOpen, readSettings, whoAsks } from "@/lib/words/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sikh Dictionary | Learn Sikhi", robots: { index: false, follow: false } };

export default async function WordsLayout({ children }: { children: React.ReactNode }) {
  // The Founder also gets in before the first upload, to reach the settings page.
  const who = (await mayOpen()) ?? (await whoAsks());
  const s = await readSettings();
  if (!(s.live && s.file) && !who.editor) notFound();
  return <WordsShell live={s.live && Boolean(s.file)} founder={who.founder}>{children}</WordsShell>;
}
