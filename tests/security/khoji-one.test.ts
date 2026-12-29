/** The new Khoji: one set of records, private until opened, nothing lost, nothing invented. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FOUNDER_EMAIL, resetState, signInAs, state } from "./helpers/mock-admin";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());

import * as api from "@/app/api/khoji/one/route";
import * as desk from "@/app/api/khoji/desk/route";
import { buildNetwork, type Input } from "@/lib/khoji-one/build";
import { APART, GURUS, LINKED, SAME, TOPICS, WORLD_TRACKS } from "@/lib/khoji-one/curated";
import { forgetOne } from "@/lib/khoji-one/store";
import { fold, roman, yearsIn } from "@/lib/khoji-one/text";
import { type Detail, GROUPS, KINDS, layerOf, type Network } from "@/lib/khoji-one/types";
import { DEFAULT_MAIN_MENU, fourParts } from "@/lib/visual-cms";
import { forgetGurus } from "@/lib/gurus/store";
import { prepare, readLook, writeLook } from "@/components/khoji/one/state";

const root = process.cwd(), D = JSON.parse(readFileSync(path.join(root, "data/khoji-public/dataset.json"), "utf8")).data, X = JSON.parse(readFileSync(path.join(root, "data/gurus-public/edition.json"), "utf8"));
const input: Input = { data: D, entries: X.entries.map((e: object) => ({ e, draft: true })), debates: X.debates }, net = buildNetwork(input), full = prepare(net), at = (id: string) => net.was[id] ?? id;
const U = "https://site.test/api/khoji/one", founder = () => signInAs({ uid: "f", email: FOUNDER_EMAIL });
const get = async (q = "") => { const r = await api.GET(new Request(U + q)); return { status: r.status, headers: r.headers, body: (await r.json()) as Network & Detail & { found: { id: string; say: string }[]; founder?: boolean; error?: string } }; };
const go = async (body: object, headers: Record<string, string> = {}) => { const r = await desk.POST(new Request("https://site.test/api/khoji/desk", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })); return { status: r.status, body: (await r.json()) as { say?: string; id?: string; error?: string } }; };
const OTHERS: [string, () => void][] = [["a visitor", () => signInAs(null)], ["a member", () => signInAs({ uid: "m", email: "m@example.test" })], ["a scholar", () => signInAs({ uid: "s", email: "s@example.test", role: "scholar" })], ["a page editor", () => signInAs({ uid: "e", email: "e@example.test", role: "page_editor" })], ["a restricted founder", () => signInAs({ uid: "r", email: FOUNDER_EMAIL, restricted: true })]];
beforeEach(() => { resetState(); forgetGurus(); forgetOne(); founder(); });

describe("one set of records", () => {
  it("keeps every record: each old number still leads somewhere", () => {
    const ids = new Set([...net.nodes.map((n) => n.id), ...Object.keys(net.was)]);
    for (const e of D.entities) if (!e.id.startsWith("doc-")) expect(ids.has(e.id), e.id).toBe(true);
    for (const d of D.documents) expect(ids.has(`doc-${d.slug}`), d.slug).toBe(true);
    for (const e of X.entries) if (e.kind !== "relation") expect(ids.has(e.id), e.id).toBe(true);
    for (const w of D.parallelWorldHistory) expect(ids.has(`world-ev-${w.id}`), w.id).toBe(true);
    expect(net.nodes.filter((n) => n.kind === "chapter" && n.g?.includes("guru-angad") && n.id.startsWith("F012"))).toHaveLength(14); expect(net.nodes.filter((n) => n.kind === "chapter" && n.id.startsWith("F013"))).toHaveLength(15); expect(net.nodes.filter((n) => n.id.startsWith("doc-"))).toHaveLength(D.documents.length);
  });
  it("has every hand-made decision pointing at a real record", () => {
    const ids = new Set([...net.nodes.map((n) => n.id), ...Object.keys(net.was)]), all = [...SAME.flat(), ...APART.flat(), ...LINKED.flatMap((l) => [l[0], l[2]]), ...Object.keys(WORLD_TRACKS).filter((k) => k.length > 4), ...Object.values(TOPICS).flat().flatMap((r) => (r.ids ?? "").split(" ").filter(Boolean))]; for (const i of all) expect(ids.has(i), i).toBe(true);
    expect(new Set(SAME.flat()).size, "a record is joined twice").toBe(SAME.flat().length); for (const l of LINKED) expect(l[4], l.join()).toBeTruthy();
  });
  it("has each shared place and person once, with all of their Gurus", () => {
    for (const [name, ids, gurus] of [["Khadur Sahib", ["place-khadur-sahib", "F013-B01-L04", "F012-B05-L01"], ["guru-nanak", "guru-angad", "guru-amar-das"]], ["Goindwal Sahib", ["loc-goindwal", "F013-B06-L01", "F012-B05-L02"], ["guru-angad", "guru-amar-das"]], ["Kartarpur Sahib", ["loc-kartarpur-ravi", "F012-B02-L07"], ["guru-nanak", "guru-angad"]], ["Mata Khivi Ji", ["pers-mata-khivi", "F012-B02-P06", "F013-B08-P01"], ["guru-angad", "guru-amar-das"]]] as const) { expect(new Set(ids.map(at)).size, name).toBe(1); const n = net.nodes.find((x) => x.id === at(ids[0]))!; expect(n.label).toBe(name); for (const g of gurus) expect(n.g, name).toContain(g); expect(net.nodes.filter((x) => x.kind === n.kind && x.label === name)).toHaveLength(1); }
    for (const [a, b] of APART) expect(at(a), `${a} ${b}`).not.toBe(at(b));
  });
  it("links every Guru in order, and every record can be reached", () => {
    const chain = GURUS.map((g) => g.id); expect(chain).toHaveLength(11); for (let i = 1; i < chain.length; i += 1) expect(net.edges.some((e) => e.t === "succeeded" && e.a === chain[i - 1] && e.b === chain[i]), chain[i]).toBe(true); expect(net.edges.filter((e) => e.t === "succeeded")).toHaveLength(10);
    const seen = new Set(["guru-nanak"]), q = ["guru-nanak"]; while (q.length) for (const t of full.ties.get(q.pop()!)!) if (!seen.has(t.to.id)) { seen.add(t.to.id); q.push(t.to.id); } expect(net.nodes.filter((n) => !seen.has(n.id)).map((n) => n.id)).toEqual([]);
    const near = (a: string, b: string) => expect(full.ties.get(at(a))!.some((t) => t.to.id === at(b)), `${a} → ${b}`).toBe(true);
    for (const [a, b] of [["guru-nanak", "topic-guru-nanak-kartarpur"], ["topic-guru-nanak-kartarpur", "loc-kartarpur-ravi"], ["loc-kartarpur-ravi", "guru-angad"], ["guru-angad", "place-khadur-sahib"], ["place-khadur-sahib", "pers-mata-khivi"], ["pers-mata-khivi", "concept-langar-khadur"], ["concept-langar-khadur", "F013-B08-T01"], ["F013-B08-T01", "guru-amar-das"], ["guru-amar-das", "loc-goindwal"]]) near(a, b);
  });
  it("says so when a Guru has no research yet, and makes nothing up", () => { for (const g of ["guru-ram-das", "guru-har-rai", "guru-har-krishan"]) expect(net.nodes.find((n) => n.id === g)!.empty).toBe(true); expect(net.nodes.find((n) => n.id === "guru-angad")!.empty).toBeUndefined(); });
  it("never gives a place a position the research does not have", () => { const known = new Set([...D.entities.filter((e: { coordinates?: object }) => e.coordinates).map((e: { coordinates: { lat: number; lon: number } }) => `${e.coordinates.lat},${e.coordinates.lon}`), ...D.parallelWorldHistory.filter((w: { coordinates?: object }) => w.coordinates).map((w: { coordinates: { lat: number; lon: number } }) => `${w.coordinates.lat},${w.coordinates.lon}`), ...X.entries.filter((e: { lat?: number }) => e.lat !== undefined).map((e: { lat: number; lon: number }) => `${e.lat},${e.lon}`)]); for (const n of net.nodes) if (n.lat !== undefined) expect(known.has(`${n.lat},${n.lon}`), n.id).toBe(true); });
  it("never reads a link into two events of the same years", () => { for (const n of net.nodes) if (n.kind === "world" && /^F013/.test(n.id)) { const f = Object.fromEntries(X.entries.find((e: { id: string }) => e.id === n.id).f); if (/coincidence/i.test(f.Connection ?? "")) expect(n.con, n.id).toBe("same"); } for (const w of D.parallelWorldHistory) if (w.parallelClass === "E") expect(net.nodes.find((n) => n.id === at(`world-ev-${w.id}`))!.con).toBe("same"); });
  it("links every chapter with the books it names, and never with one it does not name", () => { const text = new Map<string, string>([...D.documents.map((d: { slug: string; fullMarkdown: string }) => [`doc-${d.slug}`, d.fullMarkdown] as const), ...X.entries.filter((e: { kind: string }) => e.kind === "chapter").map((e: { id: string; text: string }) => [e.id, e.text] as const)]), work = new Set(net.nodes.filter((n) => n.kind === "work" || n.kind === "gurbani" || n.id === "guru-granth-sahib").map((n) => n.id)); for (const c of net.nodes.filter((n) => n.kind === "chapter")) expect(net.edges.some((e) => (e.a === c.id && work.has(e.b)) || (e.b === c.id && work.has(e.a))), c.id).toBe(true); for (const e of net.edges) if (e.t === "cites" && e.auto && text.has(e.a) && e.b === "work-petech-ladakh") expect(text.get(e.a)).toMatch(/Petech/); });
  it("has sources and manuscripts for Guru Angad Dev Ji from his own chapters", () => { const m = net.edges.filter((e) => e.a === "topic-guru-angad-manuscripts").map((e) => e.b); expect(m).toContain("work-b40-janamsakhi"); expect(net.edges.filter((e) => e.t === "cites" && e.a.startsWith("F012-B")).length).toBeGreaterThan(40); });
  it("shows Gurbani exactly as the published edition has it", async () => { for (const e of X.entries.filter((x: { kind: string }) => x.kind === "gurbani").slice(0, 40)) { const d = (await get(`?id=${e.id}`)).body; expect(d.text, e.id).toBe(e.text); } });
  it("never calls a disputed record established, or modern scholarship a dispute", () => { expect([["E1"], ["E4"], ["E5"], ["E6"], ["E7"], ["E8"], ["E2", "E8"], ["E4", "E7"], ["E3", "E6"], undefined].map((e) => layerOf(e))).toEqual(["sure", "told", "told", "modern", "open", "open", "open", "open", "sure", null]); });
  it("keeps the debates: the birth date, and every record marked as disputed", async () => { for (const g of ["guru-amar-das", "guru-angad"]) { const got = new Set(net.edges.filter((e) => e.t === "in" && [e.a, e.b].includes(`topic-${g}-debates`)).flatMap((e) => [e.a, e.b])), want = net.nodes.filter((n) => n.g?.[0] === g && n.ev?.includes("E7")); expect(want.length, g).toBeGreaterThan(0); expect(got.has("hist-1469-prakash"), "Guru Nanak’s birth is not a debate about another Guru").toBe(false); for (const n of want) expect(got.has(n.id), n.id).toBe(true); } const d = (await get("?id=guru-amar-das")).body; expect(JSON.stringify(d.debate)).toContain("5 May 1479 is the commonly accepted birth date of Sri Guru Amar Das Ji"); expect(d.debate).toEqual(X.debates[0]); });
  it("puts every kind of record in one group", () => { expect(GROUPS.flatMap((g) => [...g.kinds]).sort()).toEqual([...KINDS].sort()); });
});

describe("search", () => {
  const top = (q: string) => full.find(q).slice(0, 5).map((x) => x.n.label);
  it("finds a name in English, Gurmukhi and older spellings", () => { for (const q of ["Goindwal", "Goindval", "ਗੋਇੰਦਵਾਲ", "goindvaal"]) expect(top(q), q).toContain("Goindwal Sahib"); for (const q of ["Khadur", "khadoor sahib", "ਖਡੂਰ"]) expect(top(q), q).toContain("Khadur Sahib"); expect(top("Mata Khivi")[0]).toBe("Mata Khivi Ji"); expect(top("ਮਾਤਾ ਖੀਵੀ")[0]).toBe("Mata Khivi Ji"); expect(top("Bhai Lehna")).toContain("Sri Guru Angad Dev Ji"); expect(top("Talwandi")).toContain("Nankana Sahib (Talwandi)"); expect(top("Jetha")).toContain("Sri Guru Ram Das Ji"); });
  it("starts a search for langar with langar, and not with the Langah rulers", () => { expect(top("Langar")[0]).toMatch(/^Langar/); expect(full.find("Langar").some((x) => /Langah/.test(x.n.label))).toBe(false); expect(full.find("ਲੰਗਰ").length).toBeGreaterThan(0); });
  it("reads years", () => { expect(yearsIn("1539")).toEqual([1539, 1539]); expect(yearsIn("1500-1550")).toEqual([1500, 1550]); expect(yearsIn("16th century")).toEqual([1500, 1599]); expect(yearsIn("Langar")).toBeNull(); expect(full.find("1539").every((x) => x.n.y0! <= 1539 && (x.n.y1 ?? x.n.y0!) >= 1539)).toBe(true); expect(full.find("1539").map((x) => x.n.id)).toContain(at("event-chausa-1539")); });
  it("compares spellings without showing them", () => { expect(fold("Goindval")).toBe(fold("Goindwal")); expect(fold("Shri")).toBe(fold("Sri")); expect(roman("ਲੰਗਰ")).toBe("langar"); });
});

describe("chapter navigation", () => {
  it("keeps the search, selection and filters in a shareable reading link", () => {
    const origin = readLook(new URLSearchParams("view=atlas&id=place-khadur-sahib&from=1539&to=1552&q=Khadur"));
    const reading = { ...origin, read:"F012-B02" };
    expect(readLook(new URLSearchParams(writeLook(reading)))).toEqual(reading);
    expect(writeLook({ ...reading, read:null })).toBe(writeLook(origin));
  });
});

describe("the menu", () => {
  const names = (n: Parameters<typeof fourParts>[0]) => fourParts(n).filter((x) => x.visible).map((x) => x.label), saved = DEFAULT_MAIN_MENU.slice(0, 4), four = ["Khoji", "Learn", "SikhStacks", "Sangat"];
  it("has the four parts, also when the standard menu was saved", () => { expect(names([])).toEqual(four); expect(names(saved)).toEqual(four); expect(names(DEFAULT_MAIN_MENU)).toEqual(four); });
  it("keeps what the Founder wrote, added or hid", () => { expect(names([{ ...saved[1], label: "My Khoji" }, saved[2], { id: "x", label: "Events", href: "/news", location: "main", visible: true, order: 9 }, { ...DEFAULT_MAIN_MENU[4], visible: false }])).toEqual(["My Khoji", "Learn", "Events"]); });
});

describe("private until the Founder opens it", () => {
  it.each(OTHERS)("gives nothing to %s", async (_n, who) => {
    who(); for (const q of ["", "?id=guru-nanak", "?q=langar", "?as=visitor"]) { const r = await get(q); expect(r.status).toBe(404); expect(r.body).toEqual({ error: "Not found" }); expect(r.headers.get("cache-control")).toContain("no-store"); expect(r.headers.get("x-robots-tag")).toContain("noindex"); }
    expect((await desk.GET(new Request("https://site.test/api/khoji/desk"))).status).toBe(404); expect((await go({ do: "open", to: true })).status).toBe(404); signInAs(null); expect((await get()).status).toBe(404);
  });
  it("opens and closes at once, and even then the desk stays the Founder’s", async () => {
    expect((await go({ do: "open", to: true })).status).toBe(200); signInAs(null); const r = await get(); expect(r.status).toBe(200); expect(r.body.founder).toBeUndefined(); expect(r.body.nodes.length).toBe(net.nodes.length); expect((await go({ do: "hide", id: "guru-nanak", to: true })).status).toBe(404); expect((await desk.GET(new Request("https://site.test/api/khoji/desk"))).status).toBe(404);
    founder(); await go({ do: "open", to: false }); signInAs(null); expect((await get()).status).toBe(404);
  });
  it("refuses changes from another site", async () => { expect((await go({ do: "open", to: true }, { "sec-fetch-site": "cross-site" })).status).toBe(403); });
  it("asks who is there on every page", () => { for (const p of ["app/khoji/preview/page.tsx", "app/khoji/gurus/[guru]/page.tsx"]) expect(readFileSync(path.join(root, p), "utf8"), p).toMatch(/isFounder\(\)[\s\S]*notFound\(\)/); });
});

describe("the desk", () => {
  const visitor = async (q = "") => { signInAs(null); const r = await get(q); founder(); return r; };
  beforeEach(async () => { await go({ do: "open", to: true }); });
  it("opens all public chapters and denies non-chapters and hidden content in reading mode", async () => {
    const chapters = net.nodes.filter(n => n.kind === "chapter");
    expect(chapters.length).toBeGreaterThan(0);
    for (const c of chapters) {
      const r = await visitor("?read=" + encodeURIComponent(c.id));
      expect(r.status, c.id).toBe(200);
      expect(r.headers.get("cache-control")).toContain("no-store");
      if (c.id.startsWith("doc-")) expect(r.body).toMatchObject({reader:{parts:[{key:"whole",html:expect.stringMatching(/./)}]}});
      else expect(r.body).toMatchObject({text:expect.stringMatching(/./)});
    }
    expect((await visitor("?read=guru-nanak")).status).toBe(404);
    await go({do:"hide",id:"F012-B02",to:true});
    expect((await visitor("?read=F012-B02")).status).toBe(404);
    expect((await get("?read=F012-B02")).status).toBe(404);
  }, 30000);
  it("adds a private record, and nobody else sees even its number", async () => {
    const id = (await go({ do: "add", node: { kind: "person", label: "SECRET Person", g: ["guru-ram-das"] }, text: "SECRET text", source: "SECRET book" })).body.id!; expect((await get()).body.nodes.find((n) => n.id === id)).toMatchObject({ priv: true, draft: true }); expect(JSON.stringify((await visitor()).body)).not.toContain("SECRET"); expect(JSON.stringify((await visitor()).body)).not.toContain(id); expect((await visitor(`?id=${id}`)).status).toBe(404); const seen = JSON.stringify((await visitor("?q=SECRET%20Person")).body); expect(seen).not.toContain(id); expect(seen).not.toContain("SECRET");
    await go({ do: "link", a: id, b: "loc-amritsar", t: "lived", src: "SECRET page" }); expect(JSON.stringify((await visitor()).body)).not.toContain("SECRET"); await go({ do: "publish", id, to: true }); const v = await visitor(`?id=${id}`); expect(v.body.node).toMatchObject({ label: "SECRET Person", draft: true }); await go({ do: "publish", id, to: false }); expect((await visitor(`?id=${id}`)).status).toBe(404);
  });
  it("hides a record everywhere, with all the numbers it was joined from, and shows it again", async () => {
    await go({ do: "hide", id: "place-khadur-sahib", to: true }); const v = JSON.stringify((await visitor()).body); for (const i of ["place-khadur-sahib", "F013-B01-L04", "F012-B05-L01"]) { expect(v, i).not.toContain(`"${i}"`); expect((await visitor(`?id=${i}`)).status, i).toBe(404); } expect((await get("?id=place-khadur-sahib")).body.node.hid).toBe(true); await go({ do: "hide", id: "place-khadur-sahib", to: false }); expect((await visitor("?id=F013-B01-L04")).body.node.id).toBe("place-khadur-sahib");
  });
  it("corrects, links, joins and undoes, and leaves the original files alone", async () => {
    const before = readFileSync(path.join(root, "data/khoji-public/dataset.json")).length; await go({ do: "edit", id: "loc-tarn-taran", set: { sum: "New words", y0: 1590 } }); expect((await visitor("?id=loc-tarn-taran")).body.node).toMatchObject({ sum: "New words", y0: 1590 });
    expect((await go({ do: "link", a: "guru-arjan", b: "loc-tarn-taran", t: "founded", src: "" })).status).toBe(422); await go({ do: "link", a: "guru-arjan", b: "loc-tarn-taran", t: "founded", src: "A book, p. 1", ev: ["E4"] }); expect((await visitor()).body.edges.some((e) => e.a === "guru-arjan" && e.b === "loc-tarn-taran" && e.t === "founded" && e.src === "A book, p. 1")).toBe(true);
    await go({ do: "merge", keep: "F012-B02-P09", gone: "F012-B05-P03" }); const j = (await visitor("?id=F012-B05-P03")).body; expect(j.node.id).toBe("F012-B02-P09"); expect(j.from.map((f) => f.id)).toEqual(["F012-B02-P09", "F012-B05-P03"]); expect((await go({ do: "merge", keep: "guru-nanak", gone: "loc-lahore" })).status).toBe(422);
    const log = ((await (await desk.GET(new Request("https://site.test/api/khoji/desk"))).json()) as { log: { id: string; say: string }[] }).log, first = log.find((l) => /^Changed/.test(l.say))!; await go({ do: "undo", log: first.id }); const back = (await visitor()).body; expect(back.nodes.find((n) => n.id === "loc-tarn-taran")!.sum).not.toBe("New words"); expect(back.was["F012-B05-P03"]).toBeUndefined(); expect(readFileSync(path.join(root, "data/khoji-public/dataset.json")).length).toBe(before);
  });
  it("will not change, add or bring in Gurbani", async () => { const id = X.entries.find((e: { kind: string }) => e.kind === "gurbani").id; for (const b of [{ do: "edit", id, set: { label: "x" } }, { do: "edit", id, set: { text: "x" } }, { do: "import", records: [{ kind: "gurbani", label: "x" }] }]) expect((await go(b)).status, JSON.stringify(b)).toBe(422); expect((await get(`?id=${id}`)).body.text).toBe(X.entries.find((e: { id: string }) => e.id === id).text); });
  it("brings in research as private drafts, proposes links, and asks before joining", async () => {
    const r = await go({ do: "import", records: { records: [{ kind: "person", label: "Bhai Budha Ji", g: ["guru-arjan-dev"], source: "A book", links: [{ to: "Amritsar", type: "lived", source: "A book, p. 2" }] }, { kind: "event", label: "SECRET event", y0: 1590 }] } }); expect(r.body.say).toMatch(/^2 new records/); const all = (await get()).body, mine = all.nodes.filter((n) => n.id.startsWith("in-")); expect(mine).toHaveLength(2); expect(mine.every((n) => n.priv)).toBe(true); expect(all.edges.some((e) => e.a === mine.find((n) => /Budha/.test(n.label))!.id && e.b === "loc-amritsar" && e.auto)).toBe(true); expect(JSON.stringify((await visitor()).body)).not.toMatch(/SECRET|"in-/);
    const pairs = ((await (await desk.GET(new Request("https://site.test/api/khoji/desk"))).json()) as { pairs: { a: { label: string }; b: { label: string } }[] }).pairs; expect(pairs.some((p) => [p.a.label, p.b.label].sort().join() === "Baba Buddha Ji,Bhai Budha Ji")).toBe(true);
    expect((await go({ do: "import", records: { records: [{ kind: "event", label: "SECRET event", y0: 1590 }] } })).status).toBe(200); expect((await get()).body.nodes.filter((n) => n.id.startsWith("in-"))).toHaveLength(2); expect((await go({ do: "import", records: [{ kind: "banana", label: "x" }] })).status).toBe(422); expect((await go({ do: "import", records: { words: 1 } })).status).toBe(422);
  });
  const tips = { advice: [{ a: "F012-B02-P09", b: "F012-B03-P04", say: "same", sure: "medium", why: "SECRET reason" }], places: [{ id: "loc-tarn-taran", what: "point", lat: 31.45, lon: 74.92, today: "SECRET town", then: "Then", why: "SECRET why", source: "A gazetteer" }, { id: "place-ravi", what: "region", why: "A river" }, { id: "place-bhutan", what: "point", why: "No numbers" }], open: [{ what: "SECRET question", why: "Because" }], records: [{ kind: "world", label: "SECRET world", y0: 1555, tr: ["britain", "nonsense"], con: "same", source: "S", facts: [["Status", "SECRET fact"], ["bad"]] }, { kind: "work", label: "SECRET manuscript", ms: true, g: ["guru-angad"] }] };
  const deskNow = async () => (await (await desk.GET(new Request("https://site.test/api/khoji/desk"))).json()) as { pairs: { a: { id: string }; b: { id: string }; tip?: { say: string; why: string } }[]; places: { id: string; what: string; done?: string }[]; questions: { what: string }[] };
  it("keeps recommendations, positions and questions for the Founder alone, and does nothing with them by itself", async () => {
    const before = (await visitor()).body; expect((await go({ do: "import", records: tips })).status).toBe(200); const after = (await visitor()).body; expect(after.nodes).toEqual(before.nodes); expect(after.edges).toEqual(before.edges); for (const q of ["", "?q=SECRET%20world", "?id=loc-tarn-taran"]) expect(JSON.stringify((await visitor(q)).body), q).not.toContain("SECRET");
    const d = await deskNow(); expect(d.pairs.find((p) => [p.a.id, p.b.id].sort().join() === "F012-B02-P09,F012-B03-P04")!.tip).toMatchObject({ say: "same", why: "SECRET reason" }); expect(d.places.map((p) => p.what)).toEqual(["point", "region", "open"]); expect(d.questions).toHaveLength(1); expect((await get()).body.nodes.find((n) => n.id === "loc-tarn-taran")!.lat).toBe(before.nodes.find((n) => n.id === "loc-tarn-taran")!.lat);
    const w = (await get()).body.nodes.find((n) => n.label === "SECRET world")!; expect(w).toMatchObject({ priv: true, con: "same", tr: ["britain"] }); expect((await get(`?id=${w.id}`)).body.facts).toEqual([["Status", "SECRET fact"]]); expect((await get()).body.edges.some((e) => e.a === "topic-guru-angad-manuscripts" && /^in-/.test(e.b))).toBe(true);
  });
  it("uses a suggested position only when told to, refuses one for a region, and can take it back", async () => {
    await go({ do: "import", records: tips }); const was = (await visitor()).body.nodes.find((n) => n.id === "loc-tarn-taran")!.lat; expect((await go({ do: "place", id: "place-ravi", use: true })).status).toBe(422); expect((await go({ do: "place", id: "loc-lahore", use: true })).status).toBe(422); await go({ do: "place", id: "loc-tarn-taran", use: true }); const v = (await visitor("?id=loc-tarn-taran")).body; expect(v.node).toMatchObject({ lat: 31.45, lon: 74.92 }); expect(JSON.stringify(v.facts)).toContain("not proof of a visit"); expect((await deskNow()).places[0].done).toBe("yes");
    const log = ((await (await desk.GET(new Request("https://site.test/api/khoji/desk"))).json()) as { log: { id: string; say: string }[] }).log; await go({ do: "undo", log: log.find((l) => /^Used/.test(l.say))!.id }); expect((await visitor("?id=loc-tarn-taran")).body.node.lat).toBe(was);
  });
  it("shows chosen records to everyone in one step, and only those", async () => {
    await go({ do: "import", records: tips }); const mine = (await get()).body.nodes.filter((n) => n.id.startsWith("in-")), w = mine.find((n) => n.kind === "world")!; expect((await go({ do: "release", ids: [w.id, "guru-nanak"], to: true })).body.say).toMatch(/^1 records/); const v = (await visitor()).body; expect(v.nodes.find((n) => n.id === w.id)).toMatchObject({ draft: true }); expect(JSON.stringify(v)).not.toContain("SECRET manuscript"); await go({ do: "release", ids: [w.id], to: false }); expect((await visitor(`?id=${w.id}`)).status).toBe(404); expect((await go({ do: "release", ids: ["guru-nanak"], to: true })).status).toBe(422); signInAs(null); expect((await go({ do: "release", ids: [w.id], to: true })).status).toBe(404); expect((await go({ do: "place", id: "loc-tarn-taran", use: true })).status).toBe(404);
  });
  it("refuses impossible years and positions", async () => { for (const set of [{ y0: 1600, y1: 1500 }, { lat: 120, lon: 10 }, { lat: 31 }, { label: "" }]) expect((await go({ do: "edit", id: "loc-lahore", set })).status, JSON.stringify(set)).toBe(422); });
  it("says it cannot be read when the database is down, and gives nothing away", async () => { forgetOne(); const c = state.db.collection; state.db.collection = () => { throw new Error("down SECRET"); }; signInAs(null); const r = await get(); expect(r.status).toBe(404); expect(JSON.stringify(r.body)).not.toContain("SECRET"); state.db.collection = c; });
});

describe("presentation without deletion", () => {
  it("preserves the History source references and the existing event aliases", () => {
    const legacy = D.entities.filter((x:{id:string}) => x.id.startsWith("hist-"));
    expect(legacy.length).toBeGreaterThanOrEqual(15);
    for (const e of legacy) {
      expect(full.byId.has(at(e.id)),e.id).toBe(true);
      expect(e.sourceIds.length).toBeGreaterThan(0);
      for (const id of e.sourceIds) expect(D.sources.some((s:{id:string}) => s.id === id),id).toBe(true);
    }
  });
  it("groups only complete, identical quotes with the same Ang and author", () => {
    const rows = net.nodes.filter(n => n.quoteGroup);
    expect(rows.length).toBeGreaterThan(0);
    for (const n of rows) {
      const ref = (id:string) => {
        const entry = X.entries.find((e:{id:string}) => e.id === id);
        const fields = Object.fromEntries(entry.f);
        return [entry.text,fields.Ang,fields.By,entry.guru];
      };
      expect(ref(n.id)).toEqual(ref(n.quoteGroup!));
    }
    expect(full.byId.get("F013-B02-G08")?.quoteGroup).toBe(full.byId.get("F013-B02-G01")?.quoteGroup);
    expect(full.byId.get("F013-B02")?.bibliography).toContain("F013-SRC-eosamar");
  });
});
