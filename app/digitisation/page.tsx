import type { Metadata } from "next";
import { DigitisationStudioLazy } from "@/components/digitisation/digitisation-studio-lazy";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Manuscript Digitisation Studio — Gurmukhi Transcription | Learn Sikhi",
  description:
    "Side-by-side Sikh manuscript inspection, local rotation/crop/zoom controls, manual Gurmukhi transcription, optional opt-in client-side OCR, annotations, revisions, and TXT/JSON export.",
};

export default function DigitisationPage() {
  return <DigitisationStudioLazy />;
}
