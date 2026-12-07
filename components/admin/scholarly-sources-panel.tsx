"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookMarked, ExternalLink, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { getFreshAuthHeaders } from "@/lib/admin-command";

interface ApprovedSourceItem {
  id: string;
  name: string;
  domain: string;
  url: string;
  rss_url: string | null;
  description: string;
  category: string;
  is_active: boolean;
}

export function ScholarlySourcesPanel({
  onToast,
}: {
  onToast?: (kind: "ok" | "err", msg: string) => void;
}) {
  const [sources, setSources] = useState<ApprovedSourceItem[]>([]);
  const [backend, setBackend] = useState<string>("loading");
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState("Independent Sikh Scholarship");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const loadSources = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/approved-sources", { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data?.ok && Array.isArray(data.sources)) {
        setSources(data.sources as ApprovedSourceItem[]);
        setBackend(String(data.backend || "default"));
      }
    } catch {
      onToast?.("err", "Could not load preferred scholarly sources.");
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !url.trim()) return;
    setBusy(true);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/approved-sources", {
        method: "POST",
        credentials: "include",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          url: url.trim(),
          category: category.trim(),
          description: description.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Failed to save preferred source.");
      }
      setName("");
      setUrl("");
      setDescription("");
      onToast?.("ok", "Preferred scholarly source saved for AI Khoj & Citations.");
      await loadSources();
    } catch (err) {
      onToast?.(
        "err",
        err instanceof Error ? err.message : "Could not add preferred source."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (idOrDomain: string) => {
    setBusy(true);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch(
        `/api/approved-sources?id=${encodeURIComponent(idOrDomain)}`,
        {
          method: "DELETE",
          credentials: "include",
          headers,
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not remove source.");
      }
      onToast?.("ok", "Source removed from preferred scholarly list.");
      await loadSources();
    } catch (err) {
      onToast?.(
        "err",
        err instanceof Error ? err.message : "Could not remove source."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="theme-card rounded-3xl border p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl font-bold flex items-center gap-2">
            <BookMarked className="h-5 w-5 text-[#C59B27]" />
            <span>Preferred Independent Scholarly Sources ({sources.length})</span>
          </h2>
          <p style={{ color: "var(--theme-text-muted)" }} className="text-xs mt-0.5">
            Control which independent Sikh scholarly repositories ground AI Khoj (/ask) and editorial citations. Institutional authority domains such as sgpc.net are blocked automatically. Backend:{" "}
            <span className="font-mono">{backend}</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSources()}
          disabled={loading}
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:border-[#C59B27]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Source name (e.g. Sikh Research Institute)"
          required
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="min-h-[40px] rounded-xl border px-3 py-1.5 text-xs"
        />
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Domain or https:// URL"
          required
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="min-h-[40px] rounded-xl border px-3 py-1.5 text-xs"
        />
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Scholarly category"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="min-h-[40px] rounded-xl border px-3 py-1.5 text-xs"
        />
        <button
          type="submit"
          disabled={busy}
          style={{
            backgroundColor: "var(--accent-primary)",
            color: "var(--cta-text)",
          }}
          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" /> Add Scholarly Source
        </button>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Editorial note (e.g. Independent manuscript translations & primary citations)"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="sm:col-span-2 lg:col-span-4 min-h-[38px] rounded-xl border px-3 py-1.5 text-xs"
        />
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {sources.map((src) => (
          <div
            key={src.id}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border p-3 flex items-start justify-between gap-3"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-xs">{src.name}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-[#C59B27] font-semibold">
                  {src.category}
                </span>
              </div>
              <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px] leading-relaxed">
                {src.description}
              </p>
              <a
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-[#C59B27] inline-flex items-center gap-1 hover:underline"
              >
                <span>{src.domain}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRemove(src.id)}
              aria-label={`Remove ${src.name}`}
              className="rounded-lg border border-red-500/30 p-1.5 text-red-400 hover:bg-red-500/10 disabled:opacity-50 shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <p style={{ color: "var(--theme-text-muted)" }} className="text-[11px] flex items-center gap-1.5">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
        Canonical Gurbani texts are strictly distinguished from scholarly commentary in AI Khoj and Search.
      </p>
    </section>
  );
}
