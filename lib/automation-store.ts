import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Timestamp, type Firestore, type Transaction, type DocumentSnapshot } from "firebase-admin/firestore";
import { getAdminSigningSecret, type VerifiedUserWithRole } from "@/lib/firebase/admin";
import { AutomationError, automationExpired, automationKinds, automationText, copyrightStatuses, defaultAutomationLimits, directSource,
  machineOrigins, parseAutomationDate, parseAutomationDraft, sourceHost,
  type AutomationDraft, type AutomationLimits, type DraftOrigin } from "@/lib/automation-input";
import { defaultFeedLimits, feedDailyHardCap, feedSchedulerScope, feedSettingsId, publisherCategories,
  type PublisherCategory } from "@/lib/feed-collector-config";
import { allowsFeedDelivery, feedPermissionActive, feedPermissionFields, feedPermissionVersion, parseFeedPermissions,
  projectFeedDraft, type FeedDraft, type FeedPermissions } from "@/lib/feed-permissions";

const scope = "automation:drafts:create";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const collections = {
  settings: "automation_settings",
  keys: "automation_credentials",
  drafts: "automation_drafts",
  claims: "automation_fingerprints",
  logs: "automation_activity",
  publishers: "automation_publishers",
};

export function canReviewAutomation(auth: VerifiedUserWithRole): boolean {
  return Boolean(auth.user?.emailVerified && !auth.isRestricted &&
    (auth.isAdmin || auth.role === "sevadar" || auth.isPageEditor));
}

export type FeedActor = { collector: string; runId: string; publisherId: string; origin: "rss" | "atom"; feedUrl: string; permissionVersion: string; schedulerToken?: string };
type Actor = { editor: string; origin?: "manual" | "markdown" | "json" } |
  { organizer: string; publisherId: string } | { token: string } | FeedActor;
export type Publisher = {
  name: string;
  host: string;
  feedUrl: string | null;
  ownerUid: string | null;
  enabled: boolean;
  reuse: Exclude<AutomationDraft["copyright"], "unknown">;
  rightsUrl: string | null;
  collectFeed?: boolean;
  publisherCategory?: PublisherCategory | null;
  feedKind?: AutomationDraft["kind"];
  feedPermissions?: FeedPermissions | null;
};
type SourceRequest = { kind: "correction" | "removal"; reason: string; requestedAt: string; requestedBy: string };
type DraftRecord = FeedDraft & {
  id: string;
  state: "pending" | "approved" | "scheduled" | "rejected";
  revision: number;
  createdAt: string;
  updatedAt: string;
  verifiedBy: string | null;
  verifiedAt: string | null;
  publishAt?: string;
  origin: DraftOrigin | "automation";
  provenance?: { publisherId: string; originalSourceUrl: string; originalAttribution: string; reuse: Publisher["reuse"]; rightsUrl: string | null };
  sourceRequest?: SourceRequest;
  needsSourceReview?: boolean;
  retentionEligibleAt?: Timestamp;
  permissionVersion?: string;
  permissionExpiresAt?: string | null;
};
type Fingerprint = { key: string; owner: string };

function fingerprints(item: AutomationDraft): string[] {
  const source = new URL(item.sourceUrl);
  const normalizedUrl = source.hostname.replace(/^www\./, "") + source.pathname.replace(/\/+$/, "") + source.search;
  const headline = item.title.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
  const occurrence = item.eventStartsAt?.slice(0, 10) || "";
  return [hash("url:" + normalizedUrl), ...(headline ? [hash([item.kind, headline, occurrence].join(":"))] : [])];
}

type PublisherGrant = {
  publisherId?: string;
  permissionVersion?: string;
  priorReuse?: Publisher["reuse"];
  priorRightsUrl?: string | null;
};

function hasCurrentPermission(item: PublisherGrant, publisher: Publisher | undefined, at: string) {
  if (!item.publisherId) return !item.permissionVersion;
  if (!publisher?.enabled) return false;
  if (item.permissionVersion) {
    return feedPermissionActive(publisher, at) && item.permissionVersion === feedPermissionVersion(publisher);
  }
  return !publisher.feedPermissions && publisher.reuse === item.priorReuse && publisher.rightsUrl === item.priorRightsUrl;
}

