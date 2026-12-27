"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import type { EditorialCorrection } from "@/lib/knowledge/schema";
import type { DocumentCard } from "@/lib/knowledge/views";

const DECISIONS = { proposed: "Waiting for you", accepted: "Accepted", rejected: "Rejected", needs_investigation: "More research needed", awaiting_verification: "Awaiting verification" } as const;
const PRIORITY = { P0: "Critical", P1: "High", P2: "Medium", P3: "Low" } as const;
const KIND = { error: "Confirmed error", question: "Open question", improvement: "Suggested improvement", confirmation: "Checked, nothing to change" } as const;
const EVIDENCE = { linked: "Evidence linked", partly: "Partly available", "not-available": "Evidence not available yet", "none-given": "No evidence link given" } as const;
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };
const Text = ({ children }: { children: string }) => <>{children.split(/([\u0A00-\u0A7F][\u0A00-\u0A7F\s।॥]*)/).map((t, i) => (/[\u0A00-\u0A7F]/.test(t) ? <span key={i} lang="pa">{t}</span> : t))}</>;

export function Corrections({ initial, documents, claims, chapter }: { initial: EditorialCorrection[]; documents: DocumentCard[]; claims: Record<string, string>; chapter: string | null }) {
  const [items, setItems] = useState(initial), [doc, setDoc] = useState(chapter ?? "all"), [decision, setDecision] = useState("all"), [priority, setPriority] = useState("all"), [query, setQuery] = useState(""), [open, setOpen] = useState<string | null>(null);
  const title = useMemo(() => new Map(documents.map((d) => [d.slug, d.title])), [documents]);
  const shown = items.filter((c) => (doc === "all" || c.documentSlug === doc) && (decision === "all" || (decision === "approval" ? c.awaitingHumanApproval && c.decision !== "accepted" : decision === "gurbani" ? c.touchesGurbani : decision === "mine" ? c.registerSlug === "founder" : c.decision === decision)) && (priority === "all" || c.priority === priority) && (!query.trim() || [c.id, ...c.auditIds, ...(c.groupIds ?? []), c.originalPassage, c.problem, c.proposedReplacement, c.section].some((f) => f?.toLowerCase().includes(query.trim().toLowerCase())))).sort((a, b) => a.priority.localeCompare(b.priority) || a.id.localeCompare(b.id));
  const count = (d: string) => items.filter((c) => c.decision === d && !c.partOf).length, chapters = Array.from(new Set(items.map((c) => c.documentSlug).filter((s): s is string => Boolean(s))));
  return (
    <section>
      <p className="ks-lead">{items.filter((c) => c.registerSlug !== "founder" && !c.partOf).length} corrections came with the audits{items.some((c) => c.groupIds) && `, in ${new Set(items.flatMap((c) => c.groupIds ?? [])).size} groups`}, and {items.filter((c) => c.registerSlug === "founder").length || "none"} {items.filter((c) => c.registerSlug === "founder").length === 1 ? "is your own edit" : "are your own edits"}. {count("proposed")} wait for you, {count("accepted")} accepted, {count("rejected")} rejected, {count("needs_investigation") + count("awaiting_verification")} set aside. Accepting one never changes the original chapter.</p>
      <div className="ks-filters">
        <label className="ks-select"><span>Chapter</span><select value={doc} onChange={(e) => setDoc(e.target.value)}><option value="all">All chapters</option>{chapters.map((s) => <option key={s} value={s}>{title.get(s)}</option>)}</select></label>
        <label className="ks-select"><span>Decision</span><select value={decision} onChange={(e) => setDecision(e.target.value)}><option value="all">Any</option>{Object.entries(DECISIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}<option value="approval">Needs a person’s approval</option><option value="gurbani">Touches Gurbani</option><option value="mine">My own edits</option></select></label>
        <label className="ks-select"><span>Priority</span><select value={priority} onChange={(e) => setPriority(e.target.value)}><option value="all">Any</option>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="ks-select"><span>Search</span><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Words or an ID" /></label>
      </div>
      <p className="ks-meta" role="status">{shown.length} shown</p>
      <ul className="ks-corrections">{shown.map((c) => (
        <li key={c.id} data-open={open === c.id || undefined}>
          <button type="button" className="ks-correction-head" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
            <span className="ks-priority" data-p={c.priority}>{PRIORITY[c.priority]}</span>
            <span className="ks-correction-title"><Text>{c.problem ?? c.proposedReplacement ?? c.id}</Text></span>
            <small>{title.get(c.documentSlug ?? "") ?? "No chapter"}, {KIND[c.kind].toLowerCase()}{c.touchesGurbani && ", Gurbani"}{c.partOf && `, part of ${c.partOf}`}</small>
            <span className="ks-decision" data-d={c.decision}>{c.awaitingHumanApproval && c.decision === "proposed" ? "Needs a person’s approval" : DECISIONS[c.decision ?? "proposed"]}</span>
          </button>
          {open === c.id && <Correction c={c} chapterTitle={title.get(c.documentSlug ?? "") ?? null} claims={claims} onChange={(n) => setItems((l) => l.map((x) => (x.id === n.id ? n : x)))} />}
        </li>))}</ul>
      {!shown.length && <p className="ks-empty">No correction matches these choices.</p>}
    </section>
  );
}

function Correction({ c, chapterTitle, claims, onChange }: { c: EditorialCorrection; chapterTitle: string | null; claims: Record<string, string>; onChange: (c: EditorialCorrection) => void }) {
  const [text, setText] = useState(c.replacement ?? c.proposedReplacement ?? ""), [editing, setEditing] = useState(false), [note, setNote] = useState(""), [checked, setChecked] = useState(false), [place, setPlace] = useState(c.placeInText ?? c.replacementIsText), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [compare, setCompare] = useState<number | null>(null);
  const history = c.history ?? [], once = c.passages.length === 1 && c.passages[0].count === 1;
  const send = async (action: string, extra: object = {}) => {
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/khoji/corrections", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id, action, note: note.trim() || null, gurbaniChecked: checked, ...extra }) }), d = await r.json();
      if (!d.ok) { setError(d.error); return; }
      onChange(d.correction); setText(d.correction.replacement ?? ""); setEditing(false); setNote(""); setChecked(false);
    } catch { setError("This was not saved. Check that the preview is still running, then try again."); } finally { setBusy(false); }
  };
  const found = c.passages.map((p) => p.count);
  return (
    <div className="ks-correction">
      {c.proposalChanged && <p className="ks-warning">A newer import changed this proposal after your decision. Read it again.</p>}
      {c.awaitingHumanApproval && c.decision !== "accepted" && <p className="ks-warning">This corrects Gurbani or who it is by. A person must check it against Sri Guru Granth Sahib Ji before it is used. No audit or AI check counts as that approval.{c.documentSlug && <> <Link href={`/khoji-preview/research/${c.documentSlug}?version=staged`}>Read the corrected copy</Link></>}</p>}
      <div className="ks-compare">
        <div><h4>Original passage</h4>{c.originalPassage ? <blockquote><Text>{c.originalPassage}</Text></blockquote> : <p>The register does not quote a passage.</p>}{c.passages.length > 0 && <p className="ks-meta">{once ? "Found once in the chapter." : found.some((n) => n > 0) ? `Found ${found.reduce((a, b) => a + b, 0)} times, so it cannot be swapped by itself.` : "These exact words are not in the chapter; the register shortened or described them."}</p>}</div>
        <div><h4>{c.replacementIsText || c.placeInText ? "Proposed replacement" : "Proposed change"}</h4>{editing ? <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} aria-label="Replacement" /> : c.replacement ?? c.proposedReplacement ? <blockquote><Text>{(c.replacement ?? c.proposedReplacement)!}</Text></blockquote> : <p>No replacement was proposed. This is a question to answer.</p>}
          {editing && <label className="ks-check"><input type="checkbox" checked={place} onChange={(e) => setPlace(e.target.checked)} />These are the exact new words, so the reviewed copy may use them in place of the passage</label>}</div>
      </div>
      <dl className="ks-facts">
        <dt>Chapter</dt><dd>{c.documentSlug ? <Link href={`/khoji-preview/research/${c.documentSlug}${c.originalPassage && once ? `?find=${encodeURIComponent(c.passages[0].text.slice(0, 60))}` : ""}`}>{chapterTitle}</Link> : "Not given"}{c.section && `, ${c.section}`}</dd>
        {c.problem && <><dt>Problem</dt><dd><Text>{c.problem}</Text></dd></>}
        <dt>Evidence</dt><dd>{EVIDENCE[c.evidenceAvailability]}{c.evidence && <>. <Text>{c.evidence.replace(/https?:\/\/\S+/g, "").replace(/\(\s*[,;&\s]*\)/g, "").trim()}</Text></>}{c.evidenceUrls.length > 0 && <span className="ks-urls">{c.evidenceUrls.map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer">{host(u)}</a>)}</span>}</dd>
        {c.evidenceBarrier && <><dt>What is missing</dt><dd>{c.evidenceBarrier}</dd></>}{c.closureAction && <><dt>How to settle it</dt><dd>{c.closureAction}</dd></>}
        {c.registerSlug !== "founder" && <><dt>The audit says</dt><dd>{c.registerStatus ?? "No status given"}</dd></>}
        {c.consolidated && <><dt>Group</dt><dd>{c.consolidated.writtenGroup.replace("..", " to ")}. The list says: {c.consolidated.status.replace(/_/g, " ").toLowerCase()}</dd></>}
        {c.expansion && <><dt>Stands for</dt><dd>{c.expansion.reduce((s, g) => s + g.items.length, 0)} corrections in {c.expansion.length} groups, each with its own entry here:{c.expansion.map((g) => <p key={g.groupId}>{g.groupId}: {g.items.map((i) => i.id).join(", ")}</p>)}</dd></>}
        <dt>Claims</dt><dd>{c.claimIds.length ? c.claimIds.map((id) => <p key={id}>{claims[id] ?? id}</p>) : c.claimRefs.length ? `${c.claimRefs.join(", ")} (not in the claim list)` : "None named"}</dd>
        <dt>IDs</dt><dd>{[c.id, ...c.auditIds.filter((a) => a !== c.id), c.outstandingId].filter(Boolean).join(", ")}</dd>
      </dl>
      {c.touchesGurbani && c.decision !== "accepted" && <label className="ks-check ks-gurbani"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />I have checked this myself against Sri Guru Granth Sahib Ji, or the Vaaran where it quotes them. This is needed before you can accept it.</label>}
      <label className="ks-select ks-notefield"><span>Your note</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Needed when you reject or ask for more research" /></label>
      {error && <p className="ks-warning" role="alert">{error}</p>}
      <p className="ks-actions">
        {editing ? <><button type="button" className="ks-button ks-primary" disabled={busy} onClick={() => send("edit", { replacement: text, placeInText: place })}>Save replacement</button><button type="button" className="ks-button" onClick={() => { setEditing(false); setText(c.replacement ?? ""); }}>Cancel</button></> : <>
          <button type="button" className="ks-button ks-primary" disabled={busy || c.decision === "accepted" || (c.touchesGurbani && !checked) || !(c.replacement ?? c.proposedReplacement)} onClick={() => send("accept")}>Accept</button>
          <button type="button" className="ks-button" disabled={busy || c.decision === "rejected"} onClick={() => send("reject")}>Reject</button>
          <button type="button" className="ks-button" disabled={busy} onClick={() => setEditing(true)}>Edit replacement</button>
          <button type="button" className="ks-button" disabled={busy} onClick={() => send("investigate")}>Ask for more research</button>
          <button type="button" className="ks-button" disabled={busy || c.decision === "awaiting_verification"} onClick={() => send("await")}>Awaiting verification</button>
        </>}
      </p>
      {history.length > 0 && <details className="ks-details"><summary>Earlier versions ({history.length})</summary><ol className="ks-history">{history.map((h, i) => <li key={`${h.at}-${i}`}><p>{new Date(h.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}: {h.action === "accept" ? "accepted" : h.action === "reject" ? "rejected" : h.action === "edit" ? "replacement edited" : h.action === "restore" ? "earlier version restored" : h.action === "investigate" ? "more research asked for" : h.action === "await" ? "set to awaiting verification" : h.action}{h.note && `. “${h.note}”`}</p>
        <button type="button" className="ks-textbutton" onClick={() => setCompare(compare === i ? null : i)}>{compare === i ? "Close" : "Compare with now"}</button>{i < history.length - 1 && <button type="button" className="ks-textbutton" disabled={busy || (h.decision === "accepted" && c.touchesGurbani && !checked)} onClick={() => send("restore", { version: i })}>Restore this version</button>}
        {compare === i && <div className="ks-compare"><div><h4>Then: {DECISIONS[h.decision]}</h4><blockquote><Text>{h.replacement ?? "No replacement"}</Text></blockquote></div><div><h4>Now: {DECISIONS[c.decision ?? "proposed"]}</h4><blockquote><Text>{c.replacement ?? "No replacement"}</Text></blockquote></div></div>}</li>)}</ol></details>}
    </div>
  );
}
