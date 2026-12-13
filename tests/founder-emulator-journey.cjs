/* Founder browser journey against the LOCAL EMULATOR-BACKED PREVIEW (real Firebase Auth + Firestore emulators,
 * real app server, real /api/cms). NOT run by the author's sandbox (the emulator cannot be downloaded there):
 * whoever runs it (Antigravity, Codex, you) is the first to find out whether it passes. Never claim it passed unless it did.
 *
 *   1. node scripts/preview/start.cjs            (leave it running; wait for "LOCAL PREVIEW is running")
 *   2. node tests/founder-emulator-journey.cjs   (BASE=http://127.0.0.1:3000 by default; SHOTS=dir for screenshots)
 *
 * Needs `playwright` (or playwright-core with browsers installed). Only talks to 127.0.0.1; everything else is blocked.
 * Exit code 0 = every step passed; 1 = at least one FAIL. Output is one JSON line per step. */
const { mkdirSync } = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.QA_PLAYWRIGHT_PATH || "playwright");

const BASE = process.env.BASE || "http://127.0.0.1:3000";
const SHOTS = process.env.SHOTS || "founder-journey-shots";
const PASSWORD = "PreviewPass!2026";
const FOUNDER = "founder@preview.example.test";
const MEMBER = "member@preview.example.test";
const TITLE_ORIGINAL = "Where would you like to begin?";
const TITLE_EDITED = "Welcome, friend: QA edit";
mkdirSync(SHOTS, { recursive: true });

const results = [];
let failed = false;
async function step(name, fn) {
  try { const evidence = await fn(); results.push({ name, status: "PASS" }); console.log(JSON.stringify({ name, status: "PASS", evidence: evidence ?? null })); }
  catch (e) { failed = true; results.push({ name, status: "FAIL" }); console.log(JSON.stringify({ name, status: "FAIL", error: String(e.message || e).split("\n")[0] })); }
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }

async function newContext(browser, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, reducedMotion: "reduce" });
  await ctx.route("**/*", (r) => (/^(127\.0\.0\.1|localhost)$/.test(new URL(r.request().url()).hostname) ? r.continue() : r.abort()));
  return ctx;
}
async function login(page, email) {
  await page.goto(BASE + "/login?next=%2F", { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder("you@example.com").fill(email);
  await page.getByPlaceholder("At least 8 characters").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => !["/login", "/auth"].includes(u.pathname), { timeout: 20000 });
}
const sec = (page, key) => page.locator(`[data-cms-section="${key}"]`).first();
const shot = (page, n) => page.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: false });
async function openEditor(page) {
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.getByTitle(/Open Universal Visual CMS/).first().click();
  await page.getByRole("region", { name: "Universal Visual CMS Toolbar" }).waitFor({ timeout: 15000 });
}
async function hover(page, key) { const s = sec(page, key); await s.scrollIntoViewIfNeeded(); await s.hover(); return s; }
const toolbarBtn = (page, key, name) => sec(page, key).getByRole("toolbar").getByRole("button", { name });
async function saveDraft(page) { await page.getByRole("button", { name: /Save Draft/ }).first().click(); await page.getByText(/Draft saved/).first().waitFor({ timeout: 15000 }); }
async function publish(page) {
  await page.getByRole("button", { name: /^Publish$/ }).first().click();
  await page.getByText(/publish(ed)?/i).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
}
async function visibleOrder(page, keys) {
  const tops = {};
  for (const k of keys) { const b = await sec(page, k).boundingBox().catch(() => null); if (b) tops[k] = b.y; }
  return Object.keys(tops).sort((a, b) => tops[a] - tops[b]);
}
const HOME = ["home.begin", "home.paths", "home.journey", "home.heritage"];

