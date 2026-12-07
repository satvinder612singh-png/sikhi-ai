import { randomUUID } from "node:crypto";
import { Timestamp, type Firestore } from "firebase-admin/firestore";
import { AutomationError, defaultAutomationLimits } from "@/lib/automation-input";
import { submitAutomationDrafts, verifyFeedScheduler, type Publisher } from "@/lib/automation-store";
import { defaultFeedLimits, feedDailyHardCap, feedLeaseMs, feedSettingsId, publisherCategories } from "@/lib/feed-collector-config";
import { fetchPublisherFeed } from "@/lib/feed-fetch";
import { parsePublisherFeed } from "@/lib/feed-xml";
import { allowsFeedDelivery, feedPermissionActive, feedPermissionVersion } from "@/lib/feed-permissions";

type Trigger = { founder: string } | { token: string };
type FeedHealth = {
  url: string;
  checkedAt: string;
  status: "healthy" | "empty" | "error";
  accepted: number;
  duplicates: number;
  skipped: number;
  message: string;
};

export async function configureFeedCollection(db: Firestore, founder: string, input: Record<string, unknown>) {
  const { dailyLimit, sourceLimit, itemsPerSource, enabled, scheduled } = input;
  if (typeof enabled !== "boolean" || typeof scheduled !== "boolean" || (scheduled && !enabled) ||
      typeof dailyLimit !== "number" || !Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > feedDailyHardCap ||
      typeof sourceLimit !== "number" || !Number.isInteger(sourceLimit) || sourceLimit < 1 || sourceLimit > 6 ||
      typeof itemsPerSource !== "number" || !Number.isInteger(itemsPerSource) || itemsPerSource < 1 || itemsPerSource > 10) {
    throw new AutomationError("Check the collection switches and bounded limits.");
  }
  const config = { dailyLimit, sourceLimit, itemsPerSource, enabled, scheduled };
  const settings = db.collection("automation_settings");
  await db.runTransaction(async tx => {
    const policy = await tx.get(settings.doc("ingestion"));
    tx.set(settings.doc(feedSettingsId), config, { merge: true });
    const at = new Date().toISOString();
    tx.create(db.collection("automation_activity").doc(), {
      action: "feed_collection_configured", actor: founder, at, config,
      retentionEligibleAt: Timestamp.fromMillis(Date.parse(at) + (policy.get("limits")?.retentionDays ?? defaultAutomationLimits.retentionDays) * 86400_000),
    });
  });
  return config;
}

