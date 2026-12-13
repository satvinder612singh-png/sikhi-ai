#!/usr/bin/env node
/**
 * Heuristic audit of Firestore reads: lists client listeners (onSnapshot) and
 * collection queries that show no limit()/limitToLast()/count()/.doc( within the
 * next few lines. Read-only; prints findings, never changes files or contacts Firebase.
 *
 * Usage: node scripts/audit-firestore-queries.cjs [--json]
 * Exit code is always 0: findings need human review (see docs/AUTONOMOUS_PROGRESS.md).
 */
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const DIRS = ["app", "lib", "components"];
const WINDOW = 8;
const json = process.argv.includes("--json");

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

const findings = [];
let listeners = 0;
for (const d of DIRS) {
  const base = path.join(ROOT, d);
  if (!fs.existsSync(base)) continue;
  for (const file of walk(base, [])) {
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      const isListener = /\bonSnapshot\(/.test(line);
      const isClientQuery = /\bquery\(\s*collection(Group)?\(/.test(line) || /\bquery\($/.test(line.trim());
      const isAdminList = /\.collection\([^)]*\)\s*$/.test(line.trim()) || /\.collection\([^)]*\)\.(where|orderBy|get)\(/.test(line);
      if (isListener) listeners++;
      if (!isListener && !isClientQuery && !isAdminList) return;
      const win = lines.slice(isListener ? Math.max(0, i - WINDOW) : i, i + WINDOW).join("\n");
      if (/\.doc\(|\bdoc\(/.test(win) && !/where\(|orderBy\(/.test(win)) return; // single-document read
      if (/limit(ToLast)?\(|\.count\(\)/.test(win)) return;
      if (isListener && /^\s*onSnapshot\(\s*(doc|ref|q)\b/.test(line) && !/collection/.test(win)) return;
      findings.push({
        file: path.relative(ROOT, file),
        line: i + 1,
        kind: isListener ? "listener" : "query",
        text: line.trim().slice(0, 100),
      });
    });
  }
}

if (json) {
  console.log(JSON.stringify({ listeners, findings }, null, 2));
} else {
  console.log(`onSnapshot listeners found: ${listeners}`);
  console.log(`Possibly unbounded reads (review manually): ${findings.length}`);
  for (const f of findings) console.log(`  ${f.file}:${f.line} [${f.kind}] ${f.text}`);
}
