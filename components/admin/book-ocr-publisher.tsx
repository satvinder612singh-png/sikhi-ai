"use client";

import { useEffect, useRef, useState } from "react";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { permitsEdition } from "@/lib/library-rights";
import type { PuratanEditionRecord, PuratanLibraryWorkRecord } from "@/lib/puratan-library";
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
  const [catalogWorks, setCatalogWorks] = useState<PuratanLibraryWorkRecord[]>([]);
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

  useEffect(() => {
    let active = true;
    fetch("/api/library?transcriptionPermitted=true", { cache: "no-store" })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!active || !Array.isArray(data?.works)) return;
        setCatalogWorks(data.works as PuratanLibraryWorkRecord[]);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  async function load(targetId?: string) {
    const idToLoad = (targetId ?? query).trim();
    if (!idToLoad) return;
    setBusy(true); setWorkId(""); setEditions([]); setEditionId(""); setConfirmed(false); setMessage("");
    try {
      const res = await fetch("/api/library/" + encodeURIComponent(idToLoad), { headers: await getFreshAuthHeaders(), cache: "no-store" });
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
            if (response.status === 429 && retry < 3) {
              for (let i = 0; i < 60 && !cancel.current; i++) await pause(1000);
              if (cancel.current) break;
              continue;
            }
            const data = await response.json();
            if (response.status === 409 && typeof data?.error === "string" && data.error.toLowerCase().includes("verified text cannot be overwritten")) {
              break;
            }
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
    {catalogWorks.length > 0 && (
      <label className="block text-sm">Select transcription-permitted book
        <select
          className="block w-full rounded border bg-transparent p-2"
          disabled={busy}
          value={catalogWorks.some(w => w.id === query) ? query : ""}
          onChange={e => {
            const val = e.target.value;
            setQuery(val);
            if (val) void load(val);
          }}
        >
          <option value="">-- Choose an approved book --</option>
          {catalogWorks.map(w => (
            <option key={w.id} value={w.id}>{w.title_english} ({w.id})</option>
          ))}
        </select>
      </label>
    )}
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

export function BookOcrVerificationPanel() {
  const [workId, setWorkId] = useState("");
  const [editionId, setEditionId] = useState("");
  const [page, setPage] = useState("1");
  const [sourceSha, setSourceSha] = useState("");
  const [candidateSha, setCandidateSha] = useState("");
  const [candidateStatus, setCandidateStatus] = useState("");
  const [text, setText] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  async function loadCandidate() {
    if (!workId.trim() || !editionId.trim()) return;
    setBusy(true); setStatusMsg(""); setConfirmed(false);
    try {
      const qs = new URLSearchParams({
        work: workId.trim(),
        edition: editionId.trim(),
        page: String(Math.max(1, Number(page) || 1)),
        editorial: "1",
      });
      const res = await fetch("/api/library/ocr-pages?" + qs, { headers: await getFreshAuthHeaders(), cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to load OCR candidate.");
      setCandidateStatus(String(data.status || ""));
      setSourceSha(String(data.source_sha256 || ""));
      setCandidateSha(String(data.candidate_sha256 || ""));
      setText(String(data.candidate_text || data.text || ""));
      setStatusMsg(`Loaded page ${data.page} (${data.status}).`);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Failed to load OCR candidate.");
    } finally {
      setBusy(false);
    }
  }

  async function publishVerified() {
    if (!confirmed || !sourceSha || !candidateSha || !text.trim()) return;
    setBusy(true); setStatusMsg("");
    try {
      const res = await fetch("/api/library/ocr-pages", {
        method: "PATCH",
        headers: { ...await getFreshAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          work_id: workId.trim(),
          edition_id: editionId.trim(),
          page: Math.max(1, Number(page) || 1),
          source_sha256: sourceSha,
          candidate_sha256: candidateSha,
          verified_text: text,
          confirm_source_and_publication_rights: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification failed.");
      setCandidateStatus("verified");
      setStatusMsg(`Page ${data.page} verified and published to reader.`);
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function publishAllUnverified() {
    if (!confirmed || !workId.trim() || !editionId.trim()) return;
    setBusy(true); setStatusMsg("Publishing verified OCR edition in batches…");
    let totalPublished = 0;
    try {
      while (true) {
        const res = await fetch("/api/library/ocr-pages", {
          method: "PATCH",
          headers: { ...await getFreshAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "publish_edition",
            work_id: workId.trim(),
            edition_id: editionId.trim(),
            confirm_source_and_publication_rights: true,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Batch verification failed.");
        totalPublished += Number(data.verified_count || 0);
        const remaining = Number(data.remaining_unverified || 0);
        setStatusMsg(`Published ${totalPublished} page(s); ${remaining} remaining.`);
        if (remaining <= 0 || Number(data.verified_count || 0) === 0) break;
      }
      if (totalPublished === 0) {
        setStatusMsg("No unverified OCR pages remained for this edition.");
      } else {
        setStatusMsg(`Edition verification complete: ${totalPublished} page(s) published to the reader.`);
      }
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : "Batch verification failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4" aria-label="Independent OCR page verification">
      <h3 className="font-semibold">Independent OCR Verification</h3>
      <p className="text-xs opacity-80">Compare machine-extracted candidate text against the original PDF page, or batch-publish all unverified pages for an authorised edition.</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input className="rounded border bg-transparent p-2 text-xs" placeholder="Work ID" value={workId} onChange={e => setWorkId(e.target.value)} />
        <input className="rounded border bg-transparent p-2 text-xs" placeholder="Edition ID" value={editionId} onChange={e => setEditionId(e.target.value)} />
        <input className="rounded border bg-transparent p-2 text-xs" type="number" min={1} placeholder="Page" value={page} onChange={e => setPage(e.target.value)} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="rounded border px-3 py-1.5 text-xs" disabled={busy || !workId.trim() || !editionId.trim()} onClick={() => void loadCandidate()}>
          Load candidate page
        </button>
        <button type="button" className="rounded border px-3 py-1.5 text-xs disabled:opacity-40" disabled={busy || !confirmed || !workId.trim() || !editionId.trim()} onClick={() => void publishAllUnverified()}>
          Verify &amp; Publish All Edition Pages
        </button>
      </div>
      <label className="block text-xs">
        <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> I compared this edition against the original source and confirm publication rights apply.
      </label>
      {candidateSha && (
        <div className="space-y-2">
          <p className="text-[11px] opacity-75">
            {candidateStatus === "verified"
              ? "Independently verified text — published to reader"
              : "Machine-generated OCR candidate — not yet verified as authentic scripture"}{" "}
            • Source SHA-256: {sourceSha.slice(0, 12)}…
          </p>
          <textarea className="w-full min-h-[140px] rounded border bg-transparent p-2 text-xs" value={text} onChange={e => setText(e.target.value)} />
          <button type="button" className="rounded border px-3 py-1.5 text-xs disabled:opacity-40" disabled={busy || !confirmed || candidateStatus !== "unverified_ocr"} onClick={() => void publishVerified()}>
            Verify &amp; Publish Single Page
          </button>
        </div>
      )}
      {statusMsg && <p role="status" className="text-xs">{statusMsg}</p>}
    </section>
  );
}
