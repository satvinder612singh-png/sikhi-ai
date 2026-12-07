// Run with Firebase Auth and Firestore emulators using project demo-learnsikhi-kirtan.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { generateKeyPairSync } = require("node:crypto");

assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST || "", /^127\.0\.0\.1:\d+$/);
assert.match(process.env.FIRESTORE_EMULATOR_HOST || "", /^127\.0\.0\.1:\d+$/);
const project = "demo-learnsikhi-kirtan";
const port = process.env.STUDY_CIRCLES_TEST_PORT || "3195";
assert.match(port, /^\d+$/);
const base = `http://127.0.0.1:${port}`;
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const env = {
  ...process.env,
  FIREBASE_PROJECT_ID: project,
  FIREBASE_CLIENT_EMAIL: `qa@${project}.iam.gserviceaccount.com`,
  FIREBASE_PRIVATE_KEY: privateKey,
  FIREBASE_STORAGE_BUCKET: project + ".appspot.com",
  STUDY_CIRCLES_TEST_URL: base,
  NEXT_TELEMETRY_DISABLED: "1",
  NITNEM_SOURCE_PERMISSION_CONFIRMED: "false",
};
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", port], {
  env, stdio: "inherit",
});

async function run() {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline && server.exitCode === null) {
    try {
      const response = await fetch(base + "/api/search", { signal: AbortSignal.timeout(15000) });
      if (response.ok) {
        const test = spawn(process.execPath, ["tests/study-circles.cjs"], { env, stdio: "inherit" });
        process.exitCode = (await new Promise(resolve => test.on("exit", resolve))) ?? 1;
        return;
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 400));
  }
  throw new Error("Local Study Circles test server did not start.");
}

run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => server.kill());
