import { XMLParser, XMLValidator } from "fast-xml-parser";
import { AutomationError, automationExpired, directSource, parseAutomationDate, parseAutomationDraft, sourceHost,
  type AutomationDraft, type MachineOrigin } from "@/lib/automation-input";
import { maxFeedBytes } from "@/lib/feed-fetch";

const parser = new XMLParser({
  maxNestedTags: 32, ignoreAttributes: false, removeNSPrefix: true, processEntities: false,
  parseTagValue: false, parseAttributeValue: false, allowBooleanAttributes: false,
});
const values = (value: unknown): unknown[] => Array.isArray(value) ? value : value === undefined ? [] : [value];
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown): string => typeof value === "string" ? value : String(record(value)["#text"] || "");

function plain(value: unknown): string {
  return text(value)
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#(?:x[\da-f]+|\d+));/gi, match => {
      const entity = match.slice(1, -1).toLowerCase();
      const names: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
      if (entity in names) return names[entity];
      const code = entity.startsWith("#x") ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code) : " ";
    })
    .replace(/<\/?(?:p|div|br|em|strong|b|i|ul|ol|li|blockquote|span)(?:\s[^<>]*?)?\s*\/?>/gi, " ")
    .replace(/\s+/g, " ").trim();
}

function sourceDate(value: unknown): string | null {
  const date = text(value).trim();
  if (!date) return null;
  try { return parseAutomationDate(date, "Source publication date", true); } catch {
    const rfc822 = /^(?:[A-Za-z]{3}, )?\d{1,2} [A-Za-z]{3} \d{4} \d{2}:\d{2}(?::\d{2})? (?:GMT|UT|[+-]\d{4})$/;
    const stamp = rfc822.test(date) ? Date.parse(date) : NaN;
    return Number.isFinite(stamp) ? new Date(stamp).toISOString() : null;
  }
}

type FeedPublisher = {
  name: string;
  host: string;
  url: string;
  kind: AutomationDraft["kind"];
  reuse: AutomationDraft["copyright"];
};

export function parsePublisherFeed(xml: string, publisher: FeedPublisher, limit: number, now = new Date().toISOString()) {
  if (Buffer.byteLength(xml) > maxFeedBytes || /<!\s*(?:doctype|entity)\b/i.test(xml) ||
      /<\?(?!xml\s)/i.test(xml) || (xml.match(/</g)?.length || 0) > 12000 ||
      XMLValidator.validate(xml) !== true) {
    throw new AutomationError("Feed XML failed validation.", 502);
  }
  let parsed: Record<string, unknown>;
  try { parsed = record(parser.parse(xml)); } catch { throw new AutomationError("Feed XML exceeded parsing limits.", 502); }
  const roots = Object.keys(parsed).filter(key => key !== "?xml");
  const feed = record(parsed.feed);
  const rss = record(record(parsed.rss).channel);
  const atomRoot = /^(?:<\?xml[^?]*\?>\s*|<!--[\s\S]*?-->\s*)*<(?:(\w[\w.-]*):)?feed\s+([^<>]*?)>/u.exec(xml.trim());
  const namespace = atomRoot?.[1] ? "xmlns:" + atomRoot[1] : "xmlns";
  const atomNamespace = atomRoot && [...atomRoot[2].matchAll(/(?:^|\s)([\w:.-]+)\s*=\s*(["'])(.*?)\2/gs)]
    .some(match => match[1] === namespace && match[3] === "http://www.w3.org/2005/Atom");
  const origin: Extract<MachineOrigin, "rss" | "atom"> | null = roots.length === 1 && roots[0] === "rss" && Object.keys(rss).length ? "rss" :
    roots.length === 1 && roots[0] === "feed" && atomNamespace ? "atom" : null;
  if (!origin) throw new AutomationError("Expected an RSS channel or Atom feed.", 502);
  const entries = values(origin === "rss" ? rss.item : feed.entry).slice(0, 50);
  const drafts: AutomationDraft[] = [];
  let skipped = 0;
  for (const value of entries) {
    const item = record(value);
    try {
      const alt = values(item.link).map(record).find(link => typeof link["@_href"] === "string" &&
        (link["@_rel"] === "alternate" || link["@_rel"] === undefined) &&
        (!link["@_type"] || link["@_type"] === "text/html" || link["@_type"] === "application/xhtml+xml"));
      const raw = origin === "rss" ? text(item.link) : String(alt?.["@_href"] || "");
      if (!raw || raw.startsWith("//")) throw new AutomationError("Missing item link.");
      const sourceUrl = directSource(new URL(raw.replace(/&amp;/g, "&"), publisher.url).href);
      if (sourceHost(sourceUrl) !== publisher.host) throw new AutomationError("Unexpected item domain.");
      const draft = parseAutomationDraft({
        kind: publisher.kind, title: plain(item.title), summary: plain(item.summary ?? item.description ?? item.content),
        sourceUrl, attribution: publisher.name, copyright: publisher.reuse,
        sourcePublishedAt: sourceDate(item.published ?? item.pubDate ?? item.date ?? item.updated),
        eventStartsAt: text(item.startDate ?? item.dtstart) || null,
        eventEndsAt: text(item.endDate ?? item.dtend) || null,
      });
      if (automationExpired(draft, now)) throw new AutomationError("Event has expired.");
      drafts.push(draft);
    } catch { skipped++; }
    if (drafts.length >= limit) break;
  }
  return { origin, drafts, scanned: drafts.length + skipped, skipped };
}
