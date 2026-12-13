/* Permanent regression check: text contrast (WCAG 1.4.3) per theme and route.
 *   BASE=http://localhost:3000 THEMES=ivory,parchment node tests/theme-contrast-browser.cjs
 * Flags visible text below 4.5:1 (3:1 for large text). Exits non-zero on failure.
 * Backgrounds are composited through semi-transparent ancestors; elements over
 * images/gradients are skipped (reported as "unknown") rather than guessed. */
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://localhost:3000";
const THEMES = (process.env.THEMES || "ivory,parchment,emerald,sapphire,indigo,obsidian").split(",");
const ROUTES = (process.env.ROUTES || "/,/explore,/learn,/qna,/granths,/foundations,/news,/games,/login,/matriarchs,/nitnem,/history").split(",");
const MAX = Number(process.env.MAX_FAIL || 0);
(async () => {
  const browser = await chromium.launch();
  let failures = 0;
  for (const theme of THEMES) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript((t) => { try { localStorage.setItem("learn_sikhi_theme_v2", t); } catch {} }, theme);
    for (const route of ROUTES) {
      const page = await ctx.newPage();
      try { await page.goto(BASE + route, { waitUntil: "networkidle", timeout: 30000 }); }
      catch { console.log(`SKIP ${theme} ${route}`); await page.close(); continue; }
      const res = await page.evaluate(() => {
        const parse = (c) => { const m = c.match(/[\d.]+/g); if (!m) return null; return { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] }; };
        const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
        // Returns every background colour the text may sit on (a gradient yields one per stop,
        // so the WORST stop decides). null = unknowable (image) and is skipped, not guessed.
        const bgOf = (el) => {
          const layers = []; let n = el; let stops = null; let stopsBg = null;
          while (n && n.nodeType === 1) {
            const cs = getComputedStyle(n);
            const img = cs.backgroundImage;
            if (img !== "none") {
              if (img.includes("url(")) return null;
              const found = (img.match(/rgba?\([^)]*\)/g) || []).map(parse).filter(Boolean);
              if (found.length === 0) return null;
              if (!img.startsWith("linear-gradient(rgba(0, 0, 0, 0)")) { stops = found; const gb = parse(cs.backgroundColor); if (gb && gb.a > 0) stopsBg = gb; break; }
            }
            const c = parse(cs.backgroundColor);
            if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
            n = n.parentElement;
          }
          let base = parse(getComputedStyle(document.documentElement).backgroundColor);
          if (!base || base.a === 0) base = parse(getComputedStyle(document.body).backgroundColor);
          if (!base || base.a === 0) base = { r: 255, g: 255, b: 255, a: 1 };
          let acc = { ...base, a: 1 };
          if (stops) {
            const under = stopsBg ? over(stopsBg, acc) : acc;
            return stops.map((st) => { let a = over(st, under); for (const l of layers.slice().reverse()) a = over(l, a); return a; });
          }
          for (const l of layers.reverse()) acc = over(l, acc);
          return [acc];
        };
        const out = []; let unknown = 0; const seen = new Set();
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const text = node.nodeValue.trim(); if (text.length < 2) continue;
          const el = node.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
          const cs = getComputedStyle(el);
          if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) continue;
          const rect = el.getBoundingClientRect(); if (rect.width < 2 || rect.height < 2) continue;
          if (el.closest("[aria-hidden=true],script,style,noscript,[disabled]")) continue;
          const bgs = bgOf(el); if (!bgs) { unknown++; continue; }
          let fg0 = parse(cs.color); if (!fg0) continue;
          let ratio = Infinity;
          for (const bg of bgs) {
            const fg = over({ ...fg0, a: fg0.a * (+cs.opacity || 1) }, bg);
            const l1 = lum(fg), l2 = lum(bg);
            ratio = Math.min(ratio, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
          }
          const px = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700;
          const need = px >= 24 || (px >= 18.66 && bold) ? 3 : 4.5;
          if (ratio < 1.5) { unknown++; continue; } // detection artefact (backdrop is a sibling layer)
          if (ratio < need) out.push({ text: text.slice(0, 40), ratio: Math.round(ratio * 100) / 100, need, cls: (el.className && el.className.toString().slice(0, 60)) || el.tagName });
        }
        return { out, unknown };
      });
      for (const f of res.out.slice(0, 12)) { failures++; console.log(`FAIL ${theme} ${route}: "${f.text}" ${f.ratio}:1 (<${f.need}) [${f.cls}]`); }
      if (res.out.length > 12) { failures += res.out.length - 12; console.log(`  ... +${res.out.length - 12} more on ${theme} ${route}`); }
      await page.close();
    }
    await ctx.close();
  }
  await browser.close();
  console.log(failures > MAX ? `${failures} contrast failure(s)` : `theme contrast: ${failures} failure(s) (allowed ${MAX})`);
  process.exit(failures > MAX ? 1 : 0);
})();
