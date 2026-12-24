"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, Lock, ShieldCheck } from "lucide-react";
import "@/app/khoji-preview/khoji-preview.css";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeSwitcher } from "@/components/theme-switcher";

export function KhojiAccessGate() {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      setError("Please enter the private Khoji preview access token.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/khoji/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Access denied. Check the preview token.");
        return;
      }
      window.location.reload();
    } catch {
      setError("Network error while verifying preview token.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="discover-preview-root khoji-preview-root flex min-h-screen flex-col">
      <header
        style={{
          backgroundColor: "var(--dp-bg)",
          borderColor: "var(--dp-border)",
        }}
        className="w-full border-b"
      >
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="discover-focus-ring inline-flex items-center gap-2.5 rounded-xl"
          >
            <BrandLogo size="sm" adaptiveBackdrop={false} />
            <span className="font-serif text-xl font-bold tracking-tight">
              LearnSikhi
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/khoji"
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Khoji</span>
            </Link>
            <ThemeSwitcher />
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <section
          aria-labelledby="khoji-gate-title"
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="w-full max-w-md space-y-5 rounded-3xl border p-6 sm:p-8 shadow-sm"
        >
          <div className="space-y-2.5">
            <span
              style={{
                backgroundColor: "var(--dp-marigold-bg)",
                borderColor: "var(--dp-marigold-border)",
                color: "var(--kp-badge-draft-fg)",
              }}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold"
            >
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Private Phase 1 Preview</span>
            </span>

            <h1
              id="khoji-gate-title"
              className="font-serif text-3xl font-bold leading-tight tracking-tight"
            >
              Khoji Research Workspace
            </h1>
            <p
              style={{ color: "var(--dp-ink-muted)" }}
              className="text-sm leading-relaxed"
            >
              Unpublished historical drafts, claim registers, and Audit 01 notes
              are protected behind an HMAC-SHA256 signed reviewer session. Enter
              your preview access token to continue.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider opacity-75">
                Preview Access Token
              </span>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50"
                  aria-hidden="true"
                />
                <input
                  type="password"
                  name="token"
                  autoComplete="off"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Enter reviewer token…"
                  style={{
                    backgroundColor: "var(--dp-bg)",
                    borderColor: "var(--dp-border)",
                    color: "var(--dp-ink)",
                  }}
                  className="discover-focus-ring w-full rounded-2xl border py-2.5 pl-10 pr-4 text-sm"
                />
              </div>
            </label>

            {error && (
              <p
                role="alert"
                style={{
                  backgroundColor: "var(--kp-badge-held-bg)",
                  borderColor: "var(--kp-badge-held-border)",
                  color: "var(--kp-badge-held-fg)",
                }}
                className="rounded-xl border px-3 py-2 text-xs font-semibold"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              style={{
                backgroundColor: "var(--kp-cta-bg)",
                color: "var(--kp-cta-fg)",
              }}
              className="discover-focus-ring w-full rounded-full py-2.5 text-sm font-bold transition hover:brightness-95 disabled:opacity-55"
            >
              {busy ? "Verifying session…" : "Unlock Khoji Workspace"}
            </button>
          </form>

          <p
            style={{ color: "var(--dp-ink-muted)" }}
            className="flex items-start gap-2 text-xs leading-relaxed border-t pt-4"
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Zero private research data is rendered in this response or bundled
              into public client JavaScript. Sessions expire after 12 hours.
            </span>
          </p>
        </section>
      </main>
    </div>
  );
}
