import type { CmsBlock } from "@/lib/cms-pages";

/** Ready-made sections a Founder can add anywhere on a page. All content is plain editable text. */
export type CmsSectionTemplateId = "text" | "cards" | "callout" | "cta" | "list" | "faq";

export const SECTION_TEMPLATES: { id: CmsSectionTemplateId; label: string; hint: string }[] = [
  { id: "text", label: "Heading and text", hint: "A heading with a paragraph beneath it." },
  { id: "cards", label: "Three cards", hint: "Three linked cards in a row." },
  { id: "callout", label: "Highlighted note", hint: "A calm boxed message or announcement." },
  { id: "cta", label: "Call to action", hint: "A short message with a button." },
  { id: "list", label: "Bulleted list", hint: "A heading with a simple list." },
  { id: "faq", label: "Questions and answers", hint: "Two sample questions with answers." },
];

export function buildSectionTemplate(id: CmsSectionTemplateId): { label: string; blocks: CmsBlock[] } {
  switch (id) {
    case "cards":
      return { label: "Three cards", blocks: [
        { id: "b1", type: "heading", level: 2, text: "Section heading" },
        { id: "b2", type: "cards", cards: [1, 2, 3].map((n) => ({ title: `Card ${n} title`, text: "Describe this card in a sentence or two.", href: "", imageUrl: "" })) },
      ] };
    case "callout":
      return { label: "Highlighted note", blocks: [{ id: "b1", type: "callout", tone: "calm", text: "Write a short note or announcement here." }] };
    case "cta":
      return { label: "Call to action", blocks: [
        { id: "b1", type: "heading", level: 2, text: "Ready to begin?" },
        { id: "b2", type: "paragraph", text: "Invite visitors to take the next step." },
        { id: "b3", type: "button", text: "Get started", href: "/learn" },
      ] };
    case "list":
      return { label: "Bulleted list", blocks: [
        { id: "b1", type: "heading", level: 2, text: "List heading" },
        { id: "b2", type: "list", items: ["First point", "Second point", "Third point"] },
      ] };
    case "faq":
      return { label: "Questions and answers", blocks: [
        { id: "b1", type: "heading", level: 2, text: "Questions and answers" },
        { id: "b2", type: "heading", level: 3, text: "First question?" },
        { id: "b3", type: "paragraph", text: "Answer to the first question." },
        { id: "b4", type: "heading", level: 3, text: "Second question?" },
        { id: "b5", type: "paragraph", text: "Answer to the second question." },
      ] };
    default:
      return { label: "Heading and text", blocks: [
        { id: "b1", type: "heading", level: 2, text: "Section heading" },
        { id: "b2", type: "paragraph", text: "Click here to write your own text." },
      ] };
  }
}
