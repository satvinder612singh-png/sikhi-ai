const assert = require("node:assert/strict");
const { chromium } = require(process.env.LIBRARY_PLAYWRIGHT_PATH || "playwright-core");
const base = "http://127.0.0.1:" + (process.env.LIBRARY_TEST_PORT || "23212");
const title = "Privately transcribed local fixture";
const pdfURL = "https://reader-fixture.example/book.pdf";
const b64Png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQh0AAAAASUVORK5CYII=";

function generatePdf(n) {
  const chunks = [Buffer.from("%PDF-1.5\n")];
  const offsets = [0];
  let length = chunks[0].length;
  const add = body => {
    offsets.push(length);
    const bytes = Buffer.from(offsets.length - 1 + " 0 obj\n" + body + "\nendobj\n");
    chunks.push(bytes);
    length += bytes.length;
  };
  add("<< /Type /Catalog /Pages 2 0 R >>");
  const kids = Array.from({ length: n }, (_, i) => (i + 4) + " 0 R").join(" ");
  add("<< /Type /Pages /Count " + n + " /Kids [" + kids + "] >>");
  const content = "0 0 0 rg 10 10 80 40 re f\n";
  add("<< /Length " + content.length + " >>\nstream\n" + content + "endstream");
  for (let i = 0; i < n; i++) add("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> /Contents 3 0 R >>");
  const padding = Buffer.from("% Fixture padding " + " ".repeat(5 * 1024 * 1024) + "\n");
  chunks.push(padding);
  length += padding.length;
  const xref = "xref\n0 " + offsets.length + "\n0000000000 65535 f \n" +
    offsets.slice(1).map(x => String(x).padStart(10, "0") + " 00000 n \n").join("");
  chunks.push(Buffer.from(xref + "trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + length + "\n%%EOF\n"));
  return Buffer.concat(chunks);
}


const now = new Date().toISOString();
const approvedWork = external => ({
  id: "qa-reader", slug: "qa-reader", status: "approved", category: "Historical Manuscript",
  title_english: "Reader integration PDF fixture", title_gurmukhi: "", author: "Emulator fixture",
  source_url: external, source_kind: "printed_edition", licensing_status: "public_domain",
  editions: [{ id: "primary", label: "Reader integration edition", source_url: external,
    source_kind: "printed_edition", licensing_status: "public_domain",
    rights: { source_url: external, evidence_url: "https://example.org/qa-grant", evidence_note: "Test-fixture-only approved rights evidence.",
      reviewed_by_uid: "catalogue-review", reviewed_at: now, expires_at: new Date(Date.now()+3600000).toISOString(),
      permissions: { read: true, render: true, modify: false } } }],
  chapters: [], created_at: now, updated_at: now,
});

async function run() {
  const browser = await chromium.launch({ channel: process.env.LIBRARY_BROWSER_CHANNEL || "msedge" });
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" });
    const routeAuth = async route => {
      const target = "http://" + process.env.FIREBASE_AUTH_EMULATOR_HOST + new URL(route.request().url()).pathname + new URL(route.request().url()).search;
      await route.fulfill({ response: await route.fetch({ url: target }) });
    };
    if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099") {
      await ctx.route("http://127.0.0.1:9099/**", routeAuth);
    }
    await ctx.route("**/api/media-stream?**", route => route.fulfill({ contentType: "image/png", body: Buffer.from(b64Png, "base64") }));
    await ctx.addInitScript(() => { for (const uid of ["reader-a", "reader-b"]) localStorage.setItem("learnsikhi_welcome_dismissed_v1_" + uid, "1"); });
    const page = await ctx.newPage();
    const ocrRequests = [];
    const consoleErrors = [];
    page.on("pageerror", error => consoleErrors.push(error.message));
    page.on("request", req => { if (req.url().includes("/ocr/v1/")) ocrRequests.push(req.url()); });
    page.setDefaultTimeout(12000);
    async function go(path) { await page.goto(base + path, { waitUntil: "domcontentloaded" }); }
    async function section(name, test) {
      try { await test(); } catch (error) { console.log(name, "INCOMPLETE", error.message.slice(0, 1500)); errors.push(name); }
    }
    const file = generatePdf(600);
    const traffic = [];
    let rejectOnce = true;
    const headers = { "content-type": "application/pdf", "access-control-allow-origin": "*",
      "access-control-expose-headers": "Accept-Ranges, Content-Length, Content-Range", "accept-ranges": "bytes" };
    await ctx.route(pdfURL, async route => {
      const verb = route.request().method();
      const range = route.request().headers().range;
      traffic.push({ verb, range: range || null });
      if (verb === "OPTIONS") return route.fulfill({ status: 204, headers: { ...headers, "access-control-allow-headers": "Range" } });
      if (verb === "HEAD") return route.fulfill({ status: 200, headers: { ...headers, "content-length": String(file.length) } });
      if (rejectOnce) { rejectOnce = false; return route.fulfill({ status: 503, headers, body: "Fixture outage" }); }
      if (range) {
        const [, a, b] = /^bytes=(\d+)-(\d+)?$/.exec(range) || [];
        const begin = Number(a);
        const end = Math.min(b ? Number(b) : file.length - 1, file.length - 1);
        return route.fulfill({ status: 206, body: file.subarray(begin, end + 1), headers: {
          ...headers, "content-length": String(end - begin + 1),
          "content-range": "bytes " + begin + "-" + end + "/" + file.length,
        } });
      }
      return route.fulfill({ status: 200, body: file, headers: { ...headers, "content-length": String(file.length) } });
    });
    await ctx.route("**/api/library/qa-reader", route => route.fulfill({ json: { ok: true, work: approvedWork(pdfURL) } }));
    const reader = "/granths/read/qa-reader?mode=pdfjs";
    await section("Unapproved query", async () => {
      await go("/granths/read/custom?mode=pdfjs&rights=public_domain&url=" + encodeURIComponent(pdfURL));
      await page.getByRole("link", { name: /open original source|open at source|open document/i }).first().waitFor({ timeout: 10000 })
        .catch(() => page.getByRole("link").filter({ hasText: /open/i }).first().waitFor({ timeout: 4000 }));
      assert.equal(traffic.length, 0);
      assert.equal(await page.locator("canvas, iframe[src*='reader-fixture']").count(), 0);
    });
    await section("PDF.js", async () => {
      await go(reader);
      await page.getByRole("button", { name: "Retry Range Stream" }).click();
      await page.locator("canvas").first().waitFor({ timeout: 21000 });
      await page.waitForFunction(() => [...document.querySelectorAll("canvas")].some(c => c.width > 1 && c.height > 1));
      console.log("PDF.js recovery", JSON.stringify({ pages: 600, bytes: file.length, traffic }));
    });

    async function signIn(label) {
      await go("/login");
      await page.waitForFunction(() => {
        const form = document.querySelector('input[type="email"]')?.closest("form");
        return form && Object.keys(form).some(key => key.startsWith("__reactProps$"));
      });
      await page.locator("input[type=email]").fill(label + "@reader-test.example");
      await page.locator("input[type=password]").fill("Emulator-fixture-only-42");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      try {
        await page.locator('button[title="Sign out (' + label + '@reader-test.example)"]').waitFor({ state: "attached", timeout: 18000 });
      } catch (error) {
        console.log("Sign-in step", label, new URL(page.url()).pathname, (await page.locator("[role=alert]").allTextContents()).slice(0, 3));
        throw error;
      }
    }
    let accountA = false;
    await section("Reader login", async () => {
      await signIn("reader-a");
      accountA = true;
    });
    if (accountA) await section("Reader bookmark and annotation UI", async () => {
      await go(reader);
      const patch = () => page.waitForResponse(r => r.url().includes("/api/workspace") && r.request().method() === "PATCH" && r.ok());
      let req = patch();
      await page.locator('button[title="Bookmark this page (B)"]').click();
      assert.ok((await (await req).json()).workspace.saved_items.some(item => item.folder === "Granth Bookmarks"));
      console.log("Reader bookmark UI saved authenticated Workspace item");
      await page.locator('button[title="Notes, Citations & Research Tools (N)"]').click();
      await page.getByRole("button", { name: "Notes", exact: true }).click();
      const note = page.getByPlaceholder(/write a private study note/i);
      await note.fill("Browser-authenticated private annotation");
      req = patch();
      await page.getByRole("button", { name: "Save Private Page Note" }).click();
      assert.ok((await (await req).json()).workspace.personal_notes.some(item => item.body === "Browser-authenticated private annotation" && item.is_private));
      console.log("Reader bookmark and annotation UI persisted through authenticated Workspace");
      await page.getByRole("button", { name: "Cite", exact: true }).click();
      await page.getByRole("button", { name: "Save Citation to Research Studio" }).click();
      await page.getByText("Saved to Research Studio References!", { exact: true }).waitFor();
      console.log("Reader citation saved into authenticated Research Studio");
    });

    await section("Same-browser draft scope", async () => {
      if (!accountA) throw Error("Authenticated fixture did not sign in");
      const legacyKey = "learnsikhi_digitisation_drafts_v1";
      const guestText = "Reader test guest scratch";
      const editor = page.locator("#gurmukhi-transcription-editor");
      const logout = async () => {
        const signedOut = page.waitForResponse(r => r.url().includes("/api/auth/session") && r.request().method() === "DELETE" && r.ok());
        await page.getByRole("button", { name: "Sign out", exact: true }).first().click();
        await signedOut;
        await page.getByRole("button", { name: "Sign out", exact: true }).first().waitFor({ state: "hidden" });
        assert.ok(!(await ctx.cookies()).some(cookie => cookie.name === "__session"));
      };
      await go("/digitisation");
      await editor.fill(title);
      await page.getByLabel("Annotation line reference").fill("Line 2");
      await page.getByLabel("Annotation note").fill("A private line observation");
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await page.getByLabel("Revision snapshot note").fill("A private revision");
      await page.getByRole("button", { name: "Save Snapshot" }).click();
      await page.evaluate(key => localStorage.setItem(key, '{"legacy":"Unknown owner"}'), legacyKey);
      assert.ok(await page.evaluate(value => Object.entries(localStorage).some(([key, body]) => key.startsWith("learnsikhi_digitisation_drafts_v2:user:") && body.includes(value)), title));
      await logout();
      console.log("Sign out cleared the account and session cookie");
      await go("/digitisation");
      await editor.waitFor();
      assert.equal(await editor.inputValue(), "");
      await editor.fill(guestText);
      console.log("Guest draft entered in original browser context");
      await signIn("reader-b");
      await go("/digitisation");
      await editor.waitFor();
      assert.equal(await editor.inputValue(), "");
      assert.equal(await page.getByText("A private line observation").count(), 0);
      assert.equal(await page.getByText("A private revision").count(), 0);
      await editor.fill("Reader B same-browser fixture");
      await logout();
      await go("/digitisation");
      await editor.waitFor();
      assert.equal(await editor.inputValue(), guestText);
      await signIn("reader-a");
      await go("/digitisation");
      await editor.waitFor();
      assert.equal(await editor.inputValue(), title);
      await page.getByText("A private line observation", { exact: true }).waitFor();
      await page.getByText("A private revision", { exact: true }).waitFor();
      assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), '{"legacy":"Unknown owner"}');
      console.log("Same browser context A → logout → guest → B → logout → guest → A, including annotations, revisions and untouched v1.");
    });

    await section("Punjabi OCR", async () => {
      await go("/digitisation?work=unapproved-copyright-fixture&edition=primary&rights=public_domain&imageUrl=" + encodeURIComponent("https://example.org/unauthorised.png"));
      await page.locator("#gurmukhi-transcription-editor[readonly]").waitFor();
      assert.equal(ocrRequests.length, 0);
      const png = await page.evaluate(() => {
        const c = document.createElement("canvas"); c.width = 850; c.height = 420;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 850, 420);
        ctx.fillStyle = "#000"; ctx.font = '65px "Nirmala UI", sans-serif';
        ctx.fillText("ਪੰਜਾਬੀ ਭਾਸ਼ਾ", 35, 100);
        ctx.fillText("ਪੰਜਾਬੀ ਭਾਸ਼ਾ", 35, 220);
        ctx.fillText("ਪੰਜਾਬੀ ਭਾਸ਼ਾ", 35, 340);
        return c.toDataURL().split(",")[1];
      });
      await page.locator("input[type=file]").first().setInputFiles({ name: "punjabi-fixture.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
      await page.getByText("Loaded image strictly in browser memory", { exact: false }).waitFor();
      await page.getByRole("button", { name: "Configure Optional OCR" }).click();
      await page.getByRole("checkbox", { name: /I consent to download/ }).check();
      await page.getByRole("button", { name: "Load & Run Optional Client-Side OCR" }).click();
      await page.getByText("Unverified OCR output inserted into draft", { exact: false }).waitFor({ timeout: 45000 });
      assert.match(await page.locator("#gurmukhi-transcription-editor").inputValue(), /[\u0a00-\u0a7f]/);
      assert.ok(ocrRequests.every(url => url.startsWith(base + "/ocr/v1/")));
      assert.ok(ocrRequests.some(url => url.endsWith("/tesseract.min.js")));
      const blockLoader = route => route.fulfill({ status: 404, body: "Missing OCR fixture" });
      await ctx.route("**/ocr/v1/tesseract.min.js", blockLoader);
      await go("/digitisation");
      await page.locator("input[type=file]").first().setInputFiles({ name: "offline-ocr-fixture.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
      await page.getByText("Loaded image strictly in browser memory", { exact: false }).waitFor();
      await page.getByRole("button", { name: "Configure Optional OCR" }).click();
      await page.getByRole("checkbox", { name: /I consent to download/ }).check();
      await page.getByRole("button", { name: "Load & Run Optional Client-Side OCR" }).click();
      await page.getByText(/Manual transcription remains fully available/).waitFor();
      const manual = page.locator("#gurmukhi-transcription-editor");
      await manual.fill("ਹੱਥੀਂ ਲਿਖਤ");
      assert.equal(await manual.inputValue(), "ਹੱਥੀਂ ਲਿਖਤ");
      await ctx.unroute("**/ocr/v1/tesseract.min.js", blockLoader);
      await page.getByRole("button", { name: "Load & Run Optional Client-Side OCR" }).click();
      await page.getByText("Unverified OCR output inserted into draft", { exact: false }).waitFor({ timeout: 45000 });
      assert.ok(!consoleErrors.some(message => /hydrat|#418/i.test(message)), JSON.stringify(consoleErrors));
      console.log("Forced OCR loader 404 preserved manual editing and supported a successful retry.");
      console.log("Punjabi OCR stayed lazy and browser-local, produced unverified Gurmukhi:", JSON.stringify({ files: ocrRequests.map(url => url.split("/").at(-1)), consoleErrors }));
    });
  } finally {
    await browser.close();
  }
  if (errors.length) process.exitCode = 1;
}
run().catch(e => { console.error(e.stack); process.exitCode = 1; });
