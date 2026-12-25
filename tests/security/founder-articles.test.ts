/** The Founder's articles: who can reach them, what is saved, and what visitors can ever receive. Synthetic text only. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state, type TestSession } from "./helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import * as publicArticle from "@/app/api/articles/[slug]/route";
import * as one from "@/app/api/founder/articles/[id]/route";
import * as all from "@/app/api/founder/articles/route";
import * as research from "@/app/api/khoji/research/route";
import { NextRequest } from "next/server";
import { readerLabel } from "@/lib/founder/article-types";

const URL_ = "https://site.test/api/founder/articles";
const founder = () => signInAs({ uid: "founder", email: FOUNDER_EMAIL });
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const json = async (res: Response) => ({ status: res.status, ...(await res.json()) });
const create = async (body: unknown = { title: "A synthetic article" }) => json(await all.POST(jsonRequest(URL_, { body })));
const open = async (id: string, query = "") => json(await one.GET(jsonRequest(`${URL_}/${id}${query}`, { method: "GET" }), at(id)));
const save = async (id: string, rev: number, fields: object, extra: object = {}) => json(await one.PATCH(jsonRequest(`${URL_}/${id}`, { method: "PATCH", body: { rev, fields, ...extra } }), at(id)));
const act = async (id: string, action: string, extra: object = {}) => json(await one.POST(jsonRequest(`${URL_}/${id}`, { body: { action, ...extra } }), at(id)));
const visitor = async (slug: string) => { signInAs(null); const res = await publicArticle.GET(new Request(`https://site.test/api/articles/${slug}`), { params: Promise.resolve({ slug }) }); founder(); return json(res); };
const TEXT = "## Part one\n\nThis is the complete synthetic text of the article, with FULL-ONLY words in it.\n";
const GOOD = { summary: "A summary that is long enough.", body: TEXT, citations: [{ id: "s", type: "academic_book", title: "A synthetic source" }] };
const ready = async (fields: object = {}) => { const { id } = await create(); const { rev } = await save(id, 1, { ...GOOD, verification: "sources_checked", ...fields }); return { id: id as string, rev: rev as number }; };
const RESEARCH = "# File A\n\n## LEVEL 1 — QUICK DISCOVERY\nOpen words for everyone here.\n\n## LEVEL 4 — RESEARCH DESK\nDESK-NOTES [H05F-S005]\n";
const addResearch = async (severity = "critical") => research.POST(new NextRequest(jsonRequest("https://site.test/api/khoji/research", { body: {
  format: "learnsikhi-khoji-research", version: 1, records: [], links: [], claims: [], visuals: [], gaps: [], sources: [{ id: "s1", title: "Source one" }],
  corrections: [{ id: "c1", where: "Part one", severity, finding: "A synthetic finding", correction: "Fix", docId: "file-a" }],
  documents: [{ id: "file-a", title: "File A", batch: "1", status: "held", markdown: RESEARCH }],
} })));

beforeEach(() => { resetState(); founder(); });

describe("access", () => {
  const outsiders: [string, TestSession | null, number][] = [
    ["a visitor", null, 401], ["a member", { uid: "m", email: "m@example.test" }, 403], ["a scholar", { uid: "s", email: "s@example.test", role: "scholar" }, 403], ["a sevadar", { uid: "v", email: "v@example.test", role: "sevadar" }, 403],
    ["a page editor", { uid: "e", email: "e@example.test", role: "page_editor" }, 403], ["an unverified Founder address", { uid: "x", email: FOUNDER_EMAIL, emailVerified: false }, 403], ["the Founder by cookie alone", { uid: "founder", email: FOUNDER_EMAIL, viaCookie: true }, 401],
  ];
  it.each(outsiders)("%s cannot list, read, save, publish or create", async (_name, session, status) => {
    const { id, rev } = await ready();
    const before = JSON.stringify([...state.db.docs]);
    signInAs(session);
    for (const res of [await all.GET(jsonRequest(URL_, { method: "GET" })), await all.POST(jsonRequest(URL_, { body: { title: "x" } })), await one.GET(jsonRequest(`${URL_}/${id}`, { method: "GET" }), at(id)), await one.PATCH(jsonRequest(`${URL_}/${id}`, { method: "PATCH", body: { rev, fields: { title: "x" } } }), at(id)), await one.POST(jsonRequest(`${URL_}/${id}`, { body: { action: "publish", rev, confirmed: true } }), at(id))]) {
      expect(res.status).toBe(status);
      expect(res.headers.get("cache-control")).toContain("no-store");
      expect(await res.text()).not.toMatch(/FULL-ONLY|synthetic/);
    }
    expect(JSON.stringify([...state.db.docs])).toBe(before);
  });
});

describe("writing", () => {
  it("saves privately: nothing reaches the public collection", async () => {
    const { id } = await ready();
    expect(state.db.read(`articles/${id}`)).toBeUndefined();
    expect((await visitor("a-synthetic-article")).status).toBe(404);
    expect((await open(id)).article).toMatchObject({ body: TEXT.trim() === "" ? "" : TEXT, title: "A synthetic article" });
  });
  it("uses an article again that was started and never written in", async () => {
    const first = await create({}), second = await create({});
    expect(second.id).toBe(first.id);
    await save(first.id, 1, { title: "Now it has a title" });
    expect((await create({})).id).not.toBe(first.id);
  });
  it("refuses a save made from an older state, and says so", async () => {
    const { id, rev } = await ready();
    await save(id, rev, { title: "Newer title" });
    const late = await save(id, rev, { title: "Older window" });
    expect(late).toMatchObject({ status: 409, conflict: true });
    expect((await open(id)).article.title).toBe("Newer title");
  });
  it("ignores unknown fields and unsafe values", async () => {
    const { id, rev } = await ready();
    await save(id, rev, { rev: 99, author_id: "someone", archived: true, review_status: "independently_reviewed", source_url: "javascript:alert(1)", cover_image_url: "javascript:alert(1)", mode: "secret", verification: "independently_reviewed" });
    const { article } = await open(id);
    expect(article).toMatchObject({ rev, author_id: "founder", archived: false, source_url: null, cover_image_url: null, mode: "full", verification: "sources_checked" });
  });
  it("keeps versions, and can go back without losing the current text", async () => {
    const { id, rev } = await ready();
    const second = await save(id, rev, { body: "A different text altogether, for now." });
    const { versions } = await open(id);
    const first = versions.find((v: { n: number }) => v.n === 2);
    expect((await open(id, `?version=${first.id}`)).fields.body).toBe(TEXT);
    const back = await act(id, "restore_version", { version: first.id, rev: second.rev });
    expect(back.article.body).toBe(TEXT);
    const kinds = back.versions.map((v: { kind: string }) => v.kind);
    expect(kinds.slice(0, 2)).toEqual(["restored", "saved"]);
    const kept = back.versions.find((v: { kind: string }) => v.kind === "saved");
    expect((await open(id, `?version=${kept.id}`)).fields.body).toBe("A different text altogether, for now.");
  });
  it("saves automatically without filling the history", async () => {
    const { id, rev } = await ready();
    let now = rev;
    for (let i = 0; i < 5; i++) now = (await save(id, now, { body: `${TEXT}${i}` }, { autosave: true })).rev;
    expect((await open(id)).versions).toHaveLength(2);
    expect((await open(id)).article.body).toBe(`${TEXT}4`);
  });
});

describe("publishing", () => {
  it("publishes the complete article, takes it down and restores it", async () => {
    const { id, rev } = await ready();
    const live = await act(id, "publish", { rev });
    expect(live).toMatchObject({ status: 200, live: { status: "published", slug: "a-synthetic-article", changed: false } });
    const seen = await visitor("a-synthetic-article");
    expect(seen.article).toMatchObject({ content_markdown: TEXT.trim(), verification: "sources_checked", review_status: "unreviewed", publication_mode: "full" });
    const next = await save(id, rev, { body: `${TEXT}\nUNFINISHED-EDIT` });
    expect(JSON.stringify(await visitor("a-synthetic-article"))).not.toContain("UNFINISHED-EDIT");
    expect((await open(id)).live.changed).toBe(true);
    await act(id, "unpublish");
    expect((await visitor("a-synthetic-article")).status).toBe(404);
    expect((await open(id)).article.body).toContain("UNFINISHED-EDIT");
    await act(id, "publish", { rev: next.rev });
    expect((await visitor("a-synthetic-article")).article.content_markdown).toContain("UNFINISHED-EDIT");
    await act(id, "archive");
    expect((await visitor("a-synthetic-article")).status).toBe(404);
    expect((await json(await all.GET(jsonRequest(URL_, { method: "GET" })))).articles[0].state).toBe("archived");
    expect((await act(id, "publish", { rev: next.rev })).status).toBe(400);
    expect((await act(id, "restore")).article.archived).toBe(false);
    expect((await visitor("a-synthetic-article")).status).toBe(404);
  });
  it("excerpt and reference publishing never send the full text anywhere public", async () => {
    const { id, rev } = await ready({ mode: "excerpt", excerpt: "Only this chosen passage is meant for readers." });
    await act(id, "publish", { rev });
    expect((await visitor("a-synthetic-article")).article.content_markdown).toBe("Only this chosen passage is meant for readers.");
    const next = await save(id, rev, { mode: "reference" });
    await act(id, "publish", { rev: next.rev });
    expect((await visitor("a-synthetic-article")).article).toMatchObject({ content_markdown: "", publication_mode: "reference" });
    const everythingElse = [...state.db.docs].filter(([path]) => !path.startsWith("founder_articles/"));
    expect(JSON.stringify(everythingElse)).not.toContain("FULL-ONLY");
  });
  it("needs a title, a summary and some text", async () => {
    const { id } = await create({ title: "" });
    const refused = await act(id, "publish", { rev: 1, confirmed: true, reason: "A long enough reason" });
    expect(refused.status).toBe(422);
    expect(refused.checks.filter((c: { level: string }) => c.level === "stop").map((c: { code: string }) => c.code)).toEqual(["title", "summary", "slug", "body"]);
  });
  it("two articles cannot take the same address", async () => {
    const a = await ready(), b = await ready();
    await act(a.id, "publish", { rev: a.rev });
    expect(await act(b.id, "publish", { rev: b.rev })).toMatchObject({ status: 409 });
    expect((await open(b.id)).live).toBeNull();
  });
});

describe("the Founder override", () => {
  it("publishes a complete held research file only with a written reason, and labels it as not verified", async () => {
    await addResearch();
    const { id } = await create({ from: { id: "file-a", part: "full" } });
    const { article } = await open(id);
    expect(article).toMatchObject({ title: "File A", verification: "unverified", origin: { id: "file-a", part: "full" } });
    expect(article.body).toContain("DESK-NOTES");
    expect(article.body).not.toMatch(/^# File A/);
    const { rev } = await save(id, 1, { summary: GOOD.summary });
    const first = await act(id, "publish", { rev });
    expect(first).toMatchObject({ status: 409, needs: "confirmation" });
    expect(first.checks.filter((c: { level: string }) => c.level === "override").map((c: { code: string }) => c.code)).toEqual(["corrections", "held", "unverified", "internal"]);
    expect(await act(id, "publish", { rev, confirmed: true, reason: "short" })).toMatchObject({ status: 409, needs: "reason" });
    expect(state.db.read(`articles/${id}`)).toBeUndefined();
    expect((await act(id, "publish", { rev, confirmed: true, reason: "Released for comment by readers" })).status).toBe(200);
    const seen = (await visitor("file-a")).article;
    expect(seen).toMatchObject({ verification: "unverified", review_status: "unreviewed", reviewed_by_name: null });
    expect(readerLabel(seen).label).toBe("Not yet verified");
    expect(JSON.stringify(seen)).not.toContain("Released for comment");
    expect(state.moderationLogs.at(-1)).toMatchObject({ action: "founder_publish_override", targetId: id });
    expect(String(state.moderationLogs.at(-1)!.reason)).toContain("Released for comment by readers");
    expect(state.db.read("khoji_items/document--file-a")).toMatchObject({ status: "held" });
  });
  it("cannot claim checked sources while a serious correction is open", async () => {
    await addResearch();
    const { id } = await create({ from: { id: "file-a", part: "levels" } });
    expect((await open(id)).article.body).toMatch(/^## In brief\n\nOpen words/);
    expect((await open(id)).article.body).not.toContain("DESK-NOTES");
    const { rev } = await save(id, 1, { summary: GOOD.summary, verification: "sources_checked" });
    const refused = await act(id, "publish", { rev, confirmed: true, reason: "A long enough reason" });
    expect(refused.status).toBe(422);
    expect(refused.checks.find((c: { code: string }) => c.code === "claim").level).toBe("stop");
  });
});

describe("articles by contributors", () => {
  const contributed = { id: "c1", slug: "by-a-member", title: "Written by a member", summary_short: "A member wrote this summary.", content_markdown: "The member’s own words, long enough to read.", author_id: "member", author_name: "Member", source_name: "Source", source_url: null, status: "published", publication_tier: "community", review_status: "independently_reviewed", reviewed_by_uid: "scholar", reviewed_by_name: "Scholar", category: "Research", tags: [], current_revision_number: 1, created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z" };
  it("can be edited, keep their author, and lose the review only when the text changes", async () => {
    state.db.seed("articles/c1", { ...contributed }); state.db.seed("article_slugs/by-a-member", { article_id: "c1" });
    const opened = await open("c1");
    expect(opened.article).toMatchObject({ body: contributed.content_markdown, author_name: "Member", author_id: "member" });
    const same = await save("c1", 1, { category: "Sikh History & Itihaas" });
    await act("c1", "publish", { rev: same.rev, confirmed: true });
    expect((await visitor("by-a-member")).article).toMatchObject({ review_status: "independently_reviewed", author_id: "member", category: "Sikh History & Itihaas" });
    const edited = await save("c1", same.rev, { body: "The member’s own words, changed by an editor." });
    await act("c1", "publish", { rev: edited.rev, confirmed: true, reason: "Corrected with the author" });
    expect((await visitor("by-a-member")).article).toMatchObject({ review_status: "unreviewed", reviewed_by_name: null, author_id: "member" });
  });
  it("shows when the author has changed theirs since, and can load it", async () => {
    state.db.seed("articles/c1", { ...contributed });
    await open("c1");
    state.db.seed("articles/c1", { ...contributed, content_markdown: "The member has since written something newer here.", updated_at: "2026-02-01T00:00:00.000Z", published_rev: 1 });
    const opened = await open("c1");
    expect(opened.changedElsewhere).toBe("2026-02-01T00:00:00.000Z");
    const loaded = await act("c1", "take_live", { rev: opened.article.rev });
    expect(loaded.article.body).toContain("since written something newer");
    expect(loaded.changedElsewhere).toBeNull();
  });
});
