import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

const PUBLIC_RESEARCH_FIRST_ROUTES = [
  "/",
  "/khoji",
  "/research",
  "/sources",
  "/history",
  "/matriarchs",
  "/knowledge-graph",
  "/digitisation",
  "/library",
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

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  return PUBLIC_RESEARCH_FIRST_ROUTES.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: now,
    changeFrequency: route === "/" || route === "/sikhstacks" ? "daily" : "weekly",
    priority:
      route === "/"
        ? 1.0
        : route === "/khoji" || route === "/research" || route === "/learn"
        ? 0.9
        : 0.7,
  }));
}
