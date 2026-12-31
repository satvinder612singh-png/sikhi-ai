"use client";

import { useEffect, useState } from "react";

export function PublishedBookText({ workId, editionId, page }: { workId: string; editionId: string; page: number }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<{ key: string; text: string; message: string } | null>(null);
  const key = JSON.stringify([workId, editionId, page]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ work: workId, edition: editionId, page: String(page) });
    fetch("/api/library/ocr-pages?" + params, { signal: controller.signal, cache: "no-store" })
      .then(async res => {
        if (res.status === 404) return { key, text: "", message: "Verified text is not published for this page yet. The original remains the reading source." };
        if (!res.ok) throw new Error("Unable to load text.");
        const data = await res.json();
        if (data.status !== "verified" || typeof data.text !== "string" || data.page !== page) throw new Error("Invalid page text.");
        return { key, text: data.text, message: "" };
      })
      .then(value => { if (!controller.signal.aborted) setResult(value); })
      .catch(() => { if (!controller.signal.aborted) setResult({ key, text: "", message: "Text could not be loaded. Continue reading the original." }); });
    return () => controller.abort();
  }, [open, key, workId, editionId, page]);
  return <section className="shrink-0 border-b px-4 py-2">
    <button type="button" aria-expanded={open} className="text-sm font-semibold" onClick={() => setOpen(v => !v)}>{open ? "Hide" : "Show"} verified text · PDF page {page}</button>
    {open && <div className="max-h-[35vh] overflow-y-auto pt-2 text-sm" aria-live="polite">
      {result?.key !== key ? "Loading text…" : result.text ? <p dir="auto" className="whitespace-pre-wrap break-words">{result.text}</p> : result.message}
    </div>}
  </section>;
}
