#!/usr/bin/env node
/**
 * Audits production build artifacts to prove unpublished Khoji Drive research
 * never leaks into client JS bundles (.next/static/) or standalone server output
 * (.next/standalone/data/private).
 */
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const CANARIES = [
  "batch_03b_05h_parallel_world_history",
  "H08A-P01-001",
  "H05G-W046",
  "Bhangarnath",
  "Nanak Math",
  "Askia Muhammad I",
  "batch_03a_01_achal_batala",
  "ASSAM-C001",
  "ERRATUM-ANG-1384",
  "batch_01_01_world_before",
  "batch_02_05_bhai_mardana",
  "tl-1398-timur-raid",
  "unres-15c-punjab-archives",
  "claim-b02-dispute-",
  "batch_03b_01_gaya",
  "batch_03b_06_kashmir",
  "batch_03b_07_sindh",
  "batch_03c_01_political_power",
  "master_himalayan_correction_register",
];

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

const standalonePrivate = path.join(ROOT, ".next", "standalone", "data", "private");
if (fs.existsSync(standalonePrivate)) {
  console.error("FAIL: .next/standalone/data/private exists in production build!");
  process.exit(1);
}

const staticDir = path.join(ROOT, ".next", "static");
const files = walkFiles(staticDir).filter((f) => /\.(js|css|json|html|txt)$/i.test(f));
let leaks = 0;

for (const f of files) {
  const content = fs.readFileSync(f, "utf8");
  for (const canary of CANARIES) {
    if (content.includes(canary)) {
      console.error(`LEAK FOUND: "${canary}" in ${path.relative(ROOT, f)}`);
      leaks += 1;
    }
  }
}

console.log(
  `Audited ${files.length} static build artifacts. standalone data/private absent. Leaks: ${leaks}`
);
if (leaks > 0) process.exit(1);
