import "server-only";

import fs from "node:fs";
import path from "node:path";
import { privateCorpusDir } from "@/lib/knowledge/editorial-state";
import { cleanState, type DesignState } from "@/lib/khoji-design/settings";

/** The founder's design, kept beside the private research. The public site never reads it. */
const file = () => path.join(privateCorpusDir(), "design-state.json");

export function readDesignState(): DesignState {
  try {
    return cleanState(fs.existsSync(file()) ? JSON.parse(fs.readFileSync(file(), "utf8")) : null);
  } catch {
    return cleanState(null); // a damaged design file only means the original look
  }
}

export function writeDesignState(input: unknown): DesignState {
  if (!fs.existsSync(privateCorpusDir())) throw new Error("The private research folder was not found, so the design cannot be saved.");
  const state = { ...cleanState(input), savedAt: new Date().toISOString() };
  fs.writeFileSync(`${file()}.tmp`, JSON.stringify(state, null, 1), "utf8");
  fs.renameSync(`${file()}.tmp`, file());
  return state;
}
