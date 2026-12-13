import { NextResponse } from "next/server";
import { getSafeAdminDb, getVerifiedUserWithRole } from "@/lib/firebase/admin";
import {
  approveForPublishing,
  publicLearningItems,
  validateLearningItem,
  type LearningItem,
} from "@/lib/learning-content";
import {
  MAX_IMPORT_BYTES,
  buildImportReport,
  visiblePathways,
  type ImportPathway,
} from "@/lib/learning-import";
import { rateLimit } from "@/lib/rate-limit";
import { PUBLIC_TTL_MS, clearLearningCache, readLearningCache, writeLearningCache } from "@/lib/learning-public-cache";

export const dynamic = "force-dynamic";
const ITEMS = "learning_items";
const PATHWAYS = "learning_pathways";
const NO_STORE = { "Cache-Control": "no-store, max-age=0" };
const PUBLIC_CACHE = { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" };
const ID_RE = /^[a-z][a-z0-9-]{3,63}$/;
const PURGE = "DELETE-FOREVER";

async function loadAll() {
  const { db } = getSafeAdminDb();
  if (!db) return null;
  const [i, p] = await Promise.all([
    db.collection(ITEMS).limit(2000).get(),
    db.collection(PATHWAYS).limit(500).get(),
  ]);
  return {
    db,
    items: i.docs.map((d: { data: () => unknown }) => d.data() as LearningItem),
    pathways: p.docs.map((d: { data: () => unknown }) => d.data() as ImportPathway),
  };
}

/** Only published items and pathways can ever reach learners, so the public path never reads drafts. */
async function loadPublished() {
  const { db } = getSafeAdminDb();
  if (!db) return null;
  const [i, p] = await Promise.all([
    db.collection(ITEMS).where("published", "==", true).limit(2000).get(),
    db.collection(PATHWAYS).where("published", "==", true).limit(500).get(),
  ]);
  return {
    items: i.docs.map((d: { data: () => unknown }) => d.data() as LearningItem),
    pathways: p.docs.map((d: { data: () => unknown }) => d.data() as ImportPathway),
  };
}

// The public catalogue changes only when the Founder publishes, so one server
// instance re-reads it at most once a minute (and immediately after any change
// made through this route). Responses are also CDN-cached for five minutes.

/** Learners: approved, published, unscheduled items only. No sources notes or reviewer names. */
export async function GET(req: Request) {
  const url = new URL(req.url);

  if (url.searchParams.get("mode") === "admin") {
    // Role first: nothing is read from the database for anyone but staff.
    const auth = await getVerifiedUserWithRole(req);
    if (!auth.user) return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401, headers: NO_STORE });
    if (!auth.isAdmin) return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403, headers: NO_STORE });
    const all = await loadAll();
    if (!all) return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503, headers: NO_STORE });
    return NextResponse.json({ ok: true, items: all.items, pathways: all.pathways }, { headers: NO_STORE });
  }

  const cached = readLearningCache();
  if (cached) return NextResponse.json(cached, { headers: PUBLIC_CACHE });
  const live = await loadPublished();
  if (!live) return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503, headers: NO_STORE });
  const publicItems = publicLearningItems(live.items);
  const pub = publicItems.map((i) => ({
    id: i.id, kind: i.kind, category: i.category, difficulty: i.difficulty, language: i.language,
    question: i.question, options: i.options, correctIndex: i.correctIndex, front: i.front, back: i.back,
    title: i.title, body: i.body, explanation: i.explanation,
    sources: i.sources.map((s) => ({ title: s.title, url: s.url })),
    gurbaniQuotes: i.gurbaniQuotes?.map((q) => ({ text: q.text, reference: q.reference, sourceTitle: q.sourceTitle })),
    perspectives: i.perspectives,
  }));
  const paths = visiblePathways(live.pathways, publicItems);
  const body = { ok: true, items: pub, pathways: paths };
  // Scheduled items appear on time: never cache across the next publishAt.
  const nextScheduled = live.items
    .map((i) => (i.publishAt ? Date.parse(i.publishAt) : NaN))
    .filter((t) => Number.isFinite(t) && t > Date.now());
  if (nextScheduled.length === 0 || Math.min(...nextScheduled) - Date.now() > PUBLIC_TTL_MS) {
    writeLearningCache(body);
  }
  return NextResponse.json(body, { headers: PUBLIC_CACHE });
}

export async function POST(req: Request) {
  try {
    return await handlePost(req);
  } finally {
    clearLearningCache(); // any Founder action may change what learners see
  }
}

