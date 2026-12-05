import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Firestore, Transaction, DocumentSnapshot } from "firebase-admin/firestore";
import { getAdminSigningSecret, type VerifiedUserWithRole } from "@/lib/firebase/admin";
import { AutomationError, automationExpired, parseAutomationDate, parseAutomationDraft, type AutomationDraft } from "@/lib/automation-input";

const scope = "automation:drafts:create";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const collections = {
  settings: "automation_settings",
  keys: "automation_credentials",
  drafts: "automation_drafts",
  claims: "automation_fingerprints",
  logs: "automation_activity",
};

export function canReviewAutomation(auth: VerifiedUserWithRole): boolean {
  return Boolean(auth.user?.emailVerified && !auth.isRestricted &&
    (auth.isAdmin || auth.role === "sevadar" || auth.isPageEditor));
}

type Actor = { editor: string } | { token: string };
type DraftRecord = AutomationDraft & {
  id: string;
  state: "pending" | "approved" | "scheduled" | "rejected";
  revision: number;
  createdAt: string;
  updatedAt: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  publishAt?: string;
  origin: "manual" | "automation";
};
type Fingerprint = { key: string; owner: string };

function fingerprints(item: AutomationDraft): string[] {
  const source = new URL(item.sourceUrl);
  const normalizedUrl = source.hostname.replace(/^www\./, "") + source.pathname.replace(/\/+$/, "") + source.search;
  const headline = item.title.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
  const occurrence = item.eventStartsAt?.slice(0, 10) || "";
  return [hash("url:" + normalizedUrl), hash([item.kind, headline, occurrence].join(":"))];
}

function credentialTag(value: string): string {
  const secret = getAdminSigningSecret();
  if (!secret) throw new AutomationError("Automation signing is unavailable.", 503);
  return createHmac("sha256", secret).update("learnsikhi:automation-draft:v1:" + value).digest("hex");
}

function credential(value: string): { id: string; digest: string } {
  const match = /^(lsdraft_([a-f0-9]{24})_[a-f0-9]{64})\.([a-f0-9]{64})$/.exec(value);
  if (!match || !timingSafeEqual(Buffer.from(credentialTag(match[1]), "hex"), Buffer.from(match[3], "hex"))) {
    throw new AutomationError("Invalid automation credential.", 401);
  }
  return { id: match[2], digest: hash(value) };
}

function document(db: Firestore, group: keyof typeof collections, id: string) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new AutomationError("Invalid record ID.");
  return db.collection(collections[group]).doc(id);
}

function audit(db: Firestore, tx: Transaction, action: string, actor: string, data: object, at: string) {
  tx.create(db.collection(collections.logs).doc(), { action, actor, ...data, at });
}

function verifyCredential(snapshot: DocumentSnapshot, digest: string, now: string) {
  const data = snapshot.data();
  if (!data || data.scope !== scope || data.revokedAt || data.expiresAt <= now ||
      typeof data.digest !== "string" || !/^[a-f0-9]{64}$/.test(data.digest) ||
      !timingSafeEqual(Buffer.from(data.digest, "hex"), Buffer.from(digest, "hex"))) {
    throw new AutomationError("Invalid, expired or revoked automation credential.", 401);
  }
  return data;
}

