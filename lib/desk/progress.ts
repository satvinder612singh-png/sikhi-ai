import "server-only";

import type { Firestore } from "firebase-admin/firestore";
import { everyRecord } from "@/lib/gurus/store";
import { guruBySlug } from "@/lib/khoji-one/curated";
import { network } from "@/lib/khoji-one/store";
import { answersOf, listItems, readLive } from "./store";
import { GURUS, type Item, type State } from "./types";

export type Batch = { b: string; /** Something is written for it. */ site: number; desk: number; /** The least finished step of its private chapters. */ step?: State; approved: boolean };
export type GuruProgress = { g: string; name: string; planned: number | null; batches: Batch[]; site: Record<string, number>; desk: Record<string, number>; states: Partial<Record<State, number>>; drafts: number; approvals: number };
/** How many batches the trackers of each finished foundation name. The Founder can write another number. */
const PLANNED: Record<string, number> = { "guru-nanak": 6, "guru-angad": 15, "guru-amar-das": 15 };
const STEP: State[] = ["draft", "progress", "completed", "verify", "review", "approved"], batchNo = (b?: string) => (b ? (/^\d+/.exec(b)?.[0].padStart(2, "0") ?? b) : "");

/** Counts, kept apart: what visitors can read, what is private, and what a person approved. A draft is never counted as checked. */
export async function progress(db: Firestore): Promise<{ gurus: GuruProgress[]; lists: { id: string; t: string; done: number }[] }> {
  const [{ items }, live, net, recs] = await Promise.all([listItems(db), readLive(db), network(true), everyRecord()]), mine = items.filter((i) => i.s !== "archived");
  const gurus = GURUS.map(([g, name]): GuruProgress => {
    const node = guruBySlug(g)?.id, open = net.nodes.filter((n) => !n.priv && !n.hid && node && (n.g ?? []).includes(node)), own = mine.filter((i) => i.g === g), rec = recs.list.filter((r) => guruBySlug(r.e.guru)?.id === node && node && !r.priv && !r.hid), site: Record<string, number> = {}, desk: Record<string, number> = {}, states: GuruProgress["states"] = {};
    for (const n of open) site[n.kind] = (site[n.kind] ?? 0) + 1; for (const r of rec) if (["question", "claim", "source"].includes(r.e.kind)) site[r.e.kind] = (site[r.e.kind] ?? 0) + 1;
    for (const i of own) { desk[i.kind] = (desk[i.kind] ?? 0) + 1; states[i.s] = (states[i.s] ?? 0) + 1; }
    const by = new Map<string, Batch>(), at = (b: string) => by.get(b) ?? by.set(b, { b, site: 0, desk: 0, approved: false }).get(b)!; for (const r of rec) if (r.e.kind === "chapter" && r.e.batch) at(batchNo(r.e.batch)).site += 1; const mineBy = new Map(own.map((i) => [i.id, i.b])); for (const n of open) if (n.kind === "chapter" && mineBy.get(n.id) && !rec.some((r) => r.e.id === n.id)) at(batchNo(mineBy.get(n.id))).site += 1;
    const ch = own.filter((i): i is Item & { b: string } => i.kind === "chapter" && Boolean(i.b)); for (const i of ch) { const x = at(batchNo(i.b)); x.desk += 1; if (i.s !== "archived" && (!x.step || STEP.indexOf(i.s) < STEP.indexOf(x.step))) x.step = i.s; }
    // A batch is only approved when every private chapter in it was approved by the Founder, and nothing from it stands on the website as a draft.
    for (const x of by.values()) x.approved = (x.desk > 0 && x.step === "approved" || x.desk === 0) && !rec.some((r) => r.e.kind === "chapter" && batchNo(r.e.batch) === x.b && r.draft) && (x.desk > 0 || (x.site > 0 && rec.some((r) => r.e.kind === "chapter" && batchNo(r.e.batch) === x.b)));
    return { g, name, planned: live.plans?.[g] ?? PLANNED[g] ?? null, batches: [...by.values()].sort((a, b) => a.b.localeCompare(b.b, "en", { numeric: true })), site, desk, states, drafts: rec.filter((r) => r.draft && r.e.kind === "chapter").length, approvals: (states.approved ?? 0) + rec.filter((r) => !r.draft && r.e.kind === "chapter").length };
  });
  const lists = await Promise.all(mine.filter((i) => i.kind === "register").slice(0, 60).map(async (i) => ({ id: i.id, t: i.t, done: Object.keys(await answersOf(db, i.id)).length }))); return { gurus, lists };
}
