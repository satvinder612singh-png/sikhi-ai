import "../dictionary/dictionary.css";
import "../dictionary/words.css";
import "./gurus.css";
import type { Metadata } from "next";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "The Gurus | Learn Sikhi", robots: { index: false, follow: false } };

export default function GurusLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen flex flex-col"><Header solid /><main className="dictionary-study dr gr flex-1"><div className="word-study" data-cms-locked="gurbani">{children}</div></main><Footer /></div>;
}
