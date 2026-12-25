"use client";

import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { adminRequest } from "@/lib/admin-fetch";
import { LearningForm, NewLearningItem } from "@/components/founder/learning-form";
import type { LearningItem, LearningKind } from "@/lib/learning-content";

type Pathway = { id: string; title: string; steps: string[]; published: boolean };
type Report = { rows: { row: number; id: string; ok: boolean; errors: string[] }[]; duplicates: { a: string; b: string; score: number }[]; errors: string[]; items: number; pathways: number; existingPathways?: { id: string; title: string }[]; skippedPathways?: { id: string; reason: string }[]; pathwaysInFile?: number };
type Filter = "all" | "unverified" | "in_review" | "approved" | "rejected" | "recycled";

const card = { borderColor: "var(--card-border)", background: "var(--card-bg)" } as const;
const btn = "rounded-lg border px-3 py-1.5 text-sm transition-colors hover:bg-[var(--card-hover)] focus-visible:outline focus-visible:outline-2 disabled:opacity-50";

/** Quiz questions, flashcards and pathways. Part of Admin, and also a page of its own. */
export function LearningPanel({ embedded = false }: { embedded?: boolean }) {
  const Frame = embedded ? "section" : "main";
  const [items, setItems] = useState<LearningItem[]>([]);
  const [pathways, setPathways] = useState<Pathway[]>([]);
  const [filter, setFilter] = useState<Filter>("unverified");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [file, setFile] = useState<{ name: string; format: "json" | "csv"; content: string } | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [updateIds, setUpdateIds] = useState<string[]>([]);
  const [partialOk, setPartialOk] = useState(false);
  const [form, setForm] = useState<LearningItem | LearningKind | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await adminRequest<{ items: LearningItem[]; pathways: Pathway[] }>("/api/learning?mode=admin");
      setItems(r.items);
      setPathways(r.pathways);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not load.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  // “Edit in Learning questions” on the website opens that item here.
  useEffect(() => { const id = new URLSearchParams(window.location.search).get("record"); if (id) { setFilter("all"); setQ(id); setOpen(id); } }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((i) => (filter === "recycled" ? Boolean(i.deletedAt) : !i.deletedAt && (filter === "all" || i.verification.status === filter)))
      .filter((i) => !needle || `${i.id} ${i.category} ${i.question ?? i.front ?? i.title ?? ""}`.toLowerCase().includes(needle))
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [items, filter, q]);

  async function act(body: Record<string, unknown>, ok = "Saved.") {
    setBusy(true);
    try {
      await adminRequest("/api/learning", body);
      setMsg(ok);
      await load();
      return true;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  /** Saves the form. A new item goes through the same checks as an imported file. */
  async function saveForm(values: Record<string, unknown>) {
    if (!form) return;
    if (typeof form !== "string") {
      if (!Object.keys(values).length || (await act({ action: "edit", id: form.id, expectedRev: form.rev ?? 0, patch: values }, "Saved for review. Approve it when you have checked its sources."))) setForm(null);
      return;
    }
    const id = `${form}-${Date.now().toString(36)}`;
    setBusy(true);
    try {
      const r = await adminRequest<{ imported?: number; skipped?: { errors?: string[] }[] }>("/api/learning", { action: "import_commit", format: "json", content: JSON.stringify([{ id, kind: form, ...values, verification: { status: "unverified" }, published: false }]) });
      if (!r.imported) throw new Error(r.skipped?.[0]?.errors?.join(" ") || "It could not be saved.");
      setMsg("Saved for review. Approve it when you have checked its sources.");
      setForm(null); setFilter("unverified"); setQ(""); setOpen(id);
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(false);
    }
  }

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setReport(null);
    if (!f) return setFile(null);
    const format = f.name.toLowerCase().endsWith(".csv") ? "csv" : "json";
    setFile({ name: f.name, format, content: await f.text() });
  }

  const partial = !!report && (report.rows.some((r) => !r.ok) || (report.skippedPathways?.length ?? 0) > 0);

  async function runImport(commit: boolean) {
    if (!file) return;
    setBusy(true);
    try {
      const r = await adminRequest<{ report?: Report; imported?: number; skipped?: unknown[]; pathways?: number }>("/api/learning", {
        action: commit ? "import_commit" : "import_preview", format: file.format, content: file.content,
        ...(commit ? { updatePathways: updateIds } : {}),
      });
      if (commit) {
        const leftOut = report?.skippedPathways?.length ?? 0;
        setMsg(`Imported ${r.imported ?? 0} item(s) and ${r.pathways ?? 0} pathway(s) as unverified. ${r.skipped?.length ?? 0} row(s)${leftOut ? ` and ${leftOut} pathway(s)` : ""} left out; fix them in the file and import it again (rows already imported are skipped safely).`);
        setPartialOk(false);
        setReport(null);
        setUpdateIds([]);
        setFile(null);
        await load();
      } else { setReport(r.report ?? null); setPartialOk(false); }
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of items) { const k = i.deletedAt ? "recycled" : i.verification.status; c[k] = (c[k] ?? 0) + 1; }
    return c;
  }, [items]);

  return (
    <Frame className={embedded ? "" : "mx-auto max-w-5xl px-4 py-8"} style={{ color: "var(--text-primary)" }}>
      {!embedded && <p className="text-sm"><Link href="/admin" className="underline">← Admin</Link></p>}
      <h1 className="mt-2 text-2xl font-semibold">Learning questions</h1>
      <p className="mt-1 text-sm" style={{ color: "var(--theme-text-muted)" }}>
        Write or import quiz questions, flashcards and lessons, check each source, then approve. Nothing goes live until you approve it. Gurbani quotations must each be verified by you first.
      </p>
      <p role="status" aria-live="polite" className="mt-3 min-h-5 text-sm">{msg}</p>

      <section aria-labelledby="imp" className="mt-4 rounded-2xl border p-4" style={card}>
        <h2 id="imp" className="font-semibold">Bulk import (JSON or CSV)</h2>
        <p className="mt-1 text-sm" style={{ color: "var(--theme-text-muted)" }}>Format guide: docs/LEARNING_IMPORT_FORMAT.md. Preview first; nothing is saved until you import.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input type="file" accept=".json,.csv,application/json,text/csv" onChange={pick} aria-label="Choose import file" />
          <button className={btn} disabled={!file || busy} onClick={() => runImport(false)}>Preview</button>
          <button className={btn} disabled={!file || busy || !report || report.rows.every((r) => !r.ok) || (partial && !partialOk)} onClick={() => runImport(true)}>{partial ? "Import valid rows only" : "Import all rows"}</button>
        </div>
        {report && (
          <div className="mt-3 text-sm">
            <p>{report.rows.filter((r) => r.ok).length} of {report.rows.length} rows are ready; {report.pathways} of {report.pathwaysInFile ?? report.pathways} pathways are ready.</p>
            {partial && (
              <div className="mt-2 rounded-lg border p-3" style={{ borderColor: "#b45309", background: "rgba(180,83,9,0.06)" }}>
                <p className="font-semibold">This would be a partial import.</p>
                <p className="mt-1">{report.rows.filter((r) => !r.ok).length} row(s) have problems and will be left out{(report.skippedPathways?.length ?? 0) > 0 ? `, and ${report.skippedPathways!.length} pathway(s) will be left out with them` : ""}. Everything imported stays unverified and unpublished.</p>
                {(report.skippedPathways?.length ?? 0) > 0 && (
                  <ul className="mt-1 list-disc pl-5">{report.skippedPathways!.map((p) => <li key={p.id}><strong>{p.id}</strong>: {p.reason}</li>)}</ul>
                )}
                <label className="mt-2 flex items-center gap-2">
                  <input type="checkbox" checked={partialOk} onChange={(e) => setPartialOk(e.target.checked)} />
                  I understand only the ready rows and pathways will be imported.
                </label>
              </div>
            )}
            {report.errors.filter((e) => !e.startsWith("pathway ")).map((e, i) => <p key={i} className="text-red-700">{e}</p>)}
            {report.existingPathways && report.existingPathways.length > 0 && (
              <fieldset className="mt-2 rounded-lg border p-2" style={{ borderColor: "var(--card-border)" }}>
                <legend className="px-1">These pathways already exist and will be left unchanged unless you tick them</legend>
                {report.existingPathways.map((p) => (
                  <label key={p.id} className="flex items-center gap-2">
                    <input type="checkbox" checked={updateIds.includes(p.id)} onChange={(e) => setUpdateIds(e.target.checked ? [...updateIds, p.id] : updateIds.filter((x) => x !== p.id))} />
                    Replace the content of “{p.title}” ({p.id}); its published state is kept
                  </label>
                ))}
              </fieldset>
            )}
            {report.duplicates.length > 0 && <p>Possible duplicates: {report.duplicates.map((d) => `${d.a} ≈ ${d.b}`).join("; ")}</p>}
            <ul className="mt-2 max-h-56 overflow-auto">
              {report.rows.filter((r) => !r.ok).map((r) => <li key={r.row}><strong>Row {r.row}</strong> {r.id}: {r.errors.join(" ")}</li>)}
            </ul>
          </div>
        )}
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter by review status">
        {(["unverified", "in_review", "approved", "rejected", "all", "recycled"] as Filter[]).map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)} className={`${btn} ${filter === f ? "font-semibold" : ""}`} style={filter === f ? { background: "var(--bg-tertiary)" } : undefined}>
            {f.replace("_", " ")}{f !== "all" && counts[f] ? ` (${counts[f]})` : ""}
          </button>
        ))}
        <NewLearningItem onPick={setForm} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search items" className="ml-auto rounded-lg border px-3 py-1.5 text-sm" style={{ borderColor: "var(--card-border)", background: "transparent" }} />
      </div>

      <ul className="mt-3 space-y-2">
        {shown.length === 0 && <li className="text-sm">Nothing here.</li>}
        {shown.map((i) => (
          <li key={i.id} className="rounded-xl border p-3" style={card}>
            <button className="flex w-full items-center gap-3 text-left" aria-expanded={open === i.id} onClick={() => setOpen(open === i.id ? null : i.id)}>
              <span className="rounded-full px-2 py-0.5 text-xs" style={{ background: "var(--bg-tertiary)" }}>{i.kind}</span>
              <span className="min-w-0 flex-1 truncate">{i.question ?? i.front ?? i.title}</span>
              <span className="text-xs">{i.published ? "live" : i.verification.status}{i.publishAt ? ` · from ${i.publishAt.slice(0, 10)}` : ""}</span>
            </button>
            {open === i.id && <Detail item={i} busy={busy} act={act} onEdit={() => setForm(i)} />}
          </li>
        ))}
      </ul>

      <h2 className="mt-8 font-semibold">Pathways</h2>
      <ul className="mt-2 space-y-2">
        {pathways.length === 0 && <li className="text-sm">No pathways imported.</li>}
        {pathways.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3" style={card}>
            <span className="flex-1 font-medium">{p.title} <span className="text-xs font-normal">({p.steps.length} steps)</span></span>
            <span className="text-xs">{p.published ? "published" : "draft"}</span>
            <button className={btn} disabled={busy} onClick={() => act({ action: p.published ? "pathway_unpublish" : "pathway_publish", id: p.id })}>{p.published ? "Unpublish" : "Publish"}</button>
          </li>
        ))}
      </ul>
      {form && <LearningForm key={typeof form === "string" ? form : form.id} item={form} onSave={(values) => void saveForm(values)} onClose={() => setForm(null)} />}
    </Frame>
  );
}

