import { GURBANI_DICTIONARY_ENTRIES } from "@/lib/gurbani-dictionary";
import { STUDY_NAMES } from "@/lib/dictionary-search";
import type { StudyNote } from "./types";

/** The website's earlier study notes on 24 key words. They were always public, and each one now sits on its word's page. */
const NOTES = new Map(GURBANI_DICTIONARY_ENTRIES.map((e): [string, StudyNote] => [e.gurmukhi.normalize("NFC"), { slug: e.id.replace(/^dict-/, ""), r: e.transliteration, en: e.englishShort, pa: e.punjabiShort, about: e.contextualGurbaniMeaning }]));
export const noteFor = (word: string) => NOTES.get(word) ?? null;
/** Everyday spellings such as hukam, simran or sangat, and the word each one stands for. */
const NAMES = new Map(GURBANI_DICTIONARY_ENTRIES.flatMap((e) => (STUDY_NAMES[e.id] ?? []).map((n): [string, string] => [n.normalize("NFC").toLowerCase(), e.gurmukhi.normalize("NFC")])));
export const namedWord = (q: string) => NAMES.get(q) ?? null;
