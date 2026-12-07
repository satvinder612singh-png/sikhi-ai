import type { Metadata } from "next";
import { KnowledgeGraphLazy } from "@/components/knowledge/knowledge-graph-lazy";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Sikh Knowledge Graph — Connected Heritage & Scholarship | Learn Sikhi",
  description:
    "Explore referenced relationships connecting Guru Sahibaan, Sikh historical personalities, events, Gurdwaras, Granths, academic publications, Gurbani vocabulary, and exhibitions.",
};

export default function KnowledgeGraphPage() {
  return <KnowledgeGraphLazy />;
}
