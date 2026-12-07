import type { Metadata } from "next";
import { SangatStudyCircles } from "@/components/circles/sangat-study-circles";

export const metadata: Metadata = {
  title: "Sangat Study Circles | Learn Sikhi",
  description:
    "Moderated Sikh study circles for Gurbani, Nitnem, Sikh history, Gurmukhi, Granths, university societies, and Raag Kirtan.",
};

export const revalidate = 300;

export default function CirclesPage() {
  return <SangatStudyCircles />;
}
