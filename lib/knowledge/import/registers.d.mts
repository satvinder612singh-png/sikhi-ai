type Table = { heading: string; header: string[]; rows: string[][] };
export function readTables(markdown: string): Table[];
export function urlsIn(text: string | null | undefined): string[];
export function parsePosition(raw: string): { lat: number; lon: number; precision: string } | null;
export function readClaims(tables: Table[]): Record<string, unknown>[];
export function readSources(tables: Table[]): { ref: string | null; row: number; author: string; title: string; locator: string; urls: string[] }[];
export function readMasterRows(tables: Table[]): { id: string; kind: string; auditId: string; priority: string | null; original: string; problem: string; replacement: string }[];
export function locatePassage(markdown: string, wanted: string): { count: number; start: number; end: number };
