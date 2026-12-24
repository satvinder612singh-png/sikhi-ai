import type { MetadataRoute } from "next";

const PUBLIC_RESEARCH_FIRST_ROUTES = [
  "/",
  "/khoji",
  "/research",
  "/sources",
  "/history",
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
  "/ask",
  "/privacy",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://learnsikhi.org"
  ).replace(/\/+$/, "");
  const now = new Date();

  return PUBLIC_RESEARCH_FIRST_ROUTES.map((route) => ({
    url: `${baseUrl}${route}`,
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
