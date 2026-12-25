"use client";

import { CollectionForm } from "@/components/cms/collection-form";
import { SidePanel } from "@/components/cms/side-panel";
import type { Collection, CollectionField, RecordValue } from "@/lib/collections";
import { LEARNING_DIFFICULTIES, type LearningItem, type LearningKind } from "@/lib/learning-content";
import "./founder.css";
import "@/components/cms/edit.css";

const KINDS: [LearningKind, string][] = [["quiz", "Quiz question"], ["flashcard", "Flashcard"], ["lesson", "Lesson"], ["faq", "Common question"], ["timeline", "Timeline entry"], ["daily", "Question of the day"]];
const text = (key: string, label: string): CollectionField => ({ key, label, kind: "text", required: true });
const asks = (kind: LearningKind) => kind === "quiz" || kind === "daily";
const fieldsFor = (kind: LearningKind): CollectionField[] => [
  ...(asks(kind) ? [text("question", "Question"), { key: "options", label: "Answers to choose from", kind: "lines", required: true, help: "One on each line, from two to six." } as CollectionField, { key: "right", label: "Which line is the right answer?", kind: "number", required: true, help: "1 for the first line, 2 for the second, and so on." } as CollectionField, text("explanation", "Explanation shown afterwards")]
    : kind === "flashcard" ? [text("front", "Front"), text("back", "Back")] : [{ key: "title", label: kind === "faq" ? "Question" : "Title", kind: "line", required: true } as CollectionField, text("body", kind === "faq" ? "Answer" : "Text")]),
  { key: "category", label: "Topic", kind: "line", required: true }, { key: "difficulty", label: "Level", kind: "choice", options: LEARNING_DIFFICULTIES.map((d) => [d, d[0].toUpperCase() + d.slice(1)]) }, { key: "language", label: "Language", kind: "choice", options: [["en", "English"], ["pa", "Punjabi"]] },
  { key: "sources", label: "Sources", kind: "pairs", required: true, help: "At least one, with a full web address.", columns: [{ key: "title", label: "Title" }, { key: "url", label: "Address (https://…)" }, { key: "supports", label: "What it supports" }, { key: "accessed", label: "Date you read it" }] },
];
const today = () => new Date().toISOString().slice(0, 10);

/** Writes or changes one question, card or lesson. It is always saved for review and never put online by itself. */
export function LearningForm({ item, onSave, onClose }: { item: LearningItem | LearningKind; onSave: (values: Record<string, unknown>) => void; onClose: () => void }) {
  const old = typeof item === "string" ? null : item, kind = old?.kind ?? (item as LearningKind);
  const collection: Collection = { id: "learning", label: "Learning", one: "item", page: "/learn", title: "title", fields: fieldsFor(kind), canAdd: true };
  const entry = { ...(old ?? { difficulty: "beginner", language: "en", sources: [{ title: "", url: "", supports: "", accessed: today() }] }), id: old?.id ?? "new", right: old?.correctIndex === undefined ? "" : old.correctIndex + 1 };
  const save = (values: Record<string, RecordValue | undefined>) => {
    const { right, ...rest } = values as Record<string, unknown>;
    onSave({ ...(old ? {} : { difficulty: "beginner", language: "en" }), ...rest, ...(right === undefined ? {} : { correctIndex: Number(right) - 1 }) });
  };
  return (
    <SidePanel title={`${old ? "Edit" : "New"} ${KINDS.find(([k]) => k === kind)![1].toLowerCase()}`} onClose={onClose}>
      <p className="fa-quiet">{old?.published ? "Saving takes it off the website until you check its sources and approve it again." : "It is saved for review. Learners see it only after you approve it."}{old?.gurbaniQuotes?.length ? " The Gurbani it quotes is not changed here, and will need your check again." : ""}</p>
      <CollectionForm collection={collection} entry={entry} onSave={save} onCancel={onClose} />
    </SidePanel>
  );
}
export function NewLearningItem({ onPick }: { onPick: (kind: LearningKind) => void }) {
  return <label className="fa fa-new"><span className="sr-only">Add something new</span><select value="" onChange={(e) => e.target.value && onPick(e.target.value as LearningKind)}><option value="">Add something new…</option>{KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>;
}
