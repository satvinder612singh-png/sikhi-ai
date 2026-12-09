import "server-only";

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NitnemScriptureEdition } from "./types";

interface ManifestEntry {
  slug: string;
  sha256: string;
}

const DATA_DIR = path.join(
  process.cwd(),
  "lib",
  "nitnem-scripture",
  "data",
  "damdami-taksal-v1"
);

const RECENSION_NOTES: Partial<Record<string, string>> = {
  ardas:
    "Damdami Taksal Sundar Gutka recension includes the 'Tu Thakur Tum Peh Ardas' opening Shabad, congregational prayer instructions (*), and closing Dohra.",
  "chaupai-sahib":
    "Damdami Taksal Sundar Gutka includes the 25/27-pada Chaupai Sahib recitation (Charitropakhyan).",
  aarti:
    "Damdami Taksal Sundar Gutka preserves the canonical Sri Guru Granth Sahib Ji Aarti hymns (Dhanasari, Ang 663–695).",
  "kirtan-sohila":
    "Damdami Taksal Sundar Gutka preserves the 5 canonical Sohila Shabads (Ang 12–13).",
};

let cachedEditions: NitnemScriptureEdition[] | null = null;

export function getApprovedNitnemScripture(): NitnemScriptureEdition[] {
  if (cachedEditions) return cachedEditions;

  try {
    const manifestPath = path.join(DATA_DIR, "manifest.json");
    if (!fs.existsSync(manifestPath)) return [];
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      editions?: ManifestEntry[];
    };
    if (!Array.isArray(manifest.editions)) return [];

    const verified: NitnemScriptureEdition[] = [];
    for (const entry of manifest.editions) {
      const filePath = path.join(DATA_DIR, `${entry.slug}.json`);
      if (!fs.existsSync(filePath)) continue;
      const edition = JSON.parse(
        fs.readFileSync(filePath, "utf8")
      ) as NitnemScriptureEdition;
      const actualHash = createHash("sha256")
        .update(JSON.stringify(edition), "utf8")
        .digest("hex");
      if (actualHash !== entry.sha256) continue;

      const note = RECENSION_NOTES[entry.slug];
      verified.push(note ? { ...edition, verificationNote: note } : edition);
    }

    cachedEditions = verified;
    return verified;
  } catch {
    return [];
  }
}
