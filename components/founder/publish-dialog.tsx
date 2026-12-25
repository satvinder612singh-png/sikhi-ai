"use client";

import { useEffect, useRef, useState } from "react";
import { MODES, needsReason, readerLabel, VERIFICATIONS, type ArticleFields, type Check, type PublicationMode, type Verification } from "@/lib/founder/article-types";
import { founder, FounderError, messageOf } from "./client";

type Props = {
  id: string; fields: ArticleFields; live: boolean;
  /** Saves everything first, and returns the saved state's number. */
  onSave: (change?: Partial<ArticleFields>) => Promise<number>;
  onDone: (data: unknown) => void; onClose: () => void; onExcerpt: () => void;
};
const LEVEL = { stop: "Needed before publishing", override: "Needs your decision", warn: "Good to know" } as const;

export function PublishDialog({ id, fields, live, onSave, onDone, onClose, onExcerpt }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [checks, setChecks] = useState<Check[] | null>(null), [confirmed, setConfirmed] = useState(false), [reason, setReason] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false);
  const { mode, verification } = fields;
  useEffect(() => { dialog.current?.showModal(); }, []);
  // Every change here is saved first, so the checks always describe what would be published.
  const look = useRef(0);
  const check = async (change: Partial<ArticleFields> = {}) => {
    const turn = ++look.current;
    setChecks(null); setConfirmed(false); setProblem("");
    try { await onSave(change); const data = await founder<{ checks: Check[] }>(`articles/${id}?checks=1`); if (turn === look.current) setChecks(data.checks); }
    catch (error) { if (turn === look.current) setProblem(messageOf(error)); }
  };
  // Only the first look happens by itself. Later ones follow a choice.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void check(); }, []);
  const stops = checks?.some((c) => c.level === "stop"), override = checks ? needsReason(checks) : false;
  const ready = checks && !stops && (!checks.length || confirmed) && (!override || reason.trim().length >= 10);
  const publish = async (e: React.FormEvent) => {
    e.preventDefault(); if (!ready || busy) return;
    setBusy(true); setProblem("");
    try { const rev = await onSave(); onDone(await founder(`articles/${id}`, { method: "POST", body: { action: "publish", rev, confirmed, reason } })); }
    catch (error) { const found = error instanceof FounderError ? (error.data.checks as Check[] | undefined) : undefined; if (found) setChecks(found); setProblem(messageOf(error)); }
    finally { setBusy(false); }
  };
  const label = readerLabel({ verification });
  return (
    <dialog ref={dialog} className="fa fa-dialog" aria-labelledby="publish-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <form onSubmit={(e) => void publish(e)}>
        <h2 id="publish-title">{live ? "Publish your changes" : "Publish this article"}</h2>
        <fieldset><legend>What readers get</legend>
          {(Object.keys(MODES) as PublicationMode[]).map((m) => <label key={m} className="fa-choice"><input type="radio" name="mode" checked={mode === m} onChange={() => void check({ mode: m })} /><span><b>{MODES[m].label}</b><small>{MODES[m].help}</small></span></label>)}
          {mode === "excerpt" && <button type="button" className="fa-link" onClick={onExcerpt}>Choose or edit the passages</button>}
        </fieldset>
        <fieldset><legend>How far it has been checked</legend>
          {(Object.keys(VERIFICATIONS) as Verification[]).map((v) => <label key={v} className="fa-choice"><input type="radio" name="verification" checked={verification === v} onChange={() => void check({ verification: v })} /><span><b>{VERIFICATIONS[v].label}</b><small>{VERIFICATIONS[v].help}</small></span></label>)}
          <p className="fa-quiet">Readers will see <b>“{label.label}”</b> on the article and in lists. “Independently reviewed” appears only after someone else reviews it.</p>
        </fieldset>
        <section aria-live="polite">
          {checks === null && !problem && <p role="status">Checking the article…</p>}
          {checks && !checks.length && <p className="fa-good">Everything needed is in place.</p>}
          {checks && checks.length > 0 && (["stop", "override", "warn"] as const).map((level) => { const list = checks.filter((c) => c.level === level); return list.length ? <div key={level} className="fa-checks" data-level={level}><h3>{LEVEL[level]}</h3><ul>{list.map((c) => <li key={c.code}>{c.text}{c.details && <details><summary>Show {c.details.length === 1 ? "it" : `all ${c.details.length}`}</summary><ul>{c.details.map((d, i) => <li key={i}>{d}</li>)}</ul></details>}</li>)}</ul></div> : null; })}
          {checks && checks.length > 0 && !stops && <>
            {override && <label className="fa-field">Why are you publishing it now?<textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: released for comment while the sources are being checked" /><small>Kept in the private record with your name and today’s date. Readers do not see it.</small></label>}
            <label className="fa-tick"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /><span>{override ? "I have read these points and choose to publish as Founder." : "I have read these points."}</span></label>
          </>}
        </section>
        {problem && <p role="alert" className="fa-problem">{problem}</p>}
        <div className="fa-row fa-end"><button type="button" onClick={onClose}>Not now</button><button type="submit" className="fa-primary" disabled={!ready || busy}>{busy ? "Publishing…" : live ? "Publish changes" : "Publish"}</button></div>
      </form>
    </dialog>
  );
}