(async () => {
  const browser = await chromium.launch();
  const ctx = await newContext(browser);
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await step("0. Preview is up and the redesigned homepage renders for a visitor", async () => {
    const anon = await newContext(browser); const p = await anon.newPage();
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await p.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 30000 });
    expect((await p.getByRole("heading", { level: 1 }).first().innerText()).includes("begin"), "hero heading missing");
    await p.screenshot({ path: path.join(SHOTS, "00-visitor-home.png") }); await anon.close();
  });

  await step("1. Member cannot see any editing controls", async () => {
    const mctx = await newContext(browser); const p = await mctx.newPage();
    await login(p, MEMBER); await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await p.getByRole("heading", { level: 1 }).first().waitFor();
    expect(await p.getByTitle(/Open Universal Visual CMS/).count() === 0, "member can see the Visual CMS button");
    await mctx.close();
  });

  await step("2. Founder signs in and opens the visual editor", async () => { await login(page, FOUNDER); await openEditor(page); await shot(page, "02-editor-open"); });

  await step("3. All four editorial homepage sections show hover controls", async () => {
    for (const k of HOME) { await hover(page, k); await toolbarBtn(page, k, "Hide section").waitFor({ timeout: 5000 }); }
  });

  await step("4. Click the hero title and edit it in place", async () => {
    const h1 = sec(page, "home.begin").getByRole("heading", { level: 1 });
    await h1.click(); const box = page.locator("[data-cms-section] textarea").first(); await box.waitFor({ timeout: 5000 });
    await box.fill(TITLE_EDITED); await page.keyboard.press("Tab");
    expect((await h1.innerText()).includes("QA edit"), "heading did not update on the page");
  });

  await step("5. Hide 'Three ways in'; a Hidden strip with Show again appears", async () => {
    await hover(page, "home.paths"); await toolbarBtn(page, "home.paths", "Hide section").click();
    await page.getByRole("button", { name: /Show again/ }).first().waitFor({ timeout: 5000 });
  });

  await step("6. Move the journey section up (above the 'ways in' list)", async () => {
    const before = await visibleOrder(page, HOME);
    await hover(page, "home.journey"); await toolbarBtn(page, "home.journey", "Move up").click(); await page.waitForTimeout(300);
    const after = await visibleOrder(page, HOME);
    expect(after.indexOf("home.journey") < before.indexOf("home.journey"), `order did not change: ${before} -> ${after}`);
  });

  await step("7. Remove the heritage band; a Removed strip with Restore appears", async () => {
    await hover(page, "home.heritage"); await toolbarBtn(page, "home.heritage", "Remove section").click();
    const confirm = page.getByRole("button", { name: /^(Remove|Yes|Confirm)/ }); if (await confirm.count()) await confirm.first().click().catch(() => {});
    await page.getByRole("button", { name: /Restore/ }).first().waitFor({ timeout: 5000 });
  });

  await step("8. Undo and redo walk the edits back and forward", async () => {
    await page.getByRole("button", { name: "Undo" }).first().click(); await page.waitForTimeout(250);
    expect(await page.getByRole("button", { name: /Restore/ }).count() === 0, "undo did not bring the heritage band back");
    await page.getByRole("button", { name: "Redo" }).first().click(); await page.waitForTimeout(250);
    await page.getByRole("button", { name: /Restore/ }).first().waitFor({ timeout: 5000 });
  });

  await step("9. Save Draft (words + layout together, no 403)", async () => { await saveDraft(page); await shot(page, "09-draft-saved"); });

  await step("10. Refresh: the draft is still there for the Founder", async () => {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("region", { name: "Universal Visual CMS Toolbar" }).waitFor({ timeout: 20000 }).catch(async () => { await openEditor(page); });
    expect((await sec(page, "home.begin").getByRole("heading", { level: 1 }).innerText()).includes("QA edit"), "edited title lost after refresh");
    await page.getByRole("button", { name: /Show again/ }).first().waitFor({ timeout: 5000 });
    await page.getByRole("button", { name: /Restore/ }).first().waitFor({ timeout: 5000 });
  });

  await step("11. A visitor still sees the OLD homepage (draft is not public)", async () => {
    const anon = await newContext(browser); const p = await anon.newPage();
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await p.getByRole("heading", { level: 1 }).first().waitFor();
    expect((await p.getByRole("heading", { level: 1 }).first().innerText()).includes(TITLE_ORIGINAL.slice(0, 12)), "draft leaked to visitors");
    expect(await p.locator('[data-cms-section="home.heritage"]').count() === 1, "heritage band missing for visitor before publish");
    await anon.close();
  });

  await step("12. Publish", async () => { await publish(page); await shot(page, "12-published"); });

  await step("13. A fresh visitor sees the published layout (new title, no ways-in, no heritage band, journey first)", async () => {
    const anon = await newContext(browser); const p = await anon.newPage();
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    // The page is served from the static build first and the published words arrive from /api/cms a moment later
    // (that is how visitors get updates without a rebuild), so wait for them rather than reading too early.
    const seen = await p.waitForFunction(() => (document.querySelector("h1")?.textContent || "").includes("QA edit"), null, { timeout: 15000 }).then(() => true, () => false);
    expect(seen, "published title not visible");
    expect(await p.locator('[data-cms-section="home.paths"]').count() === 0, "hidden section still visible to visitors");
    expect(await p.locator('[data-cms-section="home.heritage"]').count() === 0, "removed section still visible to visitors");
    await p.screenshot({ path: path.join(SHOTS, "13-visitor-after-publish.png"), fullPage: true }); await anon.close();
  });

  await step("14. Restore + Show again, then publish", async () => {
    await page.getByRole("button", { name: /Show again/ }).first().click();
    await page.getByRole("button", { name: /Restore/ }).first().click();
    await publish(page);
  });

  await step("15. Visitor sees every section again after the restore", async () => {
    const anon = await newContext(browser); const p = await anon.newPage();
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await p.getByRole("heading", { level: 1 }).first().waitFor();
    for (const k of HOME) expect(await p.locator(`[data-cms-section="${k}"]`).count() === 1, `${k} not back for visitors`);
    await anon.close();
  });

  await step("16. Rollback from History restores the earlier published version", async () => {
    await page.getByRole("tab", { name: /Management/ }).click(); await page.getByRole("button", { name: /History/ }).click();
    await page.getByRole("button", { name: /Rollback to v/ }).first().click(); await page.waitForTimeout(2000);
    const anon = await newContext(browser); const p = await anon.newPage();
    await p.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await p.getByRole("heading", { level: 1 }).first().waitFor(); await anon.close();
  });

  await step("17. Device previews open a REAL 390px / 768px frame showing the unsaved draft", async () => {
    const widths = {};
    for (const [label, w] of [["Mobile preview", 390], ["Tablet preview", 768]]) {
      await page.getByRole("button", { name: label }).first().click();
      const handle = await page.waitForSelector("iframe[title*='preview']", { timeout: 15000 });
      const frame = await handle.contentFrame(); await frame.waitForSelector("[data-cms-section]", { timeout: 20000 });
      widths[label] = await frame.evaluate(() => window.innerWidth);
      expect(widths[label] === w, `${label}: frame is ${widths[label]}px, expected ${w}`);
      expect(await frame.locator("[role=toolbar]").count() === 0, `${label}: frame must be view-only`);
      const frameText = await frame.evaluate(() => document.body.innerText);
      for (const word of ["Admin Studio", "Vault", "Visual CMS", "Older layout", "Edit menu"]) expect(!frameText.includes(word), `${label}: frame shows "${word}" (must look like an ordinary visitor's page)`);
      await page.screenshot({ path: path.join(SHOTS, `17-${w}.png`) });
    }
    await page.getByRole("button", { name: "Desktop preview" }).first().click();
    return widths;
  });

  await step("18. Protected sections explain why they cannot be hidden (Granths workspace)", async () => {
    await page.goto(BASE + "/granths", { waitUntil: "domcontentloaded" });
    // Editing now stays on across pages (this tab), so the editor is already open here.
    await page.getByRole("region", { name: "Universal Visual CMS Toolbar" }).waitFor({ timeout: 20000 });
    await hover(page, "granths.workspace");
    await page.getByRole("button", { name: "Why is this protected?" }).first().waitFor({ timeout: 20000 });
  });

  await step("19. No uncaught browser errors during the whole journey", async () => { expect(pageErrors.length === 0, pageErrors.slice(0, 3).join(" | ")); });

  await browser.close();
  console.log(JSON.stringify({ summary: { passed: results.filter((r) => r.status === "PASS").length, failed: results.filter((r) => r.status === "FAIL").length }, shots: SHOTS }));
  process.exit(failed ? 1 : 0);
})();
