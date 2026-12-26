"use strict";
const fs = require("node:fs"), http = require("node:http"), path = require("node:path");

const ROOT = path.resolve(__dirname, ".."), PRIVATE = path.join(ROOT, "private"), LIST = path.join(ROOT, "previews.json");
const files = { root: ROOT, private: PRIVATE, key: path.join(PRIVATE, "key.txt"), running: path.join(PRIVATE, "running.json"), door: path.join(PRIVATE, "open.html") };
/** One preview, or several to compare. Each has its own program, its own research copy and its own address. */
const previews = (fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, "utf8")) : [{ id: "khoji", name: "Khoji", about: "", app: "app", research: "research", port: 3210, check: "/api/khoji/design" }])
  .map((p) => ({ ...p, app: path.join(ROOT, p.app), research: path.join(ROOT, p.research), log: path.join(PRIVATE, fs.existsSync(LIST) ? `server-${p.id}.log` : "server.log"), stop: path.join(PRIVATE, `stop-${p.id}`) }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The status of a preview on a port, or 0 when nothing answers. The key proves it is this preview and not another program. */
const ask = (port, key, check) => new Promise((done) => {
  const req = http.get({ host: "127.0.0.1", port, path: check, timeout: 15000, headers: { "x-khoji-preview-token": key } }, (res) => { res.resume(); done(res.statusCode || 0); });
  req.on("error", () => done(0)); req.on("timeout", () => { req.destroy(); done(0); });
});
const running = () => { try { return JSON.parse(fs.readFileSync(files.running, "utf8")).ports ?? {}; } catch { return {}; } };
const remember = (ports) => fs.writeFileSync(files.running, JSON.stringify({ ports, savedAt: new Date().toISOString() }));
module.exports = { files, previews, wait, ask, running, remember };
