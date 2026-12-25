"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CmsSection, CmsText } from "@/components/cms/editable-text";
import { ReadableAnswer } from "@/components/ask/readable-answer";
import { angHref } from "@/lib/ang-reference";

type GurbaniLine = { gurmukhi: string; transliteration: string; translation: string; translationSource: string; ang: number };
type GurbaniLookup =
  | { found: true; kind: "ang" | "passage"; ang: number; lines: GurbaniLine[]; readerUrl: string }
  | { found: false; kind: "ang" | "passage"; ang?: number; reason: "unavailable" | "not-found" };

/** The exact lines the question refers to, from BaniDB, shown apart from the AI's words. */
function GurbaniPanel({ g }: { g: GurbaniLookup }) {
  if (!g.found) {
    return (
      <div className="theme-card rounded-2xl border border-[var(--card-border)] p-5 text-sm leading-relaxed">
        {g.reason === "unavailable" ? (
          <p>
            The exact Gurbani {g.ang ? `for Ang ${g.ang} ` : ""}couldn’t be loaded just now, so Khoj AI hasn’t quoted it.{" "}
            {g.ang && <Link className="font-semibold underline" href={angHref(g.ang)}>Open Ang {g.ang}</Link>}
          </p>
        ) : (
          <p>
            Khoj couldn’t find that line in Sri Guru Granth Sahib Ji. Check the spelling, or{" "}
            <Link className="font-semibold underline" href="/sources">browse primary sources</Link>.
          </p>
        )}
      </div>
    );
  }
  const credits = [...new Set(g.lines.map((l) => l.translationSource).filter(Boolean))];
  return (
    <section aria-labelledby="khoj-gurbani" className="theme-card rounded-2xl border border-[var(--card-border)] p-5 sm:p-7">
      <h2 id="khoj-gurbani" className="font-serif text-xl font-semibold" style={{ fontVariantNumeric: "lining-nums" }}>
        Sri Guru Granth Sahib Ji · Ang {g.ang}
      </h2>
      <p className="mt-1 text-sm text-[var(--theme-text-muted)]">The exact text, from BaniDB.</p>
      <ol className="mt-4 space-y-4">
        {g.lines.slice(0, 20).map((l, i) => (
          <li key={i}>
            <p lang="pa" className="font-gurmukhi text-xl leading-relaxed text-[var(--accent-text)]">{l.gurmukhi}</p>
            {l.translation && <p className="mt-1 leading-relaxed">{l.translation}</p>}
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--card-border)] pt-4 text-sm">
        <span className="text-[var(--theme-text-muted)]">{credits.length ? `English translation: ${credits.join(", ")}` : ""}</span>
        <Link href={g.readerUrl} className="font-semibold underline">Open Ang {g.ang}</Link>
      </div>
    </section>
  );
}

const GURMUKHI_NUMERALS = ["੧", "੨", "੩", "੪", "੫", "੬"];

function AskContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialQuery = searchParams.get("q") || "";

  const [question, setQuestion] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    answer: string;
    paragraphs: string[];
    sources: any[];
    gurbani: GurbaniLookup | null;
  } | null>(null);

  const askQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      const data = await res.json();

      if (!res.ok || data.error) {
        setError(data.error || data.message || "Khoj AI couldn’t answer just now. Please try again.");
        setResult(null);
      } else {
        setResult({
          answer: data.answer || data.content || "",
          paragraphs: data.paragraphs || [data.answer || ""],
          sources: data.sources || [],
          gurbani: data.gurbani ?? null,
        });
      }
    } catch (err: any) {
      setError("Khoj AI couldn’t be reached. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      setQuestion(initialQuery);
      askQuestion(initialQuery);
    }
  }, [initialQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    router.replace("/ask?q=" + encodeURIComponent(question.trim()), { scroll: false });
    askQuestion(question);
  };

  return (
    <div
      style={{
        backgroundColor: "transparent",
        color: "var(--text-primary)",
      }}
      className="min-h-screen flex flex-col"
    >
      <Header solid />

      <main className="flex-1 flex flex-col max-w-4xl w-full mx-auto px-4 sm:px-6 py-12">
        <CmsSection sectionKey="khoj.hero" label="Khoj AI Hero Header" defaultOrder={0}>
        <div className="text-center mb-8 space-y-2">
          <CmsText
            slotKey="khoj.hero.eyebrow"
            label="Khoj AI Eyebrow"
            as="p"
            defaultText="Khoj AI"
            style={{ color: "var(--accent-text)" }}
            className="text-xs uppercase tracking-[0.22em] font-semibold"
          />
          <CmsText
            slotKey="khoj.hero.title"
            label="Khoj AI Page Title"
            as="h1"
            defaultText="Khoj AI — Gurmat & Classical Sources"
            className="text-3xl sm:text-5xl font-serif font-bold"
          />
          <CmsText
            slotKey="khoj.hero.subtitle"
            label="Khoj AI Page Subtitle"
            as="p"
            defaultText="Ask about Gurbani, Sikh history or Gurmat. Mention an Ang (for example “Ang 1”) or paste a line of Gurbani, and Khoj shows you the exact text."
            style={{ color: "var(--theme-text-muted)" }}
            className="text-sm max-w-2xl mx-auto leading-relaxed"
          />
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2 text-xs">
            <CmsText
              slotKey="khoj.hero.badge"
              label="Khoj AI Supporting Badge"
              as="span"
              defaultText="AI answers can be wrong: check them against the sources"
              className="rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 font-semibold text-gold"
            />
            <Link
              href={
                question.trim()
                  ? `/qna?draftTitle=${encodeURIComponent(question.trim())}`
                  : "/qna"
              }
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="rounded-full border px-3.5 py-1 font-bold hover:border-[var(--accent-primary)] transition-colors"
            >
              <CmsText
                slotKey="khoj.hero.qnacta"
                label="Khoj AI Q&A CTA"
                as="span"
                defaultText="Ask the Sangat & Verified Scholars Instead →"
              />
            </Link>
          </div>
        </div>
        </CmsSection>

        <CmsSection sectionKey="khoj.workspace"
          protectedReason="This is the live Khoj research tool. It depends on sign-in, usage limits and safety checks, so it cannot be hidden or removed here. You can still move it and change its spacing."
          locked={["hide", "remove"]} label="Khoj AI Query Workspace" defaultOrder={1}>
        <div
          style={{
            borderColor: "var(--card-border)",
          }}
          className="theme-card border rounded-2xl p-5"
        >
          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="For example: What does Ang 1 teach about Hukam?"
              aria-label="Your question for Khoj AI"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="flex-1 border rounded-xl px-4 py-3.5 outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="disabled:opacity-50 font-semibold px-6 py-3.5 rounded-xl transition hover:opacity-95"
            >
              {loading ? "Looking up sources…" : "Ask Khoj AI"}
            </button>
          </form>
        </div>

        {loading && (
          <div className="mt-8 theme-card border border-[var(--card-border)] rounded-2xl p-8 animate-pulse">
            <div className="text-[var(--accent-text)] text-xs uppercase tracking-[0.22em] mb-4">
              Looking up sources…
            </div>
            <div className="space-y-3">
              <div className="h-4 bg-current opacity-15 rounded w-11/12" />
              <div className="h-4 bg-current opacity-10 rounded w-full" />
              <div className="h-4 bg-current opacity-10 rounded w-4/5" />
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="mt-8 theme-card border border-saffron rounded-2xl p-6 text-center text-[var(--theme-text-primary)]">
            <p className="font-semibold mb-2">Khoj AI couldn’t answer</p>
            <p className="text-[var(--accent-text)] font-medium mb-4">{error}</p>
            <button
              onClick={() => askQuestion(question)}
              style={{ color: "var(--on-gold)" }}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-gold to-saffron text-on-gold font-semibold text-sm"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && result && (
          <div className="mt-8 space-y-6">
            {result.gurbani && <GurbaniPanel g={result.gurbani} />}
            <section data-cms-locked="answer" aria-labelledby="khoj-answer" className="theme-card text-[var(--theme-text-primary)] border border-[var(--card-border)] rounded-2xl p-5 sm:p-7">
              <div className="mb-4 border-b border-[var(--card-border)] pb-3">
                <h2 id="khoj-answer" className="font-serif text-xl font-semibold">Khoj AI’s answer</h2>
                <p className="mt-1 text-sm text-[var(--theme-text-muted)]">
                  Written by AI, so it can be wrong. Check it against the Gurbani and sources shown.
                </p>
              </div>
              <ReadableAnswer text={result.answer || result.paragraphs.join("\n\n")} />
            </section>
            {result.sources && result.sources.length > 0 && (
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <span className="text-xs uppercase tracking-[0.22em] text-[var(--accent-text)] font-semibold">
                    Further reading
                  </span>
                  <span className="h-[1px] flex-1 bg-gold/35" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {result.sources.map((src: any, index: number) => (
                    <div
                      key={src.id}
                      className="theme-card bg-[var(--card-bg)] text-[var(--theme-text-primary)] border border-[var(--card-border)] rounded-xl p-5"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span
                            lang="pa"
                            className="font-gurmukhi text-xs font-bold px-2 py-0.5 rounded bg-[var(--bg-tertiary)] text-[var(--accent-text)] border border-[var(--card-border)]"
                          >
                            {GURMUKHI_NUMERALS[index] || "੧"}
                          </span>
                          <span className="text-[11px] uppercase tracking-wider font-semibold px-2.5 py-0.5 rounded bg-[var(--bg-tertiary)] text-[var(--accent-text)] border border-[var(--card-border)]">
                            {src.category}
                          </span>
                        </div>
                        <span className="text-xs text-[var(--theme-text-muted)] font-medium">
                          {src.reference}
                        </span>
                      </div>
                      <h3 className="font-serif font-bold text-lg text-[var(--theme-text-primary)]">
                        {src.title}
                      </h3>
                      {src.gurmukhi && (
                        <p lang="pa" className="font-gurmukhi text-[var(--accent-text)] text-sm mt-1">
                          {src.gurmukhi}
                        </p>
                      )}
                      <p className="text-[var(--theme-text-muted)] text-xs mt-2 leading-relaxed">
                        {src.excerpt}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        </CmsSection>
      </main>

      <Footer />
    </div>
  );
}

export default function AskPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-transparent text-[var(--theme-text-muted)] p-12 text-center">
          Loading Scriptural &amp; Historical Inquiry...
        </div>
      }
    >
      <AskContent />
    </Suspense>
  );
}
