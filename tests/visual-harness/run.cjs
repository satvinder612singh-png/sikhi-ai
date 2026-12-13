/* Drives the REAL editing UI (provider, studio, section frames) in a browser and checks what a Founder sees.
 * Build first:  npx tailwindcss -i app/globals.css -o tests/visual-harness/harness.css
 *               npx vite build -c tests/visual-harness/vite.config.mts
 * Run:          node tests/visual-harness/run.cjs [outDir]                                                              */
const http = require("node:http"), fs = require("node:fs"), path = require("node:path");
const { chromium } = require("playwright");
const dist = path.join(__dirname, "dist");
const out = process.argv[2] || path.join(__dirname, "shots");
fs.mkdirSync(out, { recursive: true });
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = http.createServer((q, r) => {
  const f = path.join(dist, q.url.split("?")[0] === "/" ? "index.html" : q.url.split("?")[0]);
  if (!f.startsWith(dist) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": mime[path.extname(f)] || "application/octet-stream" }); r.end(fs.readFileSync(f));
});
const state = { slots: {}, navigation: [], sections: {}, announcement: { enabled: false, text: "", href: "" }, visualTokens: {}, pages: {}, recycleBin: [], editorPermissions: {}, version: 1, updatedAt: "2026-12-11T00:00:00Z" };
const caps = { role: "founder", isFounder: true, canEdit: true, canPublish: true, canEditNavigation: true, canEditDesignTokens: true, canManagePermissions: true };
let failures = 0; const posts = [];
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failures++; };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = "http://127.0.0.1:" + server.address().port + "/";
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })).newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.route("**/api/cms**", (route) => {
    const req = route.request();
    if (req.method() === "GET") return route.fulfill({ json: req.url().includes("mode=editor") ? { ok: true, published: state, draft: null, revisions: [], capabilities: caps } : state });
    posts.push(JSON.parse(req.postData() || "{}"));
    return route.fulfill({ json: { ok: true, published: state, draft: null, revisions: [], capabilities: caps } });
  });
  await page.goto(base); await page.waitForSelector("#toggle-edit:not([disabled])");
  const order = () => page.$$eval("[data-cms-section]", (els) => els.map((e) => e.getAttribute("data-cms-section")));
  // What a visitor sees, top to bottom (CSS order), not DOM order.
  const visual = () => page.$$eval("[data-cms-section]", (els) => els.map((e) => [e.getAttribute("data-cms-section"), e.getBoundingClientRect().top]).sort((a, b) => a[1] - b[1]).map((x) => x[0]));
  const sectionKeys = async () => (await visual()).filter((k) => k.startsWith("demo."));

  await page.screenshot({ path: out + "/1-public.png" });
  check((await page.$$("[role=toolbar]")).length === 0, "visitors see no editing controls");
  check((await page.getByText("Tucked-away content").count()) === 0, "a default-hidden section is not shown to visitors");
  await page.click("#toggle-edit"); await page.waitForSelector("[role=toolbar]", { state: "attached", timeout: 8000 }).catch(async () => { console.log("ERRORS", errors.slice(0, 4), (await page.innerText("body")).slice(0, 300)); await page.screenshot({ path: out + "/0-debug.png" }); throw new Error("edit mode did not open"); });
  await page.waitForTimeout(300);
  check((await sectionKeys()).join() === "demo.hero,demo.cards,demo.reader,demo.news", "initial section order");
  const visible = async (sel) => page.locator(sel).first().isVisible();
  check(!(await visible('[aria-label="Hero banner section controls"]')), "controls are hidden until you hover");
  check(await page.getByRole("button", { name: "Edit section: Hero banner" }).isVisible(), "each section shows a visible 'Edit section' tab without hovering");
  await page.mouse.move(5, 5);
  await page.getByRole("button", { name: "Edit section: Hero banner" }).click(); await page.waitForTimeout(150);
  check(await visible('[aria-label="Hero banner section controls"]'), "pressing 'Edit section' opens that section's controls (no hover needed)");
  await page.mouse.click(5, 880); await page.waitForTimeout(150);
  await page.hover('[data-cms-section="demo.hero"]'); await page.waitForTimeout(150);
  check(await visible('[aria-label="Hero banner section controls"]'), "hovering a section reveals its controls");
  await page.screenshot({ path: out + "/2-hover.png" });

  // single click edits text directly
  await page.click('[data-cms-section="demo.hero"] h1'); await page.waitForTimeout(150);
  check(await page.locator("[data-cms-section] textarea").count() === 1, "one click on a heading opens it for editing");
  await page.keyboard.press("Control+A"); await page.keyboard.type("Welcome, sangat"); await page.keyboard.press("Enter"); await page.waitForTimeout(200);
  check(await page.getByText("Welcome, sangat").first().isVisible(), "typed text replaces the heading");

  // move down / up
  await page.hover('[data-cms-section="demo.cards"]');
  await page.click('[aria-label="Featured cards section controls"] [aria-label="Move down"]'); await page.waitForTimeout(200);
  if (process.env.DEBUG_ORDER) console.log(await page.$$eval("[data-cms-section]", (els) => els.map((e) => e.getAttribute("data-cms-section") + " order=" + getComputedStyle(e).order + " y=" + Math.round(e.getBoundingClientRect().top))));
  check((await sectionKeys()).join() === "demo.hero,demo.reader,demo.cards,demo.news", "Move down reorders the page");
  await page.click('[aria-label="Undo"]'); await page.waitForTimeout(200);
  check((await sectionKeys()).join() === "demo.hero,demo.cards,demo.reader,demo.news", "Undo restores the order");
  await page.click('[aria-label="Redo"]'); await page.waitForTimeout(200);
  check((await sectionKeys()).join() === "demo.hero,demo.reader,demo.cards,demo.news", "Redo re-applies it");
  await page.click('[aria-label="Undo"]');

  // hide + restore
  await page.hover('[data-cms-section="demo.news"]');
  await page.click('[aria-label="Latest news section controls"] [aria-label="Hide section"]'); await page.waitForTimeout(200);
  check(await page.getByText("Hidden: Latest news").isVisible(), "Hide shows a clear 'Hidden' strip in the editor");
  await page.screenshot({ path: out + "/3-hidden.png" });
  await page.locator('[data-cms-section="demo.news"]').getByRole("button", { name: /Show again/ }).click(); await page.waitForTimeout(200);
  check(!(await page.getByText("Hidden: Latest news").count()), "Show again restores it");

  // protected
  await page.hover('[data-cms-section="demo.reader"]');
  await page.click('[aria-label="Granth reader section controls"] [aria-label="Hide section"]'); await page.waitForTimeout(150);
  check(await page.locator("[role=status]", { hasText: /verified Granth reader/ }).isVisible(), "Protected section explains WHY it cannot be hidden");
  await page.screenshot({ path: out + "/4-protected.png" });
  await page.getByRole("button", { name: "Got it" }).click();
  check((await sectionKeys()).includes("demo.reader"), "protected section is still on the page");

  // add section after hero
  await page.hover('[data-cms-section="demo.hero"]');
  await page.click('[data-cms-section="demo.hero"] >> text=Add section'); await page.waitForTimeout(150);
  await page.screenshot({ path: out + "/5-add-menu.png" });
  await page.getByRole("menuitem", { name: /Call to action/ }).click(); await page.waitForTimeout(500);
  const keys = await sectionKeys();
  const vis = await visual(); check(keys.length === 4 && vis.length === 6 && vis[0] === "demo.hero" && vis[1].startsWith("custom."), "new section appears directly after the hero");
  const ready = page.getByRole("textbox", { name: "Heading" }).first();
  await ready.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("Join our next sangat"); await page.keyboard.press("Enter"); await page.waitForTimeout(200);
  check(await page.getByText("Join our next sangat").count() > 0, "clicking text in an added section edits it in place");
  await page.screenshot({ path: out + "/6-added.png" });
  // duplicate
  const ck = (await order()).find((k) => k.startsWith("custom."));
  await page.hover(`[data-cms-section="${ck}"]`);
  await page.click(`[data-cms-section="${ck}"] [aria-label="Duplicate section"]`); await page.waitForTimeout(300);
  check((await order()).filter((k) => k.startsWith("custom.")).length === 2, "Duplicate copies an added section");
  // duplicate refused on built-in
  await page.hover('[data-cms-section="demo.cards"]');
  await page.click('[data-cms-section="demo.cards"] [aria-label="Duplicate section"]'); await page.waitForTimeout(150);
  check(await page.getByText(/can't be duplicated/).isVisible(), "built-in duplicate says why it is unavailable instead of pretending");
  await page.getByRole("button", { name: "Got it" }).click();
  // delete one added
  await page.hover(`[data-cms-section="${ck}"]`);
  await page.click(`[data-cms-section="${ck}"] [aria-label="Delete section"]`); await page.waitForTimeout(250);
  check((await order()).filter((k) => k.startsWith("custom.")).length === 1, "Delete removes an added section");

  // drag & drop: drag 'news' above 'hero'
  const grip = page.locator('[data-cms-section="demo.news"] [aria-label^="Drag to move"]');
  await page.hover('[data-cms-section="demo.news"]');
  const heroBox = await page.locator('[data-cms-section="demo.hero"]').boundingBox();
  await grip.dragTo(page.locator('[data-cms-section="demo.hero"]'), { targetPosition: { x: 200, y: 8 } }); await page.waitForTimeout(300);
  check((await sectionKeys())[0] === "demo.news", "drag and drop moves a built-in section above another");
  await page.screenshot({ path: out + "/7-after-drag.png" });
  void heroBox;

  // remove built-in + restore
  await page.hover('[data-cms-section="demo.cards"]');
  await page.click('[data-cms-section="demo.cards"] [aria-label="Remove section"]'); await page.waitForTimeout(200);
  check(await page.getByText("Removed: Featured cards").isVisible(), "Remove shows a restorable 'Removed' strip");
  await page.getByRole("button", { name: /Restore/ }).click(); await page.waitForTimeout(200);
  check(!(await page.getByText("Removed: Featured cards").count()), "Restore brings it back");

  // mixed edits (words + layout) save together instead of being silently dropped
  await page.getByRole("button", { name: /Save Draft/ }).click(); await page.waitForTimeout(400);
  const saved = posts.filter((b) => b.action === "save_draft").pop();
  check(!!saved && saved.mode === undefined && Object.keys(saved.slots || {}).length > 0 && Object.keys(saved.sections || {}).length > 0, "Save Draft carries text AND layout changes together (no mode refusal)");

  // default-hidden sections: tucked away, never deleted, restorable
  const tucked = page.locator('[data-cms-section="tucked.extra"]');
  check((await tucked.count()) === 1 && (await page.getByText("Hidden: Tucked-away section").count()) === 1, "default-hidden section appears to the Founder as a Hidden strip");
  await tucked.getByRole("button", { name: /Show again/ }).click(); await page.waitForTimeout(200);
  check((await page.getByText("Tucked-away content").count()) === 1, "Show again reveals a default-hidden section");
  await page.getByRole("button", { name: /Save Draft/ }).click(); await page.waitForTimeout(300);
  const savedShow = posts.filter((b) => b.action === "save_draft").pop();
  check(savedShow?.sections?.["tucked.extra"]?.hidden === false, "the choice to show it is saved explicitly (hidden:false)");
  await tucked.scrollIntoViewIfNeeded(); await tucked.hover({ position: { x: 24, y: 12 } }); await tucked.getByRole("button", { name: "Hide section" }).click({ force: true }); await page.waitForTimeout(200);

  // true device previews: a real 390px / 768px frame carrying the unsaved working copy, view only
  await page.locator('[data-cms-section="demo.news"]').hover(); await page.locator('[data-cms-section="demo.news"]').getByRole("button", { name: "Hide section" }).click(); await page.waitForTimeout(200);
  const parentTotal = (await page.$$("[data-cms-section]")).length;
  const hiddenNow = (await page.getByRole("button", { name: /Show again|Restore/ }).count());
  for (const [label, w] of [["Mobile preview", 390], ["Tablet preview", 768]]) {
    await page.getByRole("button", { name: label }).first().click(); await page.waitForSelector("iframe[title*='preview']", { timeout: 8000 });
    const handle = await page.$("iframe[title*='preview']"); const frame = await handle.contentFrame();
    await frame.waitForSelector("[data-cms-section]", { timeout: 8000 }); await page.waitForTimeout(900);
    check(await frame.evaluate(() => window.innerWidth) === w, label + ": frame really is " + w + "px wide (responsive rules apply)");
    check(await frame.locator("[role=toolbar]").count() === 0, label + ": frame is view-only (no editing controls)");
    const inFrame = await frame.locator("[data-cms-section]").count();
    check(hiddenNow >= 1 && inFrame === parentTotal - hiddenNow, label + ": frame shows the unsaved draft (" + inFrame + " of " + parentTotal + " sections, " + hiddenNow + " hidden/removed)");
    await page.screenshot({ path: out + "/device-" + w + ".png" });
  }
  await page.getByRole("button", { name: "Desktop preview" }).first().click(); await page.waitForTimeout(300);
  check(await page.$("iframe[title*='preview']") === null, "Desktop preview closes the device frame");

  // exit edit: visitors view reflects the draft order
  await page.screenshot({ path: out + "/8-full.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  await page.screenshot({ path: out + "/9-mobile.png" });
  check(errors.filter((e) => !/Failed to load resource|favicon/.test(e)).length === 0, "no browser errors " + JSON.stringify(errors.slice(0, 3)));

  // ---- Reliable editing across an immediate refresh (fresh tab; the mocked server keeps no draft) ----
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage();
    const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
    await p.route("**/api/cms**", (route) => route.fulfill({ json: route.request().url().includes("mode=editor") ? { ok: true, published: state, draft: null, revisions: [], capabilities: caps } : state }));
    await p.goto(base); await p.waitForSelector("#toggle-edit:not([disabled])");
    const h1 = () => p.locator('[data-cms-section="demo.hero"] h1').first();
    const unsavedDot = () => p.locator('[title="Unsaved changes"]').count();
    const original = (await h1().innerText()).trim();
    await p.click("#toggle-edit"); await p.waitForSelector("[role=toolbar]", { state: "attached" });
    await h1().click(); await p.waitForTimeout(100);
    await p.keyboard.press("Control+A"); await p.keyboard.type("Typed just before refreshing");
    // No Enter, no blur, no waiting: refresh at once.
    await p.reload(); await p.waitForSelector("[role=toolbar]", { state: "attached", timeout: 8000 });
    await p.waitForTimeout(300);
    check((await h1().innerText()).includes("Typed just before refreshing"), "text typed just before an immediate refresh is kept");
    check((await unsavedDot()) === 1, "it is still shown as unsaved after the refresh");
    // a second, quick refresh while the editor is still restoring must not wipe it
    await p.reload(); await p.reload(); await p.waitForSelector("[role=toolbar]", { state: "attached", timeout: 8000 }); await p.waitForTimeout(300);
    check((await h1().innerText()).includes("Typed just before refreshing"), "rapid repeated refreshes keep the unsaved text");
    // undo / redo still work after the refreshes
    await p.click('[aria-label="Undo"]'); await p.waitForTimeout(200);
    check((await h1().innerText()).trim() === original, "Undo after refresh returns to the original text");
    check((await unsavedDot()) === 0, "back at the original, nothing is reported as unsaved");
    await p.click('[aria-label="Redo"]'); await p.waitForTimeout(200);
    check((await h1().innerText()).includes("Typed just before refreshing"), "Redo after refresh brings the edit back");
    check((await unsavedDot()) === 1, "after Redo it is unsaved again");
    // and undo history itself survives a refresh
    await p.click('[aria-label="Undo"]'); await p.waitForTimeout(150);
    await p.reload(); await p.waitForSelector("[role=toolbar]", { state: "attached", timeout: 8000 }); await p.waitForTimeout(300);
    check((await h1().innerText()).trim() === original, "after Undo then refresh the original text stays");
    check(await p.locator('[aria-label="Redo"]').isEnabled(), "Redo is still available after a refresh");
    await p.click('[aria-label="Redo"]'); await p.waitForTimeout(200);
    check((await h1().innerText()).includes("Typed just before refreshing"), "Redo after refresh re-applies the edit");
    check(errs.length === 0, "no browser errors during refresh checks " + JSON.stringify(errs.slice(0, 2)));
    await ctx.close();
  }
  // ---- Fix Pack 3: two tabs, one stateful model of the server's version rules ----
  {
    // The real rules are tested against the real route handlers (tests/cms/revision-identity.test.ts). This model
    // applies the same checks so the EDITOR's behaviour can be watched: what it sends and what it shows.
    let n = 0;
    const rid = () => "rev-" + ++n;
    const srv = { pub: { ...state, slots: {}, version: 1, revisionId: rid() }, draft: null, posts: [], publicDelayMs: 0 };
    const conflict = (kind, msg) => ({ status: 409, json: { ok: false, conflict: true, conflictKind: kind, error: msg, published: srv.pub, draft: srv.draft } });
    const handle = (b) => {
      srv.posts.push(b);
      const exDraft = typeof b.expectedDraftRevision === "string" ? b.expectedDraftRevision : null;
      if (b.expectedVersion !== srv.pub.version || (typeof b.expectedRevisionId === "string" && b.expectedRevisionId !== srv.pub.revisionId))
        return conflict("site", "The live site changed since this editor loaded it. Nothing was changed.");
      if (exDraft !== (srv.draft ? srv.draft.draftRevision : null)) return conflict("draft", "A different draft is saved now. Nothing was changed.");
      const base = typeof b.baseRevisionId === "string" ? b.baseRevisionId : srv.draft ? srv.draft.basePublishedRevision : srv.pub.revisionId;
      if (base !== srv.pub.revisionId) return conflict("base", "Built on an older version. Nothing was changed.");
      const content = { slots: b.slots || {}, navigation: b.navigation || [], sections: b.sections || {}, announcement: b.announcement || srv.pub.announcement, visualTokens: b.visualTokens || {}, pages: b.pages || {} };
      if (b.action === "save_draft") {
        srv.draft = { ...content, baseVersion: srv.pub.version, basePublishedRevision: srv.pub.revisionId, draftVersion: 1, draftRevision: rid(), updatedAt: "x" };
        return { status: 200, json: { ok: true, published: srv.pub, draft: srv.draft, capabilities: caps } };
      }
      if (b.action === "publish") {
        srv.pub = { ...srv.pub, ...content, version: srv.pub.version + 1, revisionId: rid() };
        srv.draft = null;
        return { status: 200, json: { ok: true, published: srv.pub, draft: null, revisions: [], capabilities: caps } };
      }
      return { status: 400, json: { ok: false, error: "not modelled" } };
    };
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.route("**/api/cms**", async (route) => {
      const req = route.request();
      if (req.method() === "GET") {
        if (req.url().includes("mode=editor")) return route.fulfill({ json: { ok: true, published: srv.pub, draft: srv.draft, revisions: [], capabilities: caps } });
        const snapshot = { ...srv.pub };
        if (srv.publicDelayMs) await new Promise((r) => setTimeout(r, srv.publicDelayMs));
        return route.fulfill({ json: srv.publicLate ? srv.publicLate : snapshot });
      }
      const r = handle(JSON.parse(req.postData() || "{}"));
      return route.fulfill({ status: r.status, json: r.json });
    });
    const open = async () => {
      const p = await ctx.newPage();
      await p.goto(base); await p.waitForSelector("#toggle-edit:not([disabled])");
      await p.click("#toggle-edit"); await p.waitForSelector("[role=toolbar]", { state: "attached" }); await p.waitForTimeout(400);
      return p;
    };
    const h1 = (p) => p.locator('[data-cms-section="demo.hero"] h1').first();
    const sub = (p) => p.locator('[data-cms-section="demo.hero"] p').first();
    const typeInto = async (p, loc, text) => { await loc.click(); await p.waitForTimeout(80); await p.keyboard.press("Control+A"); await p.keyboard.type(text); await p.keyboard.press("Enter"); await p.waitForTimeout(150); };
    const publishBtn = (p) => p.getByRole("button", { name: /^Publish$/ }).first();
    const banner = (p) => p.getByRole("alert").filter({ hasText: "Changed somewhere else" });

    const A = await open();
    const B = await open();
    await typeInto(A, h1(A), "Heading edited in tab A");
    await typeInto(B, sub(B), "Subtitle published from tab B");
    await publishBtn(B).click(); await B.waitForTimeout(400);
    check(srv.pub.version === 2 && srv.pub.slots["demo.hero.sub"]?.text === "Subtitle published from tab B", "tab B published v2");

    await publishBtn(A).click(); await A.waitForTimeout(600);
    const sent = srv.posts[srv.posts.length - 1];
    check(sent.expectedVersion === 1 && sent.expectedRevisionId === "rev-1" && sent.expectedDraftRevision === null && sent.baseRevisionId === "rev-1", "tab A sends exactly what it loaded (version, identity, draft, base)");
    check(srv.pub.version === 2 && srv.pub.slots["demo.hero.sub"]?.text === "Subtitle published from tab B", "tab A's stale publish was refused: tab B's change is still live");
    check(await banner(A).isVisible(), "tab A shows the 'Changed somewhere else' notice");
    check((await h1(A).innerText()).includes("Heading edited in tab A"), "tab A's unsaved change is still on the page");
    check(await publishBtn(A).isDisabled() && await A.getByRole("button", { name: /Save Draft/ }).first().isDisabled(), "Save and Publish are disabled until the person chooses");

    await A.getByRole("button", { name: "Put my changes on top of the latest version" }).click(); await A.waitForTimeout(400);
    check(!(await banner(A).isVisible().catch(() => false)), "after choosing, the notice closes");
    check((await h1(A).innerText()).includes("Heading edited in tab A") && (await sub(A).innerText()).includes("Subtitle published from tab B"), "both changes are on tab A's page (its own and tab B's)");
    await publishBtn(A).click(); await A.waitForTimeout(500);
    check(srv.pub.version === 3 && srv.pub.slots["demo.hero.title"]?.text === "Heading edited in tab A" && srv.pub.slots["demo.hero.sub"]?.text === "Subtitle published from tab B", "after re-basing, tab A publishes v3 without undoing tab B's change");

    // Refresh with unsaved changes made on an older version: must ask, never adopt silently.
    await typeInto(A, h1(A), "Second edit in tab A");
    await A.waitForTimeout(200);
    await B.reload(); await B.waitForSelector("[role=toolbar]", { state: "attached" }); await B.waitForTimeout(400);
    await typeInto(B, sub(B), "Tab B again");
    await publishBtn(B).click(); await B.waitForTimeout(400);
    check(srv.pub.version === 4, "tab B published v4 while tab A had unsaved changes");
    const postsBefore = srv.posts.length;
    await A.reload(); await A.waitForSelector("[role=toolbar]", { state: "attached" }); await A.waitForTimeout(600);
    check(await banner(A).isVisible(), "after refreshing, tab A is told the site changed (unsaved changes not silently adopted)");
    check((await h1(A).innerText()).includes("Second edit in tab A"), "tab A's unsaved change survived the refresh");
    check(srv.posts.length === postsBefore, "nothing was sent to the server by the refresh");
    await A.getByRole("button", { name: "Put my changes on top of the latest version" }).click(); await A.waitForTimeout(300);
    await publishBtn(A).click(); await A.waitForTimeout(500);
    check(srv.pub.version === 5 && srv.pub.slots["demo.hero.title"]?.text === "Second edit in tab A" && srv.pub.slots["demo.hero.sub"]?.text === "Tab B again", "v5 keeps tab B's v4 change and adds tab A's");

    // "Load the latest" drops the unsaved change only when chosen.
    await typeInto(A, h1(A), "Third edit in tab A");
    await B.reload(); await B.waitForSelector("[role=toolbar]", { state: "attached" }); await B.waitForTimeout(400);
    await typeInto(B, sub(B), "Tab B third");
    await publishBtn(B).click(); await B.waitForTimeout(400);
    await publishBtn(A).click(); await A.waitForTimeout(500);
    check((await h1(A).innerText()).includes("Third edit in tab A"), "the unsaved change is kept while the notice is open");
    await A.getByRole("button", { name: /Load the latest version/ }).click(); await A.waitForTimeout(500);
    check((await h1(A).innerText()).includes("Second edit in tab A") && (await sub(A).innerText()).includes("Tab B third"), "'Load the latest' shows the live version");
    await ctx.close();

    // A late public-content response must not change what an editing tab is based on.
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    srv.pub = { ...srv.pub, version: 10, revisionId: rid() }; srv.draft = null; srv.posts.length = 0;
    srv.publicDelayMs = 2500;
    await ctx2.route("**/api/cms**", async (route) => {
      const req = route.request();
      if (req.method() === "GET") {
        if (req.url().includes("mode=editor")) return route.fulfill({ json: { ok: true, published: srv.pub, draft: srv.draft, revisions: [], capabilities: caps } });
        await new Promise((r) => setTimeout(r, srv.publicDelayMs));
        return route.fulfill({ json: srv.pub }); // by now the site has moved on
      }
      const r = handle(JSON.parse(req.postData() || "{}"));
      return route.fulfill({ status: r.status, json: r.json });
    });
    const C = await ctx2.newPage();
    await C.goto(base); await C.waitForSelector("#toggle-edit:not([disabled])");
    await C.click("#toggle-edit"); await C.waitForSelector("[role=toolbar]", { state: "attached" }); await C.waitForTimeout(300);
    await typeInto(C, h1(C), "Edit made on v10");
    srv.pub = { ...srv.pub, slots: { "demo.hero.sub": { text: "Published elsewhere as v11" } }, version: 11, revisionId: rid() };
    await C.waitForTimeout(2800); // the delayed public response (now v11) arrives
    await C.getByRole("button", { name: /^Publish$/ }).first().click(); await C.waitForTimeout(500);
    check(srv.posts[srv.posts.length - 1]?.expectedVersion === 10, "a late public page load did not change what the editor is based on (still v10)");
    check(srv.pub.version === 11 && srv.pub.slots["demo.hero.sub"]?.text === "Published elsewhere as v11", "so the stale publish was refused and v11 was not undone");
    await ctx2.close();
  }
  await browser.close(); server.close();
  console.log(failures ? failures + " check(s) failed" : "all checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
