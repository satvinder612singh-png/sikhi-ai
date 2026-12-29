import type { Metadata } from "next";
import { MyHighlights } from "@/components/reading/my-highlights";

export const metadata: Metadata = { title: "My highlights", description: "The words you marked while reading.", robots: { index: false, follow: false } };
export default function HighlightsPage() { return <MyHighlights />; }
