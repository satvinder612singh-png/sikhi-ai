"use strict";
// Runs the site for this computer only. It is given no account keys, so it cannot read or change the live website.
const fs = require("node:fs"), path = require("node:path");
const { files, previews } = require("./common.cjs");
const preview = previews.find((p) => p.id === process.argv[2]);

for (const name of Object.keys(process.env)) if (/^(NEXT_|FIREBASE|FIRESTORE|GOOGLE|GCLOUD|GCP|K_|KHOJI|LEARNSIKHI|FOUNDER|GEMINI|OPENAI|NODE_OPTIONS)/i.test(name)) delete process.env[name];
Object.assign(process.env, {
  NODE_ENV: "production", PORT: String(Number(process.argv[3])), HOSTNAME: "127.0.0.1", NEXT_TELEMETRY_DISABLED: "1", METADATA_SERVER_DETECTION: "none",
  LEARNSIKHI_KHOJI_PREVIEW_ENABLED: "1", LEARNSIKHI_KHOJI_PREVIEW_TOKEN: fs.readFileSync(files.key, "utf8").trim(), KHOJI_PRIVATE_CORPUS_DIR: preview.research,
});
// STOP leaves a file here. The server ends itself, so no other program can be closed by mistake.
setInterval(() => { if (fs.existsSync(preview.stop)) { fs.rmSync(preview.stop, { force: true }); process.exit(0); } }, 400);
require(path.join(preview.app, "server.js"));
