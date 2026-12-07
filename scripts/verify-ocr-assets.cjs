const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const manifest = require("../lib/ocr-assets.json");
const folder = resolve(__dirname, "../public/ocr/v1");
const digest = bytes => "sha384-" + createHash("sha384").update(bytes).digest("base64");

for (const [name, expected] of Object.entries(manifest.files)) {
  assert.equal(digest(readFileSync(resolve(folder, name))), expected, "OCR asset integrity: " + name);
}
const wrapper = readFileSync(resolve(folder, "tesseract-core-lstm.wasm.js"), "utf8");
const encoded = wrapper.match(/data:application\/octet-stream;base64,([A-Za-z0-9+/=]+)/);
assert.ok(encoded, "OCR core must carry its verified WASM payload");
assert.equal(digest(Buffer.from(encoded[1], "base64")), manifest.embeddedWasm);
console.log("Verified local OCR loader, worker, core, embedded WASM, and Punjabi language data.");
