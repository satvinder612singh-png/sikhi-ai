import { describe, expect, it } from "vitest";
import {
  CMS_PAGE_TEMPLATES,
  collectRemovedForRecycle,
  pruneRecycleBin,
  sanitizeCmsBlock,
  sanitizeCmsPage,
  sanitizeCmsPages,
  sanitizeRecycleBin,
} from "@/lib/cms-pages";
import { authorizeCmsChange, changedAreas, type CmsComparable } from "@/lib/cms-modes";
import { buildConfigExport, parseConfigImport } from "@/lib/cms-config-io";
import { DEFAULT_VISUAL_CMS_STATE, normalizeVisualCmsState, toPublicVisualCmsState } from "@/lib/visual-cms";

const base = (): CmsComparable => ({
  slots: {},
  announcement: { enabled: false, text: "", href: "" },
  sections: {},
  visualTokens: DEFAULT_VISUAL_CMS_STATE.visualTokens,
  navigation: DEFAULT_VISUAL_CMS_STATE.navigation,
  pages: {},
});

describe("blocks hold plain text and safe URLs only", () => {
  it("strips markup and scripts from text", () => {
    const b = sanitizeCmsBlock({ type: "paragraph", text: "Hello <script>alert(1)</script><b>world</b>" }, 0)!;
    expect(b.text).toBe("Hello world");
  });
  it.each(["javascript:alert(1)", "data:text/html,<x>", "vbscript:x"])("rejects hostile button href %s", (href) => {
    expect(sanitizeCmsBlock({ type: "button", text: "Go", href }, 0)).toBeNull();
  });
  it("a protocol-relative link can only ever become an https link, never an in-site path", () => {
    const b = sanitizeCmsBlock({ type: "button", text: "Go", href: "//evil.example/x" }, 0);
    expect(b === null || /^https:\/\//.test(b.href || "")).toBe(true);
  });
  it("rejects an image block with an unsafe URL and unknown block types", () => {
    expect(sanitizeCmsBlock({ type: "image", imageUrl: "javascript:x" }, 0)).toBeNull();
    expect(sanitizeCmsBlock({ type: "html", text: "<iframe>" }, 0)).toBeNull();
    expect(sanitizeCmsBlock({ type: "embed", src: "https://x" }, 0)).toBeNull();
  });
  it("ignores unknown properties (no style/html/onclick fields survive)", () => {
    const b = sanitizeCmsBlock({ type: "heading", text: "Hi", style: "x", html: "<i>", onclick: "x()" }, 0)!;
    expect(Object.keys(b).sort()).toEqual(["id", "level", "text", "type"]);
  });
});

describe("pages", () => {
  it("require a valid slug and title; slugs cannot traverse or contain slashes", () => {
    for (const slug of ["", "A B", "../x", "a/b", "-x", "x"]) {
      expect(sanitizeCmsPage({ slug, title: "T" })).toBeNull();
    }
    expect(sanitizeCmsPage({ slug: "about-us", title: "About" })?.slug).toBe("about-us");
    expect(sanitizeCmsPage({ slug: "about-us", title: "" })).toBeNull();
  });
  it("caps page count and de-duplicates slugs", () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ slug: `page-${i}`, title: "T" }));
    expect(Object.keys(sanitizeCmsPages(many)).length).toBe(40);
    const dup = sanitizeCmsPages([{ slug: "same-x", title: "First" }, { slug: "same-x", title: "Second" }]);
    expect(dup["same-x"].title).toBe("First");
  });
  it("every built-in template passes the sanitizer unchanged in block count", () => {
    for (const t of CMS_PAGE_TEMPLATES) {
      const page = sanitizeCmsPage({ slug: `tpl-${t.id}`, title: t.label, template: t.id, blocks: t.blocks });
      expect(page, t.id).not.toBeNull();
      expect(page!.blocks.length, t.id).toBe(t.blocks.length);
    }
  });
  it("hidden pages are removed from the public state; the recycle bin never is exposed", () => {
    const state = normalizeVisualCmsState({
      pages: [
        { slug: "visible-one", title: "V" },
        { slug: "secret-draft", title: "S", hidden: true },
      ],
      recycleBin: [{ kind: "page", label: "x", page: { slug: "old-page", title: "Old" } }],
    });
    const pub = toPublicVisualCmsState(state) as unknown as Record<string, unknown>;
    expect(Object.keys(pub.pages as object)).toEqual(["visible-one"]);
    expect(pub).not.toHaveProperty("recycleBin");
    expect(pub).not.toHaveProperty("editorPermissions");
  });
});