export async function submitAutomationDrafts(db: Firestore, items: AutomationDraft[], actor: Actor) {
  const now = new Date().toISOString();
  const day = now.slice(0, 10);
  const agent = "token" in actor ? credential(actor.token) : null;
  const actorId = "editor" in actor ? actor.editor : "credential:" + agent!.id;
  const limitRef = document(db, "settings", "submission_quota");
  const switchRef = document(db, "settings", "ingestion");
  const keyRef = agent ? document(db, "keys", agent.id) : null;
  const claims = new Map(items.flatMap(item => fingerprints(item)).map(key => [key, document(db, "claims", key)]));
  return db.runTransaction(async tx => {
    const keyData = agent && keyRef ? verifyCredential(await tx.get(keyRef), agent.digest, now) : null;
    const [limit, settings] = await Promise.all([tx.get(limitRef), agent ? tx.get(switchRef) : null]);
    if (agent && settings?.get("enabled") !== true) throw new AutomationError("Automation submissions are disabled.", 503);
    const globalUsed = limit.get("day") === day ? Number(limit.get("count")) : 0;
    const agentUsed = keyData?.day === day ? Number(keyData.count) : 0;
    if (globalUsed + items.length > 150 || (agent && agentUsed + items.length > 30)) {
      throw new AutomationError("Daily draft submission limit reached.", 429);
    }
    const existing = await tx.getAll(...claims.values());
    const seen = new Map(existing.filter(snapshot => snapshot.exists).map(snapshot => [snapshot.id, String(snapshot.get("owner"))]));
    const created: string[] = [];
    let duplicates = 0;
    items.forEach(item => {
      const keys = fingerprints(item);
      if (keys.some(id => seen.has(id))) {
        duplicates++;
        return;
      }
      const ref = db.collection(collections.drafts).doc();
      const record: DraftRecord = {
        ...item, id: ref.id, state: "pending", revision: 1, createdAt: now,
        updatedAt: now, origin: agent ? "automation" : "manual", verifiedAt: null, verifiedBy: null,
      };
      tx.create(ref, record);
      for (const key of keys) {
        tx.create(claims.get(key)!, { key, owner: ref.id } satisfies Fingerprint);
        seen.set(key, ref.id);
      }
      created.push(ref.id);
    });
    tx.set(limitRef, { day, count: globalUsed + items.length });
    if (keyRef) tx.update(keyRef, { day, count: agentUsed + items.length, lastUsedAt: now });
    audit(db, tx, "report_submitted", actorId, { created, duplicates }, now);
    return { created, duplicates };
  });
}

export async function reviewAutomationDraft(db: Firestore, editor: string, input: Record<string, unknown>) {
  const { id, action, revision } = input;
  if (typeof id !== "string" || typeof revision !== "number" || !Number.isInteger(revision) ||
      !["edit", "approve", "schedule", "reject"].includes(String(action))) {
    throw new AutomationError("Invalid review action.");
  }
  const ref = document(db, "drafts", id);
  const now = new Date().toISOString();
  const changes = action === "edit" ? parseAutomationDraft(input.draft) : null;
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new AutomationError("Draft not found.", 404);
    const item = snap.data() as DraftRecord;
    if (item.revision !== revision) throw new AutomationError("Draft changed. Refresh before reviewing.", 409);
    const pending = item.state === "pending";
    const scheduled = item.state === "scheduled" && item.publishAt && item.publishAt > now;
    if (!pending && !(scheduled && action === "reject")) throw new AutomationError("This draft cannot be changed in its current state.", 409);
    const next: DraftRecord = { ...item, updatedAt: now, revision: revision + 1 };
    if (changes) {
      const keys = fingerprints(changes);
      const references = keys.map(key => document(db, "claims", key));
      const matches = await tx.getAll(...references);
      if (matches.some(match => match.exists && match.get("owner") !== id)) throw new AutomationError("An earlier submission matches this draft.", 409);
      matches.forEach((match, index) => {
        if (!match.exists) tx.create(references[index], { key: keys[index], owner: id } satisfies Fingerprint);
      });
      Object.assign(next, changes);
    } else if (action === "reject") {
      next.state = "rejected";
      delete next.publishAt;
    } else {
      if (input.sourceVerified !== true || item.copyright === "unknown") {
        throw new AutomationError("Confirm the original source and record a copyright decision before publication.");
      }
      const publishAt = action === "schedule" ? parseAutomationDate(input.publishAt, "Publication schedule") : now;
      if (!publishAt || (action === "schedule" && publishAt <= now)) throw new AutomationError("Schedule a future publication time.");
      if (automationExpired(item, publishAt)) throw new AutomationError("Expired events cannot be published.");
      next.state = action === "schedule" ? "scheduled" : "approved";
      next.publishAt = publishAt;
      next.verifiedAt = now;
      next.verifiedBy = editor;
    }
    tx.set(ref, next);
    audit(db, tx, String(action), editor, { draftId: id, revision: next.revision }, now);
    return { ...next, expired: automationExpired(next, now) };
  });
}

