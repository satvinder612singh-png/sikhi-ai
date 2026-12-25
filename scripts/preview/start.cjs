/* One-command LOCAL preview: Firebase emulators (Auth + Firestore + Storage) + production build + synthetic seed.
 *   node scripts/preview/start.cjs [--rebuild] [--port 3000] [--no-seed]
 * Works on Windows, macOS and Linux. Local only: the demo project cannot reach production,
 * and no paid service, API key or real credential is used. */
const { spawn, spawnSync } = require("node:child_process");
const { generateKeyPairSync } = require("node:crypto");
const { existsSync, readFileSync, writeFileSync, mkdirSync } = require("node:fs");
const net = require("node:net");
const path = require("node:path");

const args = process.argv.slice(2);
const flag = (n) => args.includes("--" + n);
const portArg = args.indexOf("--port");
const PORT = String(portArg >= 0 ? args[portArg + 1] : process.env.PREVIEW_PORT || 3000);
const PROJECT = "demo-learnsikhi-preview";
const HOST = "127.0.0.1";
const BASE = `http://${HOST}:${PORT}`;
const isWin = process.platform === "win32";
const root = path.resolve(__dirname, "..", "..");
process.chdir(root);
const log = (m) => console.log("\n[preview] " + m);
const children = [];

function fail(msg) { console.error("\n[preview] PROBLEM: " + msg + "\n"); shutdown(1); }
function shutdown(code = 0) {
  for (const c of children) {
    try { isWin ? spawnSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" }) : c.kill("SIGTERM"); } catch {}
  }
  process.exit(code);
}
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

function preflight() {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < 20) fail(`Node ${process.versions.node} is too old. Install Node 20 or newer from https://nodejs.org`);
  const java = spawnSync("java", ["-version"], { shell: isWin, encoding: "utf8" });
  if (java.error || java.status !== 0) fail("Java was not found. The Firebase emulator needs Java 21+. Install Temurin JDK 21 from https://adoptium.net (tick 'Set JAVA_HOME'), then reopen this window.");
  if (!existsSync(path.join(root, "node_modules"))) {
    log("Installing dependencies (first run only, a few minutes)...");
    const r = spawnSync("npm", ["ci"], { shell: isWin, stdio: "inherit" });
    if (r.status !== 0) fail("npm ci failed.");
  }
}

function portOpen(port) {
  return new Promise((ok) => {
    const s = net.connect(port, HOST);
    s.once("connect", () => { s.destroy(); ok(true); });
    s.once("error", () => ok(false));
  });
}
async function waitFor(fn, label, ms = 180000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn().catch(() => false)) return; await new Promise((r) => setTimeout(r, 1000)); }
  fail("Timed out waiting for " + label);
}
function run(cmd, cmdArgs, opts = {}) {
  const c = spawn(cmd, cmdArgs, { shell: isWin, stdio: "inherit", ...opts });
  children.push(c);
  return c;
}

