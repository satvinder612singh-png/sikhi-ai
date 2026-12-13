/* Screenshots key pages in chosen themes/viewports for old-vs-new design comparison.
 *   BASE=http://localhost:3119 node tests/design-shots.cjs <outDir> [routes comma list] */
const { chromium } = require("playwright");
const fs = require("node:fs");
const BASE = process.env.BASE || "http://localhost:3119";
const out = process.argv[2] || "docs/design-compare/shots";
const routes = (process.argv[3] || "/,/explore,/learn,/granths").split(",");
const themes = (process.env.THEMES || "ivory,obsidian").split(",");
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch();
  for (const theme of themes) for (const [vw, vh, tag] of [[1440, 900, "desktop"], [768, 1024, "tablet"], [390, 844, "mobile"]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 });
    await ctx.addInitScript((t) => localStorage.setItem("learn_sikhi_theme_v2", t), theme);
    const p = await ctx.newPage();
    for (const r of routes) {
      await p.goto(BASE + r, { waitUntil: "networkidle" }).catch(() => {});
      await p.waitForTimeout(700);
      // scroll through the page so lazy images request and settle before any full-page capture
      const h = await p.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < h; y += 500) { await p.evaluate((yy) => scrollTo(0, yy), y); await p.waitForTimeout(120); }
      await p.waitForTimeout(800); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
      const name = (r === "/" ? "home" : r.slice(1).replace(/\//g, "-")) + `-${theme}-${tag}.png`;
      await p.screenshot({ path: `${out}/${name}`, fullPage: tag === "desktop" ? false : false });
      if (r === "/" ) await p.screenshot({ path: `${out}/${name.replace(".png", "-full.png")}`, fullPage: true });
    }
    await ctx.close();
  }
  await b.close();
})();
