const assert = require("node:assert/strict");
const { cpSync, existsSync, rmSync } = require("node:fs");
const { resolve } = require("node:path");

const root = resolve(__dirname, "..");
const output = resolve(root, ".next/standalone");

assert.ok(existsSync(resolve(output, "server.js")), "The Next.js standalone server is missing.");
// Next.js can trace only part of public/ into standalone. Merge all of it so
// App Hosting's adapter can safely skip a directory already present in its bundle.
cpSync(resolve(root, "public"), resolve(output, "public"), { recursive: true });
cpSync(resolve(root, ".next/static"), resolve(output, ".next/static"), { recursive: true });
// The published edition of the Khoji research. The pages read this one file and nothing else in data/.
const published = resolve(output, "data", "khoji-public", "dataset.json");
cpSync(resolve(root, "data", "khoji-public", "dataset.json"), published);
assert.ok(existsSync(published), "The published Khoji research is missing from the package.");
// Security: strip private unpublished research and draft corpora from standalone bundles.
const standalonePrivate = resolve(output, "data", "private");
if (existsSync(standalonePrivate)) {
  rmSync(standalonePrivate, { recursive: true, force: true });
}
