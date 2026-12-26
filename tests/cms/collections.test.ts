/** The Founder's edits to collections and to any page's words: what is accepted, and what visitors receive. Synthetic text only. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());

import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/cms/route";
import { collectionDefaults } from "@/lib/collection-defaults";
import { applyRecords, cleanValue, COLLECTIONS, missingFields, publicRecords, sanitizeRecords } from "@/lib/collections";
import { getPublicKhojiLibrary } from "@/lib/khoji/public-library";
import { blockKey, pageOf, pictureAddress, pictureKey, wordsKey, wordsProblem } from "@/lib/page-words";
import { SIKH_HISTORY_TIMELINE } from "@/lib/sikh-history-data";
import { HERITAGE_ATLAS_LOCATIONS } from "@/lib/sikh-heritage-atlas";
import { DEFAULT_MAIN_MENU, mainMenu, sanitizeCmsSlots, sanitizeNavItems } from "@/lib/visual-cms";

const first = SIKH_HISTORY_TIMELINE[0], key = `timeline:${first.id}`;
const added = { added: true, values: { title: "A synthetic event", dateLabel: "1555 CE", yearSort: 1555, period: "guru_period", summary: "Invented for a test." } };

describe("collections", () => {
  it("change nothing until the Founder does", () => {
    for (const c of COLLECTIONS) {
      const base = collectionDefaults(c.id);
      expect(base.length, c.id).toBeGreaterThan(0);
      expect(applyRecords(c.id, base, {})).toBe(base);
      expect(new Set(base.map((x) => x.id)).size, c.id).toBe(base.length);
      // Every built-in entry can be opened in its form without anything missing.
      for (const e of base) expect(missingFields(c, e), `${c.id} ${e.id}`).toEqual([]);
    }
  });
  it("apply edits, additions, hiding, archiving and order", () => {
    const edited = applyRecords("timeline", SIKH_HISTORY_TIMELINE, sanitizeRecords({ [key]: { values: { title: "Edited" } }, "timeline:new-one": added }));
    expect(edited.find((e) => e.id === first.id)!).toMatchObject({ title: "Edited", summary: first.summary });
    expect(first.title).not.toBe("Edited");
    expect(edited.map((e) => e.yearSort)).toEqual([...edited.map((e) => e.yearSort)].sort((a, b) => a - b));
    expect(edited.find((e) => e.id === "new-one")).toMatchObject({ yearSort: 1555, personalities: [], references: [] });
    expect(applyRecords("timeline", SIKH_HISTORY_TIMELINE, { [key]: { hidden: true } }).some((e) => e.id === first.id)).toBe(false);
    expect(applyRecords("timeline", SIKH_HISTORY_TIMELINE, { [key]: { hidden: true } }, "hidden").some((e) => e.id === first.id)).toBe(true);
    expect(applyRecords("timeline", SIKH_HISTORY_TIMELINE, { [key]: { archived: true } }, "hidden").some((e) => e.id === first.id)).toBe(false);
    const base = collectionDefaults("archives"), ids = base.map((x) => x.id).reverse();
    expect(applyRecords("archives", base, { "archives:@order": { order: ids } }).map((x) => x.id)).toEqual(ids);
  });
  it("keep an unfinished entry off the website", () => {
    const records = sanitizeRecords({ "timeline:new-one": { added: true, values: { title: "Only a title" } } });
    expect(applyRecords("timeline", SIKH_HISTORY_TIMELINE, records)).toHaveLength(SIKH_HISTORY_TIMELINE.length);
    expect(applyRecords("timeline", SIKH_HISTORY_TIMELINE, records, "all")).toHaveLength(SIKH_HISTORY_TIMELINE.length + 1);
  });
  it("accept only known collections, fields and safe values", () => {
    const clean = sanitizeRecords({
      [key]: { values: { title: " Tidy  me ", yearSort: "abc", period: "not-a-period", id: "x", __proto__: { a: 1 }, summary: 7, connectedManuscripts: [{ title: "A", href: "javascript:alert(1)" }, { title: "B", href: "/sources", extra: "x" }] }, hidden: "yes", owner: "me" },
      "gurbani:line-1": { values: { title: "x" } }, "timeline:../../x": { hidden: true }, "khoji:guru-1": { added: true, values: { title: "Not addable" } }, "sources:sggs-ang-1": { values: { gurmukhi: "ਬਦਲਿਆ", title: "Kept" } },
    });
    expect(clean).toEqual({
      [key]: { values: { title: "Tidy me", connectedManuscripts: [{ title: "A", href: "" }, { title: "B", href: "/sources" }] } },
      "khoji:guru-1": { values: { title: "Not addable" } }, "sources:sggs-ang-1": { values: { title: "Kept" } },
    });
  });
  it("never offer Gurbani for editing", () => {
    for (const c of COLLECTIONS) for (const f of c.fields) expect(f.key).not.toMatch(/gurmukhi_text|^gurmukhi$|keyQuote|translation/);
  });
  it("send visitors nothing of a hidden or archived entry", () => {
    expect(publicRecords({ [key]: { hidden: true, values: { title: "SECRET" } }, "timeline:new-one": { ...added, archived: true } })).toEqual({ [key]: { hidden: true } });
  });
  it("carry timeline edits into Khoji, and leave the built-in library alone", () => {
    const timeline = applyRecords("timeline", SIKH_HISTORY_TIMELINE, sanitizeRecords({ "timeline:new-one": added }));
    const edited = getPublicKhojiLibrary({ timeline, places: HERITAGE_ATLAS_LOCATIONS });
    expect(edited.records.find((r) => r.id === "new-one")).toMatchObject({ title: "A synthetic event", kind: "event" });
    expect(getPublicKhojiLibrary().records.some((r) => r.id === "new-one")).toBe(false);
  });
});

describe("saving and publishing collections", () => {
  const post = (body: unknown) => POST(new NextRequest("https://site.test/api/cms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  const live = async () => (await (await GET(new NextRequest("https://site.test/api/cms"))).json()).published;
  const base = () => ({ expectedVersion: (state.db.read("site_settings/visual_cms") as { version: number }).version, expectedDraftRevision: (state.db.read("site_settings/visual_cms_draft") as { draftRevision?: string } | undefined)?.draftRevision ?? null });
  const founder = () => signInAs({ uid: "f1", email: FOUNDER_EMAIL });
  beforeEach(() => { resetState(); state.db.seed("site_settings/visual_cms", { version: 1, slots: {}, pages: [], editorPermissions: { pageEditorCanPublish: true, pageEditorCanEditNavigation: true, pageEditorCanEditDesignTokens: true } }); });

  it("a draft is private; publishing shows it; going back restores what was there", async () => {
    founder();
    expect((await post({ action: "save_draft", autosave: true, ...base(), slots: {}, records: { [key]: { values: { title: "Drafted" } } } })).status).toBe(200);
    expect(state.moderationLogs).toHaveLength(0);
    expect((await live()).records).toEqual({});
    expect((await post({ action: "publish", ...base(), slots: {}, records: { [key]: { values: { title: "Drafted" } } } })).status).toBe(200);
    expect((await live()).records[key].values.title).toBe("Drafted");
    expect(JSON.stringify(await live())).not.toContain(FOUNDER_EMAIL);
    expect((await post({ action: "rollback", targetVersion: 1, ...base() })).status).toBe(200);
    expect((await live()).records).toEqual({});
  });
  it("only the Founder can change them", async () => {
    signInAs({ uid: "pe", email: "editor@example.test", role: "page_editor" });
    for (const action of ["save_draft", "publish"]) expect((await post({ action, ...base(), slots: {}, records: { [key]: { hidden: true } } })).status, action).toBe(403);
    expect((await post({ action: "save_draft", ...base(), slots: { "home.title": { text: "Allowed" } } })).status).toBe(200);
    expect((await live()).records).toEqual({});
  });
  it("saving from a page that does not send them leaves them as they are", async () => {
    founder();
    await post({ action: "publish", ...base(), slots: {}, records: { [key]: { values: { title: "Kept" } } } });
    await post({ action: "publish", ...base(), slots: { "home.title": { text: "Other" } } });
    expect((await live()).records[key].values.title).toBe("Kept");
  });
});

describe("the words of any page", () => {
  it("are kept under names the site accepts, one for each original", () => {
    const keys = [wordsKey("home", "Explore Sikhi together"), blockKey("home", "LI", "A card"), pictureKey("site", "/images/a.jpg")];
    expect(sanitizeCmsSlots(Object.fromEntries(keys.map((k) => [k, { text: "New" }]))).rejectedKeys).toEqual([]);
    expect(Object.keys(sanitizeCmsSlots(Object.fromEntries(keys.map((k) => [k, { text: "New" }]))).slots)).toEqual(keys);
    expect(wordsKey("home", " Explore   Sikhi together\n")).toBe(keys[0]);
    expect(wordsKey("home", "Explore Sikhi Together")).not.toBe(keys[0]);
    expect([pageOf("/"), pageOf("/articles/some-story"), pageOf("/History")]).toEqual(["home", "articles", "history"]);
  });
  it("never include Gurbani, numbers or very long passages", () => {
    expect(wordsProblem("Explore Sikhi", false, false)).toBeNull();
    expect(wordsProblem("ਸਿੱਖੀ ਨੂੰ ਇਕੱਠੇ ਖੋਜੋ", true, false)).toBeNull();
    for (const [text, punjabi, marked] of [["ਨਮੂਨਾ ਸਤਰ ॥੧॥", true, false], ["ਨਮੂਨਾ", false, false], ["ਨਮੂਨਾ ਸਤਰ", true, true], ["15", false, false], ["→", false, false], ["x".repeat(3000), false, false]] as const) expect(wordsProblem(text, punjabi, marked), text.slice(0, 20)).not.toBeNull();
  });
  it("recognise a picture whatever size it is served in", () => {
    const site = "https://learnsikhi.com";
    expect(pictureAddress("/_next/image?url=%2Fimages%2Fa.jpg&w=640&q=75", site)).toBe("/images/a.jpg");
    expect(pictureAddress("/images/a.jpg?v=2", site)).toBe("/images/a.jpg");
    expect(pictureAddress("https://cdn.example.test/a.jpg?token=1", site)).toBe("https://cdn.example.test/a.jpg");
  });
});

describe("the main menu", () => {
  it("stays as it is for sites that have not changed it, whatever older menus hold", () => {
    expect(mainMenu(sanitizeNavItems([{ id: "old", label: "Old", href: "/news", location: "header" }]))).toBe(DEFAULT_MAIN_MENU);
    expect(DEFAULT_MAIN_MENU.map((n) => n.href)).toEqual(["/", "/khoji", "/learn", "/sikhstacks", "/sangat"]);
  });
  it("is the Founder's own once it has been changed", () => {
    const nav = sanitizeNavItems([{ id: "main-a", label: "Start", labelPa: "ਸ਼ੁਰੂ", href: "/", location: "main" }, { id: "bad", label: "Bad", href: "javascript:alert(1)", location: "main" }]);
    expect(mainMenu(nav)).toMatchObject([{ label: "Start", labelPa: "ਸ਼ੁਰੂ", href: "/", location: "main" }]);
  });
});

describe("pictures of a local preview", () => {
  const local = "http://127.0.0.1:9199/v0/b/demo.appspot.com/o/site-media%2Fpages%2Fa.png?alt=media";
  it("are refused on the real site and accepted only beside the local storage emulator", async () => {
    const { isLocalPicture } = await import("@/lib/local-picture"), picture = COLLECTIONS.find((c) => c.id === "exhibitions")!.fields.find((f) => f.kind === "image")!;
    expect(isLocalPicture(local)).toBe(false);
    expect(cleanValue(picture, local)).toBeUndefined();
    vi.stubEnv("FIREBASE_STORAGE_EMULATOR_HOST", "127.0.0.1:9199");
    expect(cleanValue(picture, local)).toBe(local);
    expect(isLocalPicture("http://example.test/a.png")).toBe(false);
    expect(isLocalPicture('http://127.0.0.1:9199/"onerror="x')).toBe(false);
    vi.unstubAllEnvs();
  });
});

describe("the links under each menu item", () => {
  it("can be renamed, hidden, moved and added to, and a page keeps its group when its link is hidden", async () => {
    const { groupForPath, groupsWith, SITE_GROUPS, SITE_LINKS } = await import("@/lib/site-structure"), { reorder } = await import("@/lib/collections");
    expect(new Set(SITE_LINKS.map((l) => l.id)).size).toBe(SITE_GROUPS.flatMap((g) => g.items).length);
    const all = SITE_LINKS.map((l) => l.id), research = groupsWith(SITE_LINKS)[0].items.map((l) => l.id), moved = [research[1], research[0], ...research.slice(2)];
    const records = sanitizeRecords({ "links:matriarchs": { hidden: true }, "links:history": { values: { label: "Timeline of history" } }, "links:links-new": { added: true, values: { label: "Letters", href: "/p/letters", group: "learn" } }, "links:@order": { order: reorder(all, moved) } });
    const groups = groupsWith(applyRecords("links", SITE_LINKS, records)), of = (id: string) => groups.find((g) => g.id === id)!.items.map((i) => i.label);
    expect(of("research").slice(0, 2)).toEqual(["Timeline of history", "Khoji"]);
    expect(of("research")).toContain("Timeline of history");
    expect(of("research")).not.toContain("The Spirit of Kaur");
    expect(of("learn").at(-1)).toBe("Letters");
    expect(of("sangat")).toEqual(SITE_GROUPS[3].items.map((i) => i.label));
    expect(groupForPath("/history")?.id).toBe("research");
    expect(groupForPath("/p/letters")).toBeNull();
    expect(groupForPath("/p/letters", applyRecords("links", SITE_LINKS, records))?.id).toBe("learn");
  });
  it("moving a few entries leaves every other entry in its place", async () => {
    const { reorder } = await import("@/lib/collections");
    expect(reorder(["a", "b", "c", "d", "e"], ["d", "b"])).toEqual(["a", "d", "c", "b", "e"]);
    expect(reorder(["a", "b"], ["x", "b", "a"])).toEqual(["b", "a"]);
  });
  it("an unsafe address is not accepted", () => {
    expect(sanitizeRecords({ "links:links-new": { added: true, values: { label: "Bad", href: "javascript:alert(1)", group: "learn" } } })["links:links-new"].values).not.toHaveProperty("href");
  });
});