function publisherGrant(item: DraftRecord): PublisherGrant {
  return {
    publisherId: item.provenance?.publisherId, permissionVersion: item.permissionVersion,
    priorReuse: item.provenance?.reuse, priorRightsUrl: item.provenance?.rightsUrl,
  };
}

async function relevantPublishers(db: Firestore, items: DraftRecord[]) {
  const ids = [...new Set(items.flatMap(item => item.provenance ? [item.provenance.publisherId] : []))];
  if (!ids.length) return new Map<string, Publisher>();
  const snapshots = await db.getAll(...ids.map(id => document(db, "publishers", id)));
  return new Map(snapshots.flatMap(snap => snap.exists ? [[snap.id, snap.data() as Publisher] as const] : []));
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

function limitsOf(snapshot: DocumentSnapshot | null): AutomationLimits {
  return { ...defaultAutomationLimits, ...snapshot?.get("limits") };
}

function retentionDate(at: string, days: number) {
  return Timestamp.fromMillis(Date.parse(at) + days * 86400_000);
}

function requirePublisher(snapshot: DocumentSnapshot, organizer?: string): Publisher {
  const publisher = snapshot.data() as Publisher | undefined;
  if (!publisher?.enabled || (organizer && publisher.ownerUid !== organizer)) {
    throw new AutomationError("An active publisher registration is required.", 403);
  }
  return publisher;
}

function validatePublisherDraft(item: AutomationDraft, publisher: Publisher) {
  if (sourceHost(item.sourceUrl) !== publisher.host) {
    throw new AutomationError("The original source URL must match the approved publisher domain.");
  }
  if (!["unknown", "link_only", publisher.reuse].includes(item.copyright)) {
    throw new AutomationError("Copyright status exceeds the approved publisher reuse policy.");
  }
}

function audit(db: Firestore, tx: Transaction, action: string, actor: string, data: object, at: string, retentionDays?: number) {
  tx.create(db.collection(collections.logs).doc(), { action, actor, ...data, at,
    retentionEligibleAt: retentionDate(at, retentionDays ?? defaultAutomationLimits.retentionDays) });
}

function verifyCredential(snapshot: DocumentSnapshot, digest: string, now: string, expectedScope = scope) {
  const data = snapshot.data();
  if (!data || data.scope !== expectedScope || data.revokedAt || data.expiresAt <= now ||
      typeof data.digest !== "string" || !/^[a-f0-9]{64}$/.test(data.digest) ||
      !timingSafeEqual(Buffer.from(data.digest, "hex"), Buffer.from(digest, "hex"))) {
    throw new AutomationError("Invalid, expired or revoked automation credential.", 401);
  }
  return data;
}

export async function verifyFeedScheduler(db: Firestore, tx: Transaction, token: string, at: string) {
  const { id, digest } = credential(token);
  verifyCredential(await tx.get(document(db, "keys", id)), digest, at, feedSchedulerScope);
  return "credential:" + id;
}

export async function submitAutomationDrafts(db: Firestore, items: FeedDraft[], actor: Actor) {
  const now = new Date().toISOString();
  const day = now.slice(0, 10);
  const agent = "token" in actor ? credential(actor.token) : null;
  const collector = "collector" in actor ? actor : null;
  const organizer = "organizer" in actor ? actor.organizer : undefined;
  const actorId = "editor" in actor ? actor.editor : collector?.collector || organizer || "credential:" + agent!.id;
  const limitRef = document(db, "settings", "submission_quota");
  const switchRef = document(db, "settings", "ingestion");
  const keyRef = agent ? document(db, "keys", agent.id) : null;
  const feedSettings = collector ? document(db, "settings", feedSettingsId) : null;
  return db.runTransaction(async tx => {
    const keyData = agent && keyRef ? verifyCredential(await tx.get(keyRef), agent.digest, now) : null;
    const [limit, settings] = await Promise.all([tx.get(limitRef), tx.get(switchRef)]);
    if ((agent || collector) && settings.get("enabled") !== true) throw new AutomationError("Automation submissions are disabled.", 503);
    const globalUsed = limit.get("day") === day ? Number(limit.get("count")) : 0;
    const agentUsed = keyData?.day === day ? Number(keyData.count) : 0;
    const limits = limitsOf(settings);
    const publisherId: string | undefined = "publisherId" in actor ? actor.publisherId : keyData?.publisherId || undefined;
    const origin: DraftOrigin = "editor" in actor ? actor.origin || "manual" : collector?.origin || (organizer ? "organization" : keyData?.origin || "antigravity");
    const publisher = publisherId ? requirePublisher(await tx.get(document(db, "publishers", publisherId)), organizer) : null;
    if ((origin === "rss" || origin === "atom") && !publisher?.feedUrl) throw new AutomationError("A registered feed URL is required.", 403);
    const collection = feedSettings ? (await tx.get(feedSettings)).data() : null;
    const collectorUsed = collection?.day === day ? Number(collection.accepted) : 0;
    const collectorCap = Math.min(feedDailyHardCap, Number(collection?.dailyLimit ?? defaultFeedLimits.dailyLimit));
    const version = publisher && feedPermissionVersion(publisher);
    if (publisher?.feedPermissions && !feedPermissionActive(publisher, now)) {
      throw new AutomationError("Publisher permissions are expired or incomplete.", 403);
    }
    if (collector) {
      if (collector.schedulerToken) await verifyFeedScheduler(db, tx, collector.schedulerToken, now);
      if (!collection?.enabled || (collector.schedulerToken && !collection.scheduled) ||
          collection.runId !== collector.runId || Number(collection.leaseUntil) <= Date.now() ||
          !publisher?.collectFeed || !publisher.publisherCategory || !allowsFeedDelivery(publisher) ||
          !version || version !== collector.permissionVersion || publisher.feedUrl !== collector.feedUrl) {
        throw new AutomationError("Collector lease or approved source changed.", 409);
      }
    }
    const publisherQuota = organizer && publisherId ? document(db, "settings", "publisher_quota_" + publisherId) : null;
    const publisherUse = publisherQuota ? await tx.get(publisherQuota) : null;
    const organizerUsed = publisherUse?.get("day") === day ? Number(publisherUse.get("count")) : 0;
    const batch = (collector ? items.slice(0, Math.min(limits.reportItems, Math.max(0, limits.totalDaily - globalUsed))) : items)
      .map(item => {
        if (!publisher) return item;
        validatePublisherDraft(item, publisher);
        if (collector && (item.copyright !== publisher.reuse || item.kind !== (publisher.feedKind ?? "news"))) {
          throw new AutomationError("Publisher reuse policy or category changed.", 409);
        }
        if (!publisher.feedPermissions && publisher.reuse !== "link_only") return item;
        return { ...projectFeedDraft(item, publisher.feedPermissions ?? undefined), attribution: publisher.name };
      });
    if (!batch.length || (collector && collectorUsed >= collectorCap) ||
        batch.length > limits.reportItems || globalUsed + batch.length > limits.totalDaily ||
        ((agent || organizer) && agentUsed + organizerUsed + items.length > limits.credentialDaily)) {
      throw new AutomationError("Daily draft submission limit reached.", 429);
    }
    const claims = new Map(batch.flatMap(item => fingerprints(item)).map(key => [key, document(db, "claims", key)]));
    const existing = await tx.getAll(...claims.values());
    const seen = new Map(existing.filter(snapshot => snapshot.exists).map(snapshot => [snapshot.id, String(snapshot.get("owner"))]));
    const created: string[] = [];
    let duplicates = 0;
    let examined = 0;
    for (const item of batch) {
      if (collector && collectorUsed + created.length >= collectorCap) break;
      examined++;
      const keys = fingerprints(item);
      if (keys.some(id => seen.has(id))) {
        duplicates++;
        continue;
      }
      const ref = db.collection(collections.drafts).doc();
      const record: DraftRecord = {
        ...item, id: ref.id, state: "pending", revision: 1, createdAt: now,
        updatedAt: now, origin, verifiedAt: null, verifiedBy: null,
      };
      if (publisher && publisherId) {
        record.attribution = publisher.name;
        record.provenance = {
          publisherId, originalSourceUrl: item.sourceUrl, originalAttribution: item.attribution,
          reuse: publisher.reuse, rightsUrl: publisher.rightsUrl,
        };
      }
      if (version) {
        record.permissionVersion = version;
        record.permissionExpiresAt = publisher?.feedPermissions?.expiresAt ?? null;
      }
      tx.create(ref, record);
      for (const key of keys) {
        tx.create(claims.get(key)!, { key, owner: ref.id } satisfies Fingerprint);
        seen.set(key, ref.id);
      }
      created.push(ref.id);
    }
    tx.set(limitRef, { day, count: globalUsed + examined });
    if (feedSettings) tx.update(feedSettings, { day, accepted: collectorUsed + created.length });
    if (publisherQuota) tx.set(publisherQuota, { day, count: organizerUsed + items.length });
    if (keyRef) tx.update(keyRef, { day, count: agentUsed + items.length, lastUsedAt: now });
    audit(db, tx, "report_submitted", actorId, { created, duplicates, origin, publisherId: publisherId ?? null }, now, limits.retentionDays);
    return { created, duplicates };
  });
}

export async function reviewAutomationDraft(db: Firestore, editor: string, input: Record<string, unknown>) {
  const { id, action, revision } = input;
  if (typeof id !== "string" || typeof revision !== "number" || !Number.isInteger(revision) ||
      !["edit", "approve", "schedule", "reject", "reopen_source", "remove_source", "dismiss_source"].includes(String(action))) {
    throw new AutomationError("Invalid review action.");
  }
  const ref = document(db, "drafts", id);
  const now = new Date().toISOString();
  const changes = action === "edit" ? parseAutomationDraft(input.draft) : null;
  return db.runTransaction(async tx => {
    const [snap, settings] = await Promise.all([tx.get(ref), tx.get(document(db, "settings", "ingestion"))]);
    if (!snap.exists) throw new AutomationError("Draft not found.", 404);
    const item = snap.data() as DraftRecord;
    if (item.revision !== revision) throw new AutomationError("Draft changed. Refresh before reviewing.", 409);
    const limits = limitsOf(settings);
    const pending = item.state === "pending";
    const scheduled = item.state === "scheduled" && item.publishAt && item.publishAt > now;
    const resolvesSource = ["reopen_source", "remove_source", "dismiss_source"].includes(String(action));
    if (resolvesSource ? !item.sourceRequest : Boolean(item.sourceRequest) || (!pending && !(scheduled && action === "reject"))) {
      throw new AutomationError("This draft cannot be changed in its current state. Resolve any open source request first.", 409);
    }
    const next: DraftRecord = { ...item, updatedAt: now, revision: revision + 1 };
    const publisher = item.provenance && (changes || action === "schedule" || action === "approve")
      ? requirePublisher(await tx.get(document(db, "publishers", item.provenance.publisherId))) : null;
    if (publisher) {
      if (!hasCurrentPermission(publisherGrant(item), publisher, now)) {
        if (!changes || input.rewriteConfirmed !== true || !feedPermissionActive(publisher, now)) {
          throw new AutomationError("Publisher permissions expired or changed. Renew them and replace the imported text with your own writing.", 409);
        }
        next.permissionVersion = feedPermissionVersion(publisher)!;
        next.permissionExpiresAt = publisher.feedPermissions?.expiresAt ?? null;
        delete next.feedMaterial;
      }
      validatePublisherDraft(changes || item, publisher);
      if (next.provenance) next.provenance = { ...next.provenance, reuse: publisher.reuse, rightsUrl: publisher.rightsUrl };
      next.attribution = publisher.name;
    }
    if (resolvesSource) {
      delete next.sourceRequest;
      delete next.needsSourceReview;
      if (action !== "dismiss_source") {
        next.state = action === "reopen_source" ? "pending" : "rejected";
        delete next.publishAt;
        next.verifiedAt = null;
        next.verifiedBy = null;
        delete next.retentionEligibleAt;
      }
    } else if (changes) {
      const keys = fingerprints(changes);
      const references = keys.map(key => document(db, "claims", key));
      const matches = await tx.getAll(...references);
      if (matches.some(match => match.exists && match.get("owner") !== id)) throw new AutomationError("An earlier submission matches this draft.", 409);
      matches.forEach((match, index) => {
        if (!match.exists) tx.create(references[index], { key: keys[index], owner: id } satisfies Fingerprint);
      });
      Object.assign(next, changes);
      if (publisher) next.attribution = publisher.name;
    } else if (action === "reject") {
      next.state = "rejected";
      delete next.publishAt;
    } else {
      if (!item.title || !item.summary || (item.kind === "event" && !item.eventStartsAt)) {
        throw new AutomationError("Write a title and factual summary and fill in required event dates before publication.");
      }
      if (input.sourceVerified !== true || item.copyright === "unknown") {
        throw new AutomationError("Confirm the original source and record a copyright decision before publication.");
      }
      const publishAt = action === "schedule" ? parseAutomationDate(input.publishAt, "Publication schedule") : now;
      if (action === "schedule" && settings.get("scheduledPublishingEnabled") !== true) {
        throw new AutomationError("Scheduled publication is disabled.", 409);
      }
      if (!publishAt || (action === "schedule" && publishAt <= now)) throw new AutomationError("Schedule a future publication time.");
      if (item.permissionExpiresAt && publishAt >= item.permissionExpiresAt) throw new AutomationError("Publication must precede permission expiry.");
      if (automationExpired(item, publishAt)) throw new AutomationError("Expired events cannot be published.");
      next.state = action === "schedule" ? "scheduled" : "approved";
      next.publishAt = publishAt;
      next.verifiedAt = now;
      next.verifiedBy = editor;
    }
    if (next.state === "rejected" && !next.retentionEligibleAt) next.retentionEligibleAt = retentionDate(now, limits.retentionDays);
    tx.set(ref, next);
    audit(db, tx, String(action), editor, { draftId: id, revision: next.revision,
      ...(resolvesSource ? { sourceRequest: item.sourceRequest } : {}) }, now, limits.retentionDays);
    return { id, state: next.state, revision: next.revision };
  });
}

export async function requestAutomationSourceChange(db: Firestore, actor: string, editor: boolean, input: Record<string, unknown>) {
  if (typeof input.id !== "string" || (input.kind !== "correction" && input.kind !== "removal")) {
    throw new AutomationError("Choose a submission and request a correction or removal.");
  }
  const kind = input.kind;
  const reason = automationText(input.reason, "Source request reason", 500);
  const now = new Date().toISOString();
  const ref = document(db, "drafts", input.id);
  return db.runTransaction(async tx => {
    const [snapshot, settings] = await Promise.all([tx.get(ref), tx.get(document(db, "settings", "ingestion"))]);
    const item = snapshot.data() as DraftRecord | undefined;
    if (!item) throw new AutomationError("Submission not found.", 404);
    if (!editor) {
      const id = item.provenance?.publisherId;
      const publisher = id ? await tx.get(document(db, "publishers", id)) : null;
      if (publisher?.get("ownerUid") !== actor) throw new AutomationError("Submission not found.", 404);
    }
    if (item.state === "rejected" || item.sourceRequest) throw new AutomationError("This submission already has a request or was rejected.", 409);
    const sourceRequest: SourceRequest = { kind, reason, requestedAt: now, requestedBy: actor };
    tx.update(ref, { sourceRequest, needsSourceReview: true, updatedAt: now, revision: item.revision + 1 });
    audit(db, tx, "source_" + kind + "_requested", actor, { draftId: ref.id }, now, limitsOf(settings).retentionDays);
    return { accepted: true };
  });
}

export async function configureAutomation(db: Firestore, founder: string, input: Record<string, unknown>) {
  const now = new Date().toISOString();
  const settings = document(db, "settings", "ingestion");
  if (input.action === "set_scheduled_publishing" && typeof input.enabled === "boolean") {
    const enabled = input.enabled;
    await db.runTransaction(async tx => {
      const retention = limitsOf(await tx.get(settings)).retentionDays;
      tx.set(settings, { scheduledPublishingEnabled: enabled, changedAt: now }, { merge: true });
      audit(db, tx, enabled ? "scheduled_publishing_enabled" : "scheduled_publishing_disabled", founder, {}, now, retention);
    });
    return { scheduledPublishingEnabled: enabled };
  }
  if (input.action === "set_limits") {
    const { reportItems, credentialDaily, totalDaily, retentionDays } = input;
    for (const [value, max] of [[reportItems, 10], [credentialDaily, 100], [totalDaily, 300], [retentionDays, 730]]) {
      if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > Number(max)) {
        throw new AutomationError("Use integer limits in the supported ranges.");
      }
    }
    const limits = { reportItems, credentialDaily, totalDaily, retentionDays } as AutomationLimits;
    if (limits.reportItems > limits.credentialDaily || limits.credentialDaily > limits.totalDaily) throw new AutomationError("Limits must increase from report to credential to total.");
    await db.runTransaction(async tx => {
      tx.set(settings, { limits, changedAt: now }, { merge: true });
      audit(db, tx, "limits_updated", founder, { limits }, now, limits.retentionDays);
    });
    return { limits };
  }
  if (input.action === "save_publisher") {
    const name = automationText(input.name, "Publisher name", 120);
    const host = String(input.host || "").trim().toLowerCase();
    if (!/^[a-z0-9.-]{3,253}$/.test(host)) throw new AutomationError("Enter the publisher's domain only.");
    const normalizedHost = sourceHost(directSource("https://" + host + "/source"));
    const feedUrl = input.feedUrl ? directSource(input.feedUrl) : null;
    const rightsUrl = input.rightsUrl ? directSource(input.rightsUrl) : null;
    const reuse = copyrightStatuses.find(value => value !== "unknown" && value === input.reuse);
    const ownerUid = input.ownerUid ? String(input.ownerUid).trim() : null;
    if (!reuse || reuse === "unknown" || (reuse !== "link_only" && !rightsUrl) ||
        (ownerUid && !/^[A-Za-z0-9_-]{1,128}$/.test(ownerUid)) ||
        typeof input.enabled !== "boolean") throw new AutomationError("Check the feed domain, owner UID and reuse evidence.");
    const id = hash(normalizedHost);
    const collectFeed = input.collectFeed === true;
    const publisherCategory = publisherCategories.find(value => value === input.publisherCategory) ?? null;
    const feedKind = automationKinds.find(value => value === input.feedKind) ?? "news";
    const feedPermissions = input.feedPermissions ? parseFeedPermissions(input.feedPermissions, normalizedHost) : null;
    const publisher: Publisher = { name, host: normalizedHost, feedUrl, ownerUid, enabled: input.enabled, reuse, rightsUrl,
      collectFeed, publisherCategory, feedKind, feedPermissions };
    if ((feedUrl && !allowsFeedDelivery(publisher)) ||
        (feedPermissions && reuse === "link_only" && feedPermissionFields.some(key => key !== "factualMetadata" && feedPermissions[key]))) {
      throw new AutomationError("Feed delivery or selected reuse fields do not match the publisher's permission.");
    }
    if (collectFeed && (!publisherCategory || !feedUrl || !feedPermissionActive(publisher, now))) {
      throw new AutomationError("Collection needs an official category, feed URL, current permission evidence and a permissions contact.");
    }
    await db.runTransaction(async tx => {
      const retention = limitsOf(await tx.get(settings)).retentionDays;
      tx.set(document(db, "publishers", id), { ...publisher, updatedAt: now }, { merge: true });
      audit(db, tx, "publisher_updated", founder, { publisherId: id, enabled: publisher.enabled }, now, retention);
    });
    return { id };
  }
  if (input.action === "set_enabled" && typeof input.enabled === "boolean") {
    const enabled = input.enabled;
    await db.runTransaction(async tx => {
      const retention = limitsOf(await tx.get(settings)).retentionDays;
      tx.set(settings, { enabled, changedAt: now }, { merge: true });
      audit(db, tx, enabled ? "enabled" : "disabled", founder, {}, now, retention);
    });
    return { enabled };
  }
  if (input.action === "revoke" && typeof input.id === "string") {
    const ref = document(db, "keys", input.id);
    await db.runTransaction(async tx => {
      const [snapshot, policy] = await Promise.all([tx.get(ref), tx.get(settings)]);
      if (!snapshot.exists) throw new AutomationError("Credential not found.", 404);
      if (snapshot.get("revokedAt")) return;
      tx.update(ref, { revokedAt: now });
      audit(db, tx, "credential_revoked", founder, { credentialId: ref.id }, now, limitsOf(policy).retentionDays);
    });
    return { revoked: true };
  }
  const scheduler = input.action === "issue_feed_scheduler";
  if ((!scheduler && input.action !== "issue") || typeof input.label !== "string" ||
      !/^[\p{L}\p{N} ._-]{1,60}$/u.test(input.label.trim())) throw new AutomationError("Provide a short credential label.");
  const label = input.label.trim();
  const origin = scheduler || input.origin === undefined ? "antigravity" : machineOrigins.find(value => value === input.origin);
  const publisherId = !scheduler && typeof input.publisherId === "string" && input.publisherId ? input.publisherId : null;
  if (!origin || (origin !== "antigravity" && !publisherId)) throw new AutomationError("RSS and Atom credentials require an approved publisher.");
  const id = randomBytes(12).toString("hex");
  const body = "lsdraft_" + id + "_" + randomBytes(32).toString("hex");
  const token = body + "." + credentialTag(body);
  const expiresAt = new Date(Date.now() + 90 * 86400_000).toISOString();
  await db.runTransaction(async tx => {
    const retention = limitsOf(await tx.get(settings)).retentionDays;
    const publisher = publisherId ? requirePublisher(await tx.get(document(db, "publishers", publisherId))) : null;
    if (origin !== "antigravity" && !publisher?.feedUrl) throw new AutomationError("Register the publisher's feed URL before issuing a feed credential.");
    tx.create(document(db, "keys", id), { label, scope: scheduler ? feedSchedulerScope : scope,
      origin: scheduler ? "scheduler" : origin, publisherId, digest: hash(token), createdAt: now, expiresAt, revokedAt: null });
    audit(db, tx, "credential_issued", founder, { credentialId: id, origin: scheduler ? "scheduler" : origin, publisherId }, now, retention);
  });
  return { token, expiresAt };
}