function Detail({ item, busy, act, onEdit }: { item: LearningItem; busy: boolean; act: (b: Record<string, unknown>, ok?: string) => Promise<unknown>; onEdit: () => void }) {
  const [when, setWhen] = useState(item.publishAt?.slice(0, 16) ?? "");
  const recycled = Boolean(item.deletedAt);
  const id = item.id;
  // Every change says which revision it was based on; the server refuses stale ones.
  const actRev = (b: Record<string, unknown>, ok?: string) => act({ expectedRev: item.rev ?? 0, ...b }, ok);
  const unverifiedQuotes = item.gurbaniQuotes?.some((q) => !q.verifiedBy) ?? false;
  return (
    <div className="mt-3 space-y-3 border-t pt-3 text-sm" style={{ borderColor: "var(--card-border)" }}>
      <p className="font-mono text-xs">{id} · {item.category} · {item.difficulty} · {item.language}</p>
      {item.options && (
        <ol className="list-decimal pl-5">
          {item.options.map((o, n) => <li key={n} className={n === item.correctIndex ? "font-semibold" : ""}>{o}{n === item.correctIndex ? " ✓" : ""}</li>)}
        </ol>
      )}
      {item.back && <p><strong>Back:</strong> {item.back}</p>}
      {item.body && <p className="whitespace-pre-line">{item.body}</p>}
      {item.explanation && <p><strong>Explanation:</strong> {item.explanation}</p>}
      <div>
        <p className="font-semibold">Sources to check</p>
        <ul className="list-disc pl-5">
          {item.sources.map((s, n) => (
            <li key={n}><a href={s.url} target="_blank" rel="noopener noreferrer" className="underline">{s.title}</a> (accessed {s.accessed}) — supports: {s.supports}</li>
          ))}
        </ul>
      </div>
      {item.perspectives?.map((p, n) => <p key={n}><strong>Sources differ:</strong> {p.view}</p>)}
      {item.verification.notes && <p><strong>Notes:</strong> {item.verification.notes}</p>}
      {item.gurbaniQuotes?.map((qt, n) => (
        <div key={n} className="rounded-lg border p-2" style={{ borderColor: "var(--card-border)" }}>
          <p lang="pa" className="text-base">{qt.text}</p>
          <p className="text-xs">{qt.reference} · {qt.sourceTitle} · licence: {qt.licence} · <a className="underline" href={qt.sourceUrl} target="_blank" rel="noopener noreferrer">open source</a></p>
          {qt.verifiedBy ? <p className="text-xs">Verified by {qt.verifiedBy}</p> : (
            <button className={`${btn} mt-1`} disabled={busy} onClick={() => actRev({ action: "verify_quote", id, index: n }, "Quotation marked verified by you.")}>I checked this against the source</button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {!recycled && (
          <>
            <button className={btn} disabled={busy} onClick={onEdit}>Edit</button>
            <button className={btn} disabled={busy || unverifiedQuotes} title={unverifiedQuotes ? "Verify every quotation first" : undefined} onClick={() => actRev({ action: "approve", id }, "Approved and published.")}>Approve &amp; publish</button>
            <button className={btn} disabled={busy} onClick={() => actRev({ action: "set_review", id, status: "in_review" })}>Mark in review</button>
            <button className={btn} disabled={busy} onClick={() => { const n = window.prompt("Reason for rejecting (shown only to you):") ; if (n !== null) void actRev({ action: "set_review", id, status: "rejected", notes: n }); }}>Reject</button>
            {item.published && <button className={btn} disabled={busy} onClick={() => actRev({ action: "unpublish", id })}>Unpublish</button>}
            <label className="flex items-center gap-1">Go live at
              <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="rounded border px-1 py-0.5" style={{ borderColor: "var(--card-border)", background: "transparent" }} />
            </label>
            <button className={btn} disabled={busy} onClick={() => actRev({ action: "schedule", id, publishAt: when ? new Date(when).toISOString() : "" })}>Set time</button>
            <button className={btn} disabled={busy} onClick={() => actRev({ action: "recycle", id }, "Moved to recycle.")}>Recycle</button>
          </>
        )}
        {recycled && (
          <>
            <button className={btn} disabled={busy} onClick={() => actRev({ action: "restore", id }, "Restored for review (not live).")}>Restore</button>
            <button className={`${btn} text-red-700`} disabled={busy} onClick={() => { if (window.prompt("Type DELETE-FOREVER to confirm.") === "DELETE-FOREVER") void actRev({ action: "purge", id, confirm: "DELETE-FOREVER" }, "Deleted."); }}>Delete forever</button>
          </>
        )}
      </div>
    </div>
  );
}
