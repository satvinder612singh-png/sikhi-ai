#!/usr/bin/env node
/**
 * Imports the private Khoji research folder.
 *   node scripts/import-khoji-research.mjs            build and save
 *   node scripts/import-khoji-research.mjs --check    build only, save nothing
 * The folder is KHOJI_PRIVATE_CORPUS_DIR, or data/private/khoji-research. Nothing is written outside it.
 */
import path from "node:path";
import { buildCorpus, writeCorpus } from "../lib/knowledge/import/core.mjs";

const corpusDir = process.env.KHOJI_PRIVATE_CORPUS_DIR?.trim() || path.join(process.cwd(), "data/private/khoji-research");
const built = buildCorpus(corpusDir);
if (!process.argv.includes("--check")) writeCorpus(corpusDir, built);
console.log(JSON.stringify(built.summary, null, 2));
