import type { Metadata } from "next";
import { ResearchDesk } from "@/components/desk/desk";
import { FounderGate } from "@/components/founder/gate";

export const metadata: Metadata = { title: "My Research Desk", robots: { index: false, follow: false } };
/** The Founder's private workspace. The page itself holds nothing; every request is checked on the server. */
export default function ResearchDeskPage() { return <FounderGate><ResearchDesk /></FounderGate>; }
