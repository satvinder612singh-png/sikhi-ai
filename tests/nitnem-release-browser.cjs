
const assert = require("node:assert/strict");
const { chromium } = require(process.env.LIBRARY_PLAYWRIGHT_PATH || "playwright-core");

const local = "http://127.0.0.1:" + (process.env.LIBRARY_TEST_PORT || "23212");
const publicSite = "https://learnsikhi.com";
const asa = "Asa Di Vaar Part 01";
const kirtan = "Keeyo Singaar Milan Ke Taaee";

async function readPublic(path) {
  const response = await fetch(publicSite + path, { signal: AbortSignal.timeout(18000) });
  assert.equal(response.status, 200, path);
  return response.json();
}

async function checkBytes(url) {
  const response = await fetch(new URL(url, publicSite), {
    headers: { Range: "bytes=0-1023" },
    signal: AbortSignal.timeout(18000),
  });
  assert.equal(response.status, 206);
  assert.match(response.headers.get("content-type"), /^audio\//i);
  assert.match(response.headers.get("content-range"), /^bytes 0-1023\//);
  assert.equal((await response.arrayBuffer()).byteLength, 1024);
}

async function run() {
  const [manifest, catalogue] = await Promise.all([readPublic("/api/kirtan-list"), readPublic("/api/kirtan-tracks")]);
  const drive = manifest.tracks.find(track => track.title === asa);
  const managed = catalogue.tracks.find(track => track.title === kirtan);
  assert.ok(drive && managed);
  await Promise.all([checkBytes(drive.streamUrl), checkBytes(managed.audio_url)]);
  const browser = await chromium.launch({ channel: process.env.LIBRARY_BROWSER_CHANNEL || "msedge" });
  try {
    for (const width of [390, 1366]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
      try {
        await context.route(local + "/api/kirtan-list", route => route.fulfill({ json: manifest }));
        await context.route(local + "/api/kirtan-tracks", route => route.fulfill({ json: catalogue }));
        await context.route(local + "/api/kirtan-stream/**", route => route.fulfill({
          status: 307, headers: { Location: new URL(new URL(route.request().url()).pathname, publicSite).href },
        }));
        await context.addInitScript(() => {
          localStorage.setItem("learnsikhi_nitnem_guest_v2", JSON.stringify({
            tradition: "sgpc", custom_collections: [{ id: "legacy-local", name: "Older guest collection", bani_ids: [2] }],
          }));
          const OriginalAudio = window.Audio;
          window.readerTestAudio = [];
          window.Audio = new Proxy(OriginalAudio, { construct(target, args) {
            const audio = Reflect.construct(target, args);
            window.readerTestAudio.push(audio);
            return audio;
          } });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        const hydration = [];
        const baniRequests = [];
        page.on("pageerror", error => {
          if (/hydrat|#418/i.test(error.message)) hydration.push(new URL(page.url()).pathname + ": " + error.message);
        });
        page.on("request", req => { if (/\/api\/banidb\?baniId=/.test(req.url())) baniRequests.push(req.url()); });
        async function fits() {
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        }
        async function waitForAudio() {
          await page.waitForFunction(() => window.readerTestAudio.some(a => !a.paused && a.currentTime > 2), null, { timeout: 22000 });
          const active = await page.evaluate(() => window.readerTestAudio.filter(a => !a.paused).map(a => ({ seconds: a.currentTime, ready: a.readyState, source: a.currentSrc })));
          assert.equal(active.length, 1);
          return active[0];
        }
        await page.goto(local + "/library", { waitUntil: "domcontentloaded" });
        await page.getByRole("heading", { name: /digital sikh library/i }).first().waitFor();
        await page.getByPlaceholder(/Search title, Gurmukhi/i).fill("Rattan Singh Bhangu");
        const work = page.getByRole("heading", { name: /Sri Gur Panth Prakash/i });
        await work.waitFor();
        await page.getByRole("heading", { name: /Khalsa Dharam Shastar/i }).waitFor({ state: "hidden" });
        await page.getByRole("link", { name: "Open Reader", exact: true }).first().click();
        await page.waitForURL(url => url.pathname === "/granths/read/panth-prakash");
        await page.getByRole("heading", { name: /Sri Gur Panth Prakash/i }).first().waitFor();
        await fits();

        await page.goto(local + "/knowledge-graph", { waitUntil: "domcontentloaded" });
        await page.getByRole("searchbox", { name: "Filter knowledge graph nodes" }).fill("Guru Nanak");
        await page.getByRole("button", { name: /Sri Guru Nanak Dev Ji/i }).first().click();
        await page.locator('aside[aria-label="Selected entity details"]').getByRole("heading", { name: /Sri Guru Nanak Dev Ji/i }).waitFor();
        await fits();

        await page.goto(local + "/nitnem", { waitUntil: "domcontentloaded" });
        const tabs = page.getByRole("tablist", { name: "Independent Nitnem categories" });
        await tabs.waitFor();
        assert.equal(await tabs.getByRole("tab").count(), 5);
        assert.equal(await page.getByRole("link", { name: /SearchGurbani Baani Reader/i }).first().getAttribute("href"), "https://www.searchgurbani.com/baanis/japji-sahib");
        await tabs.getByRole("tab", { name: /evening/i }).click();
        await page.getByRole("heading", { name: /Rehras Sahib/i }).waitFor();
        await tabs.getByRole("tab", { name: /night/i }).click();
        await page.getByRole("heading", { name: /Sohila Sahib/i }).waitFor();
        await tabs.getByRole("tab", { name: /personal/i }).click();
        await page.getByText("Older guest collection", { exact: true }).waitFor();
        await page.getByPlaceholder(/Set name/).fill("Local Nitnem QA");
        await page.getByRole("button", { name: "Create", exact: true }).click();
        await page.getByText("Local Nitnem QA", { exact: true }).waitFor();
        await tabs.getByRole("tab", { name: /extended/i }).click();
        await page.getByRole("heading", { name: /Asa Di Vaar/i }).waitFor();
        await page.getByRole("button", { name: "Play Matching Kirtan" }).click();
        const nitnemAudio = await waitForAudio();
        assert.ok(nitnemAudio.source.endsWith(drive.streamUrl));
        await fits();
        assert.equal(baniRequests.length, 0, "Inline scripture must remain disabled");
        assert.equal(await page.locator('a[href*="sgpc.net"], a[href*="sgpc.org"]').count(), 0);

        await page.goto(local + "/granths?tab=kirtan", { waitUntil: "domcontentloaded" });
        await page.getByText(kirtan, { exact: true }).first().click();
        const kirtanAudio = await waitForAudio();
        assert.equal(kirtanAudio.source, managed.audio_url);
        await fits();
        await page.goto(local + "/digitisation", { waitUntil: "domcontentloaded" });
        const transcription = page.locator("#gurmukhi-transcription-editor");
        await transcription.fill("ਹੱਥੀਂ ਲਿਖਤ");
        assert.equal(await transcription.inputValue(), "ਹੱਥੀਂ ਲਿਖਤ");
        await fits();
        await page.goto(local + "/admin", { waitUntil: "domcontentloaded" });
        await page.getByText(/restricted to verified LearnSikhi Founders/i).waitFor();
        await fits();
        assert.deepEqual(hydration, [], "Reduced-motion routes must hydrate without a mismatch");
        console.log(JSON.stringify({ width, nitnem: nitnemAudio.seconds, kirtan: kirtanAudio.seconds,
          rangedStreams: 2, inlineScriptureRequests: baniRequests.length, hydration }));
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error.stack); process.exitCode = 1; });
