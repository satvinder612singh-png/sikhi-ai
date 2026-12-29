import "server-only";

import { createHash } from "node:crypto";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import { entryPage, Refused, saveEdit } from "@/lib/gurus/store";
import { firstText } from "@/lib/knowledge/reader-props";
import { keepsGurmukhi } from "./ease";
import { built, detail, forgetOne, tells, TEXTS, write } from "./store";
import { canRead } from "./story";
import type { Node } from "./types";

/**
 * Writing on the pages of Khoji, one paragraph at a time. The Founder decides what visitors read. A person with the
 * scholar role can write and send, and nothing of theirs is shown until the Founder uses it. The first text and every
 * version after it are kept.
 */
const DRAFTS = "khoji_one_drafts", MOST = 150_000;
const db = () => { const { db: d, error } = getSafeAdminDb(); if (!d) throw new Error(error ?? "The database is not available."); return d; };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export type Writer = { founder: boolean; uid: string; name: string };
export async function writerOf(req: Request): Promise<Writer | null> {
  try { const a = await getVerifiedUserWithRole(req); if (!a.user || a.isRestricted || (!a.isAdmin && !a.isScholar)) return null; return { founder: a.isAdmin, uid: a.user.id, name: a.isAdmin ? "Founder" : "" }; } catch { return null; }
}
/** The name a scholar chose on their own profile. It is asked for only when something is kept. */
async function nameOf(w: Writer): Promise<string> { if (w.name) return w.name; try { const p = (await db().collection("profiles").doc(w.uid).get()).data() as Record<string, unknown> | undefined; return String(p?.display_name ?? p?.full_name ?? p?.name ?? "").replace(/\s+/g, " ").trim().slice(0, 80) || "A scholar"; } catch { return "A scholar"; } }
type Now = { node: Node; text: string; first: string; /** What the page shows today where the record has no text of its own. */ seed: string; guru: string | null };
async function now(w: Writer, id0: string): Promise<Now> {
  const b = await built(w.founder), id = b.net.was[id0] ?? id0, node = b.net.nodes.find((n) => n.id === id); if (!node) throw new Refused("That page is not here.");
  if (node.kind === "chapter") {
    const doc = b.input.data.documents.find((d) => `doc-${d.slug}` === id && !d.isAudit && !d.registerOnly); if (doc) { const first = firstText(doc.fullMarkdown); return { node, first, text: b.input.own?.get(id) ?? first, seed: "", guru: null }; }
    const e = b.input.entries.find((x) => x.e.id === id)?.e, page = e && (await entryPage(true, e.guru, id)); if (!e?.text || !page) throw new Refused("This chapter cannot be changed here.");
    return { node, first: page.entry.original?.text ?? e.text, text: page.entry.text ?? e.text, seed: "", guru: e.guru };
  }
  if (!canRead({ kind: node.kind })) throw new Refused("This record cannot be changed here.");
  const d = await detail(w.founder, id), said = (await tells(w.founder, id)) ?? [], story = said.filter((t) => t.story), lead = node.sum ?? (node.alt ?? []).find((a) => a.length > 40) ?? "";
  return { node, first: "", text: d?.text ?? "", seed: [lead, ...(story.length ? story : said.slice(0, 1)).map((t) => t.text)].filter(Boolean).join("\n\n"), guru: null };
}
type Draft = { id: string; label: string; uid: string; name: string; text: string; base: string; at: string; state: "draft" | "sent" | "used" | "declined"; note?: string; answer?: string };
const draftKey = (id: string, uid: string) => sha(`${id}|${uid}`).slice(0, 32);
const sentOnes = async (): Promise<(Draft & { key: string })[]> => (await db().collection(DRAFTS).where("state", "==", "sent").get()).docs.map((d) => ({ ...(d.data() as Draft), key: d.id })).sort((a, b) => b.at.localeCompare(a.at));

export async function readText(w: Writer, id0: string) {
  const n = await now(w, id0), id = n.node.id, [own, sent, old] = await Promise.all([db().collection(DRAFTS).doc(draftKey(id, w.uid)).get(), w.founder ? sentOnes() : [], w.founder ? db().collection(TEXTS).where("id", "==", id).get() : null]), d = own.exists ? (own.data() as Draft) : null;
  return {
    id, label: n.node.label, may: w.founder ? "founder" : "scholar", text: n.text, base: sha(n.text), seed: n.seed, changed: n.text !== n.first,
    draft: d && ["draft", "sent", "declined"].includes(d.state) ? { text: d.text, at: d.at, state: d.state, stale: d.base !== sha(n.text), ...(d.answer ? { answer: d.answer } : {}) } : null,
    sent: sent.filter((s) => s.id === id && s.uid !== w.uid).map((s) => ({ key: s.key, name: s.name, at: s.at, text: s.text, note: s.note ?? "", stale: s.base !== sha(n.text) })),
    old: (old?.docs ?? []).map((x) => ({ v: x.id, at: String((x.data() as { at: string }).at), name: String((x.data() as { name?: string }).name ?? "") })).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40),
  };
}
export async function readOld(w: Writer, id0: string, v: string): Promise<string> { if (!w.founder) throw new Refused("Only the Founder can do this."); const n = await now(w, id0); if (v === "first") return n.first; const t = await db().collection(TEXTS).doc(v.replace(/[^a-z0-9-]/g, "").slice(0, 60) || "none").get(), d = t.data() as { id: string; text: string } | undefined; if (!t.exists || d?.id !== n.node.id) throw new Refused("That version is not here."); return d.text; }
export async function sentTexts(w: Writer) { return w.founder ? (await sentOnes()).map(({ id, label, name, at, note }) => ({ id, label, name, at, note: note ?? "" })) : []; }

