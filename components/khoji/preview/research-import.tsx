"use client";

import React, { useRef, useState } from "react";
import { Upload } from "lucide-react";
import type { ImportPreview } from "@/lib/knowledge/import/staging";

const List = ({ title, items, empty }: { title: string; items: string[]; empty?: string }) => (items.length || empty ? <section><h3>{title} ({items.length})</h3>{items.length ? <ul>{items.slice(0, 40).map((x, i) => <li key={i}>{x}</li>)}{items.length > 40 && <li>and {items.length - 40} more</li>}</ul> : <p>{empty}</p>}</section> : null);

export function ResearchImport() {
  const input = useRef<HTMLInputElement>(null), [preview, setPreview] = useState<ImportPreview | null>(null), [busy, setBusy] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [done, setDone] = useState<string | null>(null), [over, setOver] = useState(false), [sure, setSure] = useState(false);
  const call = async (init: RequestInit) => { const r = await fetch("/api/khoji/import", init), d = await r.json().catch(() => null); if (!d?.ok) throw new Error(d?.error ?? "That did not work. Check that the preview is still running."); return d; };
  const read = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    setError(null); setDone(null); setPreview(null); setSure(false); setBusy("Reading the files and checking them against your research…");
    const body = new FormData(); for (const f of files) body.append("files", f);
    try { setPreview((await call({ method: "POST", body })).preview); } catch (e) { setError((e as Error).message); } finally { setBusy(null); if (input.current) input.current.value = ""; }
  };
  const add = async () => { setBusy("Saving a checkpoint and adding the research…"); setError(null); try { const { result } = await call({ method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stagingId: preview!.stagingId, confirm: true }) }); setPreview(null); setDone(`Added. The library now holds ${result.documents} documents. The research as it was before is kept as ${result.checkpoint}.`); } catch (e) { setError((e as Error).message); } finally { setBusy(null); } };
  const cancel = async () => { const id = preview!.stagingId; setPreview(null); await call({ method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stagingId: id }) }).catch(() => {}); };
  const nothing = preview && !preview.newDocuments.length && !preview.updatedDocuments.length && !preview.storedOnly.length;
  return (
    <section>
      <p className="ks-lead">Add new Gemini research here: Markdown chapters, expansions, audits, correction and source registers, structured JSON, or a ZIP of them. You see what would change first. Your own decisions are never overwritten.</p>
      <div className="ks-drop" data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files); }}>
        <Upload aria-hidden="true" /><p>Drop files here, or</p><button type="button" className="ks-button ks-primary" disabled={Boolean(busy)} onClick={() => input.current?.click()}>Choose files</button><input ref={input} type="file" multiple accept=".md,.json,.zip" hidden onChange={(e) => read(e.target.files)} />
      </div>
      {busy && <p role="status">{busy}</p>}{error && <p className="ks-warning" role="alert">{error}</p>}{done && <p className="ks-done" role="status">{done} <a href="/khoji-preview/library">Open the library</a></p>}
      {preview && <div className="ks-importpreview">
        <h2>{nothing ? "Nothing new in these files" : "What would change"}</h2>
        <List title="Needs your attention" items={preview.errors} />
        <List title="New documents" items={preview.newDocuments.map((d) => `${d.title} (${d.filename}, ${d.words.toLocaleString("en-GB")} words)`)} empty="None" />
        <List title="Updated documents" items={preview.updatedDocuments.map((d) => `${d.title} (${d.wordsBefore.toLocaleString("en-GB")} words before, ${d.wordsAfter.toLocaleString("en-GB")} after)`)} empty="None" />
        <List title="Already in your library" items={preview.duplicateDocuments.map((d) => `${d.filename} is the same as ${d.sameAs}`)} />
        <List title="New people, places and other records" items={preview.newEntities.map((e) => e.label)} />
        <p>{preview.newRelationships} new connections, {preview.newClaims} new claims, {preview.newSources} new sources, {preview.newCorrections.length} new corrections{preview.changedCorrections.length > 0 && `, ${preview.changedCorrections.length} changed corrections`}.</p>
        <List title="Missing citations" items={preview.missingCitations} empty="None found" />
        <List title="References to check" items={preview.unresolvedReferences} empty="None found" />
        <List title="Kept, but not shown as chapters" items={preview.storedOnly} />
        {!nothing && <label className="ks-check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />I have read this and want to add the research as unpublished drafts</label>}
        <p className="ks-actions">{!nothing && <button type="button" className="ks-button ks-primary" disabled={!sure || Boolean(busy)} onClick={add}>Add to the library</button>}<button type="button" className="ks-button" onClick={cancel}>{nothing ? "Close" : "Cancel"}</button></p>
      </div>}
    </section>
  );
}