export async function automationQueue(db: Firestore, founder: boolean, cursor: string | null, view: string | null) {
  const now = new Date().toISOString();
  const pageSize = 20;
  const drafts = db.collection(collections.drafts);
  const filter = view === "pending" ? drafts.where("state", "==", "pending") :
    view === "requests" ? drafts.where("needsSourceReview", "==", true) : drafts;
  let query: FirebaseFirestore.Query = filter.orderBy("createdAt", "desc").orderBy("__name__", "desc").limit(pageSize + 1);
  if (cursor) {
    const [date, id] = cursor.split("|");
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id || "") || !parseAutomationDate(date, "Queue cursor")) throw new AutomationError("Invalid queue cursor.");
    query = query.startAfter(date, id);
  }
  const [page, logs, settings, keys, publishers, collection] = await Promise.all([
    query.get(),
    cursor ? null : db.collection(collections.logs).orderBy("at", "desc").limit(15).get(),
    !cursor ? document(db, "settings", "ingestion").get() : null,
    founder && !cursor ? db.collection(collections.keys).orderBy("createdAt", "desc").limit(30)
      .select("label", "scope", "origin", "publisherId", "expiresAt", "revokedAt", "lastUsedAt").get() : null,
    founder && !cursor ? db.collection(collections.publishers).orderBy("host").limit(40).get() : null,
    founder && !cursor ? document(db, "settings", feedSettingsId).get() : null,
  ]);
  const records = page.docs.slice(0, pageSize).map(doc => doc.data() as DraftRecord);
  const directory = await relevantPublishers(db, records);
  const items = records.map(item => {
    const permissionUnavailable = !hasCurrentPermission(publisherGrant(item), directory.get(item.provenance?.publisherId || ""), now);
    if (!permissionUnavailable) return { ...item, expired: automationExpired(item, now), permissionUnavailable };
    const { feedMaterial: _withheld, ...remaining } = item;
    return { ...remaining, ...projectFeedDraft(item), expired: automationExpired(item, now), permissionUnavailable };
  });
  const last = items.at(-1);
  return {
    items,
    next: page.size > pageSize && last ? last.createdAt + "|" + last.id : null,
    logs: logs?.docs.map(doc => ({ id: doc.id, ...doc.data() })),
    enabled: settings && founder ? settings.get("enabled") === true : undefined,
    scheduledPublishingEnabled: settings ? settings.get("scheduledPublishingEnabled") === true : undefined,
    limits: settings && founder ? limitsOf(settings) : undefined,
    credentials: keys?.docs.map(doc => ({ id: doc.id, ...doc.data() })),
    publishers: publishers?.docs.map(doc => ({ id: doc.id, ...doc.data() })),
    feedCollection: collection ? {
      enabled: collection.get("enabled") === true,
      scheduled: collection.get("scheduled") === true,
      dailyLimit: collection.get("dailyLimit") ?? defaultFeedLimits.dailyLimit,
      sourceLimit: collection.get("sourceLimit") ?? defaultFeedLimits.sourceLimit,
      itemsPerSource: collection.get("itemsPerSource") ?? defaultFeedLimits.itemsPerSource,
      acceptedToday: collection.get("day") === now.slice(0, 10) ? collection.get("accepted") : 0,
      lastRun: collection.get("lastRun") ?? null,
    } : undefined,
  };
}