describe("mode and role authorisation (pure)", () => {
  const founder = { isFounder: true, canEditNavigation: true, canEditDesignTokens: true };
  const editor = { isFounder: false, canEditNavigation: true, canEditDesignTokens: false };

  it("detects which areas changed", () => {
    const a = base();
    const b = base();
    b.slots = { "home.title": { text: "Hi" } };
    b.visualTokens = { ...b.visualTokens, cardRadius: b.visualTokens.cardRadius === "md" ? "lg" : "md" };
    expect(changedAreas(a, b).sort()).toEqual(["slots", "tokens"]);
  });
  it("timestamps stamped on slots do not count as a change", () => {
    const a = base();
    a.slots = { k: { text: "x", updatedAt: "1", updatedBy: "a" } };
    const b = base();
    b.slots = { k: { text: "x", updatedAt: "2", updatedBy: "b" } };
    expect(changedAreas(a, b)).toEqual([]);
  });
  it("editing text inside an existing page is content; adding/removing/reordering blocks is structure", () => {
    const page = sanitizeCmsPage({ slug: "about-us", title: "About", blocks: [{ id: "p1", type: "paragraph", text: "one" }] })!;
    const a = base();
    a.pages = { "about-us": page };
    const textEdit = base();
    textEdit.pages = { "about-us": { ...page, blocks: [{ ...page.blocks[0], text: "two" }] } };
    expect(changedAreas(a, textEdit)).toEqual(["pageContent"]);
    const added = base();
    added.pages = { "about-us": { ...page, blocks: [...page.blocks, { id: "p2", type: "divider" }] } };
    expect(changedAreas(a, added)).toEqual(["pageStructure"]);
    const gone = base();
    expect(changedAreas(a, gone)).toEqual(["pageStructure"]);
  });
  it("a Page Editor cannot change page structure, tokens (unless allowed) or nav (unless allowed)", () => {
    expect(authorizeCmsChange(editor, ["pageStructure"]).ok).toBe(false);
    expect(authorizeCmsChange(editor, ["tokens"]).ok).toBe(false);
    expect(authorizeCmsChange({ ...editor, canEditDesignTokens: true }, ["tokens"]).ok).toBe(true);
    expect(authorizeCmsChange({ ...editor, canEditNavigation: false }, ["navigation"]).ok).toBe(false);
    expect(authorizeCmsChange(editor, ["slots", "pageContent", "sections"]).ok).toBe(true);
  });
  it("a declared mode only permits that mode's areas, even for the Founder", () => {
    expect(authorizeCmsChange(founder, ["slots"], "content").ok).toBe(true);
    expect(authorizeCmsChange(founder, ["slots", "tokens"], "content").ok).toBe(false);
    expect(authorizeCmsChange(founder, ["navigation"], "design").ok).toBe(false);
    expect(authorizeCmsChange(founder, ["pageStructure", "navigation"], "management").ok).toBe(true);
    expect(authorizeCmsChange(founder, ["slots"], "bogus").ok).toBe(false);
  });
});

describe("recycle bin", () => {
  it("records removed pages and navigation items", () => {
    const page = sanitizeCmsPage({ slug: "old-page", title: "Old" })!;
    const nav = DEFAULT_VISUAL_CMS_STATE.navigation[0];
    const items = collectRemovedForRecycle(
      { pages: { "old-page": page }, navigation: DEFAULT_VISUAL_CMS_STATE.navigation },
      { pages: {}, navigation: DEFAULT_VISUAL_CMS_STATE.navigation.slice(1) },
      "founder@example.test",
      "2026-12-11T00:00:00.000Z"
    );
    expect(items.map((i) => i.kind).sort()).toEqual(["nav", "page"]);
    expect(items.find((i) => i.kind === "nav")?.nav?.id).toBe(nav.id);
    expect(sanitizeRecycleBin(items)).toHaveLength(2);
  });
  it("drops entries older than 30 days and caps the size", () => {
    const old = { id: "a", kind: "page" as const, label: "x", deletedAt: "2026-01-01T00:00:00Z", deletedBy: "f" };
    const fresh = { ...old, id: "b", deletedAt: "2026-12-10T00:00:00Z" };
    expect(pruneRecycleBin([old, fresh], Date.parse("2026-12-11T00:00:00Z")).map((i) => i.id)).toEqual(["b"]);
  });
});

describe("configuration export / import", () => {
  it("export leaves out permissions and the recycle bin", () => {
    const exp = buildConfigExport(normalizeVisualCmsState({ recycleBin: [{ kind: "page", label: "x", page: { slug: "old-page", title: "Old" } }] }));
    const json = JSON.stringify(exp);
    expect(json).not.toContain("editorPermissions");
    expect(json).not.toContain("recycleBin");
    expect(exp.format).toBe("learnsikhi-cms-config");
  });
  it("round-trips a valid configuration", () => {
    const state = normalizeVisualCmsState({ pages: [{ slug: "about-us", title: "About", blocks: [{ type: "paragraph", text: "Hi" }] }] });
    const res = parseConfigImport(JSON.parse(JSON.stringify(buildConfigExport(state))), "founder@example.test");
    expect(res.ok).toBe(true);
    expect(res.ok && Object.keys(res.data.pages)).toEqual(["about-us"]);
  });
  it("rejects wrong formats, versions and oversize files", () => {
    expect(parseConfigImport({ format: "other" }, "f").ok).toBe(false);
    expect(parseConfigImport({ format: "learnsikhi-cms-config", formatVersion: 99, data: {} }, "f").ok).toBe(false);
    expect(parseConfigImport("string", "f").ok).toBe(false);
    const huge = { format: "learnsikhi-cms-config", formatVersion: 1, data: { slots: {}, pad: "x".repeat(800_000) } };
    expect(parseConfigImport(huge, "f").ok).toBe(false);
  });
  it("drops protected (scripture/security) slot keys and hostile content from an imported file", () => {
    const res = parseConfigImport(
      {
        format: "learnsikhi-cms-config",
        formatVersion: 1,
        data: {
          slots: { "gurbani.mool": { text: "changed" }, "security.flag": { text: "x" }, "home.title": { text: "<script>x</script>Hello" } },
          pages: [{ slug: "bad-page", title: "T", blocks: [{ type: "button", text: "Go", href: "javascript:alert(1)" }] }],
        },
      },
      "f"
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(Object.keys(res.data.slots)).toEqual(["home.title"]);
    expect(res.data.slots["home.title"].text).toBe("Hello");
    expect(res.data.pages["bad-page"].blocks).toEqual([]);
    expect(res.dropped.slots.length).toBe(2);
  });
});
