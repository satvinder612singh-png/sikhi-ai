import "server-only";

import fs from "node:fs";
import path from "node:path";

/** The words the Founder made public on 29 December 2026. They come with the website. A file that the Founder uploads takes their place. */
export const EDITION = { file: "website", words: 29495, meanings: 1389 };
export function publicWords(): Buffer | null { try { return fs.readFileSync(path.join(process.cwd(), "data", "dictionary-public", "words.gz")); } catch { return null; } }
export const hasPublicWords = () => { try { return fs.existsSync(path.join(process.cwd(), "data", "dictionary-public", "words.gz")); } catch { return false; } };