export type Write = { do: "save" | "draft" | "send" | "forget" | "decline" | "first"; id: string; text?: string; base?: string; note?: string; /** The sent text that this answers. */ from?: string };
const words = (x: unknown, n: number) => (typeof x === "string" ? x.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n) : "");
export async function writeText(w: Writer, s: Write): Promise<{ say: string }> {
  const n = await now(w, String(s.id ?? "").slice(0, 160)), id = n.node.id, at = new Date().toISOString(), mine = db().collection(DRAFTS).doc(draftKey(id, w.uid));
  if (s.do === "forget") { await mine.delete(); return { say: "Your draft is gone. The page is as it was." }; }
  if (s.do === "decline") { if (!w.founder) throw new Refused("Only the Founder can do this."); await answer(id, s.from, "declined", words(s.note, 400)); return { say: "Set aside. The writer can see your answer. Nothing changed on the page." }; }
  let text = s.do === "first" ? n.first : typeof s.text === "string" ? s.text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f]/g, "") : null;
  if (text === null) throw new Refused("Write some words first."); if (text.length > MOST) throw new Refused("This page is too long now. Move a part of it to another page."); if (!text.trim()) text = "";
  if (!text && n.node.kind === "chapter") throw new Refused("A chapter cannot be empty.");
  if (s.do !== "first" && (!keepsGurmukhi(n.first, text) || !keepsGurmukhi(n.text, text))) throw new Refused("Some Punjabi letters that were on this page are missing or changed. Gurbani and Punjabi words that are already here stay as they are. You can add new words around them.");
  if (s.do === "draft" || s.do === "send") {
    if (text === n.text) throw new Refused("Nothing was changed yet.");
    const d: Draft = { id, label: n.node.label, uid: w.uid, name: await nameOf(w), text, base: s.base === sha(n.text) ? s.base : String(s.base ?? "").slice(0, 64), at, state: s.do === "send" ? "sent" : "draft", ...(words(s.note, 400) ? { note: words(s.note, 400) } : {}) };
    await mine.set(d); return { say: s.do === "send" ? "Sent to the Founder. The page changes only if they use it." : "Kept as your draft. Only you can see it." };
  }
  if (!["save", "first"].includes(s.do)) throw new Refused("That is not a step."); if (!w.founder) throw new Refused("Only the Founder can change what visitors read. You can send your text instead.");
  if (s.base !== sha(n.text)) throw new Refused("This page was changed in another window since you opened it. Keep your text as a draft, then open the page again.");
  if (text === n.text) throw new Refused("Nothing was changed yet.");
  // The version that is on the page now is kept before the new one takes its place.
  const keep = async (t: string, when: string, name: string) => { const v = `${when.replace(/[^0-9]/g, "")}-${sha(id + t).slice(0, 10)}`; await db().collection(TEXTS).doc(v).set({ id, text: t, at: when, name }); return v; };
  if (n.text && n.text !== n.first && (await db().collection(TEXTS).where("id", "==", id).get()).empty) await keep(n.text, new Date(Date.parse(at) - 1000).toISOString(), "Earlier version");
  const v = text === n.first ? null : await keep(text, at, w.name);
  if (n.guru) { await saveEdit(true, id, { text: v ? text : null }, true); forgetOne(); }
  else await write(`${v ? "Wrote on" : "Put back the first text of"} ${n.node.label}`, (k) => { const t = { ...k.texts }; if (v) t[id] = v; else delete t[id]; k.texts = t; });
  await mine.delete(); if (s.from) await answer(id, s.from, "used", ""); return { say: s.do === "first" ? "The first text is back on the page." : n.node.priv || n.node.hid ? "Saved. This page is private, so only you can see it." : "Saved. Visitors read the new text now." };
}
async function answer(id: string, key: string | undefined, state: "used" | "declined", say: string): Promise<void> { const ref = db().collection(DRAFTS).doc(String(key ?? "").replace(/[^a-f0-9]/g, "") || "none"), d = await ref.get(); if (!d.exists || (d.data() as Draft).id !== id) throw new Refused("That text is not here any more."); await ref.set({ state, ...(say ? { answer: say } : {}) }, { merge: true }); }
