const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const edition = require(require("node:path").resolve(process.env.NITNEM_TEST_EDITION || "lib/nitnem-scripture/japji-shabad-os-v1.json"));

const fingerprint = createHash("sha256").update(JSON.stringify(edition), "utf8").digest("hex");
assert.equal(fingerprint, "e3c85d864a0d82a6d653925f85697235e821d88e73c2b457fee333ce5a6685dc");
const lines = edition.sections.flatMap(section => section.lines);
assert.equal(edition.sections.length, 40);
assert.equal(lines.length, 385);
assert.equal(new Set(lines.map(line => line.id)).size, 385);
assert.deepEqual([...new Set(lines.map(line => line.ang))], [1, 2, 3, 4, 5, 6, 7, 8]);
assert.deepEqual(edition.sections.slice(1, -1).map(section => section.lines.at(-1).text.match(/॥([੦-੯]+)॥$/u)[1]), Array.from(
  { length: 38 },
  (_, index) => String(index + 1).replace(/\d/g, digit => String.fromCharCode(0x0a66 + Number(digit)))
));
console.log("Japji Sahib source fingerprint, Angs, line identifiers and pauri boundaries passed.");

async function testReader(baseUrl) {
  const { chromium } = require(process.env.LIBRARY_PLAYWRIGHT_PATH || "playwright-core");
  const approved = process.env.NITNEM_TEST_APPROVED === "1";
  const browser = await chromium.launch({ channel: process.env.LIBRARY_BROWSER_CHANNEL || "msedge" });
  try {
    for (const width of [390, 1366]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.addInitScript(() => {
        localStorage.setItem("learnsikhi_nitnem_guest_v2", JSON.stringify({ reading_controls: { font_size: "md" } }));
      });
      const hydration = [];
      const baniRequests = [];
      page.on("pageerror", error => {
        if (/hydrat|#418/i.test(error.message)) hydration.push(error.message);
      });
      page.on("request", request => {
        if (/\/api\/banidb\?baniId=/.test(request.url())) baniRequests.push(request.url());
      });
      const response = await page.goto(baseUrl + "/nitnem", { waitUntil: "domcontentloaded" });
      assert.ok(response.ok());
      const scripts = page.getByRole("group", { name: "Script format" });
      const source = page.getByRole("link", { name: /SearchGurbani Baani Reader/i }).first();
      const next = page.getByRole("button", { name: "Next section" });
      const sectionText = page.locator("article > p[lang=pa]");
      if (approved) {
        await page.getByRole("button", { name: "md", exact: true, pressed: true }).waitFor();
        await scripts.waitFor();
        assert.deepEqual(await sectionText.allTextContents(), edition.sections[0].lines.map(line => line.text));
        await scripts.getByRole("button", { name: /larivaar/i }).click();
        await scripts.getByRole("button", { name: /larivaar/i, pressed: true }).waitFor();
        assert.deepEqual(await sectionText.allTextContents(), edition.sections[0].lines.map(line => line.text.replaceAll(" ", "")));
        await scripts.getByRole("button", { name: /pad chhed/i }).click();
        await next.click();
        await page.getByText("Pauri 1 (2 / 40)", { exact: true }).waitFor();
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /resume/i }).click();
        await page.getByText("Pauri 1 (2 / 40)", { exact: true }).waitFor();
        await page.getByRole("button", { name: "Focus Fullscreen", exact: true }).click();
        const exit = page.getByRole("button", { name: /exit fullscreen/i });
        await exit.waitFor();
        await page.keyboard.press("Escape");
        await exit.waitFor({ state: "hidden" });
        await page.getByRole("tab", { name: /evening/i }).click();
        await page.getByText("Choose a source below to read this Baani.", { exact: true }).waitFor();
      } else {
        await source.waitFor();
        assert.equal(await source.getAttribute("href"), "https://www.searchgurbani.com/baanis/japji-sahib");
        const html = await response.text();
        assert.ok(!html.includes(lines[0].text));
        assert.ok(!html.includes(edition.version));
      }
      assert.equal(await scripts.count(), 0);
      assert.equal(await next.count(), 0);
      assert.equal(await sectionText.count(), 0);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(hydration, []);
      assert.deepEqual(baniRequests, []);
      await page.close();
      console.log(width + "px " + (approved ? "approved and external fallback" : "unapproved fallback") + " passed.");
    }
  } finally {
    await browser.close();
  }
}

if (process.env.NITNEM_TEST_URL) {
  testReader(process.env.NITNEM_TEST_URL).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
