import { describe, expect, it } from "vitest";
import { rebaseCmsContent, type CmsContent } from "@/lib/cms-rebase";
import { DEFAULT_CMS_ANNOUNCEMENT, DEFAULT_CMS_VISUAL_TOKENS, type CmsNavItem } from "@/lib/visual-cms";

const nav = (...ids: string[]): CmsNavItem[] => ids.map((id, order) => ({ id, label: id, href: `/${id}`, location: "header", visible: true, order }));
const content = (o: Partial<CmsContent> = {}): CmsContent => ({
  slots: {}, sections: {}, pages: {}, navigation: nav("home", "learn"), announcement: DEFAULT_CMS_ANNOUNCEMENT, visualTokens: DEFAULT_CMS_VISUAL_TOKENS, ...o,
});
const t = (text: string) => ({ text });

describe("putting my changes on top of the latest version", () => {
  it("keeps their newer published change and my own change, and never undoes theirs", () => {
    const base = content({ slots: { a: t("A0"), b: t("B0") } });
    const mine = content({ slots: { a: t("A-mine"), b: t("B0") } });
    const theirs = content({ slots: { a: t("A0"), b: t("B-published") } });
    const r = rebaseCmsContent(base, mine, theirs);
    expect(r.merged.slots).toEqual({ a: t("A-mine"), b: t("B-published") });
    expect(r.bothChanged).toEqual([]);
    expect(r.mineCount).toBe(1);
  });
  it("when both changed the same item differently, mine is kept and the item is listed for review", () => {
    const r = rebaseCmsContent(content({ slots: { a: t("0") } }), content({ slots: { a: t("mine") } }), content({ slots: { a: t("theirs") } }));
    expect(r.merged.slots.a).toEqual(t("mine"));
    expect(r.bothChanged).toEqual(['Text "a"']);
  });
  it("additions and removals on either side are kept", () => {
    const base = content({ sections: { s1: { hidden: true }, s2: { order: 1 } } });
    const mine = content({ sections: { s1: { hidden: true }, s2: { order: 1 }, mineNew: { order: 3 } } });
    const theirs = content({ sections: { s2: { order: 1 }, theirsNew: { hidden: true } } }); // they removed s1
    expect(rebaseCmsContent(base, mine, theirs).merged.sections).toEqual({ s2: { order: 1 }, mineNew: { order: 3 }, theirsNew: { hidden: true } });
  });
  it("menu: their new item is kept, my reorder is kept", () => {
    const base = content({ navigation: nav("home", "learn") });
    const mine = content({ navigation: nav("learn", "home") });
    const theirs = content({ navigation: nav("home", "learn", "heritage") });
    const r = rebaseCmsContent(base, mine, theirs);
    expect(r.merged.navigation.map((n) => n.id)).toEqual(["learn", "home", "heritage"]);
    expect(r.merged.navigation.map((n) => n.order)).toEqual([0, 1, 2]);
  });
  it("with no changes of mine the result is exactly the latest version", () => {
    const base = content({ slots: { a: t("0") } });
    const theirs = content({ slots: { a: t("1"), z: t("new") }, navigation: nav("home") });
    const r = rebaseCmsContent(base, base, theirs);
    expect(r.merged).toEqual(theirs);
    expect(r.mineCount).toBe(0);
  });
});