(async () => {
  preflight();
  for (const p of [9099, 8080, 9199, Number(PORT)]) if (await portOpen(p)) fail(`Port ${p} is already in use. Close the other program (or an earlier preview window) and try again.`);

  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
  const clientEmail = `local@${PROJECT}.iam.gserviceaccount.com`;
  const founderEmail = require("./seed-data.cjs").accounts[0].email;
  const publicEnv = {
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "1", NEXT_PUBLIC_FIREBASE_API_KEY: "local-emulator-key",
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: `${PROJECT}.firebaseapp.com`, NEXT_PUBLIC_FIREBASE_PROJECT_ID: PROJECT,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: `${PROJECT}.appspot.com`, NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "000000000000",
    NEXT_PUBLIC_FIREBASE_APP_ID: "1:000000000000:web:0000000000000000", NEXT_PUBLIC_FOUNDER_ADMIN_EMAIL: founderEmail,
  };
  const emuEnv = { FIREBASE_AUTH_EMULATOR_HOST: `${HOST}:9099`, FIRESTORE_EMULATOR_HOST: `${HOST}:8080`, FIREBASE_STORAGE_EMULATOR_HOST: `${HOST}:9199`, FIREBASE_PROJECT_ID: PROJECT, GCLOUD_PROJECT: PROJECT };

  log("Starting Firebase emulators (Auth, Firestore and Storage)...");
  run("npx", ["firebase", "emulators:start", "--only", "auth,firestore,storage", "--project", PROJECT, "--non-interactive"]);
  await waitFor(async () => (await portOpen(9099)) && (await portOpen(8080)) && (await portOpen(9199)), "the Firebase emulators");
  Object.assign(process.env, emuEnv); // for the seed step only, after the emulators are up

  const marker = path.join(root, ".next", "preview-build.json");
  const built = existsSync(path.join(root, ".next", "standalone", "server.js")) && existsSync(marker) && JSON.parse(readFileSync(marker, "utf8")).project === PROJECT;
  if (!built || flag("rebuild")) {
    log("Building the site for preview (first run takes several minutes)...");
    const r = spawnSync("npm", ["run", "build"], { shell: isWin, stdio: "inherit", env: { ...process.env, ...publicEnv } });
    if (r.status !== 0) fail("The build failed. Scroll up for the error.");
    mkdirSync(path.dirname(marker), { recursive: true });
    writeFileSync(marker, JSON.stringify({ project: PROJECT, at: new Date().toISOString() }));
  }

  log("Starting the site...");
  const serverEnv = { ...process.env, ...publicEnv, ...emuEnv, NODE_ENV: "production", HOSTNAME: HOST, PORT,
    FIREBASE_CLIENT_EMAIL: clientEmail, FIREBASE_PRIVATE_KEY: privateKey, FIREBASE_STORAGE_BUCKET: `${PROJECT}.appspot.com`,
    FOUNDER_ADMIN_EMAIL: founderEmail };
  for (const k of ["GEMINI_API_KEY", "GOOGLE_DRIVE_API_KEY", "KIRTAN_DRIVE_API_KEY", "GOOGLE_APPLICATION_CREDENTIALS", "K_SERVICE", "FIREBASE_APP_HOSTING", "FIREBASE_CONFIG"]) delete serverEnv[k];
  run(process.execPath, [path.join(".next", "standalone", "server.js")], { shell: false, env: serverEnv });
  await waitFor(async () => (await fetch(BASE + "/learn")).ok, "the site to answer");

  log("WEBSITE: started and answering at " + BASE);

  // Sample data is reported separately from the website: a running site does not mean the sample content loaded.
  let seedStatus = "SKIPPED (started with --no-seed): the site has no sample content";
  if (!flag("no-seed")) {
    log("Adding synthetic sample content...");
    try {
      const summary = await require("./seed.cjs").run({ base: BASE, project: PROJECT, cred: { clientEmail, privateKey } });
      console.log("[preview] seeded:", JSON.stringify(summary));
      seedStatus = "COMPLETE: " + JSON.stringify(summary);
    } catch (e) {
      console.error("[preview] Seeding failed:\n" + e.message);
      seedStatus = "FAILED (the website still runs, but sample content is missing or incomplete; see the error above)";
      process.exitCode = 0; // keep the preview running for inspection
    }
  }

  const d = require("./seed-data.cjs");
  console.log(`
==============================================================
 LearnSikhi LOCAL PREVIEW (synthetic data only)
 WEBSITE:      RUNNING at ${BASE}  (use 127.0.0.1 or localhost)
 SAMPLE DATA:  ${seedStatus}
 Login page: ${BASE}/login

 Test Founder   ${d.accounts[0].email}
 Page editor    ${d.accounts[1].email}
 Scholar        ${d.accounts[2].email}
 Member         ${d.accounts[3].email}
 Password (all) ${d.PASSWORD}

 Stop: press Ctrl+C in this window. All data resets on restart.
==============================================================`);
})().catch((e) => fail(e.stack || String(e)));
