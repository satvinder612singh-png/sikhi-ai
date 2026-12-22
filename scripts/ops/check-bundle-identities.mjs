#!/usr/bin/env node
/**
 * Fails if the browser bundle (.next/static) contains an email address.
 * Run after `next build`:  node scripts/ops/check-bundle-identities.mjs
 * Placeholder domains (example.com/.org/.net/.test/.invalid) are ignored. A real
 * public contact address can be allowed with BUNDLE_EMAIL_ALLOWLIST=a@x.org,b@y.org.
 * Output shows file names, domains and counts only, never full addresses.
 */
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(process.argv[2] || ".next/static");
if (!existsSync(root)) {
  console.error(`No build output at ${root}. Run next build first.`);
  process.exit(2);
}
const allow = new Set(
  (process.env.BUNDLE_EMAIL_ALLOWLIST || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean)
);
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const PLACEHOLDER = /@(?:[a-z0-9-]+\.)*example\.(?:com|org|net|test|invalid)$|@[a-z0-9.-]+\.(?:test|invalid|example|localhost)$/i;

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|mjs|cjs|json|html|txt|map)$/.test(name)) files.push(p);
  }
})(root);

const findings = [];
for (const f of files) {
  const text = readFileSync(f, "utf8");
  const hits = (text.match(EMAIL) || [])
    .map((e) => e.toLowerCase())
    .filter((e) => !/\.(png|jpe?g|gif|webp|svg|js|css|map)$/.test(e))
    .filter((e) => !PLACEHOLDER.test(e) && !allow.has(e));
  if (hits.length) {
    findings.push({
      file: path.relative(process.cwd(), f),
      count: hits.length,
      domains: [...new Set(hits.map((e) => e.split("@")[1]))],
    });
  }
}

console.log(JSON.stringify({ scannedFiles: files.length, filesWithEmailAddresses: findings.length, findings }, null, 2));
process.exit(findings.length ? 1 : 0);
