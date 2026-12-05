"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { automationKinds, copyrightStatuses, type AutomationDraft } from "@/lib/automation-input";

type Draft = AutomationDraft & {
  id: string; state: string; revision: number; expired: boolean; origin: string;
  verifiedAt: string | null; createdAt: string; publishAt?: string;
};
type Credential = { id: string; label: string; expiresAt: string; revokedAt: string | null; lastUsedAt?: string };
type Queue = {
  items: Draft[]; next: string | null; enabled?: boolean; credentials?: Credential[];
  logs?: { id: string; action: string; actor: string; at: string; draftId?: string; duplicates?: number; created?: string[]; credentialId?: string }[];
};
const field = "w-full min-w-0 rounded-md border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-[var(--text-primary)]";
const button = "rounded-md border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 font-medium disabled:opacity-50";
const card = "min-w-0 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4";
const example = [
  "## Submission title", "- kind: news", "- sourceUrl: https://publisher.org/article",
  "- attribution: Publisher name", "- sourcePublishedAt: 2026-12-05", "- copyright: link_only", "", "Original summary.",
].join("\n");

async function request<T>(path = "", body?: object): Promise<T> {
  const token = await getFirebaseAuth()?.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in again to use Automation Centre.");
  const response = await fetch("/api/admin/automation" + path, {
    method: body ? "POST" : "GET", cache: "no-store", credentials: "omit",
    headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Automation Centre request failed.");
  return result as T;
}

function dateLabel(value: string | null | undefined) {
  if (!value) return "Not supplied";
  return value.length === 10 ? value : new Date(value).toLocaleString();
}

export function AutomationCentre({ founder }: { founder: boolean }) {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [view, setView] = useState("pending");
  const [selected, setSelected] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<AutomationDraft | null>(null);
  const [verified, setVerified] = useState(false);
  const [schedule, setSchedule] = useState("");
  const [report, setReport] = useState("");
  const [label, setLabel] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (cursor?: string) => {
    const params = new URLSearchParams({ view });
    if (cursor) params.set("cursor", cursor);
    const result = await request<Queue>("?" + params);
    setQueue(previous => cursor && previous
      ? { ...previous, items: [...previous.items, ...result.items], next: result.next } : result);
  }, [view]);

  useEffect(() => {
    void load().catch(err => setError(err.message));
  }, [load]);

  function choose(item: Draft | null) {
    setSelected(item);
    setDraft(item ? Object.fromEntries(
      (["kind", "title", "summary", "sourceUrl", "attribution", "sourcePublishedAt", "eventStartsAt", "eventEndsAt", "copyright"] as const)
        .map(key => [key, item[key]])
    ) as AutomationDraft : null);
    setVerified(false);
    setSchedule("");
  }

  async function run(body: object, message: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await request<{ token?: string; created?: string[]; duplicates?: number }>("", body);
      if (response.token) setToken(response.token);
      if (response.created) {
        setReport("");
        setNotice(response.created.length + " drafts added. " + (response.duplicates || 0) + " duplicates skipped.");
      } else setNotice(message);
      choose(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  function submitReview(action: string) {
    if (!selected) return;
    const body = { action, id: selected.id, revision: selected.revision };
    if (action === "edit") return run({ ...body, draft }, "Draft changes saved.");
    if (action === "schedule") {
      if (!schedule || !Number.isFinite(Date.parse(schedule))) return;
      return run({ ...body, sourceVerified: verified, publishAt: new Date(schedule).toISOString() }, "Publication scheduled.");
    }
    return run({ ...body, sourceVerified: verified }, action === "reject" ? "Submission rejected." : "Submission approved.");
  }

  const isDirty = Boolean(draft && selected && Object.keys(draft).some(key => draft[key as keyof AutomationDraft] !== selected[key as keyof AutomationDraft]));
  const canPublish = verified && !isDirty && !selected?.expired && draft?.copyright !== "unknown";
  const editable = selected?.state === "pending";
  const cancellable = selected?.state === "scheduled" && Date.parse(selected.publishAt || "") > Date.now();
  const textFields = [
    ["title", "Title"], ["sourceUrl", "Original source URL"], ["attribution", "Attribution"],
    ["sourcePublishedAt", "Source publication date (YYYY-MM-DD or ISO timestamp)"],
    ["eventStartsAt", "Event start (ISO timestamp with timezone)"], ["eventEndsAt", "Event end (ISO timestamp with timezone)"],
  ] as const;

  return (
    <section className="space-y-5 text-[var(--text-primary)]" aria-labelledby="automation-heading">
      <header>
        <h2 id="automation-heading" className="text-xl font-semibold">Automation Centre</h2>
        <p className="mt-1 text-sm">Review incoming reports, verify source links and schedule approved submissions for the News & Events page.</p>
      </header>
      {error && <p role="alert" className={card}>{error}</p>}
      {notice && <p role="status" className={card}>{notice}</p>}

      {founder && <section className={card + " space-y-3"}>
        <h3 className="font-semibold">Automation credentials</h3>
        <p className="text-sm">Agent submissions are {queue?.enabled ? "enabled" : "disabled"}. Credentials expire after 90 days and can only submit drafts.</p>
        <button className={button} disabled={busy || !queue} onClick={() => void run(
          { action: "set_enabled", enabled: !queue?.enabled }, queue?.enabled ? "Agent submissions disabled." : "Agent submissions enabled."
        )}>{queue?.enabled ? "Disable agent submissions" : "Enable agent submissions"}</button>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setToken("");
          void run({ action: "issue", label }, "Credential issued.");
        }}>
          <label className="min-w-0 max-w-full">Credential label
            <input className={field} value={label} onChange={e => setLabel(e.target.value)} maxLength={60} required />
          </label>
          <button className={button} disabled={busy}>Issue credential</button>
        </form>
        {token && <div className="space-y-2">
          <label className="block">Copy this credential into the agent’s secret store. It is shown once.
            <input className={field + " font-mono"} readOnly value={token} onFocus={e => e.currentTarget.select()} autoComplete="off" />
          </label>
          <button className={button} onClick={() => setToken("")}>Dismiss credential</button>
        </div>}
        <ul className="space-y-2">
          {queue?.credentials?.map(key => <li key={key.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="break-words">{key.label} · {key.revokedAt ? "Revoked" : "Expires " + dateLabel(key.expiresAt)}
              <span className="block font-mono text-xs">{key.id}</span>
              {key.lastUsedAt && " · Last used " + dateLabel(key.lastUsedAt)}</span>
            {!key.revokedAt && <button className={button} disabled={busy} onClick={() => {
              if (window.confirm("Revoke this credential immediately?")) void run({ action: "revoke", id: key.id }, "Credential revoked.");
            }}>Revoke {key.label}</button>}
          </li>)}
        </ul>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          const id = String(new FormData(event.currentTarget).get("credentialId")).trim();
          if (window.confirm("Revoke this credential immediately?")) void run({ action: "revoke", id }, "Credential revoked.");
        }}>
          <label>Revoke older credential by ID<input className={field} name="credentialId" pattern="[a-f0-9]{24}" required /></label>
          <button className={button} disabled={busy}>Revoke by ID</button>
        </form>
      </section>}

      <details className={card}>
        <summary className="cursor-pointer font-semibold">Import a Markdown or JSON report</summary>
        <form className="mt-3 space-y-2" onSubmit={e => {
          e.preventDefault();
          void run({ action: "import", report }, "Report imported.");
        }}>
          <label className="block">Paste report
            <textarea className={field + " min-h-40 font-mono"} placeholder={example} value={report}
              onChange={e => setReport(e.target.value)} maxLength={60_000} required />
          </label>
          <p className="text-sm">Import up to 10 items using the Markdown template or a JSON object with an items array. Each new item starts in review.</p>
          <button className={button} disabled={busy || !report.trim()}>Import drafts</button>
        </form>
      </details>

      <section className={card + " space-y-3"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Review queue</h3>
          <label>Show <select className={field + " w-auto"} value={view} onChange={e => {
            choose(null); setQueue(null); setView(e.target.value);
          }}><option value="pending">Pending review</option><option value="all">All submissions</option></select></label>
        </div>
        {!queue && !error && <p role="status">Loading submissions…</p>}
        {queue?.items.length === 0 && <p>No submissions in this view.</p>}
        <ul className="space-y-2">
          {queue?.items.map(item => <li key={item.id}>
            <button className={button + " w-full break-words text-left"} aria-expanded={selected?.id === item.id}
              onClick={() => choose(selected?.id === item.id ? null : item)}>
              <span className="block font-semibold">{item.title}</span>
              <span className="block text-sm">{item.kind} · {item.state === "scheduled" && Date.parse(item.publishAt || "") <= Date.now()
                ? "published" : item.state} · {item.origin}{item.expired && " · Expired event"}</span>
            </button>
          </li>)}
        </ul>
        {queue?.next && <button className={button} disabled={busy} onClick={async () => {
          setBusy(true);
          try { await load(queue.next!); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
        }}>Load older submissions</button>}
      </section>

      {selected && draft && <section className={card + " space-y-3"} aria-label="Submission details">
        <h3 className="break-words font-semibold">{selected.title}</h3>
        <p className="text-sm">Received {dateLabel(selected.createdAt)} · Source {selected.verifiedAt ? "verified " + dateLabel(selected.verifiedAt) : "unverified"}
          {selected.publishAt && " · Publication " + dateLabel(selected.publishAt)}{selected.expired && " · Expired event"}</p>
        <a className="block break-all underline" href={selected.sourceUrl} target="_blank" rel="noopener noreferrer">Open original source {selected.sourceUrl}</a>
        <fieldset disabled={busy || !editable} className="grid gap-3 sm:grid-cols-2">
          {textFields.map(([key, name]) => <label className="min-w-0" key={key}>{name}
            <input className={field} value={draft[key] || ""} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
          </label>)}
          <label>Category<select className={field} value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value as AutomationDraft["kind"] })}>
            {automationKinds.map(kind => <option key={kind}>{kind}</option>)}
          </select></label>
          <label>Copyright status<select className={field} value={draft.copyright} onChange={e => setDraft({ ...draft, copyright: e.target.value as AutomationDraft["copyright"] })}>
            {copyrightStatuses.map(status => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
          </select></label>
          <label className="sm:col-span-2">Summary<textarea className={field + " min-h-32"} value={draft.summary}
            maxLength={2400} onChange={e => setDraft({ ...draft, summary: e.target.value })} /></label>
        </fieldset>
        {editable && <div className="space-y-3">
          <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={verified} disabled={isDirty || busy}
            onChange={e => setVerified(e.target.checked)} />I opened the original source and verified its final URL, publisher, dates, content and copyright status.</label>
          <label className="block">Schedule in your local time<input className={field} type="datetime-local" value={schedule}
            onChange={e => setSchedule(e.target.value)} /></label>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={busy || !isDirty} onClick={() => void submitReview("edit")}>Save edits</button>
            <button className={button} disabled={busy || !canPublish} onClick={() => {
              if (window.confirm("Approve and publish this submission now?")) void submitReview("approve");
            }}>Approve and publish</button>
            <button className={button} disabled={busy || !canPublish || !schedule} onClick={() => void submitReview("schedule")}>Schedule publication</button>
          </div>
        </div>}
        {(editable || cancellable) && <button className={button} disabled={busy} onClick={() => {
          if (window.confirm("Reject this submission?")) void submitReview("reject");
        }}>{cancellable ? "Cancel scheduled publication" : "Reject submission"}</button>}
      </section>}

      <section className={card + " space-y-2"}>
        <h3 className="font-semibold">Recent activity</h3>
        {queue?.logs?.length === 0 && <p>No automation activity yet.</p>}
        <ul className="space-y-2 text-sm">
          {queue?.logs?.map(log => <li className="break-words" key={log.id}>
            {dateLabel(log.at)} · {log.action.replaceAll("_", " ")} · {log.actor}
            {log.credentialId && " · " + log.credentialId}
            {log.draftId && " · draft " + log.draftId}
            {log.created && " · " + log.created.length + " accepted, " + log.duplicates + " duplicates"}
          </li>)}
        </ul>
      </section>
    </section>
  );
}
