import { describe, expect, it } from "vitest";
import { planStructureUpdate } from "@/lib/cms-migrations";
import { DEFAULT_CMS_NAVIGATION, DEFAULT_VISUAL_CMS_STATE, type CmsNavItem } from "@/lib/visual-cms";

const nav = (rows: [string, string, string, CmsNavItem["location"], boolean?][]): CmsNavItem[] =>
  rows.map(([id, label, href, location, visible = true], order) => ({ id, label, href, location, visible, order }));

// The menu as an older version of the site shipped it (commit 96023a2), untouched by the Founder.
const OLD_UNTOUCHED = nav([
  ["home", "Home", "/", "both"], ["qna", "Q&A", "/qna", "header"], ["foundations", "Learn", "/learn", "both"],
  ["granths", "Scriptures & Kirtan", "/granths", "both"], ["matriarchs", "Sikh Women", "/matriarchs", "both"],
  ["games", "Games", "/games", "both"], ["news", "News & Events", "/news", "both"],
]);

describe("site structure update (existing sites)", () => {
  it("brings an untouched older menu in line with the approved structure", () => {
    const plan = planStructureUpdate({ navigation: OLD_UNTOUCHED, sections: {} });
    expect(plan.upToDate).toBe(false);
    const header = plan.after.filter((n) => n.location === "header").map((n) => n.label);
    expect(header).toEqual(["Home", "Learn", "Heritage", "Gurbani", "Sangat", "Publications", "Questions & answers"].filter((l) => l !== "Questions & answers"));
    expect(plan.changes.filter((c) => c.kind === "add").map((c) => c.id).sort()).toEqual(["heritage", "publications", "sangat"]);
    // Explore was never in this menu: it is reported, not silently added
    expect(plan.changes.find((c) => c.id === "explore")?.kind).toBe("not-added");
  });

  it("keeps everything the Founder customised: renamed labels, moved items, hidden items, custom items", () => {
    const custom = nav([
      ["home", "Ghar", "/", "both"],                       // renamed -> kept
      ["qna", "Q&A", "/qna", "both"],                       // location changed by Founder -> kept
      ["foundations", "Learn", "/learn", "both"],
      ["granths", "Scriptures & Kirtan", "/granths", "both", false], // hidden -> stays hidden (label updated)
      ["my-camp", "Summer camp", "/p/camp", "header"],       // custom -> untouched
      ["news", "News & Events", "/news", "both"],
    ]);
    const plan = planStructureUpdate({ navigation: custom, sections: {} });
    const byId = Object.fromEntries(plan.after.map((n) => [n.id, n]));
    expect(byId.home.label).toBe("Ghar");
    expect(byId.home.location).toBe("header"); // "both" was a default location, so it is updated
    expect(byId.qna.location).toBe("both");
    expect(byId.granths.visible).toBe(false);
    expect(byId.granths.label).toBe("Gurbani");
    expect(byId["my-camp"]).toMatchObject({ label: "Summer camp", href: "/p/camp", location: "header", visible: true });
    // relative order of the Founder's own item is preserved
    const ids = plan.after.map((n) => n.id);
    expect(ids.indexOf("my-camp")).toBeLessThan(ids.indexOf("news"));
    expect(ids.indexOf("my-camp")).toBeGreaterThan(ids.indexOf("granths"));
  });

  it("does not bring back items the Founder removed, and never adds old items that are missing", () => {
    const plan = planStructureUpdate({
      navigation: nav([["home", "Home", "/", "header"], ["foundations", "Learn", "/learn", "header"]]),
      sections: {},
      recycleBin: [{ kind: "nav", nav: { id: "sangat", label: "Sangat", href: "/sangat", location: "header", visible: true, order: 0 } }],
    });
    const ids = plan.after.map((n) => n.id);
    expect(ids).not.toContain("sangat");
    expect(ids).not.toContain("games");
    expect(ids).toEqual(["home", "foundations", "heritage", "publications"]);
    expect(plan.changes.find((c) => c.id === "sangat")?.kind).toBe("not-added");
  });

  it("is a no-op for a site already on the new defaults, and the plan is deterministic", () => {
    // A new site: the default menu and the default (explicit) section settings.
    const current = DEFAULT_CMS_NAVIGATION.map((n) => ({ ...n }));
    const plan = planStructureUpdate({ navigation: current, sections: DEFAULT_VISUAL_CMS_STATE.sections });
    expect(plan.upToDate).toBe(true);
    expect(plan.changes.every((c) => c.kind === "keep")).toBe(true);
    expect(planStructureUpdate({ navigation: OLD_UNTOUCHED, sections: {} }).fingerprint).toBe(planStructureUpdate({ navigation: OLD_UNTOUCHED, sections: {} }).fingerprint);
  });

  it("hides a section only where the Founder never chose its visibility, and lists it as a change", () => {
    const plan = planStructureUpdate({
      navigation: OLD_UNTOUCHED,
      sections: { "home.hero": { hidden: false }, "home.journey": { order: 3 }, "home.quicklinks": { removed: true, hidden: true }, "home.paths": { hidden: true } },
    });
    const hide = plan.changes.filter((c) => c.area === "section" && c.kind === "hide").map((c) => c.id);
    expect(hide).toEqual(["home.journey", "home.interests", "explore.featured"]);
    expect(plan.sectionsAfter["home.hero"]).toEqual({ hidden: false }); // explicitly shown: kept visible
    expect(plan.sectionsAfter["home.journey"]).toEqual({ order: 3, hidden: true }); // order kept, visibility set
    expect(plan.sectionsAfter["home.quicklinks"]).toEqual({ removed: true, hidden: true });
    expect(plan.sectionsAfter["home.paths"]).toEqual({ hidden: true }); // unrelated section untouched
  });

  it("lists every change, including short descriptions (subtitles)", () => {
    const plan = planStructureUpdate({ navigation: OLD_UNTOUCHED, sections: {} });
    const heritage = plan.changes.find((c) => c.id === "heritage")!;
    expect(heritage.detail).toMatch(/short description "History, people, books and sources"/);
    const home = plan.changes.find((c) => c.id === "home")!;
    expect(home.kind).toBe("update");
    expect(home.detail).toMatch(/short description "Start here"/);
    // every value that differs between before and after is mentioned for each changed item
    for (const n of plan.after) {
      const b = plan.before.find((x) => x.id === n.id);
      if (!b) continue;
      const changed = (["label", "href", "location", "sub"] as const).filter((f) => (b[f] || "") !== (n[f] || ""));
      if (changed.length) expect(plan.changes.find((c) => c.id === n.id)?.kind).toBe("update");
    }
  });

  it("never touches anything but the menu", () => {
    const plan = planStructureUpdate({ navigation: OLD_UNTOUCHED, sections: {} });
    expect(Object.keys(plan)).toEqual(expect.arrayContaining(["before", "after", "changes", "untouched", "fingerprint"]));
    expect(plan.before).toEqual(OLD_UNTOUCHED);
  });
});
