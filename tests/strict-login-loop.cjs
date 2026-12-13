/* Repeated STRICT sign-in check: fill the real login form, submit, and require the browser to leave /login on its
 * own (no test-side navigation fallback). Every attempt uses a fresh browser context.
 * Usage: BASE=http://127.0.0.1:3119 RUNS=20 [EMAIL=... PASSWORD=...] node tests/strict-login-loop.cjs */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:3000";
const RUNS = Number(process.env.RUNS || 10);
const EMAIL = process.env.EMAIL || "founder@preview.example.test";
const PASSWORD = process.env.PASSWORD || "PreviewPass!2026";
const NEXTS = (process.env.NEXTS || "/,/sangat,/learn?tab=quiz&x=1&x=2").split(",");
(async () => {
  const b = await chromium.launch(); let ok = 0; const fails = [];
  for (let i = 0; i < RUNS; i++) {
    const next = NEXTS[i % NEXTS.length];
    const ctx = await b.newContext(); const p = await ctx.newPage(); const t0 = Date.now();
    let sessionStatus = null; p.on("response", (r) => { if (r.url().includes("/api/auth/session") && r.request().method() === "POST" && sessionStatus === null) sessionStatus = r.status(); });
    try {
      await p.goto(`${BASE}/login?next=${encodeURIComponent(next)}`, { waitUntil: "networkidle" });
      await p.getByLabel(/email/i).first().fill(EMAIL);
      await p.getByLabel(/password/i).first().fill(PASSWORD);
      await p.locator("form button[type=submit]").click();
      await p.waitForURL((u) => u.pathname !== "/login", { timeout: 15000 });
      const u = new URL(p.url()); const got = u.pathname + u.search;
      if (got !== next) throw new Error(`landed on ${got}, expected ${next}`);
      // The destination must show the signed-in state (no "Sign in" link left in the header).
      await p.waitForFunction(() => ![...document.querySelectorAll("header a")].some((a) => /^sign in$/i.test((a.textContent || "").trim())), null, { timeout: 8000 })
        .catch(() => { throw new Error("arrived, but the header still offers Sign in"); });
      ok++; console.log(`ok   #${i + 1} -> ${got} in ${Date.now() - t0}ms (session ${sessionStatus})`);
    } catch (e) {
      fails.push(i + 1); console.log(`FAIL #${i + 1} next=${next} still at ${new URL(p.url()).pathname + new URL(p.url()).search} (session ${sessionStatus}) ${String(e.message).split("\n")[0]}`);
    }
    await ctx.close();
  }
  await b.close();
  console.log(`strict login: ${ok}/${RUNS} redirected automatically`);
  process.exit(fails.length ? 1 : 0);
})();
