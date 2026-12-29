import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { drawing, EMBLEMS, emblemOf } from "@/lib/khoji-map/emblems";
import { type Book, changeIn, fileOf, FIRST, holderOf, inTheYear, LAST, tone } from "@/lib/khoji-map/realms";

const dir = "public/khoji-map/realms/", read = (f: string) => JSON.parse(readFileSync(dir + f, "utf8")), book = read("index.json") as Book;
const shapes = (y: number) => (read(`${fileOf(y)}.json`).objects.all.geometries as { properties: { n: string; a: number; b: number } }[]).map((g) => g.properties).filter((p) => p.a <= y && p.b >= y).map((p) => p.n);

describe("the empire map", () => {
  it("has a file for every year, and a colour for every power in it", () => {
    for (let y = FIRST; y <= LAST; y += 1) expect(readdirSync(dir)).toContain(`${fileOf(y)}.json`);
    for (const f of readdirSync(dir).filter((x) => x !== "index.json")) for (const g of read(f).objects.all.geometries) expect(book.names[g.properties.n]?.[0], g.properties.n).toMatch(/^#[0-9a-f]{6}$/);
  });
  it("changes the holder of Lahore in the years that our own research gives", () => {
    const who = (y: number) => holderOf(book, y)?.[2]; expect([1525, 1526, 1540, 1541, 1555, 1556, 1606, 1708, 1799, 1848, 1849].map(who)).toEqual(["Delhi Sultanate", "Mughal Empire", "Mughal Empire", "Sur Empire", "Sur Empire", "Mughal Empire", "Mughal Empire", "Mughal Empire", "Sikh Empire", "Sikh Empire", "British Empire"]);
    expect(changeIn(book, 1526)).toBe("Lahore passes from the Delhi Sultanate to the Mughal Empire."); expect(changeIn(book, 1741)).toBe("Lahore passes from the Mughal Empire to Afsharid Iran."); expect(changeIn(book, 1527)).toBeNull(); expect(who(1420)).toBeUndefined();
  });
  it("draws the map from the same facts as the band of years", () => { for (const [a, b, n] of book.lahore) for (const y of [a, b]) expect(shapes(y), `${n} ${y}`).toContain(n); });
  it("gives each holder of Lahore a colour that differs from the one before", () => { const c = book.lahore.map(([, , n]) => book.names[n][0]); c.forEach((x, i) => { if (i && !(book.lahore[i][2].startsWith("Sikh") && book.lahore[i - 1][2].startsWith("Sikh"))) expect(x).not.toBe(c[i - 1]); }); });
  it("shows an emblem only for a listed power and only in its years", () => {
    expect(emblemOf("Mughal Empire", 1526)).toBeTruthy(); for (const n of ["Sikh Empire", "Sikh Confederacy", "Delhi Sultanate", "Sur Empire", "Durrani Empire"]) expect(emblemOf(n, 1800), n).toBeNull(); expect(emblemOf("Safavid Dynasty", 1550)).toBeNull(); expect(emblemOf("Safavid Dynasty", 1600)).toBeTruthy();
    for (const e of EMBLEMS) { for (const n of e.of) expect(book.names[n], n).toBeTruthy(); expect(e.read ? e.url : "x", e.about).toBeTruthy(); expect(drawing(e)).not.toMatch(/<script|href=|on\w+=/); }
  });
  it("keeps to the years that it has, and has a darker form of each colour", () => { expect(inTheYear(900)).toBe(FIRST); expect(inTheYear(2000)).toBe(LAST); expect(tone("#6cbd7e", true)).toMatch(/^rgb\(/); expect(tone("#6cbd7e", false)).toBe("#6cbd7e"); });
});
