import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { CLOSED_PAGES, isRemovedPublicHref } from "@/lib/public-feature-gates";
import { SITE_LINKS } from "@/lib/site-structure";
// @ts-expect-error plain .mjs config has no type declarations
import config from "../../next.config.mjs";

type Rule = { source: string; destination: string; permanent: boolean; has?: { key: string; value?: string }[] };
const src = (f: string) => readFileSync(f, "utf8");

describe("reading-first: catalogues and duplicate pages are closed", () => {
  it("sends every closed page to an open one, reversibly", async () => {
    const rules: Rule[] = await config.redirects();
    for (const [from, to] of Object.entries(CLOSED_PAGES)) {
      expect(rules.find((r) => r.source === from && !r.has), from).toMatchObject({ destination: to, permanent: false });
      expect(isRemovedPublicHref(to), to).toBe(false);
      expect(existsSync(`app${from}/page.tsx`), `${from} is kept`).toBe(true);
    }
    expect(rules.every((r) => r.permanent === false)).toBe(true);
  });
  it("opens old article links before anything else", async () => {
    const rules: Rule[] = await config.redirects();
    expect(rules.slice(0, 3).map((r) => [r.source, r.destination])).toEqual([["/", "/sikhstacks/:slug"], ["/sangat", "/sikhstacks/:slug"], ["/publications", "/sikhstacks/:slug"]]);
  });
  it("lists no closed page in the menus or the sitemap", async () => {
    for (const l of SITE_LINKS) expect(isRemovedPublicHref(l.href), l.href).toBe(false);
    for (const e of (await sitemap())) expect(isRemovedPublicHref(new URL(e.url).pathname), e.url).toBe(false);
  });
  it("keeps the list of outside archives for the Founder, hidden from visitors", () => {
    expect(src("app/sources/page.tsx")).toMatch(/sectionKey="sources\.archives"[^>]* defaultHidden>/);
  });
  it("reads every published article in SikhStacks, in full", () => {
    expect(src("app/articles/[slug]/page.tsx")).toContain("redirect(`/sikhstacks/${encodeURIComponent(article.slug)}`)");
    expect(src("components/stories/reader.tsx")).toContain("<ArticleMarkdownRenderer content={a.content_markdown}");
  });
});
