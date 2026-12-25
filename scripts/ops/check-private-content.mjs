#!/usr/bin/env node
/**
 * Fails if unpublished material is in the repository or in the production build.
 * Run after `next build`:  node scripts/ops/check-private-content.mjs [project root]
 *
 * To search for specific unpublished phrases as well, keep them in a private file outside
 * this repository, one per line, and set PRIVATE_PHRASES_FILE. Matches are reported by
 * line number and file name only, never by text.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] || ".");
const problems = [];

const PRIVATE_PATH = /(^|\/)(data\/private|private-notes|foundations-preview|home-preview)(\/|$)|PRIVATE-editorial-notes|(^|\/)editorial-notes\.json$/;
const UNPUBLISHED = /\\?"review\\?"\s*:\s*\\?"(?:draft|held)\\?"/;

const RESEARCH_PACKAGE = /"format"\s*:\s*"learnsikhi-khoji-research"/;

let tracked = [];
try {
  tracked = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
} catch {
  problems.push("Could not list the repository's files.");
}
for (const f of tracked) {
  if (PRIVATE_PATH.test(f)) problems.push(`Private path in the repository: ${f}`);
  else if (f.endsWith(".json") && RESEARCH_PACKAGE.test(readFileSync(path.join(root, f), "utf8"))) problems.push(`Research package in the repository: ${f}`);
  else if (f.endsWith(".json") && UNPUBLISHED.test(readFileSync(path.join(root, f), "utf8"))) {
    problems.push(`Unapproved record in the repository: ${f}`);
  }
}

const build = path.join(root, ".next");
if (!existsSync(path.join(build, "standalone")) || !existsSync(path.join(build, "static"))) {
  console.error("No production build found. Run the build first.");
  process.exit(2);
}
const phrases = process.env.PRIVATE_PHRASES_FILE
  ? readFileSync(process.env.PRIVATE_PHRASES_FILE, "utf8").split("\n").map((l) => l.trim())
  : [];
const spellings = phrases.map((p) =>
  p.length < 12
    ? []
    : [
        p,
        JSON.stringify(p).slice(1, -1),
        p.replace(/’/g, "&#x27;"),
        p.replace(/[\u0080-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")),
      ]
);

let scanned = 0;
(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    const rel = path.relative(build, p).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || rel === "cache" || rel === "types") continue;
      if (PRIVATE_PATH.test(rel)) problems.push(`Private folder in the build: ${rel}`);
      walk(p);
      continue;
    }
    if (!entry.isFile() || !/\.(?:[cm]?js|html|rsc|json|txt|css|map|body|meta)$/.test(entry.name)) continue;
    if (statSync(p).size > 30_000_000) continue;
    scanned++;
    const text = readFileSync(p, "utf8");
    if (!rel.endsWith(".nft.json") && UNPUBLISHED.test(text)) problems.push(`Unapproved record in the build: ${rel}`);
    spellings.forEach((forms, i) => {
      if (forms.some((f) => text.includes(f))) problems.push(`Private phrase (line ${i + 1}) in the build: ${rel}`);
    });
  }
})(build);

console.log(JSON.stringify({ trackedFiles: tracked.length, scannedBuildFiles: scanned, privatePhrases: phrases.length, problems }, null, 2));
process.exit(problems.length ? 1 : 0);
