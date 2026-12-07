const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { createServer } = require("node:net");
const { resolve } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { files } = require("../lib/ocr-assets.json");

const standalone = resolve(__dirname, "../.next/standalone");
const types = {
  "tesseract.min.js": /^(?:application|text)\/javascript\b/i,
  "worker.min.js": /^(?:application|text)\/javascript\b/i,
  "tesseract-core-lstm.wasm.js": /^(?:application|text)\/javascript\b/i,
  "pan.traineddata.gz": /^application\/(?:gzip|x-gzip)\b/i,
};
const digest = bytes => "sha384-" + createHash("sha384").update(bytes).digest("base64");

async function availablePort() {
  const listener = createServer();
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return port;
}

async function verify() {
  for (const [name, expected] of Object.entries(files)) {
    assert.equal(digest(readFileSync(resolve(standalone, "public/ocr/v1", name))), expected, "Packaged OCR asset " + name);
  }
  const port = await availablePort();
  const app = spawn(process.execPath, ["server.js"], {
    cwd: standalone,
    env: { ...process.env, HOSTNAME: "127.0.0.1", PORT: String(port) },
    stdio: ["ignore", "inherit", "inherit"],
  });
  try {
    const base = "http://127.0.0.1:" + port;
    const signal = AbortSignal.timeout(20000);
    while (true) {
      assert.equal(app.exitCode, null, "Standalone server exited during startup");
      try {
        await fetch(base + "/ocr/v1/tesseract.min.js", { method: "HEAD", signal });
        break;
      } catch {
        await delay(150, undefined, { signal });
      }
    }
    for (const [name, type] of Object.entries(types)) {
      const response = await fetch(base + "/ocr/v1/" + name, { signal: AbortSignal.timeout(5000) });
      assert.equal(response.status, 200, name + " HTTP status");
      assert.match(response.headers.get("content-type") || "", type, name + " MIME type");
      assert.equal(digest(Buffer.from(await response.arrayBuffer())), files[name], name + " HTTP response integrity");
      console.log(name + " HTTP 200, expected MIME type and SHA-384");
    }
    const pdf = await fetch(base + "/pdf.worker.min.mjs", { method: "HEAD", signal: AbortSignal.timeout(5000) });
    assert.equal(pdf.status, 200, "Packaged Premium Reader PDF worker");
    assert.match(pdf.headers.get("content-type") || "", types["worker.min.js"], "PDF worker MIME type");
  } finally {
    app.kill();
  }
}

verify().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
