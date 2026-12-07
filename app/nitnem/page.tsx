import type { Metadata } from "next";
import { NitnemSanctuary } from "@/components/nitnem/nitnem-sanctuary";

export const metadata: Metadata = {
  title: "Personal Nitnem Sanctuary | Learn Sikhi",
  description:
    "Distraction-free daily Nitnem Gurbani reader using verified BaniDB sources, Pad Chhed and Larivaar views, translations, and private Personal Workspace continuity.",
};

export const revalidate = 300;

export default function NitnemPage() {
  return <NitnemSanctuary />;
}
