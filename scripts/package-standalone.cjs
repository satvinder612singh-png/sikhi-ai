const assert = require("node:assert/strict");
const { cpSync, existsSync } = require("node:fs");
const { resolve } = require("node:path");

const root = resolve(__dirname, "..");
const output = resolve(root, ".next/standalone");

assert.ok(existsSync(resolve(output, "server.js")), "The Next.js standalone server is missing.");
// Next.js can trace only part of public/ into standalone. Merge all of it so
// App Hosting's adapter can safely skip a directory already present in its bundle.
cpSync(resolve(root, "public"), resolve(output, "public"), { recursive: true });
cpSync(resolve(root, ".next/static"), resolve(output, ".next/static"), { recursive: true });
cpSync(resolve(root, "lib/nitnem-scripture/data"), resolve(output, "lib/nitnem-scripture/data"), { recursive: true });
