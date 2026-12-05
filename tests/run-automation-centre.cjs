const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { generateKeyPairSync } = require("node:crypto");
const { resolve } = require("node:path");

assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");

const project = "demo-learnsikhi-kirtan";
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const env = {
  ...process.env,
  FIREBASE_PROJECT_ID: project,
  FIREBASE_CLIENT_EMAIL: "qa@" + project + ".iam.gserviceaccount.com",
  FIREBASE_PRIVATE_KEY: privateKey,
  FIREBASE_STORAGE_BUCKET: project + ".appspot.com",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: project,
  NEXT_PUBLIC_FIREBASE_API_KEY: "emulator-key",
  NEXT_PUBLIC_FIREBASE_APP_ID: "emulator-app",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: project + ".firebaseapp.com",
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: project + ".appspot.com",
  NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "1",
  ADMIN_SIGNING_SECRET: "local-automation-test-only",
  FOUNDER_ADMIN_EMAIL: "student1313@learnsikhi.com",
  NEXT_TELEMETRY_DISABLED: "1",
  NODE_OPTIONS: (process.env.NODE_OPTIONS || "") + ' --require "' + resolve(__dirname, "feed-network-fixture.cjs").replaceAll("\\", "/") + '"',
};
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "3195"], { env, stdio: "inherit" });

async function run() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline && app.exitCode === null) {
    try {
      const response = await fetch("http://127.0.0.1:3195/api/health", { signal: AbortSignal.timeout(12000) });
      if (response.ok) {
        const test = spawn(process.execPath, ["tests/automation-centre.cjs"], { env, stdio: "inherit" });
        process.exitCode = (await new Promise(resolve => test.on("exit", resolve))) ?? 1;
        return;
      }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error("Local development server did not start.");
}

run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => app.kill());
