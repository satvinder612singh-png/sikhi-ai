import { describe, expect, it } from "vitest";
import { parsePublisherFeed } from "@/lib/feed-xml";
import type { FeedPermissions } from "@/lib/feed-permissions";

const permissions = (over: Partial<FeedPermissions> = {}): FeedPermissions => ({
  factualMetadata: true, headlines: true, excerpts: true, photographs: false, flyers: false, fullSyndication: false,
  expiresAt: null, contact: "synthetic@example.org", deliveryEvidenceUrl: null, ...over,
});
const publisher = (over: Partial<FeedPermissions> = {}) => ({
  name: "Example Publisher", host: "example.org", url: "https://example.org/feed.xml",
  kind: "news" as never, reuse: "link_only" as never, permissions: permissions(over),
});
const rss = (items: string) => `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${items}</channel></rss>`;
const NOW = "2026-06-01T00:00:00.000Z";

describe("parsePublisherFeed", () => {
  it("parses RSS items from the publisher's own domain", () => {
    const xml = rss(`<item><title>Synthetic headline</title><link>https://example.org/a</link>
      <description>Synthetic excerpt</description><pubDate>Mon, 01 Jun 2026 10:00:00 GMT</pubDate></item>`);
    const r = parsePublisherFeed(xml, publisher(), 10, NOW);
    expect(r.origin).toBe("rss");
    expect(r.drafts).toHaveLength(1);
    expect(r.drafts[0]).toMatchObject({ title: "Synthetic headline", summary: "Synthetic excerpt", sourceUrl: "https://example.org/a", attribution: "Example Publisher" });
    expect(r.drafts[0].sourcePublishedAt).toBe("2026-06-01T10:00:00.000Z");
  });
  it("skips items linking to another domain", () => {
    const xml = rss(`<item><title>Off</title><link>https://other.test/a</link></item><item><title>On</title><link>https://example.org/b</link></item>`);
    const r = parsePublisherFeed(xml, publisher(), 10, NOW);
    expect(r.drafts.map(d => d.sourceUrl)).toEqual(["https://example.org/b"]);
    expect(r).toMatchObject({ skipped: 1, scanned: 2 });
  });
  it("keeps only the fields the permission record allows", () => {
    const xml = rss(`<item><title>Hidden</title><link>https://example.org/a</link><description>Hidden excerpt</description></item>`);
    const [draft] = parsePublisherFeed(xml, publisher({ headlines: false, excerpts: false }), 10, NOW).drafts;
    expect(draft.title).toBe("");
    expect(draft.summary).toBe("");
  });
  it("rejects DOCTYPE/ENTITY declarations, processing instructions and non-feed roots", () => {
    const link = "<item><link>https://example.org/a</link></item>";
    const bad = [
      `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "b">]><rss><channel>${link}</channel></rss>`,
      `<?xml version="1.0"?><?xml-stylesheet href="x"?><rss><channel>${link}</channel></rss>`,
      `<?xml version="1.0"?><html><body/></html>`,
      `<rss><channel><item></channel>`,
    ];
    for (const xml of bad) expect(() => parsePublisherFeed(xml, publisher(), 10, NOW)).toThrow();
  });
  it("respects the draft limit", () => {
    const items = [1, 2, 3].map(n => `<item><title>T${n}</title><link>https://example.org/${n}</link></item>`).join("");
    expect(parsePublisherFeed(rss(items), publisher(), 2, NOW).drafts).toHaveLength(2);
  });
  it("accepts Atom feeds only when the Atom namespace is declared", () => {
    const entry = `<entry><title>A</title><link rel="alternate" href="https://example.org/x"/></entry>`;
    const ok = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">${entry}</feed>`;
    const noNs = `<?xml version="1.0"?><feed>${entry}</feed>`;
    expect(parsePublisherFeed(ok, publisher(), 5, NOW).origin).toBe("atom");
    expect(() => parsePublisherFeed(noNs, publisher(), 5, NOW)).toThrow();
  });
});
