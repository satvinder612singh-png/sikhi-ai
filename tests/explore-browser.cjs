/* Permanent check for the dedicated Explore page (mocked CMS API, no Firebase needed).
 *   BASE=http://localhost:3000 node tests/explore-browser.cjs */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3000";
const nav = (items) => items.map((n, i) => ({ id: n[0], label: n[1], sub: n[2], href: n[3], location: "both", visible: n[4] !== false, order: i }));
(async () => {
  const b = await chromium.launch(); let fail = 0;
  const check = (ok, msg) => { if (!ok) { fail++; console.log("FAIL", msg); } else console.log("ok  ", msg); };
  for (const w of [1280, 390]) {
    const p = await b.newPage({ viewport: { width: w, height: 900 } }); const errs = [];
    p.on("pageerror", (e) => errs.push(String(e)));
    await p.route("**/api/cms", (r) => r.fulfill({ json: { ok: true, published: {
      version: 5, slots: { "explore.hero.title": { text: "Founder wrote this title" } },
      navigation: nav([["home", "Home", "", "/"], ["granths", "Scriptures", "Gurbani and Kirtan", "/granths"], ["hid", "Hidden thing", "x", "/hid", false]]),
      sections: {}, announcement: { enabled: false, text: "", href: "" }, visualTokens: {},
      pages: { "my-page": { id: "x", slug: "my-page", title: "A custom page", description: "d", template: "blank", blocks: [], hidden: false } } } } }));
    await p.goto(BASE + "/explore", { waitUntil: "networkidle" });
    check(await p.getByRole("heading", { level: 1, name: "Founder wrote this title" }).isVisible(), `@${w} Founder text replaces default`);
    check(await p.getByRole("link", { name: /Scriptures/ }).first().isVisible(), `@${w} nav item appears in the header`);
    check((await p.getByText("Hidden thing").count()) === 0, `@${w} hidden nav item is absent`);
    check((await p.getByText("Qna", { exact: true }).count()) === 0 && (await p.getByText("Q&A").count()) === 0, `@${w} removed default items do not come back`);
    check(await p.getByRole("link", { name: /A custom page/ }).isVisible(), `@${w} published custom page is listed`);
    check(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `@${w} no horizontal overflow`);
    check(errs.length === 0, `@${w} no page errors ${errs.join(";")}`);
    await p.close();
  }
  await b.close(); process.exit(fail ? 1 : 0);
})();
