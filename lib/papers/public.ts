/** What readers get: only papers that are on the website, and only versions whose text may be read. */
import { getSafeAdminDb } from "@/lib/firebase/admin";
import { getEpochValidatedPublicCache, setEpochValidatedPublicCache } from "@/lib/public-content-cache";
import type { PaperCard, PaperVersion } from "./types";

export const PAPERS = "research_papers";
export const versionId = (n: number) => `v${String(n).padStart(4, "0")}`, isSlug = (s: string) => /^[a-z0-9][a-z0-9-]{0,120}$/.test(s);

/** The papers on the website, newest first. If the database cannot be read there are none, never a guess. */
export async function livePapers(): Promise<PaperCard[]> {
  try {
    const { db } = getSafeAdminDb();
    if (!db) return [];
    const { hit, epoch } = await getEpochValidatedPublicCache<PaperCard[]>("papers", "live");
    if (hit) return hit;
    const snap = await db.collection(PAPERS).where("live", "==", true).get();
    const list = snap.docs.map((d) => { const { live: _live, ...card } = d.data() as PaperCard & { live: boolean }; void _live; return { ...card, slug: d.id }; }).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    setEpochValidatedPublicCache("papers", "live", list, epoch, 300_000);
    return list;
  } catch { return []; }
}
/** One version of a paper that is on the website, or null. Without a number it is the current one. */
export async function livePaper(slug: string, n?: number): Promise<{ card: PaperCard; version: PaperVersion } | null> {
  const card = isSlug(slug) ? (await livePapers()).find((p) => p.slug === slug) : undefined, want = n ?? card?.current;
  if (!card || !card.versions.some((v) => v.n === want && v.readable)) return null;
  const key = `${slug}:${want}`, { hit, epoch } = await getEpochValidatedPublicCache<PaperVersion>("papers", key);
  if (hit) return { card, version: hit };
  const { db } = getSafeAdminDb(), version = db ? ((await db.collection(PAPERS).doc(slug).collection("versions").doc(versionId(want!)).get()).data() as PaperVersion | undefined) : undefined;
  if (!version) return null;
  setEpochValidatedPublicCache("papers", key, version, epoch, 300_000);
  return { card, version };
}
