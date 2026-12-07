"use client";

import { useState, type FormEvent } from "react";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import { LIBRARY_PERMISSION_KEYS } from "@/lib/library-rights";
import type { PuratanEditionRecord } from "@/lib/puratan-library";

export function LibraryEditionRightsReview() {
  const [inputId, setInputId] = useState("");
  const [workId, setWorkId] = useState("");
  const [editions, setEditions] = useState<PuratanEditionRecord[]>([]);
  const [editionId, setEditionId] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const edition = editions.find(item => item.id === editionId);

  async function load(event?: FormEvent) {
    event?.preventDefault();
    setWorkId("");
    setEditions([]);
    setBusy(true);
    setStatus("");
    try {
      const headers = await getFreshAuthHeaders();
      const response = await fetch("/api/library/" + encodeURIComponent(inputId.trim()), { headers, cache: "no-store" });
      const data = await response.json();
      if (!response.ok || data.work?.status !== "approved") throw new Error("Select an approved catalogue work.");
      if (!data.can_review_edition_rights) throw new Error("Founder authorisation is required to review copyright permissions.");
      setWorkId(data.work.id);
      setEditions(data.work.editions);
      setEditionId(data.work.editions[0]?.id || "");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to load edition rights.");
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edition || !workId) return;
    const data = new FormData(event.currentTarget);
    const revoke = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "revoke";
    setBusy(true);
    setStatus("");
    try {
      const headers = await getFreshAuthHeaders();
      const body = revoke ? { action: "revoke_edition_rights", edition_id: edition.id } : {
        action: "approve_edition_rights",
        edition_id: edition.id,
        source_url: edition.source_url,
        evidence_url: data.get("evidence"),
        evidence_note: data.get("note"),
        expires_at: new Date(String(data.get("expiry")) + "T23:59:59Z").toISOString(),
        folio_url: data.get("folio"),
        permissions: Object.fromEntries(LIBRARY_PERMISSION_KEYS.map(key => [key, data.has(key)])),
      };
      const response = await fetch("/api/library/" + encodeURIComponent(workId), {
        method: "PATCH", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update edition rights.");
      await load();
      setStatus(revoke ? "Edition rights revoked." : "Edition rights recorded.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to save edition rights.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border p-4" style={{ borderColor: "var(--border-subtle)" }}>
      <h3 className="font-semibold">Edition copyright review</h3>
      <form className="flex flex-wrap items-end gap-2" onSubmit={load}>
        <label>Catalogue work ID or slug
          <input className="block rounded border bg-transparent p-2" value={inputId} onChange={event => {
            setInputId(event.target.value);
            setWorkId("");
            setEditions([]);
          }} required />
        </label>
        <button className="rounded border p-2" disabled={busy}>Load editions</button>
      </form>
      {workId && edition && (
        <>
          <label>Edition <select className="rounded border bg-transparent p-2" value={editionId} onChange={event => setEditionId(event.target.value)}>
            {editions.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select></label>
          <p className="break-all text-xs"><a className="underline" href={edition.source_url}>{edition.source_url}</a></p>
          <form key={edition.id + ":" + edition.rights?.reviewed_at} onSubmit={save} className="grid gap-2">
            <label>Evidence URL<input className="block w-full rounded border bg-transparent p-2" type="url" name="evidence" required defaultValue={edition.rights?.evidence_url} /></label>
            <label>Rights evidence and scope<textarea className="block w-full rounded border bg-transparent p-2" name="note" minLength={12} maxLength={500} required defaultValue={edition.rights?.evidence_note} /></label>
            <label>Permission expiry (UTC)<input className="ml-2 rounded border bg-transparent p-2" type="date" name="expiry" required defaultValue={edition.rights?.expires_at.slice(0, 10)} /></label>
            <label>Approved image URL, if applicable<input className="block w-full rounded border bg-transparent p-2" type="url" name="folio" defaultValue={edition.rights?.folio_url} /></label>
            <fieldset className="flex flex-wrap gap-3">
              <legend>Documented permissions</legend>
              {LIBRARY_PERMISSION_KEYS.map(key => <label key={key} className="capitalize">
                <input type="checkbox" name={key} className="mr-1" defaultChecked={edition.rights?.permissions[key]} />{key}
              </label>)}
            </fieldset>
            <div className="flex flex-wrap gap-2">
              <button className="rounded border p-2" disabled={busy}>Record edition permissions</button>
              {edition.rights && <button className="rounded border p-2" value="revoke" formNoValidate disabled={busy}>Revoke edition permissions</button>}
            </div>
          </form>
        </>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  );
}
