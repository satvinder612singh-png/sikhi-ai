"use client";

import { useEffect, useState } from "react";

const scripts = ["pan", "fas", "eng"] as const;
type Script = typeof scripts[number];
const labels: Record<Script, string> = { pan: "Gurmukhi", fas: "Persian", eng: "English / transliteration" };
type Region = { line: number; box_pixels: number[]; candidates: Record<Script, string> };
type Report = { source_file: string; pdf_page: number; regions: Region[] };
type Draft = { script: Script; text: string; status: "draft" | "checked_against_image" | "exclude" };

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid OCR report object.");
  return value as Record<string, unknown>;
}

function parseReport(value: unknown): Report {
  const row = object(value);
  if (typeof row.source_file !== "string" || !row.source_file.trim() || row.source_file.length > 500 ||
      typeof row.pdf_page !== "number" || !Number.isSafeInteger(row.pdf_page) || row.pdf_page < 1 ||
      !Array.isArray(row.regions) || !row.regions.length || row.regions.length > 300) {
    throw new Error("Select a V3 accuracy_report.json with 1–300 detected lines.");
  }
  const ids = new Set<number>();
  const regions = row.regions.map((input: unknown): Region => {
    const item = object(input);
    const line = item.line;
    const box = item.box_pixels;
    if (typeof line !== "number" || !Number.isSafeInteger(line) || line < 1 || ids.has(line) ||
        !Array.isArray(box) || box.length !== 4 ||
        !box.every(n => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 50000) ||
        box[2] <= box[0] || box[3] <= box[1]) throw new Error("Invalid or duplicate line region.");
    ids.add(line);
    const c = object(item.candidates);
    const candidates = {} as Record<Script, string>;
    for (const script of scripts) {
      if (typeof c[script] !== "string" || c[script].length > 8000) throw new Error("Invalid OCR candidate.");
      candidates[script] = c[script];
    }
    return { line, box_pixels: box as number[], candidates };
  }).sort((a, b) => a.line - b.line);
  return { source_file: row.source_file, pdf_page: row.pdf_page, regions };
}

export function PrivateOcrReviewPanel() {
  const [report, setReport] = useState<Report | null>(null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [line, setLine] = useState<number>(0);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [error, setError] = useState("");
  const region = report?.regions.find(r => r.line === line);
  const draft = drafts[line] || { script: "pan" as const, text: "", status: "draft" as const };

  useEffect(() => {
    if (!imageFile) { setImageUrl(""); return; }
    const url = URL.createObjectURL(imageFile);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  async function load(file?: File) {
    if (!file) return;
    if (Object.keys(drafts).length && !window.confirm("Replace this report and discard unsaved review edits?")) return;
    try {
      if (file.size > 4 * 1024 * 1024) throw new Error("Report exceeds the 4 MB local review limit.");
      const next = parseReport(JSON.parse(await file.text()));
      setReport(next); setDrafts({}); setLine(next.regions[0].line); setImageFile(null); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not open report."); }
  }

  function update(change: Partial<Draft>) {
    if (!region) return;
    setDrafts(old => ({ ...old, [line]: { ...(old[line] || draft), ...change } }));
  }

  function exportDraft() {
    if (!report) return;
    const payload = {
      schema: "learnsikhi-private-ocr-review-v1",
      source_file: report.source_file, pdf_page: report.pdf_page,
      public_access: false, publication_rights: "unverified", independently_verified: false,
      regions: report.regions.map(r => ({
        ...r,
        selected_script: drafts[r.line]?.script || null,
        edited_text: drafts[r.line]?.text || null,
        review_status: drafts[r.line]?.status || "draft",
      })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url; link.download = "private_ocr_review_page_" + report.pdf_page + ".json";
    link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const checked = Object.values(drafts).filter(d => d.status === "checked_against_image").length;
  return (
    <section className="space-y-4 rounded-xl border p-4" aria-label="Private OCR review">
      <div>
        <h3 className="font-semibold">Private OCR Review — Colab pilot</h3>
        <p className="text-sm opacity-80">Open the V3 report and original page locally. Compare, correct and export a private draft. Nothing is uploaded, published or indexed. Save the draft before leaving this page.</p>
      </div>
      <label className="block text-sm">V3 accuracy_report.json
        <input className="mt-1 block w-full" type="file" accept=".json,application/json" onChange={e => { void load(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {report && region && <>
        <p className="text-sm break-words">{report.source_file} · PDF page {report.pdf_page} · {checked}/{report.regions.length} lines checked locally</p>
        <label className="block text-sm">Original page image from the same report
          <input type="file" accept="image/png,image/jpeg" className="mt-1 block w-full" onChange={e => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (!["image/png", "image/jpeg"].includes(file.type) || file.size > 20 * 1024 * 1024) { setError("Use a PNG or JPEG no larger than 20 MB."); return; }
            setImageFile(file); setError("");
            setDrafts(old => Object.fromEntries(Object.entries(old).map(([k, d]) => [k, { ...d, status: "draft" as const }])));
          }} />
        </label>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0">
            {imageUrl ? <a href={imageUrl} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="Locally selected original page; open to zoom" className="max-h-[70vh] w-full object-contain rounded border" />
            </a> : <p className="text-sm opacity-75">Choose the original image before checking a transcription.</p>}
            <p className="text-xs opacity-70">Detected line coordinates (pixels): {region.box_pixels.join(", ")}</p>
          </div>
          <div className="space-y-3 min-w-0">
            <label className="block text-sm">Detected line
              <select className="block w-full rounded border bg-transparent p-2" value={line} onChange={e => setLine(Number(e.target.value))}>
                {report.regions.map(r => <option key={r.line} value={r.line}>Line {r.line}{drafts[r.line]?.status === "checked_against_image" ? " — checked locally" : ""}</option>)}
              </select>
            </label>
            {scripts.map(script => <div key={script} className="rounded border p-2">
              <div className="flex items-center justify-between gap-2 text-sm"><span>{labels[script]}</span><button type="button" className="rounded border px-2 py-1" onClick={() => update({ script, text: region.candidates[script], status: "draft" })}>Use candidate</button></div>
              <p dir={script === "fas" ? "rtl" : "ltr"} className="whitespace-pre-wrap break-words text-sm">{region.candidates[script] || "(No text detected)"}</p>
            </div>)}
            <label className="block text-sm">Correction script
              <select value={draft.script} className="block w-full rounded border bg-transparent p-2" onChange={e => update({ script: e.target.value as Script, status: "draft" })}>{scripts.map(s => <option value={s} key={s}>{labels[s]}</option>)}</select>
            </label>
            <label className="block text-sm">Corrected text
              <textarea dir={draft.script === "fas" ? "rtl" : "ltr"} className="mt-1 w-full rounded border bg-transparent p-2" rows={4} maxLength={8000} value={draft.text} onChange={e => update({ text: e.target.value, status: "draft" })} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="rounded border px-3 py-2 disabled:opacity-40" disabled={!imageUrl || !draft.text.trim()} onClick={() => update({ status: "checked_against_image" })}>Mark compared with original</button>
              <button type="button" className="rounded border px-3 py-2" onClick={() => update({ status: "exclude" })}>Exclude non-text / noise</button>
              <button type="button" className="rounded border px-3 py-2" onClick={() => update({ status: "draft" })}>Needs review</button>
            </div>
            <p className="text-xs">Status: {draft.status.replaceAll("_", " ")} — not independent verification.</p>
          </div>
        </div>
        <button type="button" className="rounded border px-4 py-2" onClick={exportDraft}>Export private review JSON</button>
      </>}
    </section>
  );
}
