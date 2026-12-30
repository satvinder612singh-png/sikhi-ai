"use client";

import { getFreshAuthHeaders } from "@/lib/admin-command";
import { founder, FounderError, messageOf } from "@/components/founder/client";

import { writePackage, type Rec, type Upload } from "@/lib/desk/pack";
import type { Content, Desk, FileInfo, Item, Report, Version } from "@/lib/desk/types";

export { founder, messageOf };
export const post = <T,>(path: string, body: unknown) => founder<T>(path, { method: "POST", body });
export function save(name: string, data: Uint8Array | string, type = "application/octet-stream") { const a = document.createElement("a"), url = URL.createObjectURL(new Blob([data as BlobPart], { type })); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000); }

async function again<T>(act: () => Promise<T>): Promise<T> { for (let i = 0; ; i += 1) { try { return await act(); } catch (e) { if (i > 2 || !(e instanceof FounderError) || (e.status !== 0 && e.status < 500)) throw e; await new Promise((r) => setTimeout(r, 1500 * (i + 1))); } } }
export async function sendFile(name: string, sha: string, data: Uint8Array): Promise<FileInfo> {
  return again(async () => { let res: Response; try { res = await fetch("/api/founder/desk/file", { method: "POST", cache: "no-store", headers: { ...(await getFreshAuthHeaders()), "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(name), "x-file-sha": sha }, body: data as BodyInit }); } catch { throw new FounderError("The site could not be reached. Check your connection.", 0); }
    const b = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; file?: FileInfo } | null; if (!res.ok || !b?.file) throw new FounderError(b?.error ?? `${name} could not be sent.`, res.status); return b.file; });
}
export async function getFile(f: Pick<FileInfo, "sha" | "name">): Promise<Uint8Array> { return again(async () => { const res = await fetch(`/api/founder/desk/file?sha=${f.sha}&name=${encodeURIComponent(f.name)}`, { cache: "no-store", headers: await getFreshAuthHeaders() }); if (!res.ok) throw new FounderError("This file could not be opened. Try again.", res.status); return new Uint8Array(await res.arrayBuffer()); }); }

export type Checked = { report: Report; need: string[]; needFiles: string[] };
export const check = (u: Upload) => again(() => post<Checked>("desk/upload", { do: "check", name: u.name, by: u.by, recs: u.recs.map((r) => r.told) }));
/** Sends only what is missing, then finishes. If the connection stops, the same button carries on where it was. */
export async function bring(u: Upload, c: Checked, tell: (say: string, part: number) => void): Promise<Report> {
  const need = new Set(c.need), files = new Set(c.needFiles), words: Content[] = [], had = new Set<string>(); for (const r of u.recs) { if (need.has(r.told.sha) && !had.has(r.told.sha)) { had.add(r.told.sha); words.push(r.content); } for (const o of r.older) if (need.has(o.sha) && !had.has(o.sha)) { had.add(o.sha); words.push(o.content); } }
  const send = u.recs.filter((r): r is Rec & { original: Uint8Array } => Boolean(r.original && r.told.file && files.delete(r.told.file.sha))), all = words.length + send.length * 10 + 1; let done = 0;
  for (const r of send) { tell(`Sending ${r.told.file!.name}…`, done / all); await sendFile(r.told.file!.name, r.told.file!.sha, r.original); done += 10; }
  const parts: Content[][] = []; let size = 0; for (const w of words) { const n = w.text.length * 2 + (w.data ? JSON.stringify(w.data).length : 0) + 500; if (!parts.length || size + n > 5_000_000 || parts[parts.length - 1].length >= 150) { parts.push([]); size = 0; } parts[parts.length - 1].push(w); size += n; }
  for (const p of parts) { tell(`Sending the words, ${Math.min(done, words.length + send.length * 10).toLocaleString("en-GB")} of ${all - 1}…`, done / all); await again(() => post("desk/upload", { do: "words", id: c.report.id, words: p })); done += p.length; }
  let from: number | null = 0, report: Report | undefined; while (from !== null) { const at: number = from; tell("Putting everything in its place…", 0.97); const r: { next: number | null; report?: Report } = await again(() => post("desk/upload", { do: "finish", id: c.report.id, from: at })); from = r.next; report = r.report; }
  return report!;
}
export async function tidy(): Promise<void> { for (let i = 0; i < 40; i += 1) if (!(await post<{ left: number }>("desk/search", {})).left) return; }

export function reportText(r: Report): string { const l = r.lines ?? []; return [`# Upload report: ${r.name}`, "", `Date: ${new Date(r.at).toLocaleString("en-GB")}`, `Everything came in as private. Nothing was published and nothing was deleted.`, "", ...Object.entries(r.counts).map(([k, n]) => `- ${FATE[k as keyof typeof FATE]}: ${n}`), `- Original files: ${r.files}`, "", "| Number | Title | Guru | Batch | What happened |", "| --- | --- | --- | --- | --- |", ...l.map((x) => `| ${x.id} | ${x.t.replace(/\|/g, "/")} | ${x.g} | ${x.b ?? ""} | ${FATE[x.fate]}${x.with ? ` (${x.with})` : ""} |`), ""].join("\n"); }
import { FATES as FATE } from "@/lib/desk/types";

/** Collects everything and makes one ZIP. The checksums inside it can be used to see that nothing is missing. */
export async function download(desk: Desk, items: Item[], name: string, whole: boolean, tell: (say: string, part: number) => void): Promise<{ data: Uint8Array; records: number; files: number }> {
  tell("Collecting the history…", 0.02); const past: Record<string, Version[]> = {}; for (let i = 0; i < items.length; i += 300) Object.assign(past, (await again(() => post<{ past: Record<string, Version[]> }>("desk/backup", { do: "past", list: items.slice(i, i + 300).map((x) => x.id) }))).past);
  const shas = [...new Set(items.flatMap((i) => [i.sha, ...(i.ask ? [i.ask.sha] : []), ...(past[i.id] ?? []).map((v) => v.sha)]))], words = new Map<string, Content>(), originals = new Map<string, Uint8Array>(); let left = shas;
  while (left.length) { tell(`Collecting the words, ${words.size.toLocaleString("en-GB")} of ${shas.length.toLocaleString("en-GB")}…`, 0.05 + (words.size / shas.length) * 0.5); const got = (await again(() => post<{ words: Record<string, Content> }>("desk/backup", { do: "words", list: left.slice(0, 400) }))).words; for (const [s, c] of Object.entries(got)) words.set(s, c); const next = left.filter((s) => !words.has(s)); if (next.length === left.length) throw new Error("Some words could not be read. Try again."); left = next; }
  const files = [...new Map(items.flatMap((i) => (i.file ? [[i.file.sha, i.file] as const] : []))).values()]; let k = 0; for (const f of files) { tell(`Collecting original files, ${k} of ${files.length}…`, 0.55 + (k / Math.max(1, files.length)) * 0.25); originals.set(f.sha, await getFile(f)); k += 1; }
  const extra: Record<string, string> = {}; if (whole) {
    const own = await again(() => post<{ drafts: unknown; answers: unknown; places: string[] }>("desk/backup", { do: "own" })); extra["desk/unfinished-drafts.json"] = JSON.stringify(own.drafts, null, 1); extra["desk/answers-to-lists.json"] = JSON.stringify(own.answers, null, 1); extra["desk/uploads.json"] = JSON.stringify(desk.uploads, null, 1);
    const asks = items.filter((i) => i.ask).map((i) => ({ id: i.id, ...i.ask, words: words.get(i.ask!.sha) })); if (asks.length) extra["desk/waiting-for-your-decision.json"] = JSON.stringify(asks, null, 1);
    for (const place of own.places) { let from: number | null = 0, n = 0; while (from !== null) { const at: number = from; tell("Collecting your work from the other pages of the website…", 0.82); const r: { rows: unknown[]; next: number | null } = await again(() => post("desk/backup", { do: "place", place, from: at })); if (r.rows.length) extra[`website/${place}/${String((n += 1)).padStart(3, "0")}.json`] = JSON.stringify(r.rows); from = r.next; } }
  }
  tell("Making the ZIP file…", 0.93); return { data: await writePackage({ items, words, past, originals, name, extra }), records: items.length, files: files.length };
}

export async function pdfText(data: Uint8Array): Promise<string> {
  const pdf = await import("pdfjs-dist"); pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"; const doc = await pdf.getDocument({ data: data.slice() }).promise, out: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, 1500); n += 1) { const page = await doc.getPage(n), c = await page.getTextContent(); let t = "", y: number | null = null; for (const i of c.items) { if (!("str" in i)) continue; const at = i.transform[5] as number; if (y !== null && Math.abs(at - y) > 2) t += Math.abs(at - y) > 18 ? "\n\n" : /-$/.test(t) ? "" : " "; t += i.str; if (i.str.trim()) y = at; } if (t.trim()) out.push(`## Page ${n}\n\n${t.replace(/[ \t]+/g, " ").trim()}`); page.cleanup(); }
  await doc.cleanup(); return out.join("\n\n");
}

