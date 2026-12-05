import { Resolver } from "node:dns/promises";
import { request } from "node:https";
import { BlockList, isIPv4 } from "node:net";
import { AutomationError, directSource, sourceHost } from "@/lib/automation-input";

const excluded = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) excluded.addSubnet(address, prefix);

export function publicFeedAddress(address: string): boolean {
  return isIPv4(address) && !excluded.check(address);
}

export const maxFeedBytes = 256 * 1024;
const feedType = /^(?:application\/(?:rss\+xml|atom\+xml|rdf\+xml|xml)|text\/xml)(?:\s*;|$)/i;

export async function fetchPublisherFeed(feed: string, allowedHost: string, approvedFeedBurner = false): Promise<string> {
  const url = new URL(directSource(feed));
  if (sourceHost(url.href) !== allowedHost && !(approvedFeedBurner && url.hostname === "feeds.feedburner.com")) {
    throw new AutomationError("Feed domain does not match the publisher.");
  }
  const resolver = new Resolver({ timeout: 1800, tries: 1 });
  const answers = await resolver.resolve4(url.hostname).catch(() => {
    throw new AutomationError("Feed DNS lookup failed.", 502);
  });
  if (!answers.length || answers.some(address => !publicFeedAddress(address))) {
    throw new AutomationError("Feed DNS did not resolve exclusively to public IPv4 addresses.", 502);
  }
  const pinned = answers[0];
  return new Promise((resolve, reject) => {
    const req = request(url, {
      agent: false,
      family: 4,
      lookup: (_host, _options, callback) => callback(null, pinned, 4),
      signal: AbortSignal.timeout(4300),
      headers: {
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml",
        "Accept-Encoding": "identity",
        "User-Agent": "LearnSikhi Feed Collector/1.0",
      },
    }, res => {
      const status = res.statusCode || 0;
      if (status !== 200 || !feedType.test(String(res.headers["content-type"] || "")) ||
          !/^identity$/i.test(String(res.headers["content-encoding"] || "identity")) ||
          Number(res.headers["content-length"]) > maxFeedBytes) {
        res.destroy();
        reject(new AutomationError(status >= 300 && status < 400
          ? "Feed redirected. Register the publisher’s final feed URL."
          : "Feed response was unavailable, oversized or not XML.", 502));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxFeedBytes) {
          reject(new AutomationError("Feed exceeded 256 KiB.", 502));
          res.destroy();
          return;
        }
        chunks.push(chunk);
      });
      res.once("end", () => {
        try {
          resolve(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
        } catch {
          reject(new AutomationError("Feed must be UTF-8 XML.", 502));
        }
      });
      res.once("error", () => reject(new AutomationError("Feed connection interrupted.", 502)));
      res.once("aborted", () => reject(new AutomationError("Feed response ended early.", 502)));
    });
    req.once("error", () => reject(new AutomationError("Feed connection failed or timed out.", 502)));
    req.end();
  });
}