export async function listPublishedAutomation(db: Firestore, now = new Date().toISOString()) {
  const [settings, snapshot] = await Promise.all([document(db, "settings", "ingestion").get(), db.collection(collections.drafts)
    .where("publishAt", "<=", now).orderBy("publishAt", "desc").limit(35)
    .select("kind", "title", "summary", "attribution", "sourceUrl", "sourcePublishedAt", "eventStartsAt",
      "eventEndsAt", "copyright", "publishAt", "verifiedAt", "state", "provenance.publisherId", "provenance.reuse",
      "provenance.rightsUrl", "permissionVersion", "permissionExpiresAt").get()]);
  const scheduledPublishing = settings.get("scheduledPublishingEnabled") === true;
  return snapshot.docs.flatMap(doc => {
    const item = doc.data() as DraftRecord;
    if (!item.verifiedAt || (item.state !== "approved" && !(scheduledPublishing && item.state === "scheduled")) ||
        automationExpired(item, now) ||
        /(?:^|\.)sgpc\.(?:net|org)$/i.test(sourceHost(item.sourceUrl))) return [];
    return [{
      id: doc.id, kind: item.kind, title: item.title, summary: item.summary, attribution: item.attribution,
      sourceUrl: item.sourceUrl, sourcePublishedAt: item.sourcePublishedAt, copyright: item.copyright,
      eventStartsAt: item.eventStartsAt, eventEndsAt: item.eventEndsAt, publishAt: item.publishAt!,
      permissionExpiresAt: item.permissionExpiresAt ?? null, ...publisherGrant(item),
    }];
  });
}

export async function filterPublishedFeedPermissions(db: Firestore, items: Awaited<ReturnType<typeof listPublishedAutomation>>, now: string) {
  const ids = [...new Set(items.flatMap(item => item.publisherId ? [item.publisherId] : []))];
  if (!ids.length) return items.filter(item => !item.publisherId && !item.permissionVersion);
  const snapshots = await db.getAll(...ids.map(id => document(db, "publishers", id)));
  const publishers = new Map(snapshots.map(snapshot => [snapshot.id, snapshot.data() as Publisher | undefined]));
  return items.filter(item =>
    !/(?:^|\.)sgpc\.(?:net|org)$/i.test(sourceHost(item.sourceUrl)) &&
    hasCurrentPermission(item, publishers.get(item.publisherId || ""), now)
  );
}
