"use strict";
const crypto = require("node:crypto"), fs = require("node:fs"), net = require("node:net"), path = require("node:path"), { spawn } = require("node:child_process");
const { files, previews, wait, ask, running, remember } = require("./common.cjs");

const say = (s) => console.log(` ${s}`), stop = (s) => { console.error(`\n ${s}`); process.exit(1); };
const free = (port) => new Promise((done) => { const s = net.createServer(); s.once("error", () => done(false)); s.listen(port, "127.0.0.1", () => s.close(() => done(true))); });
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** Opens a small local page that hands the key over in a form, so the key is never in an address. */
async function openBrowser(ports, key) {
  const form = (p, more, label) => `<form method="post" action="http://127.0.0.1:${ports[p.id]}/api/khoji/access"${more}><input type="hidden" name="token" value="${key}"><button>${esc(label)}</button></form>`;
  const one = previews.length === 1;
  fs.writeFileSync(files.door, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${one ? "Opening Khoji" : "Compare Khoji previews"}</title><style>body{font:17px/1.55 system-ui,"Segoe UI",sans-serif;margin:3rem auto;max-width:60rem;padding:0 1.2rem;color:#1a2332;background:#f8f9f7}ul{list-style:none;padding:0;display:grid;gap:2rem;grid-template-columns:repeat(auto-fit,minmax(17rem,1fr))}li{border-top:2px solid #1a2332;padding-top:1rem}button{font:inherit;font-weight:600;padding:.6rem 1.1rem;border:0;border-radius:8px;background:#1f5f8b;color:#fff;cursor:pointer}p{margin:.5rem 0 1rem}</style><body>${one ? form(previews[0], "", "Open it now") + "<script>document.forms[0].submit()</script>" : `<h1>Compare the two Khoji previews</h1><p>Both run on this computer only. Each opens in its own tab, so you can switch between them.</p><ul>${previews.map((p) => `<li><h2>${esc(p.name)}</h2><p>${esc(p.about)}</p>${form(p, ' target="_blank"', `Open ${p.name}`)}</li>`).join("")}</ul>`}`);
  if (process.env.KHOJI_NO_BROWSER) return;
  const child = process.platform === "win32" ? spawn("rundll32", ["url.dll,FileProtocolHandler", files.door], { detached: true, stdio: "ignore" }) : spawn(process.platform === "darwin" ? "open" : "xdg-open", [files.door], { detached: true, stdio: "ignore" });
  child.on("error", () => say(`Open this file in your browser: ${files.door}`)); child.unref();
  await wait(9000);
  if (one) fs.rmSync(files.door, { force: true });
}

async function start(p, key, ports) {
  if (ports[p.id] && (await ask(ports[p.id], key, p.check)) === 200) { say(`${p.name} is already running.`); return; }
  let port = p.port;
  while (port < p.port + 20 && !(await free(port))) port += 1;
  if (port === p.port + 20) stop("No free local address was found. Restart the computer and try again.");
  fs.rmSync(p.stop, { force: true });
  const log = fs.openSync(p.log, "w");
  const child = spawn(process.execPath, [path.join(__dirname, "serve.cjs"), p.id, String(port)], { cwd: files.root, detached: true, windowsHide: true, stdio: ["ignore", log, log] });
  let ended = false; child.on("exit", () => { ended = true; }); child.on("error", () => { ended = true; });
  child.unref();
  for (let i = 0; i < 180; i += 1) {
    await wait(500);
    if (ended) stop(`${p.name} stopped: ${fs.readFileSync(p.log, "utf8").trim().split("\n").slice(-6).join("\n ") || "no reason was given"}`);
    if ((await ask(port, key, p.check)) === 200) { ports[p.id] = port; remember(ports); say(`${p.name} is running on this computer only, at http://127.0.0.1:${port}/khoji-preview`); return; }
  }
  fs.writeFileSync(p.stop, "");
  stop(`${p.name} did not answer in time.`);
}

(async () => {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 20 || (major === 20 && minor < 9)) stop(`Your Node.js is version ${process.versions.node}. Khoji needs 20.9 or newer. Get the LTS version from https://nodejs.org.`);
  for (const p of previews) if (!fs.existsSync(path.join(p.research, "imported-corpus.json")) || !fs.existsSync(path.join(p.app, "server.js"))) stop("Some files are missing. Extract the whole ZIP file again.");
  fs.mkdirSync(files.private, { recursive: true });
  let key = fs.existsSync(files.key) ? fs.readFileSync(files.key, "utf8").trim() : "";
  if (key.length < 32) { key = crypto.randomBytes(32).toString("hex"); fs.writeFileSync(files.key, key, { mode: 0o600 }); }
  say("Starting. The first start can take a minute.");
  const ports = running();
  for (const p of previews) await start(p, key, ports);
  say(`To close ${previews.length === 1 ? "it" : "them"}, open the STOP file in this folder.`);
  await openBrowser(ports, key);
})().catch((e) => stop(e.message));
