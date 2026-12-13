const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const { spawn } = require("node:child_process");
const { resolve } = require("node:path");
const { generateKeyPairSync } = require("node:crypto");

const project = "demo-learnsikhi-qa";
assert.equal(process.env.FIREBASE_PROJECT_ID, project);
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
const req = createRequire(resolve("package.json"));
const { initializeApp, deleteApp, cert } = req("firebase-admin/app");
const { getAuth } = req("firebase-admin/auth");
const { getFirestore } = req("firebase-admin/firestore");
const { chromium } = require(process.env.QA_PLAYWRIGHT_PATH || "playwright-core");
const base = "http://127.0.0.1:23231";
const founderEmail = "founder@qa.example.test";
const password = "OnlyLocalQA!2026";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const clientEmail = "local@" + project + ".iam.gserviceaccount.com";
const app = initializeApp({ projectId: project, credential: cert({ projectId: project, clientEmail, privateKey }) });
const db = getFirestore(app);
const env = { ...process.env };
for (const key of ["GCLOUD_PROJECT","FIREBASE_CONFIG","K_SERVICE","FIREBASE_APP_HOSTING","GOOGLE_APPLICATION_CREDENTIALS","GEMINI_API_KEY","GOOGLE_DRIVE_API_KEY","KIRTAN_DRIVE_API_KEY"]) delete env[key];
const failures = [];
async function check(name, run) {
  try { console.log(JSON.stringify({ name, result: "PASS", details: await run() })); }
  catch (error) { failures.push(name); console.log(JSON.stringify({ name, result: "FAIL", details: error.message.slice(0, 1000) })); }
}
const src = { title: "Synthetic source", url: "https://example.org/qa", accessed: "2026-12-11", supports: "Synthetic example only." };
const common = { category: "QA", language: "en", difficulty: "beginner", sources: [src] };
const quiz = { ...common, id: "qa-quiz-one", kind: "quiz", question: "Which option is the QA answer?", options: ["First option","Correct QA option"], correctIndex: 1, explanation: "Synthetic QA explanation." };
const card = { ...common, id: "qa-card-one", kind: "flashcard", front: "Synthetic front", back: "Synthetic back" };
const path = { id: "qa-path-one", title: "QA pathway", description: "Local QA", language: "en", difficulty: "beginner", steps: [quiz.id, card.id] };
const importData = JSON.stringify({ items: [{ ...quiz, published: true, verification: { status: "approved", notes: "qa-private-note" } }, card, { ...quiz, id: "qa-invalid", correctIndex: 99 }], pathways: [path] });
const csv = "id,kind,category,difficulty,language,front,back,source1_title,source1_url,source1_accessed,source1_supports\nqa-csv-card,flashcard,QA,beginner,en,CSV front,CSV answer,Synthetic,https://example.org/qa,2026-12-11,QA fixture";
async function token(email) {
  const res = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=local-emulator-key", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(res.status, 200);
  return (await res.json()).idToken;
}
async function api({ credential, admin = false, body } = {}) {
  const res = await fetch(base + "/api/learning" + (admin ? "?mode=admin" : ""), {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(credential ? { authorization: "Bearer " + credential } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json(), cache: res.headers.get("cache-control") };
}
async function browserSession(browser, width) {
  const context = await browser.newContext({ viewport: { width, height: 850 } });
  await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  return { context, page };
}
async function founderDashboard(browser) {
  const { context, page } = await browserSession(browser, 1366);
  try {
    // Real email sign-in also seeds the Firebase client token used by adminRequest.
    await page.goto(base + "/login?next=%2Fadmin%2Flearning");
    await page.getByPlaceholder("you@example.com").fill(founderEmail);
    await page.getByPlaceholder("At least 8 characters").fill(password);
    const auth = page.waitForResponse(r => r.url().includes("signInWithPassword") && r.ok());
    await Promise.all([auth, page.getByRole("button", { name: "Sign in", exact: true }).click()]);
    await page.waitForURL("**/admin/learning", { timeout: 5000 }).catch(() => {});
    await page.goto(base + "/admin/learning");
    await page.getByRole("heading", { name: "Learning content" }).waitFor();
    const upload = page.getByLabel("Choose import file");
    await upload.setInputFiles({ name: "qa-learning.json", mimeType: "application/json", buffer: Buffer.from(importData) });
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    const commit = page.getByRole("button", { name: "Import valid rows" });
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some(b => b.textContent === "Import valid rows" && !b.disabled));
    assert.equal((await db.collection("learning_items").get()).size, 0, "Preview wrote data");
    await commit.click();
    await page.getByText(/Imported 2 item\(s\).*1 skipped/).waitFor();
    const quizRow = page.getByRole("button", { name: /Which option is the QA answer/ });
    await quizRow.click();
    await page.getByRole("button", { name: "Approve & publish" }).click();
    await page.getByText("Approved and published.").waitFor();
    return "File chooser, preview, validation result, commit and approval";
  } finally { await context.close(); }
}
async function learner(browser, width) {
  const { context, page } = await browserSession(browser, width);
  try {
    await page.goto(base + "/learn");
    await page.getByRole("button", { name: "Correct QA option", exact: true }).click();
    await page.getByText("Synthetic QA explanation.").waitFor();
    await page.getByRole("button", { name: "See result" }).click();
    await page.getByText("Finished: 1 of 1").waitFor();
    await page.getByRole("button", { name: "Play again" }).click();
    await page.getByRole("button", { name: "First option", exact: true }).click();
    await page.getByRole("button", { name: "See result" }).click();
    await page.getByText("Finished: 0 of 1").waitFor();
    await page.getByRole("tab", { name: "Flashcards" }).click();
    const flip = page.getByRole("button", { name: "Show answer" });
    const first = await flip.textContent();
    await flip.click();
    await page.getByRole("button", { name: "Show front" }).waitFor();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    assert.notEqual(await flip.textContent(), first);
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    assert.equal(await flip.textContent(), first);
    await page.getByRole("tab", { name: "Pathways" }).click();
    await page.getByRole("heading", { name: "QA pathway" }).waitFor();
    await page.getByRole("checkbox").first().check();
    await page.getByRole("progressbar", { name: "1 of 2 steps done" }).waitFor();
    await page.reload();
    await page.getByRole("tab", { name: "Pathways" }).click();
    await page.getByRole("progressbar", { name: "1 of 2 steps done" }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (width === 1366) {
      await check("Pathway progress is isolated between guest and signed-in account", async () => {
        await page.goto(base + "/login?next=%2Flearn");
        await page.getByPlaceholder("you@example.com").fill("learner@qa.example.test");
        await page.getByPlaceholder("At least 8 characters").fill(password);
        const session = page.waitForResponse(r => r.url().endsWith("/api/auth/session") && r.request().method() === "POST" && r.ok());
        await Promise.all([session, page.getByRole("button", { name: "Sign in", exact: true }).click()]);
        assert.ok((await context.cookies()).some(c => c.name === "__session"), "No session cookie");
        await page.goto(base + "/learn");
        await page.getByRole("tab", { name: "Pathways" }).click();
        await page.getByRole("heading", { name: "QA pathway" }).waitFor();
        const marker = page.getByRole("progressbar");
        await marker.waitFor();
        const count = await marker.getAttribute("aria-label");
        assert.equal(count, "0 of 2 steps done", "Guest completion carried into a signed-in account");
      });
    }
    return "Quiz scoring, replay, flip, navigation, completion and reload";
  } finally { await context.close(); }
}
async function main() {
  const server = spawn(process.execPath, [".next/standalone/server.js"], { stdio: "inherit", env: {
    ...env, HOSTNAME: "127.0.0.1", PORT: "23231", FOUNDER_ADMIN_EMAIL: founderEmail,
    FIREBASE_CLIENT_EMAIL: clientEmail, FIREBASE_PRIVATE_KEY: privateKey, FIREBASE_STORAGE_BUCKET: project + ".appspot.com", FIREBASE_STORAGE_EMULATOR_HOST: "127.0.0.1:9199",
  } });
  try {
    for (const [id,email,role] of [["qa-founder",founderEmail,"founder"],["qa-learner","learner@qa.example.test","member"]]) {
      await getAuth(app).createUser({ uid: id, email, password, emailVerified: true });
      await db.collection("profiles").doc(id).set({ id, email, role, display_name: "QA " + role, onboarding_completed: true });
    }
    for (let i = 0; ; i++) {
      try { if ((await fetch(base + "/api/learning", { signal: AbortSignal.timeout(3000) })).ok) break; } catch {}
      assert.ok(i < 29 && server.exitCode === null, "Local app did not start");
      await new Promise(r => setTimeout(r, 300));
    }
    const credential = await token(founderEmail);
    const ordinary = await token("learner@qa.example.test");
    const post = body => api({ credential, body });
    const pub = async () => (await api()).data;
    let browser;
    try {
      browser = await chromium.launch({ channel: process.env.QA_BROWSER_CHANNEL || "msedge" });
      await check("Founder learning dashboard", () => founderDashboard(browser));
      await check("Import validation and public protection", async () => {
        const existing = await db.collection("learning_items").doc(quiz.id).get();
        if (!existing.exists) assert.equal((await post({ action: "import_commit", format: "json", content: importData })).data.imported, 2);
        assert.equal((await post({ action: "import_commit", format: "json", content: importData })).data.imported, 0);
        const committed = await post({ action: "import_commit", format: "csv", content: csv });
        assert.equal(committed.data.imported, 1);
        assert.equal((await db.collection("learning_items").doc("qa-invalid").get()).exists, false);
        assert.equal((await db.collection("learning_items").doc(card.id).get()).data().verification.status, "unverified");
        assert.equal((await pub()).items.some(i => i.id === card.id), false);
        assert.equal((await api({ admin: true })).status, 401);
        assert.equal((await api({ admin: true, credential: ordinary })).status, 403);
        assert.equal((await api({ credential: ordinary, body: { action: "approve", id: card.id } })).status, 403);
        const rest = await fetch("http://127.0.0.1:8080/v1/projects/" + project + "/databases/(default)/documents/learning_items/" + card.id, { headers: { authorization: "Bearer " + ordinary } });
        assert.equal(rest.status, 403);
        assert.ok(!JSON.stringify(await pub()).includes("qa-private-note"));
        return "JSON and CSV committed; invalid, duplicate and unauthorized operations blocked";
      });
      await check("Schedule and pathway publication", async () => {
        assert.equal((await post({ action: "pathway_publish", id: path.id })).status, 409);
        const future = new Date(Date.now() + 3500).toISOString();
        assert.equal((await post({ action: "schedule", id: quiz.id, publishAt: future })).status, 200);
        assert.equal((await post({ action: "approve", id: quiz.id })).status, 200);
        assert.equal((await pub()).items.some(i => i.id === quiz.id), false);
        const remaining = Date.parse(future) - Date.now();
        await new Promise(r => setTimeout(r, Math.max(0, remaining) + 150));
        assert.equal((await pub()).items.some(i => i.id === quiz.id), true);
        for (const id of [card.id, "qa-csv-card"]) assert.equal((await post({ action: "approve", id })).status, 200);
        assert.equal((await post({ action: "pathway_publish", id: path.id })).status, 200);
        assert.ok((await pub()).pathways.some(p => p.id === path.id));
        return "Origin hid item before schedule and exposed it once due. Pathway required published steps.";
      });
      for (const width of [1366, 390]) await check("Learner browser " + width, () => learner(browser, width));
      await check("Recycle, restore and permanent delete", async () => {
        const id = "qa-csv-card";
        assert.equal((await post({ action: "recycle", id })).status, 200);
        assert.equal((await pub()).items.some(i => i.id === id), false);
        assert.equal((await post({ action: "restore", id })).status, 200);
        const doc = db.collection("learning_items").doc(id);
        assert.equal((await doc.get()).data().verification.status, "in_review");
        assert.equal((await post({ action: "purge", id, confirm: "DELETE-FOREVER" })).status, 409);
        assert.equal((await post({ action: "recycle", id })).status, 200);
        assert.equal((await post({ action: "purge", id, confirm: "wrong" })).status, 400);
        assert.equal((await post({ action: "purge", id, confirm: "DELETE-FOREVER" })).status, 200);
        assert.equal((await doc.get()).exists, false);
        assert.equal((await post({ action: "recycle", id: card.id })).status, 200);
        assert.equal((await pub()).pathways.some(p => p.id === path.id), false);
        assert.equal((await post({ action: "purge", id: card.id, confirm: "DELETE-FOREVER" })).status, 409);
        return "Unlinked fixture absent from Firestore after confirmation; linked item protected";
      });
      await check("Reimport cannot replace an existing published pathway", async () => {
        assert.equal((await post({ action: "restore", id: card.id })).status, 200);
        assert.equal((await post({ action: "approve", id: card.id })).status, 200);
        assert.ok((await pub()).pathways.some(p => p.id === path.id));
        const response = await post({ action: "import_commit", format: "json", content: JSON.stringify({ pathways: [{ ...path, title: "QA altered title" }] }) });
        const stored = (await db.collection("learning_pathways").doc(path.id).get()).data();
        assert.deepEqual({ accepted: response.data.pathways, title: stored.title, published: stored.published }, { accepted: 0, title: path.title, published: true });
      });
      await check("Concurrent disjoint edits preserve both changes or report a conflict", async () => {
        const missing = [];
        for (let i = 0; i < 4; i++) {
          const category = "QA concurrent category " + i;
          const explanation = "QA concurrent explanation " + i;
          const result = await Promise.all([
            post({ action: "edit", id: quiz.id, patch: { category } }),
            post({ action: "edit", id: quiz.id, patch: { explanation } }),
          ]);
          const statuses = result.map(r => r.status);
          const stored = (await db.collection("learning_items").doc(quiz.id).get()).data();
          if (statuses.every(status => status === 200)) {
            if (stored.category !== category || stored.explanation !== explanation) missing.push({ iteration: i, statuses, categorySaved: stored.category === category, explanationSaved: stored.explanation === explanation });
          } else assert.deepEqual([...statuses].sort(), [200, 409]);
        }
        assert.deepEqual(missing, [], "Acknowledged edits lost: " + JSON.stringify(missing));
      });
    } finally { await browser?.close(); }
  } finally { server.kill(); await deleteApp(app); }
  if (failures.length) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
