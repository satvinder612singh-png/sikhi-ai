const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { generateKeyPairSync } = require("node:crypto");
assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST || "", /^127\.0\.0\.1:/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^127\.0\.0\.1:/);
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const env = {
  ...process.env, FIREBASE_PROJECT_ID: "demo-learnsikhi-kirtan",
  FIREBASE_CLIENT_EMAIL: "reader-qa@demo-learnsikhi-kirtan.iam.gserviceaccount.com",
  FIREBASE_PRIVATE_KEY: privateKey, FIREBASE_STORAGE_BUCKET: "demo-learnsikhi-kirtan.appspot.com",
  FOUNDER_ADMIN_EMAIL: "founder@reader-test.example",
  LIBRARY_RIGHTS_REVIEWER_UIDS: "delegated-reviewer-fixture",
  NEXT_TELEMETRY_DISABLED: "1",
};
const port = process.env.LIBRARY_TEST_PORT || "23212";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", port], { env, stdio: "inherit" });
async function runScript(name) {
  const child = spawn(process.execPath, [name], { env: { ...env, STUDY_CIRCLES_TEST_URL: "http://127.0.0.1:" + port }, stdio: "inherit" });
  return (await new Promise(resolve => child.on("exit", resolve))) ?? 1;
}
(async () => {
  let ready = false;
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw new Error("Candidate server exited before startup");
    try { if ((await fetch("http://127.0.0.1:" + port + "/api/library", { signal: AbortSignal.timeout(4000) })).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 350));
  }
  assert.ok(ready, "Candidate server did not start");
  const scripts = ["tests/library-release.cjs"];
  if (process.env.LIBRARY_STUDY_CIRCLES_TEST === "1") scripts.push("tests/study-circles.cjs");
  if (process.env.LIBRARY_BROWSER_TEST) scripts.push(process.env.LIBRARY_BROWSER_TEST);
  if (process.env.LIBRARY_NITNEM_BROWSER_TEST === "1") scripts.push("tests/nitnem-release-browser.cjs");
  for (const script of scripts) {
    const code = await runScript(script);
    if (code) process.exitCode = code;
  }
})().catch(e => { console.error(e.stack); process.exitCode = 1; }).finally(() => server.kill());
