import "server-only";

import fs from "node:fs";
import path from "node:path";
import type { Debate, Entry, Guru } from "./types";

/** The part of the research that the Founder has made public, as marked drafts. Working notes and unverified quotations are not in it. */
export type Edition = { made: string; gurus: Guru[]; entries: Entry[]; debates?: Debate[] };
let kept: Edition | null = null;
export function edition(): Edition | null {
  try { return (kept ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), "data", "gurus-public", "edition.json"), "utf8")) as Edition); } catch { return null; }
}