export async function collectPublisherFeeds(db: Firestore, trigger: Trigger) {
  const runId = randomUUID();
  const settings = db.collection("automation_settings");
  const runtime = settings.doc(feedSettingsId);
  const scheduled = "token" in trigger;
  const gate = await db.runTransaction(async tx => {
    const now = Date.now();
    const at = new Date(now).toISOString();
    const day = at.slice(0, 10);
    const actor = "token" in trigger ? await verifyFeedScheduler(db, tx, trigger.token, at) : trigger.founder;
    const [policy, previous] = await Promise.all([tx.get(settings.doc("ingestion")), tx.get(runtime)]);
    const current = previous.data();
    const config = { ...defaultFeedLimits, ...current };
    if (policy.get("enabled") !== true || !config.enabled || (scheduled && !config.scheduled)) {
      throw new AutomationError("Feed collection is disabled.", 503);
    }
    const accepted = current?.day === day ? Number(current.accepted) : 0;
    if (accepted >= config.dailyLimit || (scheduled && current?.scheduledDay === day)) {
      return { alreadyRun: true as const, accepted };
    }
    if (Number(current?.leaseUntil) > now || Number(current?.lastStartedAt) + 60_000 > now) {
      throw new AutomationError("A collection run is active or just ran. Wait a minute before retrying.", 409);
    }
    tx.set(runtime, {
      runId, leaseUntil: now + feedLeaseMs, lastStartedAt: now, day, accepted,
      ...(scheduled ? { scheduledDay: day } : {}),
    }, { merge: true });
    return { alreadyRun: false as const, config, actor, accepted, at,
      retentionDays: policy.get("limits")?.retentionDays ?? defaultAutomationLimits.retentionDays };
  });
  if (gate.alreadyRun) return { skipped: true, acceptedToday: gate.accepted, checked: 0, accepted: 0, duplicates: 0, errors: 0 };

  const report = { checked: 0, accepted: 0, duplicates: 0, errors: 0 };
  try {
    const snapshot = await db.collection("automation_publishers").where("collectFeed", "==", true).limit(40).get();
    const sources = snapshot.docs.map(doc => ({
      id: doc.id, publisher: doc.data() as Publisher & { feedHealth?: FeedHealth },
    })).filter(({ publisher }) => publisher.enabled && publisher.publisherCategory &&
      !/(?:^|\.)sgpc\.(?:net|org)$/i.test(publisher.host || "") &&
      feedPermissionActive(publisher, gate.at) && allowsFeedDelivery(publisher));
    sources.sort((a, b) => {
      const lastChecked = (source: typeof a) => source.publisher.feedHealth?.url === source.publisher.feedUrl
        ? source.publisher.feedHealth?.checkedAt || "" : "";
      return lastChecked(a).localeCompare(lastChecked(b)) ||
        publisherCategories.indexOf(a.publisher.publisherCategory!) - publisherCategories.indexOf(b.publisher.publisherCategory!) ||
        a.id.localeCompare(b.id);
    });
    for (const { id, publisher } of sources.slice(0, gate.config.sourceLimit)) {
      if (gate.accepted + report.accepted >= gate.config.dailyLimit) break;
      const url = publisher.feedUrl!;
      const health: FeedHealth = {
        url, checkedAt: new Date().toISOString(), status: "empty", accepted: 0, duplicates: 0, skipped: 0,
        message: "No eligible entries.",
      };
      try {
        if (!publisher.feedPermissions || !feedPermissionActive(publisher, new Date().toISOString())) continue;
        const permissionVersion = feedPermissionVersion(publisher)!;
        const xml = await fetchPublisherFeed(url, publisher.host, Boolean(publisher.feedPermissions.deliveryEvidenceUrl));
        const parsed = parsePublisherFeed(xml, { name: publisher.name, host: publisher.host, url,
          reuse: publisher.reuse, kind: publisher.feedKind || "news", permissions: publisher.feedPermissions }, gate.config.itemsPerSource);
        health.skipped = parsed.skipped;
        if (parsed.drafts.length) {
          const result = await submitAutomationDrafts(db, parsed.drafts, {
            collector: gate.actor, runId, publisherId: id, origin: parsed.origin, feedUrl: url, permissionVersion,
            ...("token" in trigger ? { schedulerToken: trigger.token } : {}),
          });
          health.accepted = result.created.length;
          health.duplicates = result.duplicates;
          health.status = "healthy";
          health.message = health.accepted ? "Eligible entries submitted for review." : "Eligible entries were already in the queue history.";
        }
      } catch (error) {
        health.status = "error";
        health.message = error instanceof AutomationError ? error.message : "Feed processing failed.";
        report.errors++;
      }
      report.checked++;
      report.accepted += health.accepted;
      report.duplicates += health.duplicates;
      const ref = db.collection("automation_publishers").doc(id);
      await db.runTransaction(async tx => {
        const [lease, row] = await Promise.all([tx.get(runtime), tx.get(ref)]);
        if (lease.get("runId") === runId && row.get("feedUrl") === url) tx.update(ref, { feedHealth: health });
      });
    }
  } finally {
    await db.runTransaction(async tx => {
      const last = await tx.get(runtime);
      if (last.get("runId") !== runId) return;
      const at = new Date().toISOString();
      tx.update(runtime, { leaseUntil: 0, lastRun: { ...report, at, scheduled } });
      tx.create(db.collection("automation_activity").doc(), {
        action: "feed_collection_completed", actor: gate.actor, at, runId, ...report, scheduled,
        retentionEligibleAt: Timestamp.fromMillis(Date.parse(at) + gate.retentionDays * 86400_000),
      });
    });
  }
  return { ...report, acceptedToday: gate.accepted + report.accepted, skipped: false };
}
