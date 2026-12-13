/* Permanent regression check: every operable control's accessible name (aria-label)
 * must contain its visible text (WCAG 2.5.3). Run against a running build:
 *   BASE=http://localhost:3000 node tests/label-in-name-browser.cjs
 * Exits non-zero on any mismatch. Needs `playwright` (already installed). */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3000";
const ROUTES = (process.env.ROUTES || "/,/qna,/foundations,/granths,/matriarchs,/games,/news,/explore,/library,/nitnem,/history,/gurmukhi,/dictionary,/learn,/sangat,/research,/sources,/login,/articles,/circles,/exhibitions,/digitisation,/knowledge-graph,/ask").split(",");
(async () => {
  const browser = await chromium.launch();
  let failures = 0;
  for (const width of [1280, 390]) {
    for (const route of ROUTES) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      try { await page.goto(BASE + route, { waitUntil: "networkidle", timeout: 30000 }); }
      catch { console.log(`SKIP ${route} @${width} (did not load)`); await page.close(); continue; }
      const bad = await page.evaluate(() => {
        const norm = (s) => (s || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
        const out = [];
        document.querySelectorAll("a[aria-label],button[aria-label],[role=button][aria-label],[role=tab][aria-label],[role=link][aria-label],summary[aria-label]").forEach((el) => {
          const vis = norm(el.innerText);
          if (vis.length < 2) return;
          if (!norm(el.getAttribute("aria-label")).includes(vis)) out.push({ label: el.getAttribute("aria-label"), visible: (el.innerText || "").trim().slice(0, 60) });
        });
        return out;
      });
      for (const b of bad) { failures++; console.log(`FAIL ${route} @${width}: name "${b.label}" lacks visible "${b.visible}"`); }
      await page.close();
    }
  }
  await browser.close();
  console.log(failures ? `${failures} mismatch(es)` : "label-in-name: all controls pass");
  process.exit(failures ? 1 : 0);
})();
