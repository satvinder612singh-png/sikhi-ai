#!/usr/bin/env node
/**
 * Read-only responsiveness / basic accessibility scan of a running local build.
 * Per route and viewport (390, 768, 1280) reports: horizontal page overflow,
 * buttons/links with no accessible name, images without alt, dead links
 * (href "#", empty, "javascript:"), interactive targets under 24x24 px (WCAG 2.2 AA
 * minimum), missing <main>, and missing/duplicate <h1>.
 * Complements tests/label-in-name-browser.cjs and tests/theme-contrast-browser.cjs.
 * Requires Playwright (not a project dependency).
 *
 * Usage: BASE=http://127.0.0.1:3111 node scripts/responsive-a11y-scan.cjs [--json]
 */
const { chromium } = require("playwright");
const BASE = (process.env.BASE || "http://127.0.0.1:3111").replace(/\/$/, "");
const ROUTES = (process.env.ROUTES || "/,/qna,/foundations,/granths,/matriarchs,/games,/news,/explore,/library,/nitnem,/history,/gurmukhi,/dictionary,/learn,/login,/circles,/exhibitions,/knowledge-graph,/research,/sources").split(",");
const VIEWPORTS = [390, 768, 1280];

(async () => {
  const browser = await chromium.launch();
  const out = [];
  for (const w of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    for (const route of ROUTES) {
      const page = await ctx.newPage();
      try {
        await page.goto(BASE + route, { waitUntil: "networkidle", timeout: 30000 });
      } catch { out.push({ route, w, issue: "navigation-timeout" }); await page.close(); continue; }
      const r = await page.evaluate(() => {
        const vis = (el) => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 0 && b.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
        const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.getAttribute("title") || el.textContent || "").trim() || el.querySelector("img[alt]:not([alt=''])");
        const doc = document.documentElement;
        const res = { overflowPx: Math.max(0, doc.scrollWidth - doc.clientWidth), unnamed: [], noAlt: 0, deadLinks: [], small: [], h1: document.querySelectorAll("h1").length, main: document.querySelectorAll("main").length };
        for (const el of document.querySelectorAll("button, a[href], [role=button]")) {
          if (!vis(el)) continue;
          if (!name(el)) res.unnamed.push((el.outerHTML || "").slice(0, 80));
          const href = el.getAttribute("href");
          if (el.tagName === "A" && (href === "#" || href === "" || /^javascript:/i.test(href || ""))) res.deadLinks.push((el.textContent || "").trim().slice(0, 40) || href);
          const b = el.getBoundingClientRect();
          // WCAG 2.2 target size: skip inline text links and the visually-hidden skip link;
          // only real controls (buttons) are counted.
          const isControl = el.tagName === "BUTTON" || el.getAttribute("role") === "button";
          if (isControl && b.width > 1 && (b.width < 24 || b.height < 24)) res.small.push(((el.getAttribute("aria-label") || el.textContent || el.tagName) + "").trim().slice(0, 30));
        }
        for (const img of document.images) if (vis(img) && !img.hasAttribute("alt")) res.noAlt++;
        return res;
      });
      out.push({ route, w, ...r });
      await page.close();
    }
    await ctx.close();
  }
  await browser.close();
  const problems = out.filter((r) => r.issue || r.overflowPx > 1 || r.unnamed?.length || r.noAlt || r.deadLinks?.length || r.small?.length || r.main !== 1 || r.h1 !== 1);
  if (process.argv.includes("--json")) { console.log(JSON.stringify(problems, null, 1)); return; }
  console.log(`Scanned ${out.length} route/viewport pairs; ${problems.length} with findings`);
  for (const p of problems) {
    const bits = [];
    if (p.issue) bits.push(p.issue);
    if (p.overflowPx > 1) bits.push(`overflow ${p.overflowPx}px`);
    if (p.unnamed?.length) bits.push(`${p.unnamed.length} unnamed control(s): ${p.unnamed[0]}`);
    if (p.noAlt) bits.push(`${p.noAlt} img without alt`);
    if (p.deadLinks?.length) bits.push(`dead links: ${p.deadLinks.slice(0, 3).join(" | ")}`);
    if (p.small?.length) bits.push(`${p.small.length} target(s) <24px: ${[...new Set(p.small)].slice(0, 3).join(" | ")}`);
    if (p.main !== undefined && p.main !== 1) bits.push(`main x${p.main}`);
    if (p.h1 !== undefined && p.h1 !== 1) bits.push(`h1 x${p.h1}`);
    console.log(`${p.w}px ${p.route}: ${bits.join("; ")}`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
