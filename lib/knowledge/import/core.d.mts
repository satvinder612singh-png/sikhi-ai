/** Types for the parts of the importer the server uses. */
export interface BuiltCorpus { payload: Record<string, unknown> & { documents: { slug: string; filename: string; title: string; sha256: string; wordCount: number; batch: string }[] }; report: string; summary: Record<string, unknown> }
export function buildCorpus(corpusDir: string): BuiltCorpus;
export function writeCorpus(corpusDir: string, built: BuiltCorpus): void;
export function researchFolders(rawDir: string): { dir: string; batch: string; isAudit: boolean }[];
