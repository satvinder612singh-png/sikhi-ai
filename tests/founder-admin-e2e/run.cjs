/* The Founder's admin in a real browser: writing, saving, publishing, taking down, going back, and who is kept out.
 * Synthetic accounts, texts and pictures only. Runs against the Firebase emulators, never a live project.
 * Build with NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1 for the demo project, install Playwright beside it, then:
 *   npx firebase emulators:exec --only auth,firestore,storage --project demo-learnsikhi-e2e "node tests/founder-admin-e2e/run.cjs"
 */
const { spawn } = require("node:child_process");
const { generateKeyPairSync } = require("node:crypto");
const { mkdirSync, writeFileSync } = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.E2E_PLAYWRIGHT || "playwright");

const LOCAL = process.env.E2E_BASE, PROJECT = process.env.GCLOUD_PROJECT || "demo-learnsikhi-e2e", OUT = path.resolve(process.env.E2E_OUT || "test-results/founder-admin");
if (!PROJECT.startsWith("demo-")) throw new Error("Refusing: demo-* projects only");
const BASE = LOCAL || "http://127.0.0.1:3400", PASSWORD = process.env.E2E_PASSWORD || "E2e-only-pass-2026!", DOMAIN = process.env.E2E_DOMAIN || "example.test";
const A = Object.fromEntries([["founder", "member"], ["editor", "page_editor"], ["scholar", "scholar"], ["member", "member"]].map(([k, role]) => [k, { email: `${k}@${DOMAIN}`, role }]));
mkdirSync(OUT, { recursive: true });
const checks = [], chapters = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, detail = "") => { checks.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 400) }); console.log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? ` :: ${String(detail).slice(0, 400)}` : ""}`); };
const ONLY = (process.env.E2E_ONLY || "").split(",").filter(Boolean); // for example E2E_ONLY=8,9 while changing the script
const part = async (name, fn) => { if (ONLY.length && !ONLY.includes(name.split(".")[0])) return; console.log(`\n${name}`); chapters.push({ name, at: Date.now() }); try { await fn(); } catch (e) { check(`${name}: completed`, false, String(e?.message ?? e).split("\n").slice(0, 4).join(" | ")); } };
const until = async (fn, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) return null; await sleep(250); } };

async function seed() {
  const { initializeApp } = require("firebase-admin/app"), { getAuth } = require("firebase-admin/auth"), { getFirestore } = require("firebase-admin/firestore");
  for (const k of ["FIRESTORE_EMULATOR_HOST", "FIREBASE_AUTH_EMULATOR_HOST"]) if (!process.env[k]) throw new Error(`${k} is not set`);
  initializeApp({ projectId: PROJECT }); const auth = getAuth(), db = getFirestore();
  for (const [key, a] of Object.entries(A)) { const u = await auth.createUser({ email: a.email, password: PASSWORD, emailVerified: true, displayName: `Test ${key}` }); await db.collection("profiles").doc(u.uid).set({ id: u.uid, display_name: `Test ${key}`, bio: "", role: a.role, directory_listed: false, onboarding_completed: true }); a.uid = u.uid; }
  await db.collection("site_settings").doc("visual_cms").set({ version: 1, revisionId: "rev-start", updatedAt: new Date().toISOString(), slots: {}, pages: {}, navigation: [], sections: {} });
  const now = new Date();
  await db.collection("articles").doc("member-story").set({ id: "member-story", slug: "a-members-story", title: "A member’s synthetic story", summary_short: "Written by a test member for this check.", content_markdown: "The member’s first words, long enough to be read.", cover_image_url: null, author_id: A.member.uid, author_name: "Test member", source_name: "Synthetic", source_url: null, citations: [], current_revision_number: 1, category: "Gurmat Philosophy", tags: [], status: "published", publication_tier: "community", review_status: "unreviewed", created_at: now, updated_at: now });
  await db.collection("article_slugs").doc("a-members-story").set({ slug: "a-members-story", article_id: "member-story" });
}
async function serve() {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
  const env = { ...process.env, NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: "3400", FIREBASE_PROJECT_ID: PROJECT, GCLOUD_PROJECT: PROJECT, FIREBASE_CLIENT_EMAIL: `e2e@${PROJECT}.iam.gserviceaccount.com`, FIREBASE_PRIVATE_KEY: privateKey, FOUNDER_ADMIN_EMAIL: A.founder.email, FIREBASE_STORAGE_BUCKET: `${PROJECT}.appspot.com` };
  for (const k of ["GEMINI_API_KEY", "GOOGLE_APPLICATION_CREDENTIALS", "K_SERVICE", "FIREBASE_CONFIG"]) delete env[k];
  const child = spawn(process.execPath, [path.join(".next", "standalone", "server.js")], { env, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 90; i++) { try { if ((await fetch(`${BASE}/privacy`)).ok) return child; } catch { /* not up yet */ } await sleep(1000); }
  throw new Error("the site did not start");
}

const context = async (browser, { width = 1360, height = 850, film } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: width < 700, hasTouch: width < 700, ...(film ? { recordVideo: { dir: OUT, size: { width, height } } } : {}) });
  ctx.setDefaultTimeout(25000); if (LOCAL && process.env.E2E_ROUTES) await require(process.env.E2E_ROUTES)(ctx);
  const page = await ctx.newPage(); page.started = Date.now(); page.errors = []; page.on("pageerror", (e) => page.errors.push(e.message)); return page;
};
async function signIn(page, who, next = "/privacy") {
  await page.goto(`${BASE}/login?next=${encodeURIComponent(next)}`); await page.waitForTimeout(1200);
  await page.fill("input[type=email]", A[who].email); await page.fill("input[type=password]", PASSWORD); await page.locator("form button[type=submit]").first().click();
  await page.waitForURL((u) => !/^\/(login|auth)/.test(u.pathname), { timeout: 45000 });
  const hello = page.locator('[aria-labelledby="welcome-learnsikhi-title"]'); if (await hello.waitFor({ timeout: 4000 }).then(() => true, () => false)) { await hello.locator("button").last().click(); await hello.waitFor({ state: "detached" }).catch(() => {}); }
}
const token = (page) => page.evaluate(() => new Promise((res) => { const r = indexedDB.open("firebaseLocalStorageDb"); r.onsuccess = () => { const q = r.result.transaction("firebaseLocalStorage").objectStore("firebaseLocalStorage").getAll(); q.onsuccess = () => res(q.result.map((x) => x.value?.stsTokenManager?.accessToken).filter(Boolean)[0] ?? ""); q.onerror = () => res(""); }; r.onerror = () => res(""); }));
const api = async (page, url, { method = "GET", body } = {}) => page.evaluate(async ([u, m, b, t]) => { const r = await fetch(u, { method: m, cache: "no-store", headers: { ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(b ? { "Content-Type": "application/json" } : {}) }, body: b ? JSON.stringify(b) : undefined }); const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ } return { status: r.status, text, json }; }, [url, method, body, await token(page)]);
const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`) });
const has = async (page, selector, words, ms) => Boolean(await until(async () => (await page.locator(selector).first().textContent())?.includes(words), ms));