async function handlePost(req: Request) {
  const auth = await getVerifiedUserWithRole(req);
  if (!auth.user) return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401, headers: NO_STORE });
  if (!auth.isAdmin) return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403, headers: NO_STORE });
  if (!rateLimit(`learning:${auth.user.id}`, 60, 60_000).ok) {
    return NextResponse.json({ ok: false, error: "Too many requests." }, { status: 429, headers: NO_STORE });
  }
  const reviewer = auth.user.email || auth.user.id;
  const bad = (status = 400, error = "Invalid request.") => NextResponse.json({ ok: false, error }, { status, headers: NO_STORE });

  let body: Record<string, any>;
  try {
    const text = await req.text();
    if (text.length > MAX_IMPORT_BYTES + 10_000) return bad(413, "Too large.");
    body = JSON.parse(text);
  } catch {
    return bad();
  }
  const all = await loadAll();
  if (!all) return bad(503, "unavailable");
  const { db } = all;
  const action = body.action;

  if (action === "import_preview" || action === "import_commit") {
    if (!["json", "csv"].includes(body.format) || typeof body.content !== "string") return bad();
    const report = buildImportReport(
      { format: body.format, content: body.content },
      new Set(all.items.map((i) => i.id)),
      new Set(all.pathways.map((p) => p.id))
    );
    if (action === "import_preview") {
      return NextResponse.json({
        ok: true,
        dryRun: true,
        report: {
          ...report,
          items: report.items.length,
          pathways: report.pathways.length,
          existingPathways: report.existingPathways.map((p) => ({ id: p.id, title: p.title })),
        },
      }, { headers: NO_STORE });
    }
    // Existing pathways change only if the Founder names them here.
    const chosen = new Set(
      Array.isArray(body.updatePathways) ? body.updatePathways.filter((x: unknown): x is string => typeof x === "string") : []
    );
    const toUpdate = report.existingPathways.filter((p) => chosen.has(p.id));
    let imported = 0;
    let pathwaysCreated = 0;
    let pathwaysUpdated = 0;
    const raced: string[] = [];
    // Create-only inside transactions: a concurrent import of the same ids cannot
    // overwrite anything; whoever commits second simply skips what now exists.
    const CHUNK = 200;
    for (let i = 0; i < report.items.length; i += CHUNK) {
      const part = report.items.slice(i, i + CHUNK);
      await db.runTransaction(async (tx) => {
        const snaps = await Promise.all(part.map((it) => tx.get(db.collection(ITEMS).doc(it.id))));
        part.forEach((it, n) => {
          if (snaps[n]!.exists) raced.push(it.id);
          else { tx.set(db.collection(ITEMS).doc(it.id), { ...it, rev: 1 }); imported++; }
        });
      });
    }
    for (const p of [...report.pathways, ...toUpdate]) {
      const updating = chosen.has(p.id) && report.existingPathways.some((x) => x.id === p.id);
      await db.runTransaction(async (tx) => {
        const ref = db.collection(PATHWAYS).doc(p.id);
        const snap = await tx.get(ref);
        if (snap.exists && !updating) { raced.push(p.id); return; }
        if (!snap.exists && updating) { raced.push(p.id); return; }
        if (updating) {
          const prev = snap.data() as ImportPathway & { rev?: number };
          // Replace the content, keep its published state and bump the revision.
          tx.set(ref, { ...p, published: prev.published, rev: (prev.rev ?? 0) + 1 });
          pathwaysUpdated++;
        } else { tx.set(ref, { ...p, rev: 1 }); pathwaysCreated++; }
      });
    }
    return NextResponse.json({
      ok: true,
      imported,
      pathways: pathwaysCreated,
      pathwaysUpdated,
      existingPathwaysLeftUnchanged: report.existingPathways.filter((p) => !chosen.has(p.id)).map((p) => p.id),
      skipped: [...report.rows.filter((r) => !r.ok), ...raced.map((id) => ({ id, errors: ["Already exists; skipped."] }))],
      errors: report.errors,
    }, { headers: NO_STORE });
  }

  const id = body.id;
  if (typeof id !== "string" || !ID_RE.test(id)) return bad();

  if (action === "pathway_publish" || action === "pathway_unpublish") {
    const ref = db.collection(PATHWAYS).doc(id);
    const live = new Set(publicLearningItems(all.items).map((i) => i.id));
    try {
      await db.runTransaction(async (tx) => {
        const doc = await tx.get(ref);
        if (!doc.exists) throw new Error("404");
        const p = doc.data() as ImportPathway & { rev?: number };
        if (action === "pathway_publish" && !p.steps.every((s) => live.has(s))) throw new Error("409");
        tx.set(ref, { ...p, published: action === "pathway_publish", rev: (p.rev ?? 0) + 1 });
      });
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      if (m === "404") return bad(404, "Not found.");
      if (m === "409") return bad(409, "Every step must be approved and published first.");
      return bad(500, "Could not save.");
    }
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  }

  const ref = db.collection(ITEMS).doc(id);
  const now = new Date().toISOString();
  const expectedRev = typeof body.expectedRev === "number" ? body.expectedRev : null;

  class Refuse extends Error { constructor(public status: number, msg: string) { super(msg); } }

  /** Read-modify-write in ONE transaction, so concurrent edits are never lost. */
  async function mutate(fn: (item: LearningItem) => LearningItem | Promise<LearningItem>) {
    try {
      const saved = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists) throw new Refuse(404, "Not found.");
        const cur = snap.data() as LearningItem & { rev?: number };
        const curRev = cur.rev ?? 0;
        if (expectedRev !== null && expectedRev !== curRev) {
          throw new Refuse(409, "Someone else changed this item while you were editing. Reload it and try again; nothing was overwritten.");
        }
        const next = await fn(cur);
        const v = validateLearningItem(next);
        if (!v.ok) throw new Refuse(422, v.errors.join(" "));
        const out = { ...v.item, rev: curRev + 1 };
        tx.set(ref, out);
        return out;
      });
      return NextResponse.json({ ok: true, item: saved }, { headers: NO_STORE });
    } catch (e) {
      if (e instanceof Refuse) return bad(e.status, e.message);
      return bad(500, "Could not save.");
    }
  }

  switch (action) {
    case "edit": {
      const patch = body.patch && typeof body.patch === "object" ? body.patch : null;
      if (!patch) return bad();
      const allowed = ["category", "difficulty", "language", "question", "options", "correctIndex", "front", "back", "title", "body", "explanation", "sources", "gurbaniQuotes", "perspectives"];
      return mutate((item) => {
        // Any content edit sends the item back to review: approval never survives a change.
        const next: Record<string, unknown> = { ...item };
        for (const k of allowed) if (k in patch) next[k] = patch[k];
        next.published = false;
        next.verification = { status: "unverified", notes: item.verification.notes };
        if (Array.isArray(next.gurbaniQuotes)) next.gurbaniQuotes = (next.gurbaniQuotes as any[]).map((q) => ({ ...q, verifiedBy: undefined, verifiedAt: undefined }));
        return next as unknown as LearningItem;
      });
    }
    case "set_review": {
      if (!["in_review", "rejected", "unverified"].includes(body.status)) return bad();
      return mutate((item) => ({ ...item, published: false, verification: { ...item.verification, status: body.status, notes: typeof body.notes === "string" ? body.notes.slice(0, 600) : item.verification.notes } }));
    }
    case "verify_quote": {
      const i = Number(body.index);
      return mutate((item) => {
        if (!item.gurbaniQuotes || !Number.isInteger(i) || i < 0 || i >= item.gurbaniQuotes.length) throw new Refuse(400, "Invalid request.");
        return { ...item, gurbaniQuotes: item.gurbaniQuotes.map((q, n) => (n === i ? { ...q, verifiedBy: reviewer, verifiedAt: now } : q)) };
      });
    }
    case "approve":
      return mutate((item) => {
        try { return approveForPublishing(item, reviewer, now); }
        catch (e) { throw new Refuse(422, e instanceof Error ? e.message : "Cannot approve."); }
      });
    case "unpublish":
      return mutate((item) => ({ ...item, published: false }));
    case "schedule": {
      const t = typeof body.publishAt === "string" ? body.publishAt : "";
      if (t && !Number.isFinite(Date.parse(t))) return bad();
      return mutate((item) => ({ ...item, publishAt: t || undefined }));
    }
    case "recycle":
      return mutate((item) => ({ ...item, published: false, deletedAt: now, deletedBy: reviewer }));
    case "restore":
      return mutate((item) => ({ ...item, deletedAt: undefined, deletedBy: undefined, published: false, verification: { ...item.verification, status: "in_review" } }));
    case "purge": {
      if (body.confirm !== PURGE) return bad(400, "Confirmation required.");
      try {
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists) throw new Refuse(404, "Not found.");
          const cur = snap.data() as LearningItem;
          if (!cur.deletedAt) throw new Refuse(409, "Recycle the item first.");
          const pw = await tx.get(db.collection(PATHWAYS).where("steps", "array-contains", id));
          if (!pw.empty) throw new Refuse(409, "A pathway still uses this item.");
          tx.delete(ref);
        });
        return NextResponse.json({ ok: true }, { headers: NO_STORE });
      } catch (e) {
        if (e instanceof Refuse) return bad(e.status, e.message);
        return bad(500, "Could not delete.");
      }
    }
    default:
      return bad();
  }
}
