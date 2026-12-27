import type { MetadataRoute } from "next";
import { isClosedHref } from "@/lib/page-visibility";
import { readHiddenPages } from "@/lib/page-visibility-server";
import { livePapers } from "@/lib/papers/public";
import { SITE_URL } from "@/lib/site-url";

const PUBLIC_RESEARCH_FIRST_ROUTES = [
  "/",
  "/khoji",
  "/research",
  "/sources",
  "/history",
  "/matriarchs",
  "/learn",
  "/dictionary",
  "/gurmukhi",
  "/sikhstacks",
  "/sikhinterest",
  "/exhibitions",
  "/sangat",
  "/qna",
  "/circles",
  "/privacy",
] as const;

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date(), hidden = await readHiddenPages();

  // Draft chapters are open to readers but stay out of search engines until an editor has checked them (see robots.ts).
  const khoji = ["map", "atlas", "timeline", "parallel", "economics", "population", "library"].map((v) => `/khoji/${v}`);
  // Approved research papers have been checked, so search engines may list them.
  const papers = isClosedHref("/sikhstacks", hidden) ? [] : (await livePapers()).map((p) => ({ url: `${SITE_URL}/sikhstacks/papers/${p.slug}`, lastModified: new Date(p.updated_at), changeFrequency: "monthly" as const, priority: 0.8 }));
  return [...PUBLIC_RESEARCH_FIRST_ROUTES, ...khoji].filter((route) => !isClosedHref(route, hidden)).map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: now,
    changeFrequency: route === "/" || route === "/sikhstacks" ? "daily" : "weekly",
    priority:
      route === "/"
        ? 1.0
        : route === "/khoji" || route === "/research" || route === "/learn"
        ? 0.9
        : 0.7,
  } as MetadataRoute.Sitemap[number])).concat(papers);
}
