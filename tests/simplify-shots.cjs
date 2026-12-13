/* Before/after captures of the simplification from ONE build. "after" = the site as it now ships.
 * "before" = the same build with the Founder's switch flipped the other way: the tucked-away sections shown
 * and the old all-in-header/footer menu, supplied through the public /api/cms response. Nothing is faked
 * in the page itself. Usage: BASE=http://localhost:3119 node tests/simplify-shots.cjs <outDir> */
const { chromium } = require("playwright");
const fs = require("node:fs");
const BASE = process.env.BASE || "http://localhost:3119";
const out = process.argv[2] || "docs/simplification-compare";
const THEME = process.env.THEME || "ivory";
const ROUTES = (process.env.ROUTES || "/,/explore,/learn").split(",");
const SHOW = ["home.hero", "home.journey", "home.quicklinks", "home.interests", "explore.featured"];
(async () => {
  const b = await chromium.launch();
  for (const mode of ["before", "after"]) for (const [vw, vh, tag] of [[1440, 900, "desktop"], [390, 844, "mobile"]]) {
    fs.mkdirSync(`${out}/${mode}`, { recursive: true });
    const ctx = await b.newContext({ viewport: { width: vw, height: vh } });
    await ctx.addInitScript((t) => localStorage.setItem("learn_sikhi_theme_v2", t), THEME);
    if (mode === "before") {
      await ctx.route("**/api/cms**", async (route) => {
        if (route.request().method() !== "GET") return route.continue();
        const res = await route.fetch(); const j = await res.json();
        const p = j.published;
        p.navigation = p.navigation.map((n) => (n.id === "explore" ? { ...n, visible: false } : { ...n, location: n.location === "footer" ? "both" : n.location === "header" && n.id !== "qna" ? "both" : n.location }));
        for (const k of SHOW) p.sections[k] = { ...(p.sections[k] || {}), hidden: false };
        return route.fulfill({ response: res, json: { ...j, published: p } });
      });
    }
    const pg = await ctx.newPage();
    for (const r of ROUTES) {
      await pg.goto(BASE + r, { waitUntil: "networkidle" }).catch(() => {});
      await pg.waitForTimeout(600);
      const h = await pg.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < h; y += 500) { await pg.evaluate((yy) => scrollTo(0, yy), y); await pg.waitForTimeout(100); }
      await pg.waitForTimeout(700); await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(250);
      const name = (r === "/" ? "home" : r.slice(1).replace(/\//g, "-")) + `-${tag}`;
      await pg.screenshot({ path: `${out}/${mode}/${name}-full.png`, fullPage: true });
      const m = await pg.evaluate(() => ({ height: document.documentElement.scrollHeight, links: document.querySelectorAll("a[href^='/']").length, sections: document.querySelectorAll("main h2").length }));
      console.log(JSON.stringify({ mode, route: r, tag, ...m }));
    }
    await ctx.close();
  }
  await b.close();
})();