export async function configureAutomation(db: Firestore, founder: string, input: Record<string, unknown>) {
  const now = new Date().toISOString();
  const settings = document(db, "settings", "ingestion");
  if (input.action === "set_enabled" && typeof input.enabled === "boolean") {
    const enabled = input.enabled;
    await db.runTransaction(async tx => {
      tx.set(settings, { enabled, changedAt: now });
      audit(db, tx, enabled ? "enabled" : "disabled", founder, {}, now);
    });
    return { enabled };
  }
  if (input.action === "revoke" && typeof input.id === "string") {
    const ref = document(db, "keys", input.id);
    await db.runTransaction(async tx => {
      const snapshot = await tx.get(ref);
      if (!snapshot.exists) throw new AutomationError("Credential not found.", 404);
      if (snapshot.get("revokedAt")) return;
      tx.update(ref, { revokedAt: now });
      audit(db, tx, "credential_revoked", founder, { credentialId: ref.id }, now);
    });
    return { revoked: true };
  }
  if (input.action !== "issue" || typeof input.label !== "string" ||
      !/^[\p{L}\p{N} ._-]{1,60}$/u.test(input.label.trim())) throw new AutomationError("Provide a short credential label.");
  const label = input.label.trim();
  const id = randomBytes(12).toString("hex");
  const body = "lsdraft_" + id + "_" + randomBytes(32).toString("hex");
  const token = body + "." + credentialTag(body);
  const expiresAt = new Date(Date.now() + 90 * 86400_000).toISOString();
  await db.runTransaction(async tx => {
    tx.create(document(db, "keys", id), { label, scope, digest: hash(token), createdAt: now, expiresAt, revokedAt: null });
    audit(db, tx, "credential_issued", founder, { credentialId: id }, now);
  });
  return { token, expiresAt };
}

export async function automationQueue(db: Firestore, founder: boolean, cursor: string | null, view: string | null) {
  const now = new Date().toISOString();
  const pageSize = 20;
  const drafts = db.collection(collections.drafts);
  const filter = view === "pending" ? drafts.where("state", "==", "pending") : drafts;
  let query: FirebaseFirestore.Query = filter.orderBy("createdAt", "desc").orderBy("__name__", "desc").limit(pageSize + 1);
  if (cursor) {
    const [date, id] = cursor.split("|");
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id || "") || !parseAutomationDate(date, "Queue cursor")) throw new AutomationError("Invalid queue cursor.");
    query = query.startAfter(date, id);
  }
  const [page, logs, settings, keys] = await Promise.all([
    query.get(),
    cursor ? null : db.collection(collections.logs).orderBy("at", "desc").limit(15).get(),
    founder && !cursor ? document(db, "settings", "ingestion").get() : null,
    founder && !cursor ? db.collection(collections.keys).orderBy("createdAt", "desc").limit(30)
      .select("label", "scope", "expiresAt", "revokedAt", "lastUsedAt").get() : null,
  ]);
  const items = page.docs.slice(0, pageSize).map(doc => {
    const item = doc.data() as DraftRecord;
    return { ...item, expired: automationExpired(item, now) };
  });
  const last = items.at(-1);
  return {
    items,
    next: page.size > pageSize && last ? last.createdAt + "|" + last.id : null,
    logs: logs?.docs.map(doc => ({ id: doc.id, ...doc.data() })),
    enabled: settings ? settings.get("enabled") === true : undefined,
    credentials: keys?.docs.map(doc => ({ id: doc.id, ...doc.data() })),
  };
}

export async function listPublishedAutomation(db: Firestore, now = new Date().toISOString()) {
  const snapshot = await db.collection(collections.drafts)
    .where("publishAt", "<=", now).orderBy("publishAt", "desc").limit(35)
    .select("kind", "title", "summary", "attribution", "sourceUrl", "sourcePublishedAt", "eventStartsAt",
      "eventEndsAt", "copyright", "publishAt", "verifiedAt", "state").get();
  return snapshot.docs.flatMap(doc => {
    const item = doc.data() as DraftRecord;
    if (!item.verifiedAt || (item.state !== "approved" && item.state !== "scheduled") || automationExpired(item, now)) return [];
    return [{
      id: doc.id, kind: item.kind, title: item.title, summary: item.summary, attribution: item.attribution,
      sourceUrl: item.sourceUrl, sourcePublishedAt: item.sourcePublishedAt, copyright: item.copyright,
      eventStartsAt: item.eventStartsAt, eventEndsAt: item.eventEndsAt, publishAt: item.publishAt!,
    }];
  });
}
