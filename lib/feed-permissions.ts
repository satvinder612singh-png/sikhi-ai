import { AutomationError, automationText, directSource, parseAutomationDate, sourceHost, type AutomationDraft } from "@/lib/automation-input";

export const feedPermissionFields = ["factualMetadata", "headlines", "excerpts", "photographs", "flyers", "fullSyndication"] as const;
export type FeedPermissionField = (typeof feedPermissionFields)[number];
export type FeedPermissions = Record<FeedPermissionField, boolean> & {
  expiresAt: string | null;
  contact: string;
  deliveryEvidenceUrl: string | null;
};
export type FeedMaterial = { photographUrl?: string; flyerUrl?: string; syndicationText?: string };
export type FeedDraft = AutomationDraft & { feedMaterial?: FeedMaterial };
export type FeedRightsPublisher = { host: string; feedUrl: string | null; rightsUrl: string | null; feedPermissions?: FeedPermissions | null; reuse: string };

export function parseFeedPermissions(input: unknown, host: string): FeedPermissions {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new AutomationError("Provide a feed permission record.");
  const data = input as Record<string, unknown>;
  if (Object.keys(data).some(key => ![...feedPermissionFields, "expiresAt", "contact", "deliveryEvidenceUrl"].includes(key)) ||
      feedPermissionFields.some(key => typeof data[key] !== "boolean")) throw new AutomationError("Invalid feed permission fields.");
  const contact = automationText(data.contact, "Permissions contact", 200);
  const deliveryEvidenceUrl = data.deliveryEvidenceUrl ? directSource(data.deliveryEvidenceUrl) : null;
  if (deliveryEvidenceUrl && sourceHost(deliveryEvidenceUrl) !== host) {
    throw new AutomationError("Feed delivery evidence must come from the registered publisher domain.");
  }
  return {
    factualMetadata: data.factualMetadata === true, headlines: data.headlines === true, excerpts: data.excerpts === true,
    photographs: data.photographs === true, flyers: data.flyers === true, fullSyndication: data.fullSyndication === true,
    expiresAt: parseAutomationDate(data.expiresAt, "Permission expiry"), contact, deliveryEvidenceUrl,
  };
}

export function allowsFeedDelivery(publisher: FeedRightsPublisher) {
  if (!publisher.feedUrl) return false;
  if (sourceHost(publisher.feedUrl) === publisher.host) return true;
  return new URL(publisher.feedUrl).hostname === "feeds.feedburner.com" &&
    Boolean(publisher.feedPermissions?.deliveryEvidenceUrl &&
      sourceHost(publisher.feedPermissions.deliveryEvidenceUrl) === publisher.host);
}

export function feedPermissionActive(publisher: FeedRightsPublisher, at: string) {
  const permission = publisher.feedPermissions;
  return Boolean(permission && publisher.rightsUrl && (!permission.expiresAt || permission.expiresAt > at));
}

export function feedPermissionVersion(publisher: FeedRightsPublisher) {
  const permission = publisher.feedPermissions;
  if (!permission) return null;
  return JSON.stringify([publisher.host, publisher.feedUrl, publisher.rightsUrl, publisher.reuse,
    permission.expiresAt, permission.deliveryEvidenceUrl, ...feedPermissionFields.map(key => permission[key])]);
}

export function projectFeedDraft(item: FeedDraft, grants?: FeedPermissions): FeedDraft {
  const media = item.feedMaterial;
  const feedMaterial = {
    ...(grants?.photographs && media?.photographUrl ? { photographUrl: media.photographUrl } : {}),
    ...(grants?.flyers && media?.flyerUrl ? { flyerUrl: media.flyerUrl } : {}),
    ...(grants?.fullSyndication && media?.syndicationText ? { syndicationText: media.syndicationText } : {}),
  };
  return {
    kind: item.kind,
    sourceUrl: item.sourceUrl,
    attribution: item.attribution,
    copyright: item.copyright,
    title: grants?.headlines ? item.title : "",
    summary: grants?.excerpts ? item.summary : "",
    sourcePublishedAt: grants?.factualMetadata ? item.sourcePublishedAt : null,
    eventStartsAt: grants?.factualMetadata ? item.eventStartsAt : null,
    eventEndsAt: grants?.factualMetadata ? item.eventEndsAt : null,
    ...(Object.keys(feedMaterial).length ? { feedMaterial } : {}),
  };
}
