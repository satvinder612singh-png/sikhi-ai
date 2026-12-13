/* Reader comfort controls. The Ang API is mocked with SYNTHETIC placeholder
 * text (clearly not scripture); this tests display behaviour only.
 *   BASE=http://localhost:3000 node tests/gurbani-reader-browser.cjs */
const { chromium } = require("playwright");
const { execFileSync } = require("child_process");
const os = require("os"), path = require("path");
// Load the repo's own default work record (the sandbox has no datastore to serve it).
const bundle = path.join(os.tmpdir(), "puratan-library-test-bundle.cjs");
execFileSync("npx", ["esbuild", "lib/puratan-library.ts", "--bundle", "--platform=node", "--format=cjs", `--outfile=${bundle}`, "--log-level=error"], { stdio: "inherit" });
const SGGS = require(bundle).DEFAULT_PURATAN_WORKS.find((w) => w.id === "sggs-darpan");
const BASE = process.env.BASE || "http://localhost:3000";
let fails = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  for (const width of [1280, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.route("**/api/library/sggs-darpan", (route) => route.fulfill({ json: { ok: true, work: SGGS } }));
    await page.route("**/api/banidb?ang=*", (route) => {
      const ang = Number(new URL(route.request().url()).searchParams.get("ang"));
      route.fulfill({ json: { ok: true, ang, verses: [1, 2].map((n) => ({
        verseId: n, pageNo: ang, writer: "TEST", raag: "TEST",
        gurmukhiUnicode: `ਟੈਸਟ ਪੰਕਤੀ ${n}`, larivaarUnicode: `ਟੈਸਟਪੰਕਤੀ${n}`,
        transliteration: `synthetic translit ${n}`, punjabiViakhia: `ਟੈਸਟ ਟੀਕਾ ${n}`, englishTranslation: `synthetic english ${n}`,
      })) } });
    });
    await page.goto(`${BASE}/granths/read/sggs-darpan?mode=ang&ang=1`, { waitUntil: "networkidle" });
    const section = page.locator('section[data-reading-surface]');
    await section.waitFor({ timeout: 15000 });
    ok(await page.getByText("synthetic english 1").isVisible(), `@${width} verses render`);
    await page.getByRole("button", { name: /reading comfort/i }).click();
    await page.getByLabel("Reading surface").selectOption("sepia");
    ok((await section.getAttribute("data-reading-surface")) === "sepia", `@${width} sepia surface applies`);
    await page.waitForTimeout(450);
    const bg = await section.evaluate((e) => getComputedStyle(e).backgroundColor);
    ok(bg === "rgb(244, 236, 216)", `@${width} sepia background colour (${bg})`);
    await page.getByLabel("Text size").selectOption("2xl");
    const fs = await page.locator('p[lang="pa"]').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    ok(fs >= 36, `@${width} largest text size (${fs}px)`);
    await page.getByLabel("Distraction-free").check();
    ok(!(await page.getByText("synthetic translit 1").isVisible().catch(() => false)), `@${width} focus hides transliteration`);
    ok(!(await page.getByText("ਟੈਸਟ ਟੀਕਾ 1").isVisible().catch(() => false)), `@${width} focus hides teeka`);
    ok(await page.getByText("synthetic english 1").isVisible(), `@${width} focus keeps English`);
    await page.reload({ waitUntil: "networkidle" });
    await page.locator('section[data-reading-surface]').waitFor();
    ok((await page.locator('section[data-reading-surface]').getAttribute("data-reading-surface")) === "sepia", `@${width} preference persists after reload`);
    await page.keyboard.press("Escape");
    ok((await page.locator('section[data-reading-focus]').getAttribute("data-reading-focus")) === "off", `@${width} Escape leaves focus mode`);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `@${width} no horizontal overflow`);
    ok(errors.length === 0, `@${width} no page errors ${errors.join("|")}`);
    await page.screenshot({ path: `/tmp/claude-0/reader-${width}.png` });
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? `${fails} failure(s)` : "reader comfort: all checks pass");
  process.exit(fails ? 1 : 0);
})();
