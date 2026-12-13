#!/usr/bin/env node
/**
 * Crawls a locally running production build (default http://127.0.0.1:3111) with
 * Chromium, following same-origin links from "/" (max 120 pages). Reports non-2xx
 * pages, failed same-origin subrequests, console errors, and the network requests
 * made during startup of "/" (counts and top external hosts). Read-only; no external
 * traffic is followed; GET only.
 *
 * Requires Playwright (not a project dependency; preinstalled in the CI/cloud image).
 * Start the build first: PORT=3111 HOSTNAME=127.0.0.1 node .next/standalone/server.js
 *
 * Usage: node scripts/crawl-local-build.cjs [baseUrl] [--json]
 */
const { chromium } = require("playwright");

const base = (process.argv.find((a) => /^https?:/.test(a)) || "http://127.0.0.1:3111").replace(/\/$/, "");
const json = process.argv.includes("--json");
const MAX = 120;

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const queue = ["/"];
  const seen = new Set();
  const report = { base, pages: 0, badPages: [], badRequests: [], consoleErrors: [], brokenLinks: [], startup: null };

  while (queue.length && seen.size < MAX) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    const page = await ctx.newPage();
    const reqs = [];
    page.on("request", (r) => reqs.push({ url: r.url(), type: r.resourceType() }));
    page.on("requestfailed", (r) => {
      if (r.url().startsWith(base)) report.badRequests.push({ page: path, url: r.url(), why: r.failure()?.errorText });
    });
    page.on("response", (r) => {
      if (r.url().startsWith(base) && r.status() >= 400) report.badRequests.push({ page: path, url: r.url(), status: r.status() });
    });
    page.on("console", (m) => { if (m.type() === "error") report.consoleErrors.push({ page: path, text: m.text().slice(0, 160) }); });
    try {
      const res = await page.goto(base + path, { waitUntil: "networkidle", timeout: 30000 });
      const status = res ? res.status() : 0;
      report.pages++;
      if (status >= 400) report.badPages.push({ path, status });
      if (path === "/") {
        const ext = {};
        let sameOrigin = 0;
        for (const r of reqs) {
          const u = new URL(r.url);
          if (r.url.startsWith(base)) sameOrigin++;
          else ext[u.host] = (ext[u.host] || 0) + 1;
        }
        const byType = {};
        for (const r of reqs) byType[r.type] = (byType[r.type] || 0) + 1;
        const apiCalls = reqs.filter((r) => r.url.startsWith(base + "/api/")).map((r) => r.url.replace(base, ""));
        report.startup = { total: reqs.length, sameOrigin, external: ext, byType, apiCalls };
      }
      if (status < 400) {
        const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
        for (const h of hrefs) {
          if (!h || h.startsWith("#") || /^(mailto:|tel:|javascript:)/.test(h)) continue;
          let u;
          try { u = new URL(h, base + path); } catch { continue; }
          if (u.origin !== new URL(base).origin) continue;
          const p = u.pathname.replace(/\/$/, "") || "/";
          if (/\.(pdf|png|jpe?g|svg|webp|zip|mp3)$/i.test(p)) continue;
          if (!seen.has(p) && !queue.includes(p)) queue.push(p);
        }
      }
    } catch (e) {
      report.badPages.push({ path, error: String(e.message).slice(0, 120) });
    }
    await page.close();
  }
  await browser.close();
  report.queueLeft = queue.length;
  if (json) console.log(JSON.stringify(report, null, 2));
  else {
    console.log(`Crawled ${report.pages} pages from ${base} (${queue.length} left unvisited)`);
    console.log("Bad pages:", JSON.stringify(report.badPages));
    console.log("Failed same-origin requests:", JSON.stringify(report.badRequests.slice(0, 30)));
    console.log("Console errors (first 15):", JSON.stringify(report.consoleErrors.slice(0, 15), null, 1));
    console.log("Startup of '/':", JSON.stringify(report.startup, null, 1));
  }
})().catch((e) => { console.error(e); process.exit(1); });
