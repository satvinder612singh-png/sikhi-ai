"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { adminRequest } from "@/lib/admin-fetch";

type Entry = { id: string; kind: "article" | "image"; title: string; deletedAt: number; deletedBy: string; slug?: string };

/** Deleted articles and pictures. Part of Admin, and also a page of its own. */
export function RecyclePanel({ embedded = false }: { embedded?: boolean }) {
  const Frame = embedded ? "section" : "main";
  const [items, setItems] = useState<Entry[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await adminRequest<{ items: Entry[] }>("/api/recycle");
      setItems(r.items);
      setMsg("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not load.");
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function act(action: "restore" | "purge", id: string) {
    if (action === "purge") {
      const typed = window.prompt('This cannot be undone. Type DELETE-FOREVER to confirm.');
      if (typed !== "DELETE-FOREVER") return;
    }
    setBusy(id);
    try {
      await adminRequest("/api/recycle", { action, id, confirm: action === "purge" ? "DELETE-FOREVER" : undefined });
      setMsg(action === "restore" ? "Restored." : "Permanently deleted.");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <Frame className={embedded ? "" : "mx-auto max-w-4xl px-4 py-8"} style={{ color: "var(--text-primary)" }}>
      {!embedded && <p className="text-sm"><Link href="/admin" className="underline">← Admin</Link></p>}
      <h1 className="mt-2 text-2xl font-semibold">Recycle bin</h1>
      <p className="mt-1 text-sm" style={{ color: "var(--theme-text-muted)" }}>
        Deleted articles and images wait here. Restoring puts them back exactly as they were. Pages and menu items are in the editor&apos;s Backup &amp; bin tab; learning content is in the <Link href="/admin/learning" className="underline">learning dashboard</Link>. Kirtan tracks and library works are hidden, then permanently deleted from their own managers, which keep their own confirmation steps.
      </p>
      <p role="status" aria-live="polite" className="mt-3 min-h-5 text-sm">{msg}</p>
      {items === null && !msg && <p>Loading…</p>}
      {items?.length === 0 && <p>The bin is empty.</p>}
      <ul className="mt-2 space-y-2">
        {items?.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3" style={{ borderColor: "var(--card-border)", background: "var(--card-bg)" }}>
            <span className="rounded-full px-2 py-0.5 text-xs" style={{ background: "var(--bg-tertiary)" }}>{e.kind}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{e.title}</span>
            <time className="text-xs" style={{ color: "var(--theme-text-muted)" }} dateTime={new Date(e.deletedAt).toISOString()}>{new Date(e.deletedAt).toLocaleString()}</time>
            <button disabled={busy === e.id} onClick={() => act("restore", e.id)} className="rounded-lg border px-3 py-1.5 text-sm transition-colors hover:bg-[var(--card-hover)] focus-visible:outline focus-visible:outline-2">Restore</button>
            <button disabled={busy === e.id} onClick={() => act("purge", e.id)} className="rounded-lg border px-3 py-1.5 text-sm text-red-700 transition-colors hover:bg-red-50 focus-visible:outline focus-visible:outline-2">Delete forever</button>
          </li>
        ))}
      </ul>
    </Frame>
  );
}
