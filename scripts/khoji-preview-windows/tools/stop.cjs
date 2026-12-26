"use strict";
const fs = require("node:fs");
const { files, previews, wait, ask, running } = require("./common.cjs");

(async () => {
  const ports = running(), key = fs.existsSync(files.key) ? fs.readFileSync(files.key, "utf8").trim() : "";
  for (const p of previews) {
    if (!ports[p.id] || (await ask(ports[p.id], key, p.check)) !== 200) { console.log(` ${p.name} is not running.`); continue; }
    fs.writeFileSync(p.stop, "");
    let open = true;
    for (let i = 0; i < 40 && open; i += 1) { await wait(250); open = Boolean(await ask(ports[p.id], key, p.check)); }
    console.log(open ? ` ${p.name} did not close. Restart the computer to close it.` : ` ${p.name} is closed. Your work is saved.`);
  }
  fs.rmSync(files.running, { force: true }); fs.rmSync(files.door, { force: true });
})();
