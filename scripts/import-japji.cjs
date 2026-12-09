const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { writeFileSync } = require("node:fs");

const [checkout, output] = process.argv.slice(2);
if (!checkout || !output) {
  throw new Error("Usage: node scripts/import-japji.cjs <Shabad OS database checkout> <output JSON>");
}

const revision = "918c1d42d02e385e7ed48ef44994c75a2cb50293";
const manifestPath = "collections/banis/JAPJ.toml";
const read = path => execFileSync("git", ["-C", checkout, "show", revision + ":" + path], { encoding: "utf8" });
const manifest = read(manifestPath).match(/^lines = \[(.+)\]$/m);
assert.ok(manifest, "The pinned manifest must contain its line ordering");
const ids = [...manifest[1].matchAll(/"([A-Z0-9]{4})"/g)].map(match => match[1]);
assert.equal(ids.length, 385);
assert.equal(new Set(ids).size, 385);

const lines = ids.map(id => {
  const path = "collections/lines/" + id[0] + "/" + id.slice(0, 2) + "/" + id + ".toml";
  const primary = read(path).split("[[content]]").filter(block => /^type = "primary"\r?$/m.test(block));
  assert.equal(primary.length, 1, id);
  assert.match(primary[0], /^asset = "SSA2"\r?$/m, id);
  const ang = Number(primary[0].match(/^page = (\d+)\r?$/m)[1]);
  // The selected values at this revision are single-line TOML basic strings
  // with JSON-compatible escapes. Parsing decodes escapes without normalizing text.
  const text = JSON.parse(primary[0].match(/^data = (.+)\r?$/m)[1]);
  return { id, ang, text };
});

const sections = [{ title: "Opening", gurmukhiTitle: "ਆਰੰਭ", lines: lines.slice(0, 4) }];
let start = 4;
for (let number = 1; number <= 38; number++) {
  const digits = String(number).replace(/\d/g, digit => String.fromCharCode(0x0a66 + Number(digit)));
  const end = lines.findIndex((line, index) => index >= start && line.text.endsWith("॥" + digits + "॥"));
  assert.ok(end >= start, "Missing Pauri " + number);
  sections.push({ title: "Pauri " + number, gurmukhiTitle: "ਪਉੜੀ " + digits, lines: lines.slice(start, end + 1) });
  start = end + 1;
}
sections.push({ title: "Closing Salok", gurmukhiTitle: "ਸਲੋਕ", lines: lines.slice(start) });

const edition = {
  baniId: 2,
  version: "japji-shabad-os-918c1d4-v1",
  sourceLabel: "Shabad OS · Japji Sahib, Angs 1–8",
  sourceUrl: "https://github.com/shabados/database/blob/" + revision + "/" + manifestPath,
  sections,
};
const fingerprint = createHash("sha256").update(JSON.stringify(edition), "utf8").digest("hex");
assert.equal(fingerprint, "e3c85d864a0d82a6d653925f85697235e821d88e73c2b457fee333ce5a6685dc");
writeFileSync(output, JSON.stringify(edition, null, 2) + "\n", { flag: "wx" });
console.log("Generated the Japji Sahib review candidate:", fingerprint);
