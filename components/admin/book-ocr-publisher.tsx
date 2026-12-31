"use client";

import { useRef, useState } from "react";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { permitsEdition } from "@/lib/library-rights";
import type { PuratanEditionRecord } from "@/lib/puratan-library";
import ocrAssets from "@/lib/ocr-assets.json";
import { TESSERACT_ASSET_PATH, TESSERACT_SCRIPT_URL, TESSERACT_WORKER_URL, TESSERACT_CORE_PATH } from "@/lib/manuscript-digitisation";

type Engine = NonNullable<Window["Tesseract"]>;
let loadingEngine: Promise<Engine> | undefined;
function loadOcr(): Promise<Engine> {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (loadingEngine) return loadingEngine;
  loadingEngine = new Promise<Engine>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TESSERACT_SCRIPT_URL;
    script.integrity = ocrAssets.files["tesseract.min.js"];
    script.crossOrigin = "anonymous";
    script.onload = () => {
      if (window.Tesseract) resolve(window.Tesseract);
      else { script.remove(); reject(new Error("OCR engine unavailable.")); }
    };
    script.onerror = () => { script.remove(); reject(new Error("Could not load pinned OCR assets.")); };
    document.head.appendChild(script);
  }).catch(error => { loadingEngine = undefined; throw error; });
  return loadingEngine;
}
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export function BookOcrPublisher() {
  const [query, setQuery] = useState("");
  const [workId, setWorkId] = useState("");
  const [editions, setEditions] = useState<PuratanEditionRecord[]>([]);
  const [editionId, setEditionId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [preferEmbedded, setPreferEmbedded] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const cancel = useRef(false);
  const edition = editions.find(e => e.id === editionId);
  async function load() {
    setBusy(true); setWorkId(""); setEditions([]); setEditionId(""); setConfirmed(false); setMessage("");
    try {
      const res = await fetch("/api/library/" + encodeURIComponent(query.trim()), { headers: await getFreshAuthHeaders(), cache: "no-store" });
      const data = await res.json();
      if (!res.ok || data.work?.status !== "approved") throw new Error("Choose an approved catalogue entry.");
      const eligible = (data.work.editions as PuratanEditionRecord[]).filter(e => permitsEdition(e, "transcribe"));
      setWorkId(data.work.id); setEditions(eligible); setEditionId(eligible[0]?.id || "");
      if (!eligible.length) setMessage("No edition has current documented transcription permission.");
    } catch (e) { setMessage(e instanceof Error ? e.message : "Cannot load book."); }
    finally { setBusy(false); }
  }
  async function run() {
    if (!file || !edition || !workId || !confirmed || busy || !permitsEdition(edition, "transcribe")) return;
    setBusy(true); cancel.current = false; setMessage("Opening book…");
    let loadingTask: ReturnType<typeof import("pdfjs-dist")["getDocument"]> | undefined;
    let worker: Awaited<ReturnType<Engine["createWorker"]>> | undefined;
    let saved = 0;
    try {
      if (file.size > 100 * 1024 * 1024) throw new Error("This first batch processor supports PDFs up to 100 MB.");
      const bytes = await file.arrayBuffer();
      const sourceHash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).map(n => n.toString(16).padStart(2, "0")).join("");
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      loadingTask = pdfjs.getDocument({ data: new Uint8Array(bytes) });
      const pdf = await loadingTask.promise;
      if (pdf.numPages > 2000) throw new Error("This first batch processor supports up to 2,000 pages.");
      for (let page = 1; page <= pdf.numPages; page++) {
        if (cancel.current) break;
        setMessage("Processing page " + page + " of " + pdf.numPages + " (" + saved + " stored).");
        const p = await pdf.getPage(page);
        try {
          const content = preferEmbedded ? await p.getTextContent() : null;
          let text = content?.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("").trim() || "";
          let method = "embedded_text";
          if (!text || text.replace(/\s/g, "").length < 12 || text.includes("\uFFFD")) {
            if (!worker) {
              const engine = await loadOcr();
              worker = await engine.createWorker("pan", 1, {
                workerPath: new URL(TESSERACT_WORKER_URL, window.location.origin).href,
                corePath: new URL(TESSERACT_CORE_PATH, window.location.origin).href,
                langPath: new URL(TESSERACT_ASSET_PATH, window.location.origin).href,
              });
            }
            const base = p.getViewport({ scale: 1 });
            const scale = Math.min(3, Math.sqrt(12000000 / Math.max(1, base.width * base.height)));
            const viewport = p.getViewport({ scale });
            const canvas = document.createElement("canvas");
            canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
            try {
              const ctx = canvas.getContext("2d");
              if (!ctx) throw new Error("Canvas unavailable.");
              await p.render({ canvas, canvasContext: ctx, viewport }).promise;
              text = (await worker.recognize(canvas)).data?.text || "";
              method = "tesseract_pan";
            } finally { canvas.width = 0; canvas.height = 0; }
          }
          if (cancel.current) break;
          if (text.length > 30000) throw new Error("Page " + page + " exceeds text size limit.");
          for (let retry = 0; ; retry++) {
            const response = await fetch("/api/library/ocr-pages", {
              method: "POST", headers: { ...await getFreshAuthHeaders(), "Content-Type": "application/json" },
              body: JSON.stringify({ work_id: workId, edition_id: edition.id, source_url: edition.source_url, page, source_sha256: sourceHash, text, method }),
            });
            if (response.status === 429 && retry === 0) {
              for (let i = 0; i < 60 && !cancel.current; i++) await pause(1000);
              if (cancel.current) break;
              continue;
            }
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || "Could not store page " + page);
            saved++;
            break;
          }
        } finally { p.cleanup(); }
      }
      setMessage((cancel.current ? "Stopped. " : "Book processing finished. ") + saved + " page(s) saved to the edition as unverified machine text; no reports to export. Originals and verified reader text are published separately.");
    } catch (e) { setMessage((e instanceof Error ? e.message : "Processing failed.") + " " + saved + " page(s) were stored before stopping."); }
    finally {
      await worker?.terminate().catch(() => {});
      await loadingTask?.destroy().catch(() => {});
      setBusy(false);
    }
  }

  return <section className="space-y-3 rounded-xl border p-4" aria-label="Whole book OCR">
    <h3 className="font-semibold">Book OCR — process an entire Granth</h3>
    <p className="text-sm opacity-80">Choose an approved book and its exact PDF. The processor extracts every page and saves it directly to the edition, without manual line selection or report exports. Embedded text may include multiple scripts; scanned-page OCR in this version is Gurmukhi only. Machine text is not published as scripture.</p>
    <label className="block text-sm">Catalogue work ID or slug
      <input className="block w-full rounded border bg-transparent p-2" value={query} disabled={busy} onChange={e => { setQuery(e.target.value); setWorkId(""); setEditions([]); setEditionId(""); setConfirmed(false); }} />
    </label>
    <button type="button" className="rounded border px-3 py-2" disabled={busy || !query.trim()} onClick={() => void load()}>Load approved book</button>
    {editions.length > 0 && <>
      <label className="block text-sm">Edition
        <select className="block w-full rounded border bg-transparent p-2" disabled={busy} value={editionId} onChange={e => { setEditionId(e.target.value); setConfirmed(false); }}>
          {editions.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
        </select>
      </label>
      <p className="break-all text-xs">{edition?.source_url}</p>
      <label className="block text-sm">Exact edition PDF
        <input type="file" accept=".pdf,application/pdf" disabled={busy} onChange={e => { setFile(e.target.files?.[0] || null); setConfirmed(false); }} />
      </label>
      <label className="block text-sm"><input type="checkbox" checked={preferEmbedded} disabled={busy} onChange={e => setPreferEmbedded(e.target.checked)} /> Extract embedded text where available; otherwise run Gurmukhi OCR.</label>
      <label className="block text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} /> This PDF is the exact edition selected above and I am authorised to process its text.</label>
      <button type="button" className="rounded border px-3 py-2 disabled:opacity-40" disabled={busy || !file || !confirmed} onClick={() => void run()}>Process entire book</button>
      {busy && <button type="button" className="ml-2 rounded border px-3 py-2" onClick={() => { cancel.current = true; }}>Stop after current page</button>}
    </>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
