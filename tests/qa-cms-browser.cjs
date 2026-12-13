const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { createRequire } = require("node:module");
const { resolve } = require("node:path");
const { generateKeyPairSync } = require("node:crypto");
const { performance } = require("node:perf_hooks");
const project = "demo-learnsikhi-qa";
for (const [key, expected] of [["FIREBASE_AUTH_EMULATOR_HOST", "127.0.0.1:9099"], ["FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080"], ["FIREBASE_PROJECT_ID", project]]) {
  assert.equal(process.env[key], expected, key + " must match the isolated emulator");
}
const workspaceRequire = createRequire(resolve("package.json"));
const { initializeApp, deleteApp, cert } = workspaceRequire("firebase-admin/app");
const { getAuth } = workspaceRequire("firebase-admin/auth");
const { getFirestore } = workspaceRequire("firebase-admin/firestore");
const { chromium } = require(process.env.QA_PLAYWRIGHT_PATH || "playwright-core");
const base = "http://127.0.0.1:23229";
const fixturePassword = "LocalCmsFixture12!";
const roles = ["founder", "page_editor", "scholar"];
const accountEmail = role => role + "@qa.example.test";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const clientEmail = "qa@" + project + ".iam.gserviceaccount.com";
const app = initializeApp({ projectId: project, credential: cert({ projectId: project, clientEmail, privateKey }) });
const serverEnv = { ...process.env };
for (const key of ["GCLOUD_PROJECT", "FIREBASE_CONFIG", "K_SERVICE", "FIREBASE_APP_HOSTING", "GOOGLE_APPLICATION_CREDENTIALS", "GEMINI_API_KEY", "GOOGLE_DRIVE_API_KEY", "KIRTAN_DRIVE_API_KEY"]) delete serverEnv[key];
const server = spawn(process.execPath, [".next/standalone/server.js"], {
  env: { ...serverEnv, FIREBASE_CLIENT_EMAIL: clientEmail, FIREBASE_PRIVATE_KEY: privateKey, FIREBASE_STORAGE_BUCKET: project + ".appspot.com", FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199", HOSTNAME: "127.0.0.1", PORT: "23229", FOUNDER_ADMIN_EMAIL: accountEmail("founder"), NEXT_PUBLIC_FOUNDER_ADMIN_EMAIL: accountEmail("founder") },
  stdio: "inherit",
});
const writeRequests = [];
const results = [];
const report = (test, status, evidence) => { results.push({ test, status, evidence }); console.log(JSON.stringify(results.at(-1))); };
async function check(test, run) {
  try { report(test, "PASS", await run()); } catch (error) { report(test, "FAIL", error.message); }
}
async function setupAccounts() {
  for (const role of roles) {
    const auth = getAuth(app);
    await auth.createUser({ uid: role, email: accountEmail(role), password: fixturePassword, emailVerified: true });
    await getFirestore(app).collection("profiles").doc(role).set({ id: role, role, display_name: "QA " + role, onboarding_completed: true, email: accountEmail(role) });
  }
}
async function pageFor(browser, width) {
  const context = await browser.newContext({ viewport: { width, height: 850 }, reducedMotion: "reduce" });
  // Browser traffic is isolated to the local app/emulators, including external links found during the crawl.
  await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", err => errors.push(err.message));
  page.on("response", res => {
    const req = res.request();
    if (new URL(res.url()).pathname === "/api/cms" && req.method() !== "GET") {
      writeRequests.push({ width, action: req.postDataJSON()?.action, status: res.status() });
    }
  });
  return { page, context, errors };
}
const cmsButton = page => page.getByRole("button", { name: /Visual CMS: OFF/ });
const toolbar = page => page.getByRole("region", { name: "Universal Visual CMS Toolbar" });
const drawer = page => page.locator('[aria-label="Visual CMS Element Properties Sidebar"]');
async function login(page, role) {
  await page.goto(base + "/login?next=%2F", { waitUntil: "domcontentloaded" });
  await page.getByPlaceholder("you@example.com").fill(accountEmail(role));
  await page.getByPlaceholder("At least 8 characters").fill(fixturePassword);
  const authStatuses = [];
  const collect = response => {
    if (/signInWithPassword|\/api\/auth\/session/.test(response.url())) authStatuses.push(response.status());
  };
  page.on("response", collect);
  try {
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(url => !["/login", "/auth"].includes(url.pathname), { timeout: 3500, waitUntil: "domcontentloaded" });
  } catch (error) {
    const hasSession = (await page.context().cookies()).some(cookie => cookie.name === "__session");
    report(role + " login redirect", "OBSERVED", { redirected: false, authStatuses, hasSession });
    if (!hasSession) throw new Error("Sign-in did not establish a session: " + error.message.split("\n")[0]);
  } finally { page.off("response", collect); }
  await page.goto(base + "/", { waitUntil: "domcontentloaded" });
}
async function openStudio(page) {
  await cmsButton(page).click({ timeout: 12000 });
  await toolbar(page).waitFor();
  const inspector = drawer(page);
  if (!(await inspector.isVisible())) await page.getByRole("button", { name: "Toggle Properties Sidebar" }).click();
  await inspector.getByRole("tablist", { name: "Editing mode" }).waitFor();
  return inspector;
}
async function cmsAction(page, name, action) {
  const request = page.waitForResponse(res => {
    const req = res.request();
    return new URL(res.url()).pathname === "/api/cms" && req.method() === "POST" && req.postDataJSON()?.action === action;
  }, { timeout: 8000 });
  const [res] = await Promise.all([request, name.click()]);
  const data = await res.json();
  assert.equal(res.status(), 200, action + " returned " + JSON.stringify(data.error));
  assert.equal(data.ok, true, action);
  return data;
}
const publicState = async () => {
  const res = await fetch(base + "/api/cms?fresh=1");
  assert.equal(res.status, 200);
  return (await res.json()).published;
};
async function inspectRoute(page, path) {
  const start = performance.now();
  const response = await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 12000 });
  assert.ok(response, path);
  await page.locator("header a, nav a").first().waitFor({ timeout: 1200 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  return {
    status: response.status(), final: new URL(response.url()).pathname,
    elapsedMs: Math.round(performance.now() - start),
    ...await page.evaluate(() => ({
      interactive: document.querySelectorAll("button, a[href], input, select, textarea, [role=button]").length,
      sampledUnnamedControls: [...document.querySelectorAll("main button, main [role=button]")]
        .filter(control => control.getClientRects().length && !(control.textContent.trim() || control.getAttribute("aria-label") || control.getAttribute("aria-labelledby") || control.title)).length,
      overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
      heading: document.querySelector("main h1, h1")?.textContent?.trim() || null,
      links: [...new Set([...document.querySelectorAll("header a[href], footer a[href], main a[href]")]
        .map(link => new URL(link.href)).filter(url => url.origin === location.origin && !url.pathname.startsWith("/api/")).map(url => url.pathname))],
    })),
  };
}
const seedRoutes = ["/", "/admin", "/ask", "/circles", "/dictionary", "/digitisation", "/exhibitions", "/explore", "/foundations", "/games",
  "/granths", "/gurmukhi", "/history", "/knowledge-graph", "/library", "/login", "/matriarchs", "/news", "/nitnem", "/profile", "/qna", "/research", "/sangat", "/sources", "/studio", "/workspace", "/write"];
async function crawl(browser, width) {
  const { page, context, errors } = await pageFor(browser, width);
  const queue = [...seedRoutes];
  const seen = new Set();
  const entries = {};
  try {
    await check("guest CMS gating " + width, async () => {
      const res = await page.goto(base + "/", { waitUntil: "domcontentloaded" });
      assert.equal(res.status(), 200);
      assert.equal(await cmsButton(page).count(), 0);
      assert.equal((await context.request.get(base + "/api/cms?mode=editor")).status(), 401);
      return "No editor control; editor API returns 401";
    });
    while (queue.length && seen.size < 80) {
      const path = queue.shift();
      if (seen.has(path)) continue;
      seen.add(path);
      try {
        const { links, ...details } = await inspectRoute(page, path);
        entries[path] = details;
        for (const link of links) if (!seen.has(link)) queue.push(link);
      } catch (error) { entries[path] = { error: error.message }; }
    }
    report("public routes " + width, "OBSERVED", { entries, errors, unvisited: [...new Set(queue)].filter(path => !seen.has(path)) });
  } finally { await context.close(); }
}
async function deniedRoles(browser, width) {
  for (const role of ["page_editor", "scholar"]) {
    const { page, context, errors } = await pageFor(browser, width);
    try {
      await check(role + " browser permissions " + width, async () => {
        await login(page, role);
        if (role === "scholar") {
          await page.waitForFunction(() => document.body.textContent.includes("QA scholar"), null, { timeout: 5000 }).catch(() => {});
          assert.equal(await cmsButton(page).count(), 0);
          return { editorControl: false, errors };
        }
        const inspector = await openStudio(page);
        const actions = width < 640 ? inspector : toolbar(page);
        const publish = actions.getByRole("button", { name: /^Founder(?: Publish)?$/ });
        assert.equal(await publish.isDisabled(), true);
        await inspector.getByRole("tab", { name: "Content", exact: true }).click();
        await inspector.getByRole("button", { name: "Pages", exact: true }).click();
        assert.equal(await inspector.getByRole("textbox", { name: "New page title" }).count(), 0);
        return { editorControl: true, publishDisabled: true, createPageControl: false, errors };
      });
    } finally { await context.close(); }
  }
}
async function founderLifecycle(browser, width) {
  const { page, context, errors } = await pageFor(browser, width);
  const slug = "qa-story-" + width;
  const title = "QA story " + width;
  const path = "/p/" + slug;

  const visitor = await pageFor(browser, width);
  const openPublicPage = async (guest, available) => {
    const response = await guest.goto(base + path, { waitUntil: "domcontentloaded" });
    await guest.getByRole("heading", { name: available ? title : "Page not found", exact: true }).waitFor();
    return response.status();
  };
  const publicPage = async available => {
    assert.equal(Boolean((await publicState()).pages[slug]), available, "Public API visibility");
    const fresh = await pageFor(browser, width);
    try {
      const status = await openPublicPage(fresh.page, available);
      if (available) assert.equal(status, 200);
      else if (status === 200) report("Custom page soft 404 " + width, "OBSERVED", { status, heading: "Page not found" });
    } finally { await fresh.context.close(); }
  };
  try {
    await check("Founder CMS lifecycle " + width, async () => {
      await login(page, "founder");
      const inspector = await openStudio(page);
      await inspector.getByRole("tab", { name: "Management", exact: true }).click();
      const pages = inspector.getByRole("button", { name: "Pages", exact: true });
      await pages.click();
      await inspector.getByRole("textbox", { name: "New page title" }).fill(title);
      await inspector.getByRole("textbox", { name: "New page address" }).fill(slug);
      await inspector.getByRole("button", { name: /Create page/ }).click();
      await inspector.getByRole("button", { name: "Show " + title }).click();
      const actions = width < 640 ? inspector : toolbar(page);
      const save = actions.getByRole("button", { name: "Save Draft", exact: true });
      const publish = actions.getByRole("button", { name: "Publish", exact: true });
      await cmsAction(page, save, "save_draft");
      await publicPage(false);
      await openPublicPage(visitor.page, false);
      await visitor.page.waitForFunction(() => sessionStorage.getItem("learnsikhi_visual_cms_v1"));
      await cmsAction(page, publish, "publish");
      await publicPage(true);
      await check("warm guest sees publication " + width, () => openPublicPage(visitor.page, true));
      const removePage = inspector.getByRole("button", { name: "Delete " + title });
      const remove = async () => {
        await pages.click();
        page.once("dialog", d => d.accept());
        await removePage.click();
        await cmsAction(page, publish, "publish");
        await publicPage(false);
        await inspector.getByRole("button", { name: "Backup & bin" }).click();
        return inspector.locator("li").filter({ hasText: title });
      };
      const warmPublished = await pageFor(browser, width);
      let item;
      try {
        await openPublicPage(warmPublished.page, true);
        item = await remove();
        await check("warm guest sees initial recycle fallback " + width, () => openPublicPage(warmPublished.page, false));
      } finally { await warmPublished.context.close(); }
      await cmsAction(page, item.getByRole("button", { name: "Restore" }), "restore_recycled");
      await publicPage(true);
      item = await remove();
      page.once("dialog", d => d.accept("DELETE-FOREVER"));
      await cmsAction(page, item.getByRole("button", { name: "Remove" }), "purge_recycled");
      assert.equal(await item.count(), 0);
      await publicPage(false);
      assert.equal((await publicState()).pages[slug], undefined);
      const editorState = await getFirestore(app).collection("site_settings").doc("visual_cms").get();
      return { writes: writeRequests.filter(x => x.width === width), errors, publishedStored: editorState.exists };
    });
  } finally { await visitor.context.close(); await context.close(); }
}

async function verifyRoleApis() {
  const expected = {
    founder: { editor: 200, recycle: 200 },
    page_editor: { editor: 200, recycle: 403 },
    scholar: { editor: 403, recycle: 403 },
  };
  for (const role of roles) {
    await check(role + " emulator-backed route permissions", async () => {
      const signedIn = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-emulator-key", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: accountEmail(role), password: fixturePassword, returnSecureToken: true }),
      });
      assert.equal(signedIn.status, 200, "Auth emulator sign-in");
      const token = (await signedIn.json()).idToken;
      const headers = { Authorization: "Bearer " + token };
      const editor = await fetch(base + "/api/cms?mode=editor", { headers });
      const recycle = await fetch(base + "/api/recycle", { headers });
      assert.equal(editor.status, expected[role].editor, "editor API");
      assert.equal(recycle.status, expected[role].recycle, "recycle API");
      if (editor.ok) assert.equal((await editor.json()).capabilities.canPublish, role === "founder");
      return { editor: editor.status, recycle: recycle.status };
    });
  }
}