const GURMUKHI = "ਨਮੂਨਾ ਸਤਰ ਪਰਖ ਲਈ ਲਿਖੀ ॥੧॥";
const DOSSIER = `# A synthetic river crossing\n\n## LEVEL 1 — QUICK DISCOVERY\n\nThree invented letters describe one crossing.\n\n## LEVEL 4 — RESEARCH DESK\n\nZZFULLTEXT The complete synthetic dossier, with every invented detail kept.\n\n| Ferry | Year | Said by |\n| --- | ---: | --- |\n| North | 1712 | A letter |\n| South | 1714 | A map |\n\n> ${GURMUKHI}\n>\n> *Synthetic line, Ang 1*\n\nThe letters disagree about the year.[^1]\n\n[^1]: An invented letter, 1712, folio 3.\n`;
const PACKAGE = { format: "learnsikhi-khoji-research", version: 1, records: [], links: [], claims: [], visuals: [], gaps: [], sources: [{ id: "src-1", title: "Invented letters of the crossing", creator: "Test Archive", docId: "crossing" }], corrections: [{ id: "fix-1", where: "The year", severity: "critical", finding: "The synthetic letters give two years.", correction: "Name both years.", docId: "crossing" }], documents: [{ id: "crossing", title: "A synthetic river crossing", batch: "1", status: "held", markdown: DOSSIER }] };
const PICTURE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAUAAAAC0CAIAAABqhmJGAAACH0lEQVR42u3cMQ0AIRREQXSiCRGooqRACSIoFsgkY2D599orY03gUcUTgIABAQMCBgEDAgYEDAgYBAwIGBAwCBgQMCBgQMAgYEDAgIABAYOAAQEDAgYBAwIGBAwIGAQMCBgQMCBgEDAgYEDAIGBAwICAAQGDgAEBAwIGAXsFEDAgYEDAIGBAwICAAQGDgAEBAwIGAQMCBgQMCBgEDAgYEDAgYBAwIGBAwCBgQMCAgAEBg4ABAQMCBgQMAgZCAdfWI1KD7bX3p70CttdeATuwvfYK2IHttVfADmyvgB3YXnsF7MD22itgB7bXXgH7oO0VsAPba6+AHdheewXswPYK2IHttVfADmyvvQJ2YHvtFbAD2ytgB7bXXgE7sL32CtiB7bVXwPbaK2AgTcAgYEDAgIBBwICAAQEDAgYBAwIGBAwCBgQMCBgQMAgYuDhgf06w19539wrYXnsF7MD22itgB7bXXgE7sL0CdmB77RWwA9trr4Ad2F57BeyDtlfADmyvvQJ2YHvtFbAD2ytgB7bXXgE7sL32CtiB7bVXwA5sr4Ad2F57BezA9torYAe2114B22uvgIE0AYOAAQEDAgYBAwIGBAwIGAQMCBgQMAgYEDAgYEDAIGBAwICAAQGDgAEBAwIGAQMCBgQMCBgEDAgYEDAgYBAwIGBAwCBgQMCAgAEBg4ABAQMCBgF7BRAwIGBAwCBgQMCAgAEBg4ABAQNnNp8A0S1UN/ZiAAAAAElFTkSuQmCC", "base64");

