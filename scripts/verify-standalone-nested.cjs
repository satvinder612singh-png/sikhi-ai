/* Regression check: the standalone build must package correctly even when an
 * ancestor directory contains a package-lock.json (Next.js would otherwise pick
 * that as the workspace root and nest server.js).
 *   node scripts/verify-standalone-nested.cjs        (takes a couple of minutes)
 * Copies the project (without node_modules/.next/.git) into a temp tree
 * <tmp>/package-lock.json + <tmp>/a/b/app, symlinks node_modules, builds there. */
const { cpSync, mkdtempSync, mkdirSync, writeFileSync, symlinkSync, existsSync, rmSync } = require("node:fs");
const { join, resolve } = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");

const root = resolve(__dirname, "..");
const tmp = mkdtempSync(join(os.tmpdir(), "standalone-nested-"));
const app = join(tmp, "a", "b", "app");
mkdirSync(app, { recursive: true });
writeFileSync(join(tmp, "package-lock.json"), JSON.stringify({ name: "ancestor", lockfileVersion: 3, packages: {} }));
cpSync(root, app, {
  recursive: true,
  filter: (src) => !/[\\/](node_modules|\.next|\.git|coverage)([\\/]|$)/.test(src.slice(root.length)),
});
symlinkSync(join(root, "node_modules"), join(app, "node_modules"), "dir");
const r = spawnSync("npm", ["run", "build"], { cwd: app, stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
const ok = r.status === 0 && existsSync(join(app, ".next", "standalone", "server.js"));
const nested = existsSync(join(app, ".next", "standalone", "app", "server.js"));
console.log(ok && !nested ? "standalone nested-lockfile build: OK" : `standalone nested-lockfile build: FAILED (exit ${r.status}, nested server.js: ${nested})`);
rmSync(tmp, { recursive: true, force: true });
process.exit(ok && !nested ? 0 : 1);
