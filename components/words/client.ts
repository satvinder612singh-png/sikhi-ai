"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { SAVED_VOCAB_STORAGE_KEY, readLocalSavedVocab } from "@/components/dictionary/word-explorer-drawer";
import { useLocale } from "@/components/locale-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import type { SavedVocabularyItem } from "@/lib/user-workspace";

export const ROOT = "/dictionary/words";
export const wordHref = (w: string) => `${ROOT}/${encodeURIComponent(w)}`;
export const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : more}`;
/** The page's words in the visitor's own language. */
export function useWordsText() { const { locale } = useLocale(); return useCallback((en: string, pa: string) => (locale === "pa" ? pa : en), [locale]); }

export async function api<T>(query: string, init?: { method: "PUT" | "POST" | "DELETE"; body?: BodyInit; type?: string; path?: string }, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`/api/dictionary${init?.path ?? ""}${query ? `?${query}` : ""}`, { cache: "no-store", signal, credentials: "include", method: init?.method ?? "GET", headers: { ...(await getFreshAuthHeaders()), ...(init?.body ? { "Content-Type": init.type ?? "application/json" } : {}) }, body: init?.body });
  const data = (await res.json().catch(() => null)) as ({ ok: boolean; error?: string } & T) | null;
  if (!data?.ok) throw new Error(data?.error ?? "That did not work. Try again.");
  return data;
}

let asked: { uid: string; answer: Promise<{ open: boolean; editor: boolean }> } | null = null;
/** Whether this person can open the new dictionary, and whether they may correct it. The server decides both. */
export function useDictionaryAccess() {
  const { user, authReady } = useAuth(), [state, setState] = useState({ open: false, editor: false }), uid = user?.id ?? "";
  useEffect(() => {
    if (!authReady) return;
    let live = true;
    if (asked?.uid !== uid) asked = { uid, answer: api<{ open: boolean; editor: boolean }>("open=1").catch(() => ({ open: false, editor: false })) };
    void asked.answer.then((x) => { if (live) setState({ open: x.open, editor: x.editor }); });
    return () => { live = false; };
  }, [authReady, uid]);
  return state;
}

/* Saved words are the same list the website already had: in the account when signed in, in this browser when not. */
let vocab: { uid: string; items: SavedVocabularyItem[] } | null = null;
const listeners = new Set<() => void>(), tell = () => listeners.forEach((f) => f());
export function useSavedWords() {
  const { user, authReady } = useAuth(), uid = user?.id ?? "", [, draw] = useState(0), [ready, setReady] = useState(false), [error, setError] = useState("");
  useEffect(() => { const f = () => draw((n) => n + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  useEffect(() => {
    if (!authReady) return;
    let live = true;
    void (async () => {
      if (vocab?.uid !== uid) {
        let items = readLocalSavedVocab();
        if (uid) { try { const r = await fetch("/api/workspace", { headers: await getFreshAuthHeaders(), cache: "no-store" }), d = (await r.json()) as { workspace?: { saved_vocabulary?: SavedVocabularyItem[] } }; if (!r.ok) throw new Error(); items = d.workspace?.saved_vocabulary ?? []; } catch { if (live) setError("Your saved words could not be loaded."); return; } }
        if (!live) return; vocab = { uid, items }; tell();
      }
      if (live) setReady(true);
    })();
    return () => { live = false; };
  }, [authReady, uid]);
  const items = vocab?.uid === uid ? vocab.items : [];
  const toggle = useCallback(async (w: { w: string; r: string; meaning: string; ang?: number }) => {
    if (vocab?.uid !== uid) return;
    const old = vocab.items, has = old.some((x) => x.gurmukhi === w.w), next = has ? old.filter((x) => x.gurmukhi !== w.w) : [{ id: `word-${Array.from(w.w, (c) => c.codePointAt(0)!.toString(16)).join("")}`.slice(0, 80), gurmukhi: w.w, transliteration: w.r, meaning: w.meaning.slice(0, 260), ...(w.ang ? { ang: w.ang } : {}), saved_at: new Date().toISOString() }, ...old].slice(0, 120);
    vocab = { uid, items: next }; setError(""); tell();
    try {
      if (!uid) window.localStorage.setItem(SAVED_VOCAB_STORAGE_KEY, JSON.stringify(next));
      else { const r = await fetch("/api/workspace", { method: "PATCH", headers: { ...(await getFreshAuthHeaders()), "Content-Type": "application/json" }, body: JSON.stringify({ saved_vocabulary: next }) }); if (!r.ok) throw new Error(); }
    } catch { vocab = { uid, items: old }; setError("The word could not be saved. Try again."); tell(); }
  }, [uid]);
  return { items, ready, error, has: (w: string) => items.some((x) => x.gurmukhi === w), toggle };
}

/* How well each card is known. Kept in this browser only. */
type Known = Record<string, { box: number; due: number }>;
export type Learning = { cards: Known; days: string[]; best: number; quizzes: number };
const KEY = "learnsikhi_words_learning_v1", EMPTY: Learning = { cards: {}, days: [], best: 0, quizzes: 0 }, WAIT = [0, 1, 3, 7, 21, 60];
const today = () => new Intl.DateTimeFormat("en-CA").format(new Date());
export function useLearning() {
  const [state, setState] = useState<Learning>(EMPTY);
  useEffect(() => { try { const x = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Learning | null; if (x?.cards) setState({ ...EMPTY, ...x }); } catch { /* starts empty */ } }, []);
  const save = useCallback((f: (s: Learning) => Learning) => setState((s) => { const n = f(s), d = today(), next = { ...n, days: n.days.includes(d) ? n.days : [...n.days, d].slice(-400) }; try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* this visit only */ } return next; }), []);
  return {
    state, due: (key: string) => (state.cards[key]?.due ?? 0) <= Date.now(),
    mark: (key: string, knew: boolean) => save((s) => { const box = knew ? Math.min((s.cards[key]?.box ?? 0) + 1, 5) : 0; return { ...s, cards: { ...s.cards, [key]: { box, due: knew ? Date.now() + WAIT[box] * 86_400_000 - 3_600_000 : 0 } } }; }),
    score: (right: number) => save((s) => ({ ...s, quizzes: s.quizzes + 1, best: Math.max(s.best, right) })),
    clear: () => { try { window.localStorage.removeItem(KEY); } catch { /* nothing kept */ } setState(EMPTY); },
  };
}
