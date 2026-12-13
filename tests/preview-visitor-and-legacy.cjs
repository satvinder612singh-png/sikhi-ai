/* Browser checks for two Codex findings, against a running preview:
 *  1. Phone/tablet preview frames show what an ORDINARY VISITOR sees (no admin bar, Admin Studio, Vault, editing
 *     controls, no signed-in profile), while the parent page stays in editing mode.
 *  2. Old Lounge / SikhStacks links land on the right destination with the right content open.
 * Usage: BASE=http://127.0.0.1:3000 node tests/preview-visitor-and-legacy.cjs   (preview accounts must exist) */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:3000";
let failed = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failed++; };
(async () => {
  const b = await chromium.launch();
  // ---- legacy links (signed out)
  {
    const p = await (await b.newContext()).newPage();
    await p.goto(BASE + "/?tab=lounge&channel=diaspora-talk&x=1&x=2", { waitUntil: "networkidle" });
    const u = new URL(p.url());
    check(u.pathname === "/sangat" && u.search === "?tab=lounge&channel=diaspora-talk&x=1&x=2", "old homepage Lounge link -> " + u.pathname + u.search);
    check(await p.getByRole("heading", { name: /diaspora-talk/ }).first().isVisible().catch(() => false), "the requested Lounge channel is open");
    await p.goto(BASE + "/?tab=sikhstacks&article=starter-mool-mantar-grammar&x=1&x=2", { waitUntil: "networkidle" });
    const v = new URL(p.url());
    check(v.pathname === "/publications" && v.searchParams.get("article") === "starter-mool-mantar-grammar" && v.searchParams.getAll("x").join() === "1,2", "old SikhStacks article link -> " + v.pathname + v.search);
    await p.waitForTimeout(1500);
    check(await p.getByText(/Grammar of Oneness/i).first().isVisible().catch(() => false), "the shared article is shown");
    await p.goto(BASE + "/sangat?article=starter-anandpur-1699-sovereignty", { waitUntil: "networkidle" });
    check(new URL(p.url()).pathname === "/publications", "old /sangat?article= share link -> /publications");
    await p.context().close();
  }
  // ---- device previews as the signed-in Founder
  {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
    await p.goto(BASE + "/login?next=%2F", { waitUntil: "networkidle" });
    await p.getByLabel(/email/i).first().fill(process.env.EMAIL || "founder@preview.example.test");
    await p.getByLabel(/password/i).first().fill(process.env.PASSWORD || "PreviewPass!2026");
    await p.locator("form button[type=submit]").click();
    await p.waitForURL((x) => x.pathname === "/", { timeout: 15000 });
    await p.getByRole("button", { name: /Visual CMS: OFF/ }).first().click({ timeout: 15000 });
    await p.getByRole("region", { name: "Universal Visual CMS Toolbar" }).waitFor({ timeout: 15000 });
    check(await p.getByText("Older layout tools", { exact: false }).count() === 0 && await p.getByText(/Older layout editor/).count() === 0, "one editing switch in the admin bar (no second editor toggle)");
    const dismissWelcome = async () => { // first-visit welcome dialog (only when the profile has not finished onboarding)
      const d = p.locator('[aria-labelledby="welcome-learnsikhi-title"]');
      if (await d.count()) { await p.keyboard.press("Escape"); await p.waitForTimeout(300); if (await d.count()) await d.getByRole("button").first().click().catch(() => {}); }
    };
    for (const [label, w] of [["Mobile preview", 390], ["Tablet preview", 768]]) {
      await dismissWelcome();
      await p.getByRole("button", { name: label }).first().click();
      const h = await p.waitForSelector("iframe[title*='preview']", { timeout: 10000 });
      const f = await h.contentFrame(); await f.waitForLoadState("networkidle").catch(() => {}); await p.waitForTimeout(1500);
      const t = await f.evaluate(() => document.body.innerText);
      check(await f.evaluate(() => innerWidth) === w, `${label}: ${w}px wide`);
      for (const word of ["Admin Studio", "Vault", "Visual CMS", "Older layout", "Edit menu", "Page Editor"]) check(!t.includes(word), `${label}: no "${word}"`);
      check(await f.locator("[role=toolbar], [data-cms-chrome], [aria-label='Universal Visual CMS Toolbar']").count() === 0, `${label}: no editing toolbars`);
      check(await f.locator("header a", { hasText: /^Sign in$/ }).count() > 0, `${label}: header shows the signed-out visitor view (Sign in)`);
      await p.screenshot({ path: (process.env.SHOTS || "/tmp") + `/preview-${w}.png` });
      if (w === 390) {
        // Navigate INSIDE the frame: the visitor view must survive (the ?cms-device=1 marker is gone by then),
        // and the frame's own requests must be marked as visitor requests with no Authorization header.
        const frameReqs = [];
        const onReq = (r) => { if (r.frame() === f && new URL(r.url()).origin === new URL(BASE).origin) frameReqs.push(r); };
        p.on("request", onReq);
        await f.evaluate(() => { const a = [...document.querySelectorAll("a[href='/learn'], a[href='/heritage']")][0]; a && a.click(); });
        await f.waitForURL((u) => /\/(learn|heritage)$/.test(new URL(u).pathname), { timeout: 15000 }).catch(() => {});
        await p.waitForTimeout(2500);
        const t2 = await f.evaluate(() => document.body.innerText);
        check(/\/(learn|heritage)$/.test(new URL(f.url()).pathname), "navigated inside the frame to " + new URL(f.url()).pathname);
        for (const word of ["Admin Studio", "Vault", "Visual CMS"]) check(!t2.includes(word), `after navigating inside the frame: no "${word}"`);
        const marked = frameReqs.filter((r) => r.headers()["x-learnsikhi-visitor-preview"] === "1");
        check(frameReqs.length > 0 && marked.length === frameReqs.filter((r) => ["fetch", "xhr"].includes(r.resourceType())).length, `frame fetch requests are marked as visitor requests (${marked.length} marked)`);
        check(frameReqs.every((r) => !r.headers()["authorization"]), "no frame request carries an Authorization header");
        p.off("request", onReq);
      }
      // Full reload of the frame, then a server-gated page inside it: the server must answer as for a visitor.
      const docReqs = [];
      const onDoc = (r) => { if (r.frame() === f && r.resourceType() === "document") docReqs.push(r); };
      p.on("request", onDoc);
      await f.evaluate(() => location.reload());
      await f.waitForLoadState("networkidle").catch(() => {}); await p.waitForTimeout(1500);
      const t3 = await f.evaluate(() => document.body.innerText);
      for (const word of ["Admin Studio", "Vault", "Visual CMS"]) check(!t3.includes(word), `${label}: after a full reload of the frame, no "${word}"`);
      check(await f.locator("header a", { hasText: /^Sign in$/ }).count() > 0, `${label}: after a full reload the frame still shows the signed-out view`);
      await f.evaluate(() => { location.href = "/ask?q=langar&x=1&x=2"; });
      await f.waitForURL((u) => new URL(u).pathname === "/login", { timeout: 15000 }).catch(() => {});
      const fu = new URL(f.url());
      check(fu.pathname === "/login" && fu.searchParams.get("next") === "/ask?q=langar&x=1&x=2", `${label}: the server treats the frame as signed out (/ask sent to sign in, parameters kept): ${fu.pathname}${fu.search}`);
      const hdrs = await Promise.all(docReqs.map((r) => r.allHeaders().catch(() => ({}))));
      check(hdrs.length > 0 && hdrs.every((h) => h["sec-fetch-dest"] === "iframe"), `${label}: every page load inside the frame is marked by the browser as an iframe load (${hdrs.length})`);
      p.off("request", onDoc);
    }
    await dismissWelcome();
    await p.getByRole("button", { name: /Desktop/ }).first().click().catch(() => {});
    // The Founder's own window is unaffected: /ask opens normally there.
    const own = await ctx.newPage();
    await own.goto(BASE + "/ask?q=1", { waitUntil: "domcontentloaded" });
    check(new URL(own.url()).pathname === "/ask", "outside the frame the Founder's own window is still signed in (/ask opens)");
    await own.close();
    check(await p.getByRole("button", { name: /Visual CMS: ON/ }).first().isVisible(), "parent page is still in editing mode (the frame did not sign anyone out)");
    await ctx.close();
  }
  await b.close();
  console.log(failed ? `${failed} check(s) failed` : "all checks passed");
  process.exit(failed ? 1 : 0);
})();
