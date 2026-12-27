import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import GranthsRemovedPage from "@/app/granths/page";
import GranthReaderRemovedPage from "@/app/granths/read/[id]/page";
import AngReferencePage from "@/app/ang/[ang]/page";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { parseAng } from "@/lib/ang-reference";
import { getPublicKhojiLibrary } from "@/lib/khoji/public-library";
import { SIKH_HISTORY_TIMELINE } from "@/lib/sikh-history-data";
import { KHOJI_ENTRY_FOR, SEARCH_SUGGESTIONS, buildStaticUniversalSearchIndex, detectAngNavigation, scoreSearchMatch } from "@/lib/universal-search";

async function digestOf(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (err) {
    return (err as { digest?: string }).digest || "";
  }
  return "";
}
const query = (q: Record<string, string>) => ({ searchParams: Promise.resolve(q) });

describe("direct Ang references", () => {
  it("accepts only whole Ang numbers from 1 to 1430", () => {
    expect(["1", "967", "1430", ["5", "6"]].map(parseAng)).toEqual([1, 967, 1430, 5]);
    for (const bad of ["0", "1431", "-1", "1.5", "abc", "", "00001", undefined, null, {}]) expect(parseAng(bad)).toBeNull();
  });

  it("sends old Ang links to the Ang, and keeps the Granths section closed", async () => {
    expect(await digestOf(() => GranthsRemovedPage(query({ ang: "967" })))).toMatch(/NEXT_REDIRECT;.*;\/ang\/967;308/);
    const reader = (id: string, q: Record<string, string>) => digestOf(() => GranthReaderRemovedPage({ params: Promise.resolve({ id }), ...query(q) }));
    expect(await reader("sggs-darpan", { ang: "12" })).toMatch(/\/ang\/12;308/);
    for (const closed of [
      await digestOf(() => GranthsRemovedPage(query({}))),
      await digestOf(() => GranthsRemovedPage(query({ tab: "kirtan" }))),
      await digestOf(() => GranthsRemovedPage(query({ ang: "9999" }))),
      await reader("sggs-darpan", {}),
      await reader("panth-prakash", { ang: "12" }),
      await digestOf(() => AngReferencePage({ params: Promise.resolve({ ang: "1431" }) })),
    ]) expect(closed).toContain("404");
  });

  it("points every Ang link at the Ang it names", () => {
    const files = execFileSync("git", ["ls-files", "app", "components", "lib"], { encoding: "utf8" }).split("\n").filter((f) => /\.tsx?$/.test(f));
    const code = files.filter((f) => /dictionary\?ang=|readerUrl: `\/granths/.test(readFileSync(f, "utf8"))).join();
    expect(code).toBe("");
  });

  it("names the same Ang in each history link and its address", () => {
    const links = SIKH_HISTORY_TIMELINE.flatMap((e) => e.connectedManuscripts ?? []).filter((l) => /\bAng \d/.test(l.title));
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) expect(l.href).toBe(`/ang/${l.title.match(/Ang (\d+)/)![1]}`);
  });
});

describe("site address", () => {
  it("uses learnsikhi.com in the sitemap, the robots file and canonical links", async () => {
    for (const { url } of (await sitemap())) expect(url).toMatch(/^https:\/\/learnsikhi\.com\//);
    expect(robots().sitemap).toBe("https://learnsikhi.com/sitemap.xml");
    expect(readFileSync("app/layout.tsx", "utf8")).toContain("metadataBase: new URL(SITE_URL)");
  });
});

describe("site search", () => {
  const items = buildStaticUniversalSearchIndex();

  it("opens the Khoji entry about the person a result names", () => {
    const ids = new Set(getPublicKhojiLibrary().records.map((r) => r.id));
    for (const id of Object.values(KHOJI_ENTRY_FOR)) expect(ids.has(id), id).toBe(true);
    for (const i of items.filter((x) => /^(guru|pp|sz|shaheed)-/.test(x.id))) expect(i.href).toMatch(/^\/khoji\?record=/);
  });

  it("offers no result for a topic with no page, and opens Angs directly", () => {
    for (const gone of ["Kirpan", "Har Krishan", "Taru Singh"]) expect(items.some((i) => i.title.includes(gone)), gone).toBe(false);
    expect(items.find((i) => i.title === "Raag Sorath")?.href).toBe("/ang/595");
    expect(detectAngNavigation("Ang 967")[0].href).toBe("/ang/967");
  });

  it("calls only primary texts primary", () => {
    for (const i of items.filter((x) => x.sourceType === "primary")) expect(i.id).toMatch(/^(raag|src|lib)-/);
  });

  it("suggests only searches that find something", () => {
    for (const q of SEARCH_SUGGESTIONS) {
      expect(detectAngNavigation(q).length + items.filter((i) => scoreSearchMatch(i, q) > 0).length, q).toBeGreaterThan(0);
    }
  });
});