(async () => {
  let server = null; if (!LOCAL) { await seed(); server = await serve(); }
  const browser = await chromium.launch({ slowMo: Number(process.env.E2E_SLOW) || 0, ...(process.env.E2E_CHROME ? { executablePath: process.env.E2E_CHROME, args: ["--no-sandbox", "--no-proxy-server"] } : {}) });
  const f = await context(browser, { film: true }), v = await context(browser, { film: true }), slug = "a-synthetic-river-crossing";
  const reads = async () => (await v.request.get(`${BASE}/api/articles/${slug}`)).json().catch(() => ({}));
  let id = "";

  await signIn(f, "founder", "/admin");
  await part("1. Who is kept out", async () => {
    await v.goto(`${BASE}/history`); await v.waitForTimeout(2500);
    check("a visitor sees no editing bar", (await v.locator(".ce-bar, .ce-fold").count()) === 0);
    for (const [who, page] of [["visitor", v], ["member", null], ["scholar", null], ["editor", null]]) {
      const p = page ?? (await context(browser)); if (!page) await signIn(p, who);
      const got = []; for (const [url, init] of [["/api/founder/articles", {}], ["/api/founder/articles", { method: "POST", body: { title: "x" } }], ["/api/founder/articles/member-story", {}], ["/api/founder/research", {}], ["/api/founder/research/crossing", {}]]) got.push((await api(p, url, init)).status);
      check(`${who}: articles and research are refused by the server`, got.every((s) => s === (who === "visitor" ? 401 : 403)), got.join(","));
      if (who === "editor") check("page editor: collections are refused by the server", (await api(p, "/api/cms", { method: "POST", body: { action: "publish", expectedVersion: 1, slots: {}, records: { "timeline:hist-1469-prakash": { hidden: true } } } })).status === 403);
      if (who === "member") { await p.goto(`${BASE}/admin/articles/member-story`); check("member: the editor page says it is for the Founder", await has(p, "main", "for the Founder")); check("member: no editing bar", (await p.locator(".ce-bar, .ce-fold").count()) === 0); }
      if (!page) await p.context().close();
    }
  });

  await part("2. Private research, whatever its status", async () => {
    await f.goto(`${BASE}/admin`); await f.waitForSelector(".fa-start"); await shot(f, "01-admin-home");
    await f.click('.fa-nav-list a:has-text("Research files")'); await f.setInputFiles('.fa-panel input[type="file"]', { name: "synthetic-package.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(PACKAGE)) });
    const row = f.locator(".fa-list li", { hasText: "A synthetic river crossing" }); await row.waitFor();
    check("a held file with a serious correction is listed", (await row.textContent()).includes("1 serious correction open")); await shot(f, "02-research-files");
    await row.getByRole("button", { name: "Read" }).click(); await f.waitForSelector(".fa-text");
    check("its complete text opens", await has(f, ".fa-text", "ZZFULLTEXT")); check("its table and Gurmukhi are shown", (await f.locator(".fa-text table td").count()) === 6 && (await f.locator('.fa-text [lang="pa"]').first().textContent()).includes("ਨਮੂਨਾ")); await shot(f, "03-research-full-text");
    await f.click("text=Use the complete text"); await f.waitForURL(/\/admin\/articles\/[0-9a-f-]{36}/); id = f.url().split("/").pop(); await f.waitForSelector(".ed-text table");
    check("the draft holds the complete text, table, verse and note", (await f.locator(".ed-text").textContent()).includes("ZZFULLTEXT") && (await f.locator(".ed-text sup[data-note]").count()) === 1);
    check("nothing is public yet", (await v.request.get(`${BASE}/api/articles/${slug}`)).status() === 404);
  });

  await part("3. Writing, saving and going back", async () => {
    await f.fill(".fa-lead textarea", "Three invented letters describe one crossing, and give two different years.");
    await f.locator(".ed-text p", { hasText: "The letters disagree" }).click(); await f.keyboard.press("End"); await f.keyboard.press("Enter"); await f.keyboard.type("A paragraph typed in the browser, with "); await f.keyboard.press("Control+b"); await f.keyboard.type("bold words"); await f.keyboard.press("Control+b"); await f.keyboard.type("."); await f.keyboard.press("Enter");
    await f.click('[aria-label="Picture"]'); await f.setInputFiles('.ed-panel input[type="file"]', { name: "synthetic.png", mimeType: "image/png", buffer: PICTURE }); await f.getByLabel("What it shows").fill("A small synthetic picture"); await f.locator(".ed-panel").getByLabel("Caption").fill("Drawn for this check"); await f.locator(".ed-panel").getByLabel("Credit or licence").fill("Test Archive"); await f.getByLabel("This picture is mine").check(); await f.click(".ed-panel .ed-primary"); await f.waitForSelector(".ed-text figure img");
    check("a picture is added with its caption and credit", (await f.locator(".ed-text figcaption").textContent()).includes("Test Archive"));
    check("the text saves itself", await until(async () => /^Saved/.test(await f.textContent("[data-save]")))); await shot(f, "04-article-editor");
    await f.reload(); await f.waitForSelector(".ed-text table"); check("after closing and opening the page, everything is there", (await f.locator(".ed-text").textContent()).includes("A paragraph typed in the browser, with bold words.") && (await f.locator(".ed-text figure").count()) === 1);
    await f.keyboard.press("Control+s"); check("Ctrl+S keeps a version and does not publish", (await has(f, ".fa-toast", "Version saved")) && (await v.request.get(`${BASE}/api/articles/${slug}`)).status() === 404);
    await f.locator(".ed-text p", { hasText: "The letters disagree" }).click({ clickCount: 3 }); await f.keyboard.press("Delete"); await f.click('[aria-label="Undo (Ctrl+Z)"]'); check("Undo brings deleted words back", (await f.locator(".ed-text").textContent()).includes("The letters disagree"));
    await f.locator(".ed-text").press("Control+a"); await f.keyboard.press("Delete"); await f.keyboard.type("Everything was replaced by mistake."); await until(async () => /^Saved/.test(await f.textContent("[data-save]")) && (await api(f, `/api/founder/articles/${id}`)).json.article.body.startsWith("Everything"));
    await f.click('.fa-top button:has-text("History")'); await f.waitForSelector(".fa-history ol li"); await f.locator(".fa-history ol button", { hasText: "Saved by you" }).first().click(); await has(f, ".fa-history", "ZZFULLTEXT"); await shot(f, "05-history");
    await f.click(".fa-history .fa-primary"); check("an earlier version is restored", await has(f, ".ed-text", "ZZFULLTEXT")); check("the replaced text is still in the history", (await api(f, `/api/founder/articles/${id}`)).json.versions.some((x) => x.note.includes("Kept before going back")));
  });

  await part("4. Publishing the complete article", async () => {
    await f.click(".fa-top .fa-primary"); await f.waitForSelector('.fa-checks[data-level="override"]'); const words = await f.textContent(".fa-dialog"); await shot(f, "06-publish-warnings");
    check("the warnings name the open correction, the held file and that it is unverified", /serious correction/.test(words) && /Held/.test(words) && /not been verified/.test(words));
    const go = f.locator('.fa-dialog button[type="submit"]'); check("it cannot be published before a reason is written and confirmed", await go.isDisabled());
    const direct = await api(f, `/api/founder/articles/${id}`, { method: "POST", body: { action: "publish", rev: (await api(f, `/api/founder/articles/${id}`)).json.article.rev } }); check("the server refuses it too without them", direct.status === 409 && direct.json.needs === "confirmation");
    await f.fill(".fa-dialog textarea", "Released for comment while the two years are being checked."); await f.locator('.fa-dialog .fa-tick input').check(); await go.click();
    check("it is published", await has(f, ".fa-toast", "Published")); await shot(f, "07-published");
    await v.goto(`${BASE}/articles/${slug}`); await v.waitForSelector(".ss-reader h1"); await has(v, "main", "ZZFULLTEXT"); check("its old address opens it in SikhStacks", v.url() === `${BASE}/sikhstacks/${slug}`); const page = await v.textContent("main"); await v.screenshot({ path: path.join(OUT, "08-what-readers-see.png"), fullPage: true });
    check("a visitor reads the complete text", page.includes("ZZFULLTEXT") && page.includes("A paragraph typed in the browser")); check("with its table, picture, verse and note", (await v.locator("main article table td, main .rt table td").count()) >= 6 && (await v.locator('main img[alt="A small synthetic picture"]').count()) === 1 && page.includes(GURMUKHI) && page.includes("An invented letter, 1712, folio 3."));
    check("marked “Not yet verified”", (await v.textContent(".ss-tools > span")).trim() === "Not yet verified"); check("never marked as reviewed", (await reads()).article?.review_status === "unreviewed"); check("the private reason is not public", !JSON.stringify(await reads()).includes("Released for comment"));
    check("the page has the article’s own title", (await v.title()).startsWith("A synthetic river crossing"));
    const log = (await api(f, "/api/founder/articles")).json.articles.find((a) => a.id === id); check("Admin shows it as on the website", log?.state === "live");
  });

  await part("5. Later changes, taking down and restoring", async () => {
    await f.fill(".fa-lead textarea", "A summary changed after publishing, not yet released."); await until(async () => /^Saved/.test(await f.textContent("[data-save]")));
    check("a later change stays private", !JSON.stringify(await reads()).includes("changed after publishing")); check("Admin says there are newer changes", await has(f, ".fa-state", "newer changes"));
    await f.click("text=Take it off the website"); await f.click('.fa-confirm .fa-primary'); await has(f, ".fa-toast", "Taken off"); check("taken down: a visitor cannot open it", (await v.request.get(`${BASE}/api/articles/${slug}`)).status() === 404); await v.reload(); check("and is told so plainly", await has(v, "main", "is unavailable")); await shot(f, "09-taken-down");
    check("its text and history are kept", (await f.locator(".ed-text").textContent()).includes("ZZFULLTEXT"));
    await f.click(".fa-top .fa-primary"); await f.waitForSelector('.fa-checks[data-level="override"]'); await f.fill(".fa-dialog textarea", "Restored after the short pause."); await f.locator('.fa-dialog .fa-tick input').check(); await f.click('.fa-dialog button[type="submit"]'); await has(f, ".fa-toast", "Published");
    check("restored: a visitor reads it again, with the change", JSON.stringify(await reads()).includes("changed after publishing"));
  });

  await part("6. Excerpts and references", async () => {
    await f.locator(".ed-text p", { hasText: "Three invented letters" }).click({ clickCount: 3 }); await f.click("text=Add to excerpt"); await has(f, ".fa-toast", "Added to the excerpt");
    const again = async (mode) => { await f.click(".fa-top .fa-primary"); await f.waitForSelector(".fa-dialog fieldset"); await f.getByLabel(mode).check(); await f.waitForSelector('.fa-checks[data-level="override"]'); await f.waitForTimeout(600); await f.fill(".fa-dialog textarea", "Only this part for now."); await f.locator('.fa-dialog .fa-tick input').check(); await f.click('.fa-dialog button[type="submit"]'); await f.waitForSelector(".fa-dialog", { state: "detached" }); return (await reads()).article; };
    const excerpt = await again("Selected excerpts"); check("only the chosen passage is sent to visitors", excerpt.content_markdown.includes("Three invented letters") && !JSON.stringify(excerpt).includes("ZZFULLTEXT"), excerpt.content_markdown);
    const reference = await again("Reference only"); check("a reference sends no text, only its sources", reference.content_markdown === "" && reference.citations.length === 1); await v.reload(); check("readers are told only the reference is published", await has(v, ".av-note", "Only the reference"));
    await f.click('aside >> text="Archive"'); await f.click('.fa-confirm .fa-primary'); await has(f, ".fa-toast", "Archived"); check("archived: gone from the website", (await v.request.get(`${BASE}/api/articles/${slug}`)).status() === 404);
    await f.click(".fa-top .fa-primary"); await has(f, ".fa-toast", "Restored"); check("restored from the archive as a private draft", (await api(f, `/api/founder/articles/${id}`)).json.live.status === "draft");
  });

  await part("7. A member’s article", async () => {
    await f.goto(`${BASE}/admin?tab=articles`); await f.locator(".fa-list li").first().waitFor(); await shot(f, "10-articles");
    await f.locator(".fa-list li", { hasText: "A member’s synthetic story" }).getByRole("link", { name: "Edit" }).click(); await f.waitForSelector(".ed-text"); check("the Founder can open it in the same editor", await has(f, ".ed-text", "The member’s first words")); check("its author is kept", (await f.getByLabel("Author shown to readers").inputValue()) === "Test member");
  });

  const bar = (words) => f.locator(".ce-bar").getByRole("button", { name: words, exact: true });
  const publishPages = async () => { await has(f, ".ce-state", "Draft saved"); await bar("Publish").click(); await f.click("text=Publish now"); return has(f, ".ce-notice", "Published"); };
  const see = async (url) => { await v.goto(BASE + url); await v.waitForTimeout(2500); return v.locator("body").innerText(); };
  let before = "";
  await part("7b. Hiding and showing a whole page", async () => {
    const row = (label) => f.locator(".fa-list li").filter({ has: f.getByRole("button", { name: new RegExp(`^(Hide|Show) ${label}$`) }) }), lands = async (url) => { await v.goto(BASE + url); await v.waitForTimeout(1500); return new URL(v.url()).pathname; }, links = async (href) => v.locator(`a[href="${href}"]`).count();
    check("Sources starts hidden: its address leads to Khoji", (await lands("/sources")) === "/khoji"); check("and no menu links to it", (await links("/sources")) === 0);
    await f.goto(`${BASE}/admin?tab=pages`); await row("Sources").waitFor(); await shot(f, "32-pages-hide"); check("Admin shows it as hidden", (await row("Sources").textContent()).includes("Hidden"));
    await row("Sources").getByRole("button").click(); check("the Founder can show it again", await has(f, ".fa-toast", "Sources is back") && (await lands("/sources")) === "/sources" && (await links("/sources")) > 0);
    await row("History").getByRole("button").click(); await has(f, ".fa-toast", "History is hidden"); check("another page is hidden at once", (await lands("/history")) === "/khoji" && (await links("/history")) === 0);
    await f.reload(); await row("History").getByRole("button", { name: "Show History" }).click(); check("and shown again", await has(f, ".fa-toast", "History is back") && (await lands("/history")) === "/history");
    await f.goto(`${BASE}/dictionary`); await f.locator(".ce-bar").getByRole("button", { name: "Hide this page" }).click(); await shot(f, "33-hide-this-page"); await f.locator(".ce-hide").getByRole("button", { name: "Hide", exact: true }).click(); await row("Dictionary").waitFor(); check("a page can be hidden from the page itself", (await row("Dictionary").textContent()).includes("Hidden") && (await lands("/dictionary")) === "/learn");
    await row("Dictionary").getByRole("button").click(); await has(f, ".fa-toast", "Dictionary is back");
    await f.goto(`${BASE}/`); check("the front page has no such button", (await f.locator(".ce-bar").waitFor(), await f.getByRole("button", { name: "Hide this page" }).count()) === 0);
  });

  await part("8. Editing the website on the page itself", async () => {
    await f.goto(`${BASE}/`); await bar("Edit this page").click(); await f.waitForSelector(".ce-bar[data-editing]"); await f.waitForTimeout(1500);
    const heading = f.locator("main h1").first(), box = await heading.boundingBox(); before = (await heading.textContent()).trim(); await f.mouse.click(box.x + 30, box.y + box.height / 2); await f.waitForSelector(".ce-pop"); await shot(f, "11-edit-words"); await f.fill(".ce-pop textarea", "A synthetic front page heading"); await f.click(".ce-pop .fa-primary");
    check("words change on the page at once", await has(f, "main h1", "A synthetic front page heading")); await bar("Undo").click(); check("Undo puts them back", await has(f, "main h1", before)); await bar("Redo").click();
    check("the draft saves itself", await has(f, ".ce-state", "Draft saved")); check("visitors see nothing of a draft", (await see("/")).includes(before));
    await bar("Preview").click(); await f.waitForTimeout(500); check("Preview shows the page as visitors will see it", (await f.locator(".ce-sectab").count()) === 0 && (await has(f, "main h1", "synthetic front page"))); await bar("Back to editing").click();

    await f.goto(`${BASE}/history?edit`); const event = f.locator('[data-edit-record="timeline:hist-1469-prakash"]').first(); await event.waitFor(); await f.waitForTimeout(1500);
    check("opening another page finds the saved draft and nothing unsaved", (await has(f, ".ce-state", "Draft saved")) && (await f.locator(".ce-notice").count()) === 0, await f.textContent(".ce-bar"));
    await event.hover(); await f.click('.ce-tools >> text=Edit event'); await f.waitForSelector(".ce-form"); await shot(f, "12-edit-event"); await f.locator(".ce-form").getByLabel("Region").fill("A synthetic region"); await f.click('.ce-form button[type="submit"]');
    await f.click("text=Add an event"); const form = f.locator(".ce-form"); await has(f, ".ce-state", "Draft saved"); await f.waitForTimeout(3500); check("an unfinished entry is kept while its form is open", (await form.count()) === 1);
    await form.getByLabel("Title").fill("A synthetic event"); await form.getByLabel("Date shown").fill("1555 CE"); await form.getByLabel("Year, for its place").fill("1555"); await form.locator("select").first().selectOption("guru_period"); await form.getByLabel("What happened").fill("ZZEVENT An invented event used only for this check."); await f.click('.ce-form button[type="submit"]'); check("a new event appears in its place", await has(f, "main", "ZZEVENT"));

    await bar("Settings").click(); await f.locator(".ce-tab select").selectOption("menu"); await f.click('.ce-list button:has-text("Education")'); await f.locator(".ce-more").getByLabel("Words", { exact: true }).fill("Learning"); await f.keyboard.press("Enter"); check("a menu item is renamed", await has(f, "header", "Learning")); await shot(f, "13-menu"); await f.click('.ce-side [aria-label="Close"]');

    await f.goto(`${BASE}/sources?edit`); await f.waitForSelector(".ce-sectab"); await f.waitForTimeout(1200);
    const tools = f.locator(".ce-tools"), second = (n) => f.locator('[data-edit-record^="links:"]').nth(n); await second(3).hover(); await tools.getByRole("button", { name: "Edit link" }).click(); await f.locator(".ce-form").getByLabel("Words", { exact: true }).fill("Books"); await f.click('.ce-form button[type="submit"]'); check("a link in the second row of the menu is renamed", await until(async () => (await second(3).textContent()).trim() === "Books"));
    await f.waitForTimeout(500); await second(1).hover(); await tools.getByRole("button", { name: "Move earlier" }).click(); check("and another is moved", await until(async () => (await second(0).textContent()).trim() === "History")); await bar("Settings").click(); const part2 = f.locator(".ce-list li", { hasText: "Independent Archives" });
    await part2.getByRole("button", { name: /up$/ }).click(); const y = (key) => f.locator(`[data-cms-section="${key}"]`).first().boundingBox().then((b) => b.y); check("a section moves", await until(async () => (await y("sources.archives")) < (await y("sources.hero")))); await shot(f, "14-sections");
    check("a hidden section is marked so while editing", await has(f, '[data-cms-section="sources.archives"]', "Visitors do not see this section")); await part2.getByRole("button", { name: "Show" }).click(); check("and can be shown", await until(async () => !(await f.locator('[data-cms-section="sources.archives"]').first().textContent()).includes("Visitors do not see this section"))); await f.click('.ce-side [aria-label="Close"]');
    await f.evaluate(() => window.scrollTo(0, 0)); await f.waitForTimeout(1500); await f.locator('[data-edit-record^="sources:"]').nth(1).hover(); await f.waitForTimeout(600); const kept = await f.locator('[data-edit-record^="sources:"]').nth(1).locator("h2, h3").first().textContent(); await f.locator(".ce-tools").getByRole("button", { name: "Hide" }).click(); check("a card is hidden", await until(async () => (await f.locator('[data-edit-record^="sources:"][data-edit-state="hidden"]').count()) >= 1));

    check("everything is published together", await publishPages()); await shot(f, "15-published-page");
    const home = await see("/"); check("visitors see the heading and the menu", home.includes("synthetic front page") && home.includes("Learning")); await see("/history"); check("and the second row", /^\s*History\s+Khoji[\s\S]*Books/.test(await v.locator('nav[aria-label="Research"] ul').innerText()), await v.locator('nav[aria-label="Research"] ul').innerText()); check("and the event", (await see("/history")).includes("ZZEVENT"));
    const sources = await see("/sources"); check("the section is there for visitors, and the hidden card is gone", sources.includes("Want to Learn More?") && !sources.includes(kept.trim()), kept);
    await v.goto(`${BASE}/khoji?view=all`); await v.waitForTimeout(2500); await v.fill('input[type="search"]', "synthetic event"); check("the event is also in Khoji", await has(v, ".kj-results", "A synthetic event"));
  });

  await part("9. Archive, restore and going back", async () => {
    await f.goto(`${BASE}/admin?tab=collections`); const row = f.locator(".fa-list li", { hasText: "A synthetic event" }); await row.waitFor(); await shot(f, "16-collections"); check("Admin’s bar stays away until something changes", (await f.locator(".ce-bar").count()) === 0);
    await row.getByRole("button", { name: "Edit" }).click(); await f.locator(".ce-form").getByRole("button", { name: "Archive" }).click(); check("an entry can be archived", await until(async () => (await row.count()) === 0)); await f.getByRole("button", { name: /^Archive 1/ }).click(); await row.getByRole("button", { name: "Restore" }).click(); await f.getByRole("button", { name: "Back to the list" }).click(); check("and restored", await until(async () => (await row.count()) === 1));
    const first = f.locator(".fa-list li").first(); await first.getByRole("button", { name: "Hide" }).click(); check("an entry is hidden in the draft", await until(async () => (await first.textContent()).includes("Hidden"))); await bar("Undo").click(); check("Undo works in Admin too", await until(async () => !(await first.textContent()).includes("Hidden")));

    await f.click('.fa-nav-list a:has-text("Pages and menu")'); await f.click('.fa-filter >> text=History'); await f.waitForSelector(".ce-list li"); await shot(f, "17-site-history"); check("the history says what was changed", /1 text or picture/.test(await f.locator(".ce-list li").first().textContent()) && /the menu/.test(await f.locator(".ce-list li").first().textContent()), await f.locator(".ce-list li").first().textContent());
    await f.locator(".ce-list li").first().getByRole("button", { name: "Go back to this" }).click(); await f.locator(".ce-more").getByRole("button", { name: "Go back" }).click(); check("the earlier version is published again", await has(f, ".ce-notice", "earlier version is back"));
    check("visitors no longer see the event", !(await see("/history")).includes("ZZEVENT")); check("the first heading is back", (await see("/")).includes(before)); check("the section is hidden again", !(await see("/sources")).includes("Want to Learn More?"));
    await f.goto(`${BASE}/`); await f.waitForTimeout(2500); check("the Founder’s own copy went back too", await has(f, "main h1", before));
  });

  await part("9b. Taking articles and outside websites off", async () => {
    await f.goto(`${BASE}/admin`); await f.waitForSelector(".fa-start"); await f.getByRole("button", { name: /Remove an outside website/ }).click(); const site = (name) => f.locator(".fa-list li", { hasText: name });
    const shown = async () => (await (await v.request.get(`${BASE}/api/approved-sources`)).json()).sources.map((x) => x.name);
    await site("Study Sikhi").waitFor(); await shot(f, "30-outside-websites"); check("two websites start as removed", (await site("Bunga Azaadi").getByRole("button", { name: "Put back" }).count()) === 1 && !(await shown()).includes("Bunga Azaadi"));
    await site("Study Sikhi").getByRole("button", { name: "Remove" }).click(); check("removing says so", await has(f, ".fa-toast", "Study Sikhi is off the website")); check("visitors no longer get it", !(await shown()).includes("Study Sikhi"));
    await f.reload(); await site("Study Sikhi").waitFor(); check("it stays removed after opening the page again", (await site("Study Sikhi").getByRole("button", { name: "Put back" }).count()) === 1);
    await site("Study Sikhi").getByRole("button", { name: "Put back" }).click(); check("it can be put back", await has(f, ".fa-toast", "Study Sikhi is back") && (await shown()).includes("Study Sikhi"));
    await f.getByLabel("Name").fill("Synthetic archive"); await f.getByLabel("Address").fill("archive.example.org"); await f.getByRole("button", { name: "Add", exact: true }).click(); check("one can be added", await has(f, ".fa-toast", "Synthetic archive is on the list") && (await shown()).length === 5);
    await f.goto(`${BASE}/admin?tab=articles`); const live = f.locator(".fa-list li", { has: f.getByRole("button", { name: "Turn back into a draft" }) }).first(); await live.waitFor(); const title = (await live.locator(".fa-name").textContent()).trim(), at = await live.getByRole("link", { name: "View" }).getAttribute("href"), seen = async () => (await v.request.get(`${BASE}/api${at}`)).status();
    check("the article is on the website", (await seen()) === 200); await live.getByRole("button", { name: "Remove" }).click(); check("one press takes it off the website", await has(f, ".fa-toast", "is off the website") && (await seen()) === 404);
    await f.getByRole("button", { name: /^Removed/ }).click(); await shot(f, "31-removed-articles"); await f.locator(".fa-list li", { hasText: title }).getByRole("button", { name: "Put back" }).click(); check("it comes back as a private draft", await has(f, ".fa-toast", "is back as a draft") && (await seen()) === 404);
  });

  await part("10. Library records and learning questions", async () => {
    await v.goto(`${BASE}/library`); check("the closed catalogue leads to the Khoji library", v.url() === `${BASE}/khoji/library`);
    await f.goto(`${BASE}/admin?tab=library`); const card = f.locator(".fa-list li .fa-name").first(); await card.waitFor(); const name = (await card.textContent()).trim(), rec = name; await card.click();
    const form = f.locator(".ce-side .ce-form"); await form.waitFor(); check("a library record opens in Admin", (await form.getByLabel("Title", { exact: true }).inputValue()) === name, name); await shot(f, "18-library-record");
    await form.getByLabel("Summary").fill("ZZLIBRARY A synthetic summary for this check."); await form.getByRole("button", { name: "Save" }).click(); check("the change is saved", await has(f, ".fa-toast", "Saved")); const pub = async () => (await v.request.get(`${BASE}/api/library?limit=50`)).text(); check("visitors get the new details", (await pub()).includes("ZZLIBRARY"));
    const row = f.locator(".fa-list li", { hasText: name }).first(); await row.getByRole("button", { name: "Hide" }).click(); check("a record can be hidden", await until(async () => !(await pub()).includes("ZZLIBRARY"))); await row.getByRole("button", { name: "Show" }).click(); check("and shown again", await until(async () => (await pub()).includes("ZZLIBRARY")));
    await row.getByRole("button", { name: "Edit" }).click(); await f.locator(".ce-side summary").click(); await f.locator(".ce-side .ce-list li", { hasText: "Before changing: summary" }).getByRole("button").click(); check("earlier details can be put back", await until(async () => !(await pub()).includes("ZZLIBRARY")), rec); await f.locator('.ce-side [aria-label="Close"]').click();

    await f.click('.fa-nav-list a:has-text("Learning questions")'); await f.locator(".fa-new select").selectOption("quiz"); const q = f.locator(".ce-side .ce-form"); await q.getByLabel("Question", { exact: false }).first().fill("ZZQUIZ Which synthetic year is written first?"); await q.getByLabel("Answers to choose from").fill("1712\n1714"); await q.getByLabel("Which line is the right answer?").fill("1"); await q.getByLabel("Explanation shown afterwards").fill("The first invented letter gives 1712."); await q.getByLabel("Topic").fill("Synthetic");
    const src = q.locator(".ce-pair").first(); await src.getByLabel("Title").fill("Invented letters"); await src.getByLabel("Address (https://…)").fill("https://archive.example.test/letters"); await src.getByLabel("What it supports").fill("The year 1712"); await shot(f, "19-learning-question"); await q.getByRole("button", { name: "Save" }).click();
    const learn = async () => (await v.request.get(`${BASE}/api/learning`)).text(); check("a new question waits for approval", (await has(f, '[role="status"]', "Saved for review")) && !(await learn()).includes("ZZQUIZ")); await f.getByRole("button", { name: "Approve & publish" }).click(); check("once approved, learners get it", await until(async () => (await learn()).includes("ZZQUIZ")));
    await f.locator('input[aria-label="Search items"]').fill("ZZQUIZ"); await f.getByRole("tab", { name: /^all/ }).click(); if (!(await f.getByRole("button", { name: "Edit", exact: true }).count())) await f.locator("li button[aria-expanded]").first().click(); await f.getByRole("button", { name: "Edit", exact: true }).click(); await f.locator(".ce-side .ce-form").getByLabel("Explanation shown afterwards").fill("A corrected synthetic explanation."); await f.locator(".ce-side .ce-form").getByRole("button", { name: "Save" }).click(); check("a changed question comes off until it is approved again", await until(async () => !(await learn()).includes("ZZQUIZ")));
    await f.getByRole("button", { name: "Approve & publish" }).click(); check("then learners get the correction", await until(async () => (await learn()).includes("corrected synthetic explanation")));
  });

  // The browser learns a page editor's role from the database itself, so this part needs the real Firestore emulator.
  if (LOCAL) console.log("\n11a. A page editor: not run here (no Firestore emulator)"); else await part("11a. A page editor", async () => {
    const e = await context(browser); await signIn(e, "editor", "/privacy"); await e.goto(`${BASE}/`); await e.locator(".ce-bar").getByRole("button", { name: "Edit this page" }).click(); await e.waitForSelector(".ce-bar[data-editing]"); await e.waitForTimeout(1500);
    const box = await e.locator("main h1").first().boundingBox(); await e.mouse.click(box.x + 30, box.y + box.height / 2); await e.fill(".ce-pop textarea", "Words by a page editor"); await e.click(".ce-pop .fa-primary"); check("a page editor’s words are saved as a draft", await has(e, ".ce-state", "Draft saved")); check("but only the Founder can publish them", await e.locator(".ce-bar").getByRole("button", { name: "Publish", exact: true }).isDisabled());
    await e.goto(`${BASE}/history`); await e.waitForTimeout(2500); check("a page editor gets no controls for collections", (await e.locator("text=Add an event").count()) === 0); await e.context().close(); check("visitors still see the first heading", (await see("/")).includes(before));
    await f.goto(`${BASE}/?edit`); check("the Founder sees the page editor’s draft", await has(f, "main h1", "Words by a page editor")); await bar("Publish").click(); await f.click("text=Drop these changes"); check("and can drop it", await has(f, "main h1", before)); await bar("Done").click(); check("Done ends editing", await until(async () => (await f.locator(".ce-bar[data-editing]").count()) === 0));
  });

  await part("11b. A contributor", async () => {
    const s = await context(browser); await signIn(s, "scholar", "/privacy"); await s.goto(`${BASE}/studio`); await s.waitForSelector(".ed-text"); await s.getByPlaceholder(/title/i).first().fill("A scholar’s synthetic essay"); await s.getByPlaceholder(/summary|line/i).first().fill("A short synthetic summary by a scholar."); await s.locator(".ed-text").click(); await s.keyboard.type("Typed by the scholar, to the last word."); await s.click("text=Submit for Review"); check("a contributor’s essay is sent for review", await has(s, "main", "Submitted for editorial review")); await shot(s, "20-contributor"); await s.context().close();
    await f.goto(`${BASE}/admin?tab=articles`); await f.getByRole("button", { name: /^Waiting for review/ }).click(); const row = f.locator(".fa-list li", { hasText: "A scholar’s synthetic essay" }); await row.waitFor(); await row.getByRole("link", { name: "Edit" }).click(); check("the Founder opens it in the same editor, complete", await has(f, ".ed-text", "Typed by the scholar, to the last word."));
  });

  await part("12. On a phone", async () => {
    const p = await context(browser, { width: 390, height: 844 }); await signIn(p, "founder", "/admin"); await p.waitForSelector(".fa-start"); await shot(p, "21-phone-admin");
    for (const [name, url, wait] of [["22-phone-editor", `/admin/articles/${id}`, ".ed-text"], ["23-phone-page", "/history?edit", ".ce-bar[data-editing]"]]) { await p.goto(BASE + url); await p.waitForSelector(wait); await p.waitForTimeout(1500); await shot(p, name); const wide = await p.evaluate(() => document.documentElement.scrollWidth); check(`${url.split("?")[0].replace(id, "…")}: nothing runs off the side`, wide <= 392, wide); }
    await p.context().close();
  });

  check("no page reported an error", !f.errors.length && !v.errors.length, [...f.errors, ...v.errors].join(" | "));
  for (const [page, name] of [[f, "founder"], [v, "visitor"]]) { const film = page.video(); await page.context().close(); if (film) { await film.saveAs(path.join(OUT, `${name}.webm`)).catch(() => {}); await film.delete().catch(() => {}); } }
  writeFileSync(path.join(OUT, "chapters.json"), JSON.stringify(chapters.map((c) => ({ ...c, at: c.at - f.started })), null, 1));
  await browser.close(); server?.kill();
  const failed = checks.filter((c) => !c.ok); writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ passed: checks.length - failed.length, failed: failed.length, checks }, null, 1));
  console.log(`\n${checks.length - failed.length} passed, ${failed.length} failed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
