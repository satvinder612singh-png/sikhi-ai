import type { Metadata } from "next";
import { GurmukhiAcademy } from "@/components/gurmukhi/gurmukhi-academy";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Gurmukhi Learning Academy — Alphabet, Tracing & Reading",
  description:
    "Learn Painti Akhar (35 Gurmukhi letters), Laga Matra vowel signs, interactive canvas tracing, vocabulary, and reading comprehension without needing an account.",
};

export default function GurmukhiAcademyPage() {
  return <GurmukhiAcademy />;
}
