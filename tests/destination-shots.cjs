/* Captures every major destination (top of page + full) at desktop/mobile in a chosen theme.
 * Usage: BASE=http://localhost:3119 THEME=ivory node tests/destination-shots.cjs <outDir> */
const { chromium } = require("playwright");
const fs = require("node:fs");
const BASE = process.env.BASE || "http://localhost:3119";
const THEME = process.env.THEME || "ivory";
const out = process.argv[2] || "docs/destinations";
const ROUTES = "/,/learn,/foundations,/gurmukhi,/dictionary,/games,/heritage,/history,/matriarchs,/library,/sources,/granths,/nitnem,/sangat,/publications,/news,/qna,/explore,/studio".split(",");
(async () => {
  const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
  for (const [vw, vh, tag] of [[1440, 900, "desktop"], [390, 844, "mobile"]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh } });
    await ctx.addInitScript((t) => localStorage.setItem("learn_sikhi_theme_v2", t), THEME);
    const pg = await ctx.newPage(); const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e).slice(0, 120)));
    for (const r of ROUTES) {
      errs.length = 0;
      await pg.goto(BASE + r, { waitUntil: "networkidle" }).catch(() => {});
      await pg.waitForTimeout(700);
      const name = (r === "/" ? "home" : r.slice(1)) + `-${tag}-${THEME}`;
      await pg.screenshot({ path: `${out}/${name}.png` });
      const m = await pg.evaluate(() => ({ h1: document.querySelector("h1")?.textContent?.trim().slice(0, 60), overflowX: document.documentElement.scrollWidth > innerWidth + 1, hdrLinks: [...document.querySelectorAll("header nav a")].map((a) => a.textContent.trim()).slice(0, 8) }));
      console.log(JSON.stringify({ r, tag, ...m, errs: errs.slice() }));
    }
    await ctx.close();
  }
  await b.close();
})();
