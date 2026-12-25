/** Library records changed directly by the Founder: who may, what is kept, and what happens to a review. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, jsonRequest, resetState, signInAs, state, type TestSession } from "./helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("./helpers/mock-admin")).publicContentCacheFactory());

import * as one from "@/app/api/founder/library/[id]/route";
import * as all from "@/app/api/founder/library/route";
import { DEFAULT_PURATAN_WORKS } from "@/lib/puratan-library";

const URL_ = "https://site.test/api/founder/library", BUILT_IN = DEFAULT_PURATAN_WORKS[0];
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const json = async (res: Response) => ({ status: res.status, ...(await res.json()) });
const open = async (id: string) => json(await one.GET(jsonRequest(`${URL_}/${id}`, { method: "GET" }), at(id)));
const act = async (id: string, body: object) => json(await one.POST(jsonRequest(`${URL_}/${id}`, { body }), at(id)));
const founder = () => signInAs({ uid: "founder", email: FOUNDER_EMAIL });
const reviewed = { id: "book", slug: "book", status: "approved", title_english: "A synthetic book", author: "Test author", category: "Modern Historical Scholarship", summary: "First summary.", source_url: "https://archive.example.test/book", licensing_status: "external_reference_only", source_kind: "printed_edition", review_kind: "independent_scholarly_review", independently_reviewed: true, reviewed_by_uid: "someone", reviewed_by_name: "A reviewer" };

beforeEach(() => { resetState(); founder(); state.db.seed("puratan_library/book", { ...reviewed }); });

describe("library records", () => {
  it.each([["a visitor", null, 401], ["a scholar", { uid: "s", email: "s@example.test", role: "scholar" }, 403], ["a sevadar", { uid: "v", email: "v@example.test", role: "sevadar" }, 403], ["a page editor", { uid: "e", email: "e@example.test", role: "page_editor" }, 403]] as [string, TestSession | null, number][])("%s cannot list, open or change them here", async (_n, session, status) => {
    const before = JSON.stringify([...state.db.docs]); signInAs(session);
    for (const res of [await all.GET(jsonRequest(URL_, { method: "GET" })), await one.GET(jsonRequest(`${URL_}/book`, { method: "GET" }), at("book")), await one.POST(jsonRequest(`${URL_}/book`, { body: { action: "hide" } }), at("book"))]) expect(res.status).toBe(status);
    expect(JSON.stringify([...state.db.docs])).toBe(before);
  });
  it("a change is live at once, keeps what it replaced, and takes the review label off", async () => {
    const { record } = await open("book");
    expect(record).toMatchObject({ reviewed: true, versions: [] });
    const saved = await act("book", { action: "save", stamp: record.stamp, details: { summary: "Second summary.", licensing_status: "public_domain" } });
    expect(saved.record).toMatchObject({ reviewed: false, details: { summary: "Second summary." } });
    expect(saved.record.versions).toHaveLength(1);
    expect(state.db.read("puratan_library/book")).toMatchObject({ summary: "Second summary.", review_kind: "administrative_publication", independently_reviewed: false, licensing_status: "external_reference_only" });
    const back = await act("book", { action: "restore", version: saved.record.versions[0].id });
    expect(back.record).toMatchObject({ reviewed: false, details: { summary: "First summary." } });
    expect(back.record.versions).toHaveLength(2);
  });
  it("refuses a form opened on an older state, a missing title and an unsafe address", async () => {
    const { record } = await open("book");
    await act("book", { action: "save", stamp: record.stamp, details: { author: "Another author" } });
    expect((await act("book", { action: "save", stamp: record.stamp, details: { author: "Third author" } })).status).toBe(409);
    const { record: now } = await open("book");
    expect((await act("book", { action: "save", stamp: now.stamp, details: { title_english: " " } })).status).toBe(400);
    expect((await act("book", { action: "save", stamp: now.stamp, details: { source_url: "javascript:alert(1)" } })).status).toBe(400);
    expect(state.db.read("puratan_library/book")).toMatchObject({ author: "Another author", title_english: "A synthetic book" });
  });
  it("a record that ships with the site can be changed, hidden and shown again", async () => {
    const { record } = await open(BUILT_IN.id);
    await act(BUILT_IN.id, { action: "save", stamp: record.stamp, details: { publisher: "Corrected publisher" } });
    expect((await act(BUILT_IN.id, { action: "hide" })).record.status).toBe("hidden");
    expect((await act(BUILT_IN.id, { action: "show" })).record).toMatchObject({ status: "approved", details: { publisher: "Corrected publisher", title_english: BUILT_IN.title_english } });
    expect((await json(await all.GET(jsonRequest(URL_, { method: "GET" })))).records.filter((r: { id: string }) => r.id === BUILT_IN.id)).toHaveLength(1);
  });
  it("showing a record that was never approved sends it back for review, not online", async () => {
    state.db.seed("puratan_library/new", { ...reviewed, id: "new", slug: "new", status: "hidden", review_kind: null, independently_reviewed: false, reviewed_by_uid: null });
    expect((await act("new", { action: "show" })).record.status).toBe("pending_review");
  });
});
