import "server-only";

import fs from "node:fs";
import path from "node:path";
import { applyLook, cleanState, LOOKS, type DesignState } from "@/lib/khoji-design/settings";
import { settledClaim, type PublicKhoji } from "@/lib/knowledge/public-export";

let kept: PublicKhoji | null = null;
/** The published edition of the research, and nothing else. It never reads the private research folder. */
export function readPublicKhoji(): PublicKhoji {
  kept ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "khoji-public", "dataset.json"), "utf8")) as PublicKhoji;
  // The file holds approved claims only. This makes sure of it, whatever file is there.
  if (!kept.data.claims.every(settledClaim)) kept = { ...kept, data: { ...kept.data, claims: kept.data.claims.filter(settledClaim) } };
  return kept;
}
/** The public pages use the Manuscript look, with the menu along the top because the site has its own header. */
export function publicDesign(): DesignState {
  return cleanState({ settings: { ...applyLook(LOOKS[0]), menu: "top", theme: "auto" } });
}
