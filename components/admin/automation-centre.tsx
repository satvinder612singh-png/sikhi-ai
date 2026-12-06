"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { automationKinds, copyrightStatuses, machineOrigins, type AutomationDraft, type AutomationLimits } from "@/lib/automation-input";
import { publisherCategories } from "@/lib/feed-collector-config";
import { feedPermissionFields, type FeedPermissions, type FeedMaterial } from "@/lib/feed-permissions";

type Draft = AutomationDraft & {
  id: string; state: string; revision: number; expired: boolean; origin: string;
  verifiedAt: string | null; createdAt: string; publishAt?: string;
  provenance?: { originalSourceUrl: string; originalAttribution: string; reuse: string; rightsUrl: string | null };
  sourceRequest?: { kind: "correction" | "removal"; reason: string; requestedAt: string };
  permissionUnavailable?: boolean;
  feedMaterial?: FeedMaterial;
};
type Publisher = {
  id: string; name: string; host: string; feedUrl: string | null; rightsUrl: string | null; ownerUid: string | null; reuse: string; enabled: boolean;
  collectFeed?: boolean; publisherCategory?: string; feedKind?: string;
  feedPermissions?: FeedPermissions | null;
  feedHealth?: { url: string; checkedAt: string; status: string; accepted: number; duplicates: number; skipped: number; message: string };
};
type Credential = { id: string; label: string; origin?: string; expiresAt: string; revokedAt: string | null; lastUsedAt?: string };
type Queue = {
  items: Draft[]; next: string | null; enabled?: boolean; credentials?: Credential[];
  scheduledPublishingEnabled?: boolean;
  publishers?: Publisher[]; limits?: AutomationLimits;
  feedCollection?: { enabled: boolean; scheduled: boolean; dailyLimit: number; sourceLimit: number; itemsPerSource: number;
    acceptedToday: number; lastRun?: { at: string; checked: number; accepted: number; duplicates: number; errors: number } };
  logs?: { id: string; action: string; actor: string; at: string; draftId?: string; duplicates?: number; created?: string[]; credentialId?: string }[];
};
const field = "w-full min-w-0 rounded-md border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-[var(--text-primary)]";
const button = "rounded-md border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 font-medium disabled:opacity-50";
const card = "min-w-0 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4";
const example = [
  "## Submission title", "- kind: news", "- sourceUrl: https://publisher.org/article",
  "- attribution: Publisher name", "- sourcePublishedAt: 2026-12-05", "- copyright: link_only", "", "Original summary.",
].join("\n");
const permissionLabels: Record<(typeof feedPermissionFields)[number], string> = {
  factualMetadata: "Publication and event dates",
  headlines: "Original headlines",
  excerpts: "Feed excerpts",
  photographs: "Photograph links",
  flyers: "Flyer links",
  fullSyndication: "Full text for syndication review",
};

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
  const [rewriteConfirmed, setRewriteConfirmed] = useState(false);
  const [schedule, setSchedule] = useState("");
  const [report, setReport] = useState("");
  const [label, setLabel] = useState("");
  const [publisherId, setPublisherId] = useState("");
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
    setRewriteConfirmed(false);
    setSchedule("");
  }

  async function run(body: object, message: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await request<{ token?: string; created?: string[]; duplicates?: number; skipped?: boolean }>("", body);
      if (response.token) setToken(response.token);
      if (response.created) {
        setReport("");
        setNotice(response.created.length + " drafts added. " + (response.duplicates || 0) + " duplicates skipped.");
      } else setNotice(response.skipped ? "Collection skipped. The daily limit or scheduled run limit was reached." : message);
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
    if (action === "edit") return run({ ...body, draft, rewriteConfirmed }, "Draft changes saved.");
    if (action === "schedule") {
      if (!schedule || !Number.isFinite(Date.parse(schedule))) return;
      return run({ ...body, sourceVerified: verified, publishAt: new Date(schedule).toISOString() }, "Publication scheduled.");
    }
    return run({ ...body, sourceVerified: verified }, action === "reject" ? "Submission rejected." : "Submission approved.");
  }

  const isDirty = Boolean(draft && selected && Object.keys(draft).some(key => draft[key as keyof AutomationDraft] !== selected[key as keyof AutomationDraft]));
  const canPublish = verified && !isDirty && !selected?.expired && !selected?.permissionUnavailable &&
    Boolean(draft?.title && draft.summary && (draft.kind !== "event" || draft.eventStartsAt)) && draft?.copyright !== "unknown";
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
        <button className={button + " ml-2"} disabled={busy || !queue} onClick={() => {
          const enabled = !queue?.scheduledPublishingEnabled;
          if (window.confirm(enabled ? "Enable scheduled publishing? Due scheduled items may appear publicly." : "Disable scheduled publishing? Scheduled items will leave the public feed.")) {
            void run({ action: "set_scheduled_publishing", enabled }, enabled ? "Scheduled publishing enabled." : "Scheduled publishing disabled.");
          }
        }}>{queue?.scheduledPublishingEnabled ? "Disable scheduled publishing" : "Enable scheduled publishing"}</button>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          setToken("");
          const data = new FormData(e.currentTarget);
          void run({ action: "issue", label, origin: data.get("origin"), publisherId: data.get("publisherId") }, "Credential issued.");
        }}>
          <label className="min-w-0 max-w-full">Credential label
            <input className={field} value={label} onChange={e => setLabel(e.target.value)} maxLength={60} required />
          </label>
          <label>Intake type<select name="origin" className={field}>
            {machineOrigins.map(origin => <option key={origin} value={origin}>{origin}</option>)}
          </select></label>
          <label>Approved publisher<select name="publisherId" className={field}>
            <option value="">Unbound Antigravity</option>
            {queue?.publishers?.filter(publisher => publisher.enabled).map(publisher => <option key={publisher.id} value={publisher.id}>{publisher.name}</option>)}
          </select></label>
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
            <span className="break-words">{key.label} · {key.origin || "antigravity"} · {key.revokedAt ? "Revoked" : "Expires " + dateLabel(key.expiresAt)}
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

      {founder && <details className={card}>
        <summary className="cursor-pointer font-semibold">Approved publishers and collection limits</summary>
        <label className="mt-3 block">Publisher record<select className={field} value={publisherId} onChange={e => setPublisherId(e.target.value)}>
          <option value="">New publisher</option>
          {queue?.publishers?.map(publisher => <option key={publisher.id} value={publisher.id}>{publisher.name} · {publisher.host}</option>)}
        </select></label>
        {(() => {
          const publisher = queue?.publishers?.find(entry => entry.id === publisherId);
          return <form key={publisher?.id || "new"} className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={e => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const contact = String(data.get("contact") || "").trim();
            const expiry = String(data.get("permissionExpiry") || "");
            const feedPermissions = contact || data.has("collectFeed") ? {
              ...Object.fromEntries(feedPermissionFields.map(key => [key, data.has(key)])),
              contact,
              expiresAt: expiry ? new Date(expiry).toISOString() : null,
              deliveryEvidenceUrl: String(data.get("deliveryEvidenceUrl") || ""),
            } : null;
            void run({ action: "save_publisher", ...Object.fromEntries(data), enabled: data.has("enabled"),
              collectFeed: data.has("collectFeed"), feedPermissions }, "Publisher saved.");
          }}>
            <label>Publisher name<input className={field} name="name" defaultValue={publisher?.name} required /></label>
            <label>Publisher domain<input className={field} name="host" defaultValue={publisher?.host} readOnly={Boolean(publisher)} required /></label>
            <label>RSS or Atom URL<input className={field} name="feedUrl" type="url" defaultValue={publisher?.feedUrl || ""} /></label>
            <label>Verified organiser UID<input className={field} name="ownerUid" defaultValue={publisher?.ownerUid || ""} /></label>
            <label>Content reuse<select className={field} name="reuse" defaultValue={publisher?.reuse || "link_only"}>
              {copyrightStatuses.filter(status => status !== "unknown").map(status => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
            </select></label>
            <label>Reuse permission evidence URL<input className={field} name="rightsUrl" type="url" defaultValue={publisher?.rightsUrl || ""} /></label>
            <label>Permissions contact<input className={field} name="contact" defaultValue={publisher?.feedPermissions?.contact || ""} maxLength={200} /></label>
            <label>Permission expiry (local time)<input className={field} name="permissionExpiry" type="datetime-local"
              defaultValue={publisher?.feedPermissions?.expiresAt
                ? new Date(Date.parse(publisher.feedPermissions.expiresAt) - new Date(publisher.feedPermissions.expiresAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                : ""} /></label>
            <label>Publisher page listing hosted feed<input className={field} name="deliveryEvidenceUrl" type="url" defaultValue={publisher?.feedPermissions?.deliveryEvidenceUrl || ""} /></label>
            <fieldset className="space-y-1 sm:col-span-2">
              <legend className="font-medium">Fields the publisher permits Learn Sikhi to retain</legend>
              <p className="text-sm">Discovery stores the direct source URL and publisher. Select extra fields only when the evidence covers them.</p>
              {feedPermissionFields.map(key => <label className="flex items-center gap-2" key={key}>
                <input name={key} type="checkbox" defaultChecked={publisher?.feedPermissions?.[key] ?? false} />{permissionLabels[key]}
              </label>)}
            </fieldset>
            <label>Official organisation type<select className={field} name="publisherCategory" defaultValue={publisher?.publisherCategory || ""}>
              <option value="">Choose a type</option>
              {publisherCategories.map(category => <option key={category} value={category}>{category.replaceAll("_", " ")}</option>)}
            </select></label>
            <label>Feed draft category<select className={field} name="feedKind" defaultValue={publisher?.feedKind || "news"}>
              {automationKinds.map(kind => <option key={kind} value={kind}>{kind}</option>)}
            </select></label>
            <label className="flex items-center gap-2"><input name="collectFeed" type="checkbox" defaultChecked={publisher?.collectFeed ?? false} />I verified the reuse permission. Include this publisher in feed collection.</label>
            <label className="flex items-center gap-2"><input name="enabled" type="checkbox" defaultChecked={publisher?.enabled ?? true} />Allow submissions</label>
            <button className={button} disabled={busy}>Save publisher</button>
          </form>;
        })()}
        {queue?.limits && <form className="mt-4 grid gap-3 border-t border-[var(--card-border)] pt-4 sm:grid-cols-2" onSubmit={e => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void run({ action: "set_limits", ...Object.fromEntries([...data].map(([key, value]) => [key, Number(value)])) }, "Collection and retention limits saved.");
        }}>
          <label>Items per report<input className={field} type="number" name="reportItems" min={1} max={10} defaultValue={queue.limits.reportItems} required /></label>
          <label>Daily items per credential or organisation<input className={field} type="number" name="credentialDaily" min={1} max={100} defaultValue={queue.limits.credentialDaily} required /></label>
          <label>Total daily items<input className={field} type="number" name="totalDaily" min={1} max={300} defaultValue={queue.limits.totalDaily} required /></label>
          <label>Retention eligibility (days)<input className={field} type="number" name="retentionDays" min={1} max={730} defaultValue={queue.limits.retentionDays} required /></label>
          <p className="text-sm">Applies to new activity and new rejections. Nothing is automatically deleted.</p>
          <button className={button} disabled={busy}>Save limits</button>
        </form>}
      </details>}

      {founder && queue?.feedCollection && <details className={card}>
        <summary className="cursor-pointer font-semibold">RSS and Atom collection</summary>
        <p className="my-3 text-sm">{queue.feedCollection.acceptedToday} of {queue.feedCollection.dailyLimit} feed drafts collected today (UTC).</p>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void run({ action: "configure_feed_collection", enabled: data.has("enabled"), scheduled: data.has("scheduled"),
            dailyLimit: Number(data.get("dailyLimit")), sourceLimit: Number(data.get("sourceLimit")),
            itemsPerSource: Number(data.get("itemsPerSource")) }, "Feed collection settings saved.");
        }}>
          <label className="flex items-center gap-2"><input name="enabled" type="checkbox" defaultChecked={queue.feedCollection.enabled} />Allow feed collection</label>
          <label className="flex items-center gap-2"><input name="scheduled" type="checkbox" defaultChecked={queue.feedCollection.scheduled} />Allow daily scheduled runs</label>
          <label>Daily new drafts<input className={field} type="number" name="dailyLimit" min={1} max={10} defaultValue={queue.feedCollection.dailyLimit} required /></label>
          <label>Sources per run<input className={field} type="number" name="sourceLimit" min={1} max={6} defaultValue={queue.feedCollection.sourceLimit} required /></label>
          <label>Entries per source<input className={field} type="number" name="itemsPerSource" min={1} max={10} defaultValue={queue.feedCollection.itemsPerSource} required /></label>
          <button className={button} disabled={busy}>Save feed collection settings</button>
        </form>
        <div className="my-3 flex flex-wrap gap-2">
          <button className={button} disabled={busy || !queue.enabled || !queue.feedCollection.enabled} onClick={() =>
            void run({ action: "collect_feeds" }, "Feed collection finished. See source health and the review queue.")}>Fetch Now</button>
          <button className={button} disabled={busy} onClick={() => {
            setToken("");
            void run({ action: "issue_feed_scheduler", label: "Daily feed scheduler" }, "Scheduler credential issued. Copy it above.");
          }}>Issue scheduler credential</button>
        </div>
        {!queue.enabled && <p className="text-sm">Agent submissions must be enabled before collecting feeds.</p>}
        {queue.feedCollection.lastRun && <p className="text-sm">Last run {dateLabel(queue.feedCollection.lastRun.at)} · {queue.feedCollection.lastRun.checked} checked · {queue.feedCollection.lastRun.accepted} drafted · {queue.feedCollection.lastRun.duplicates} duplicates · {queue.feedCollection.lastRun.errors} errors</p>}
        <ul className="mt-3 space-y-2">
          {queue.publishers?.filter(publisher => publisher.collectFeed).map(publisher => {
            const health = publisher.feedHealth?.url === publisher.feedUrl ? publisher.feedHealth : undefined;
            return <li key={publisher.id} className="break-words text-sm">
              <strong>{publisher.name}</strong> · {!publisher.enabled ? "Paused" : health?.status || "Awaiting first check"}
              {health && <span className="block">{dateLabel(health.checkedAt)} · {health.message} {health.skipped > 0 && health.skipped + " skipped."}</span>}
            </li>;
          })}
        </ul>
      </details>}

      <details className={card}>
        <summary className="cursor-pointer font-semibold">Create a draft</summary>
        <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={e => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void run({ action: "create", draft: Object.fromEntries(data) }, "Draft created.");
        }}>
          {textFields.map(([key, name], i) => <label key={key}>{name}<input className={field} name={key} required={i < 3} /></label>)}
          <label>Category<select className={field} name="kind">{automationKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label>
          <label>Copyright status<select className={field} name="copyright">{copyrightStatuses.map(status => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select></label>
          <label className="sm:col-span-2">Summary<textarea className={field} name="summary" maxLength={2400} required /></label>
          <button className={button} disabled={busy}>Create draft</button>
        </form>
      </details>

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
          }}><option value="pending">Pending review</option><option value="requests">Source requests</option><option value="all">All submissions</option></select></label>
        </div>
        {!queue && !error && <p role="status">Loading submissions…</p>}
        {queue?.items.length === 0 && <p>No submissions in this view.</p>}
        <ul className="space-y-2">
          {queue?.items.map(item => <li key={item.id}>
            <button className={button + " w-full break-words text-left"} aria-expanded={selected?.id === item.id}
              onClick={() => choose(selected?.id === item.id ? null : item)}>
              <span className="block font-semibold">{item.title || item.attribution + " · Source link awaiting a title"}</span>
              <span className="block text-sm">{item.kind} · {item.state === "scheduled" && Date.parse(item.publishAt || "") <= Date.now()
                ? "published" : item.state} · {item.origin}{item.expired && " · Expired event"}{item.sourceRequest && " · Source request"}</span>
            </button>
          </li>)}
        </ul>
        {queue?.next && <button className={button} disabled={busy} onClick={async () => {
          setBusy(true);
          try { await load(queue.next!); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
        }}>Load older submissions</button>}
      </section>

      {selected && draft && <section className={card + " space-y-3"} aria-label="Submission details">
        <h3 className="break-words font-semibold">{selected.title || selected.attribution + " · Source discovery"}</h3>
        <p className="text-sm">Received {dateLabel(selected.createdAt)} · Source {selected.verifiedAt ? "verified " + dateLabel(selected.verifiedAt) : "unverified"}
          {selected.publishAt && " · Publication " + dateLabel(selected.publishAt)}{selected.expired && " · Expired event"}</p>
        <a className="block break-all underline" href={selected.sourceUrl} target="_blank" rel="noopener noreferrer">Open original source {selected.sourceUrl}</a>
        {(!selected.title || !selected.summary) && <p className="text-sm">Write your own title and factual summary before publishing. Copy source text only if its use is authorised.</p>}
        {selected.permissionUnavailable && <p className="text-sm">Publisher permissions expired or changed. Renew the permission and write replacement copy before reviewing again.</p>}
        {selected.feedMaterial?.photographUrl && <a className="block break-all underline" href={selected.feedMaterial.photographUrl} target="_blank" rel="noopener noreferrer">Open authorised photograph source</a>}
        {selected.feedMaterial?.flyerUrl && <a className="block break-all underline" href={selected.feedMaterial.flyerUrl} target="_blank" rel="noopener noreferrer">Open authorised flyer source</a>}
        {selected.feedMaterial?.syndicationText && <details><summary>Authorised full text for review</summary>
          <p className="mt-2 whitespace-pre-wrap break-words">{selected.feedMaterial.syndicationText}</p></details>}
        {selected.provenance && <div className="space-y-1 break-all text-sm">
          <p>Submitted attribution {selected.provenance.originalAttribution} · Reuse {selected.provenance.reuse.replaceAll("_", " ")}</p>
          {selected.provenance.originalSourceUrl !== selected.sourceUrl && <p>Originally submitted URL {selected.provenance.originalSourceUrl}</p>}
          {selected.provenance.rightsUrl && <a className="underline" href={selected.provenance.rightsUrl} target="_blank" rel="noopener noreferrer">Open reuse evidence</a>}
        </div>}
        {selected.sourceRequest && <div className="space-y-2">
          <p className="break-words">Source {selected.sourceRequest.kind} requested {dateLabel(selected.sourceRequest.requestedAt)} · {selected.sourceRequest.reason}</p>
          <div className="flex flex-wrap gap-2">{([
            ["reopen_source", "Withdraw and reopen for correction"], ["remove_source", "Remove from publication"], ["dismiss_source", "Dismiss request"],
          ] as const).map(([action, label]) => <button key={action} className={button} disabled={busy} onClick={() => {
            if (window.confirm(label + "?")) void run({ action, id: selected.id, revision: selected.revision }, "Source request resolved.");
          }}>{label}</button>)}</div>
        </div>}
        {!selected.sourceRequest && selected.state !== "rejected" && <form className="flex flex-wrap items-end gap-2" onSubmit={e => {
          e.preventDefault();
          void run({ action: "request_source_change", id: selected.id, ...Object.fromEntries(new FormData(e.currentTarget)) }, "Source request queued.");
        }}>
          <label>Request type<select className={field} name="kind"><option value="correction">Correction</option><option value="removal">Removal</option></select></label>
          <label>Reason<input className={field} name="reason" maxLength={500} required /></label>
          <button className={button} disabled={busy}>Request source change</button>
        </form>}
        <fieldset disabled={busy || !editable || Boolean(selected.sourceRequest)} className="grid gap-3 sm:grid-cols-2">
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
        {editable && !selected.sourceRequest && <div className="space-y-3">
          {selected.permissionUnavailable && <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={rewriteConfirmed}
            onChange={e => setRewriteConfirmed(e.target.checked)} />I wrote this replacement title and summary and checked the current permission.</label>}
          <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" checked={verified} disabled={isDirty || busy}
            onChange={e => setVerified(e.target.checked)} />I opened the original source and verified its final URL, publisher, dates, content and copyright status.</label>
          <label className="block">{queue?.scheduledPublishingEnabled ? "Schedule in your local time" : "Scheduled publication is disabled"}<input className={field} type="datetime-local" value={schedule} disabled={!queue?.scheduledPublishingEnabled}
            onChange={e => setSchedule(e.target.value)} /></label>
          <div className="flex flex-wrap gap-2">
            <button className={button} disabled={busy || !isDirty || (selected.permissionUnavailable && !rewriteConfirmed)} onClick={() => void submitReview("edit")}>Save edits</button>
            <button className={button} disabled={busy || !canPublish} onClick={() => {
              if (window.confirm("Approve and publish this submission now?")) void submitReview("approve");
            }}>Approve and publish</button>
            <button className={button} disabled={busy || !canPublish || !schedule || !queue?.scheduledPublishingEnabled} onClick={() => void submitReview("schedule")}>Schedule publication</button>
          </div>
        </div>}
        {(editable || cancellable) && !selected.sourceRequest && <button className={button} disabled={busy} onClick={() => {
          if (window.confirm("Reject this submission?")) void submitReview("reject");
        }}>{cancellable ? "Cancel scheduled publication" : "Reject submission"}</button>}
        {selected.state !== "rejected" && <button className={button + " ml-2"} disabled={busy} onClick={() =>
          void run({ action: "transfer_to_research", id: selected.id }, "Transferred discovery into your Research Studio collection.")
        }>Send to Research Studio</button>}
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
