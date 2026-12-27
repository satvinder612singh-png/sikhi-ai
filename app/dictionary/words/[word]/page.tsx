import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WordPage } from "@/components/words/word";
import { mayOpen, readSettings, wordView } from "@/lib/words/store";

type Props = { params: Promise<{ word: string }> };
const named = async (params: Props["params"]) => { try { return decodeURIComponent((await params).word); } catch { return ""; } };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return (await mayOpen()) ? { title: `${await named(params)} | Sikh Dictionary | Learn Sikhi` } : {};
}
export default async function Page({ params }: Props) {
  const who = await mayOpen();
  if (!who) notFound();
  const view = await wordView(who, await named(params));
  if (!view) notFound();
  return <WordPage key={view.w} first={view} editor={who.editor} scholarsShown={(await readSettings()).scholars} />;
}
