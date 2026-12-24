import { NextResponse } from "next/server";
import { listArticles, type ArticleRecord } from "@/lib/articles-store";
import { getSafeAdminDb } from "@/lib/firebase/admin";
import { automationExpired } from "@/lib/automation-input";
import { filterPublishedFeedPermissions, listPublishedAutomation } from "@/lib/automation-store";
import { BoundedTtlCache } from "@/lib/bounded-cache";
import { isPublicNewsEnabled } from "@/lib/public-feature-gates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type SikhiNewsCategory =
  | "Global Sangat"
  | "Punjab & Heritage"
  | "Seva & Community"
  | "Youth & Education"
  | "Kirtan & Culture";

export interface SikhiNewsItem {
  id: string;
  title: string;
  category: SikhiNewsCategory;
  sourceName: string;
  source: string;
  publishedAt: string;
  publishedAtIso?: string;
  summary: string;
  keyPoints: string[];
  whyItMatters: string;
  highlightQuote?: string;
  sourceUrl: string;
  url: string;
  internalSlug?: string;
  imageUrl: string | null;
  isCustom?: boolean;
  pinned?: boolean;
  aiEnriched?: boolean;
}

function formatDate(isoString: string): string {
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return "Recent";
  return new Date(ts).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function mapArticleToNewsItem(article: ArticleRecord): SikhiNewsItem {
  const internalUrl = `/articles/${article.slug}`;
  const publishedIso = article.created_at;
  return {
    id: `sikhstacks-${article.id}`,
    title: article.title,
    category: "Global Sangat",
    sourceName: article.source_name || "SikhStacks",
    source: article.source_name || "SikhStacks",
    publishedAt: formatDate(publishedIso),
    publishedAtIso: publishedIso,
    summary: article.summary_short,
    keyPoints: [
      article.summary_short,
      article.source_name
        ? `Cited Source: ${article.source_name}`
        : "Published on SikhStacks",
    ],
    whyItMatters: "Published directly on Learn Sikhi.",
    sourceUrl: internalUrl,
    url: internalUrl,
    internalSlug: article.slug,
    imageUrl: article.cover_image_url || null,
    isCustom: true,
    pinned: true,
    aiEnriched: false,
  };
}

type PublishedAutomation = Awaited<ReturnType<typeof listPublishedAutomation>>;
const automationCache = new BoundedTtlCache<PublishedAutomation>({ maxEntries: 1, defaultTtlMs: 30_000 });
let loadingAutomation: Promise<PublishedAutomation> | undefined;

async function automationNews(): Promise<SikhiNewsItem[]> {
  const { db } = getSafeAdminDb();
  if (!db) return [];
  let entries = automationCache.get("published");
  if (!entries) {
    loadingAutomation ??= listPublishedAutomation(db).then(items => {
      automationCache.set("published", items);
      return items;
    }).catch(() => []).finally(() => { loadingAutomation = undefined; });
    entries = await loadingAutomation;
  }
  const now = new Date().toISOString();
  const permitted = await filterPublishedFeedPermissions(db, entries, now).catch(() =>
    entries.filter(entry => !entry.publisherId && !entry.permissionVersion));
  const categories: Record<PublishedAutomation[number]["kind"], SikhiNewsCategory> = {
    news: "Global Sangat", event: "Seva & Community", flyer: "Kirtan & Culture",
    research: "Youth & Education", history: "Punjab & Heritage",
  };
  return permitted.filter(entry => {
    try {
      const h = new URL(entry.sourceUrl).hostname.toLowerCase();
      if (/(?:^|\.)sgpc\.(?:net|org)$/i.test(h)) return false;
    } catch {
      return false;
    }
    return !automationExpired(entry, now) &&
      (!entry.permissionExpiresAt || entry.permissionExpiresAt > now);
  }).map(entry => ({
    id: "automation-" + entry.id,
    title: entry.title,
    summary: entry.summary,
    category: categories[entry.kind],
    source: entry.attribution,
    sourceName: entry.attribution,
    sourceUrl: entry.sourceUrl,
    url: entry.sourceUrl,
    publishedAt: formatDate(entry.sourcePublishedAt || entry.publishAt),
    publishedAtIso: entry.sourcePublishedAt || entry.publishAt,
    keyPoints: [
      ...(entry.eventStartsAt ? ["Event starts " + entry.eventStartsAt] : []),
      ...(entry.eventEndsAt ? ["Event ends " + entry.eventEndsAt] : []),
    ],
    whyItMatters: "",
    imageUrl: null,
  }));
}

export async function GET() {
  if (!isPublicNewsEnabled()) {
    return NextResponse.json(
      { ok: false, error: "News section is archived." },
      { status: 404, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
  try {
    const [{ articles }, automationItems] = await Promise.all([listArticles({ status: "published" }), automationNews()]);
    const items = [...automationItems.slice(0, 12), ...articles.slice(0, 12).map(mapArticleToNewsItem)];
    return NextResponse.json({
      ok: true,
      items,
      updatedAt: new Date().toISOString(),
      sourceMode: automationItems.length ? "editorial" : "manual-only",
    });
  } catch {
    return NextResponse.json({
      ok: true,
      items: [],
      updatedAt: new Date().toISOString(),
      sourceMode: "manual-only",
    });
  }
}