async function verifyPersistedLifecycle() {
  await check("CMS lifecycle through actual API and Firestore", async () => {
    async function loginApi(role) {
      const res = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-emulator-key", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: accountEmail(role), password: fixturePassword, returnSecureToken: true }),
      });
      assert.equal(res.status, 200);
      return { Authorization: "Bearer " + (await res.json()).idToken, "Content-Type": "application/json" };
    }
    const founderHeaders = await loginApi("founder");
    const editorHeaders = await loginApi("page_editor");
    const call = async (body, expected = 200, headers = founderHeaders) => {
      const res = await fetch(base + "/api/cms", { method: "POST", headers, body: JSON.stringify(body) });
      const data = await res.json();
      assert.equal(res.status, expected, body.action + ": " + JSON.stringify(data.error));
      return data;
    };
    const read = async () => (await (await fetch(base + "/api/cms?mode=editor", { headers: founderHeaders })).json()).published;
    const slug = "qa-api-story";
    const fixture = { slug, title: "QA API story", template: "blank", blocks: [{ id: "text", type: "paragraph", text: "Initial QA text" }] };
    let published = await read();
    const publish = async pages => (await call({ action: "publish", mode: "management", pages, expectedVersion: published.version })).published;
    const pages = () => Object.values(published.pages);
    const view = async () => (await publicState()).pages[slug];
    await call({ action: "publish" }, 403, editorHeaders);
    published = await publish([...pages(), fixture]);
    assert.ok(await view(), "Page missing from the public CMS response");
    const draft = await call({ action: "save_draft", mode: "content", pages: pages().map(page => page.slug === slug ? {
      ...page, blocks: [{ id: "text", type: "paragraph", text: "Edited QA text" }],
    } : page) }, 200, editorHeaders);
    assert.ok(JSON.stringify(draft.draft).includes("Edited QA text"));
    assert.ok(!JSON.stringify(await view()).includes("Edited QA text"), "Draft text appeared on the public page");
    published = await publish(pages().filter(page => page.slug !== slug));
    const recycled = () => published.recycleBin.find(entry => entry.page?.slug === slug);
    assert.equal(await view(), undefined);
    await call({ action: "restore_recycled", itemId: recycled().id }, 403, editorHeaders);
    published = (await call({ action: "restore_recycled", itemId: recycled().id, expectedVersion: published.version })).published;
    assert.ok(await view(), "Page missing from the public CMS response");
    published = await publish(pages().filter(page => page.slug !== slug));
    const itemId = recycled().id;
    await call({ action: "purge_recycled", itemId, confirm: "incorrect" }, 400);
    published = (await call({ action: "purge_recycled", itemId, confirm: "DELETE-FOREVER" })).published;
    assert.equal(recycled(), undefined);
    assert.equal(await view(), undefined);
    const db = getFirestore(app);
    const revisionDocs = await db.collection("site_settings").doc("visual_cms").collection("revisions").get();
    const retained = revisionDocs.docs.filter(doc => JSON.stringify(doc.data().state).includes(slug)).length;
    return { editorDraftPersisted: true, editorPublishDenied: true, editorRestoreDenied: true, publicPageAvailableAfterPublish: true, absentFromPublicCmsAfterPurge: true, revisionsRetainingPurgedContent: retained };
  });
}

async function run() {
  try {
    await setupAccounts();
    for (let i = 0; i < 30; i++) {
      try { if ((await fetch(base + "/api/cms?fresh=1", { signal: AbortSignal.timeout(3000) })).ok) break; } catch {}
      if (server.exitCode !== null || i === 29) throw new Error("Local app did not start");
      await new Promise(r => setTimeout(r, 500));
    }
    await verifyRoleApis();
    const browser = await chromium.launch({ channel: process.env.QA_BROWSER_CHANNEL || "msedge" });
    try {
      for (const width of [1366, 390]) {
        await deniedRoles(browser, width);
        await founderLifecycle(browser, width);
        await crawl(browser, width);
      }
    } finally { await browser.close(); }
    await verifyPersistedLifecycle();
  } finally {
    await deleteApp(app);
    server.kill();
  }
  if (results.some(x => x.status === "FAIL")) process.exitCode = 1;
}
run().catch(error => { console.error(error); process.exitCode = 1; });
