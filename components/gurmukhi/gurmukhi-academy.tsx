"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Eraser,
  Gamepad2,
  GraduationCap,
  PenTool,
  Sparkles,
  Undo2,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { CmsMagneticCard, CmsSection, CmsText } from "@/components/cms/editable-text";
import { useAuth } from "@/components/auth-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import {
  GURMUKHI_LETTERS,
  GURMUKHI_MATRAS,
  GURMUKHI_PASSAGES,
  GURMUKHI_PROGRESS_STORAGE_KEY,
  GURMUKHI_VOCABULARY,
  type GurmukhiLetter,
} from "@/lib/gurmukhi-academy-data";

type AcademyTab = "alphabet" | "tracing" | "matras" | "reading";

interface StrokePoint {
  x: number;
  y: number;
}

export function GurmukhiAcademy() {
  const { user, authReady } = useAuth();
  const [activeTab, setActiveTab] = useState<AcademyTab>("alphabet");
  const [selectedRow, setSelectedRow] = useState<string>("All");
  const [activeLetterIdx, setActiveLetterIdx] = useState(0);
  const [practisedIds, setPractisedIds] = useState<string[]>([]);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Canvas Tracing state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<StrokePoint[][]>([]);
  const drawingRef = useRef(false);
  const [strokeCount, setStrokeCount] = useState(0);

  // Matra Builder & Self-Check Drill state
  const [matraBaseIdx, setMatraBaseIdx] = useState(5); // Kakka
  const [selectedMatraIdx, setSelectedMatraIdx] = useState(1); // Kanna
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizAnswerIdx, setQuizAnswerIdx] = useState<number | null>(null);

  // Vocabulary & Comprehension level
  const [level, setLevel] = useState<"beginner" | "intermediate">("beginner");
  const [passageAnswers, setPassageAnswers] = useState<Record<string, number>>({});

  const activeLetter: GurmukhiLetter =
    GURMUKHI_LETTERS[activeLetterIdx] || GURMUKHI_LETTERS[0];

  const rows = useMemo(
    () => [
      "All",
      ...Array.from(new Set(GURMUKHI_LETTERS.map((l) => l.rowGroup))),
    ],
    []
  );

  const visibleLetters = useMemo(() => {
    if (selectedRow === "All") return GURMUKHI_LETTERS;
    return GURMUKHI_LETTERS.filter((l) => l.rowGroup === selectedRow);
  }, [selectedRow]);

  // Load guest local progress
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(GURMUKHI_PROGRESS_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      if (Array.isArray(parsed)) {
        setPractisedIds(parsed.map(String).filter(Boolean));
      }
    } catch {
      // ignore
    }
  }, []);

  // Merge with registered-user /api/workspace topics (`gurmukhi:<id>`)
  useEffect(() => {
    if (!authReady || !user?.id) return;
    let active = true;
    void (async () => {
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/workspace", { headers, cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        const topics: unknown = data?.workspace?.learning_progress?.completed_topics;
        if (Array.isArray(topics) && active) {
          const fromWorkspace = topics
            .map(String)
            .filter((t) => t.startsWith("gurmukhi:"))
            .map((t) => t.replace(/^gurmukhi:/, ""));
          if (fromWorkspace.length > 0) {
            setPractisedIds((prev) => {
              const merged = Array.from(new Set([...prev, ...fromWorkspace]));
              if (typeof window !== "undefined") {
                window.localStorage.setItem(
                  GURMUKHI_PROGRESS_STORAGE_KEY,
                  JSON.stringify(merged)
                );
              }
              return merged;
            });
          }
        }
      } catch {
        // non-fatal
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user?.id]);

  const persistProgress = async (nextIds: string[]) => {
    setPractisedIds(nextIds);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          GURMUKHI_PROGRESS_STORAGE_KEY,
          JSON.stringify(nextIds)
        );
      } catch {
        // ignore
      }
    }
    if (user?.id) {
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/workspace", { headers, cache: "no-store" });
        const data = res.ok ? await res.json().catch(() => null) : null;
        const existingTopics = Array.isArray(
          data?.workspace?.learning_progress?.completed_topics
        )
          ? (data.workspace.learning_progress.completed_topics as string[])
          : [];
        const nonGurmukhi = existingTopics.filter(
          (t) => !String(t).startsWith("gurmukhi:")
        );
        const merged = [
          ...nonGurmukhi,
          ...nextIds.map((id) => `gurmukhi:${id}`),
        ].slice(0, 100);
        const patchRes = await fetch("/api/workspace", {
          method: "PATCH",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({
            learning_progress: { completed_topics: merged },
          }),
        });
        if (patchRes.ok) {
          setSyncNotice("Synced to Personal Workspace");
          window.setTimeout(() => setSyncNotice(null), 2200);
        }
      } catch {
        // local progress remains preserved
      }
    }
  };

  const togglePractised = (letterId: string) => {
    const exists = practisedIds.includes(letterId);
    const next = exists
      ? practisedIds.filter((id) => id !== letterId)
      : [...practisedIds, letterId];
    void persistProgress(next);
  };

  // Canvas redraw with guide letter watermark + user strokes
  const redrawCanvas = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    // Subtle baseline & guide crosshairs
    ctx.strokeStyle = "rgba(197, 155, 39, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(24, height * 0.28);
    ctx.lineTo(width - 24, height * 0.28);
    ctx.moveTo(width * 0.5, 20);
    ctx.lineTo(width * 0.5, height - 20);
    ctx.stroke();
    ctx.setLineDash([]);

    // Translucent Gurmukhi guide glyph
    ctx.fillStyle = "rgba(197, 155, 39, 0.20)";
    ctx.font = "700 180px 'Noto Sans Gurmukhi', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(activeLetter.char, width / 2, height / 2 + 10);

    // Drawn user strokes
    ctx.strokeStyle = "#D97706";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const stroke of strokesRef.current) {
      if (stroke.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      for (let i = 1; i < stroke.length; i += 1) {
        ctx.lineTo(stroke[i].x, stroke[i].y);
      }
      ctx.stroke();
    }
  }, [activeLetter.char]);

  useEffect(() => {
    if (activeTab === "tracing") {
      strokesRef.current = [];
      setStrokeCount(0);
      redrawCanvas();
    }
  }, [activeTab, activeLetter.char, redrawCanvas]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    strokesRef.current.push([pt]);
    setStrokeCount(strokesRef.current.length);
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const current = strokesRef.current[strokesRef.current.length - 1];
    if (!current) return;
    current.push(getCanvasPoint(e));
    redrawCanvas();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleUndoStroke = () => {
    strokesRef.current.pop();
    setStrokeCount(strokesRef.current.length);
    redrawCanvas();
  };

  const handleClearCanvas = () => {
    strokesRef.current = [];
    setStrokeCount(0);
    redrawCanvas();
  };

  // Recognition Drill (deterministic choices cycling over GURMUKHI_LETTERS)
  const recognitionQuestion = useMemo(() => {
    const target = GURMUKHI_LETTERS[quizIdx % GURMUKHI_LETTERS.length];
    const distractors = [
      GURMUKHI_LETTERS[(quizIdx + 5) % GURMUKHI_LETTERS.length],
      GURMUKHI_LETTERS[(quizIdx + 11) % GURMUKHI_LETTERS.length],
      GURMUKHI_LETTERS[(quizIdx + 17) % GURMUKHI_LETTERS.length],
    ];
    const choices = [target, ...distractors].sort((a, b) =>
      a.id.localeCompare(b.id)
    );
    return { target, choices };
  }, [quizIdx]);

  const matraBaseLetter = GURMUKHI_LETTERS[matraBaseIdx] || GURMUKHI_LETTERS[5];
  const activeMatra = GURMUKHI_MATRAS[selectedMatraIdx] || GURMUKHI_MATRAS[1];
  const combinedSyllable =
    activeMatra.id === "mukta"
      ? matraBaseLetter.char
      : `${matraBaseLetter.char}${activeMatra.symbol}`;

  const filteredVocab = GURMUKHI_VOCABULARY.filter((v) => v.level === level);
  const filteredPassages = GURMUKHI_PASSAGES.filter((p) => p.level === level);

  return (
    <div
      style={{
        backgroundColor: "transparent",
        color: "var(--text-primary)",
      }}
      className="min-h-screen flex flex-col"
    >
      <Header solid />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-6">
        <CmsSection sectionKey="gurmukhi.hero" label="Gurmukhi Academy Hero" defaultOrder={0}>
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-3xl border p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
          >
            <div className="space-y-2 max-w-3xl">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#C59B27]">
                <GraduationCap className="h-3.5 w-3.5" />
                <CmsText
                  slotKey="gurmukhi.hero.eyebrow"
                  label="Gurmukhi Academy Eyebrow"
                  as="span"
                  defaultText="Painti Akhar • Open-Access Gurmukhi Learning Academy"
                />
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight">
                <CmsText
                  slotKey="gurmukhi.hero.title"
                  label="Gurmukhi Academy Title"
                  as="span"
                  defaultText="Gurmukhi Script, Tracing & Reading Comprehension"
                />
              </h1>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-sm sm:text-base leading-relaxed"
              >
                <CmsText
                  slotKey="gurmukhi.hero.subtitle"
                  label="Gurmukhi Academy Subtitle"
                  as="span"
                  defaultText="Master all 35 Painti Akhar letters, Naveen Toli, Laga Matra vowel signs, canvas handwriting tracing, and beginner-to-intermediate Gurbani reading—no account needed."
                />
              </p>
            </div>

            <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-2xl border px-4 py-2.5 text-xs space-y-0.5"
              >
                <div className="font-bold">
                  Practised Letters: {practisedIds.length} / {GURMUKHI_LETTERS.length}
                </div>
                <div className="text-[11px] opacity-75">
                  {syncNotice ||
                    (user
                      ? "Automatically syncs with your Workspace"
                      : "Saved privately in your browser")}
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Link
                  href="/games"
                  className="inline-flex items-center gap-1 font-bold text-[#C59B27] hover:underline"
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  Gurmukhi Games →
                </Link>
                <Link
                  href="/foundations#pathways"
                  className="inline-flex items-center gap-1 font-bold text-[#C59B27] hover:underline"
                >
                  Learning Pathways →
                </Link>
              </div>
            </div>
          </div>
        </CmsSection>

        {/* Academy Tabs */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Gurmukhi Academy sections">
          {(
            [
              { id: "alphabet", label: "1. Alphabet (Painti Akhar)", icon: <Compass className="h-3.5 w-3.5" /> },
              { id: "tracing", label: "2. Canvas Letter Tracing", icon: <PenTool className="h-3.5 w-3.5" /> },
              { id: "matras", label: "3. Matra Builder & Drills", icon: <Sparkles className="h-3.5 w-3.5" /> },
              { id: "reading", label: "4. Vocabulary & Reading", icon: <BookOpen className="h-3.5 w-3.5" /> },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                style={
                  active
                    ? {
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                        borderColor: "transparent",
                      }
                    : {
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }
                }
                className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold transition"
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: ALPHABET */}
        {activeTab === "alphabet" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {rows.map((r) => {
                  const active = selectedRow === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSelectedRow(r)}
                      style={
                        active
                          ? {
                              backgroundColor: "var(--text-primary)",
                              color: "var(--bg-primary)",
                              borderColor: "var(--text-primary)",
                            }
                          : {
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }
                      }
                      className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
                    >
                      {r}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-5 gap-2 sm:gap-3">
                {visibleLetters.map((letter) => {
                  const idx = GURMUKHI_LETTERS.findIndex((l) => l.id === letter.id);
                  const selected = idx === activeLetterIdx;
                  const done = practisedIds.includes(letter.id);
                  return (
                    <button
                      key={letter.id}
                      type="button"
                      onClick={() => setActiveLetterIdx(idx)}
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: selected ? "#C59B27" : "var(--border-subtle)",
                      }}
                      className="relative rounded-2xl border p-3 text-center hover:border-[#C59B27] transition space-y-1"
                    >
                      {done && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 absolute top-1.5 right-1.5" />
                      )}
                      <div lang="pa" className="font-gurmukhi text-2xl sm:text-3xl font-bold">
                        {letter.char}
                      </div>
                      <div className="text-[10px] font-semibold opacity-75 truncate">
                        {letter.name.split(" ")[0]}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <CmsMagneticCard
              className="lg:col-span-5 rounded-2xl border p-6 space-y-4"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#C59B27]">
                    {activeLetter.rowGroup}
                  </span>
                  <h2 className="font-serif text-2xl font-bold">{activeLetter.name}</h2>
                </div>
                <div
                  lang="pa"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="font-gurmukhi text-5xl font-bold rounded-2xl border px-5 py-3"
                >
                  {activeLetter.char}
                </div>
              </div>

              <div className="space-y-2 text-xs sm:text-sm">
                <p>
                  <strong>Sound Guide:</strong> {activeLetter.phonetic}
                </p>
                <p style={{ color: "var(--theme-text-muted)" }}>
                  <strong>Articulation:</strong> {activeLetter.articulation}
                </p>
                <div
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-xl border p-3"
                >
                  <p className="text-[11px] uppercase font-bold text-[#C59B27]">
                    Gurmat Vocabulary Example
                  </p>
                  <p lang="pa" className="font-gurmukhi text-base font-bold mt-0.5">
                    {activeLetter.exampleWord}
                  </p>
                  <p className="text-xs opacity-80">{activeLetter.exampleMeaning}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => togglePractised(activeLetter.id)}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {practisedIds.includes(activeLetter.id)
                    ? "Practised ✓"
                    : "Mark Letter Practised"}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("tracing")}
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold hover:border-[#C59B27]"
                >
                  <PenTool className="h-3.5 w-3.5 text-[#C59B27]" />
                  Trace {activeLetter.char} on Canvas
                </button>
              </div>
            </CmsMagneticCard>
          </div>
        )}

        {/* TAB 2: BROWSER-NATIVE CANVAS TRACING */}
        {activeTab === "tracing" && (
          <div
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-2xl border p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
          >
            <div className="lg:col-span-7 flex flex-col items-center space-y-3">
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="w-full max-w-[440px] rounded-2xl border overflow-hidden p-2"
              >
                <canvas
                  ref={canvasRef}
                  width={420}
                  height={320}
                  aria-label={`Trace Gurmukhi letter ${activeLetter.name}`}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ touchAction: "none" }}
                  className="w-full h-auto cursor-crosshair rounded-xl block"
                />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleUndoStroke}
                  disabled={strokeCount === 0}
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-semibold disabled:opacity-45"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Undo Stroke
                </button>
                <button
                  type="button"
                  onClick={handleClearCanvas}
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-semibold"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Clear Canvas
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#C59B27]">
                  Freehand Pointer / Touch Practice
                </span>
                <h2 className="font-serif text-2xl font-bold mt-1">
                  Tracing {activeLetter.name} ({activeLetter.char})
                </h2>
                <p style={{ color: "var(--theme-text-muted)" }} className="text-xs sm:text-sm mt-1">
                  Trace from top-left horizontal bar across, then complete the vertical stem and curves using mouse, finger, or stylus.
                </p>
              </div>

              <p className="text-xs">
                <strong>Sound Cue:</strong> {activeLetter.phonetic} · <em>{activeLetter.articulation}</em>
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setActiveLetterIdx(
                      (i) => (i - 1 + GURMUKHI_LETTERS.length) % GURMUKHI_LETTERS.length
                    )
                  }
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="inline-flex items-center gap-1 rounded-xl border px-3.5 py-2 text-xs font-semibold"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Previous
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveLetterIdx((i) => (i + 1) % GURMUKHI_LETTERS.length)
                  }
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="inline-flex items-center gap-1 rounded-xl border px-3.5 py-2 text-xs font-semibold"
                >
                  Next <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => togglePractised(activeLetter.id)}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {practisedIds.includes(activeLetter.id)
                    ? "Letter Practised ✓"
                    : "Mark Practised"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MATRA BUILDER & RECOGNITION DRILLS */}
        {activeTab === "matras" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="lg:col-span-7 rounded-2xl border p-5 sm:p-6 space-y-4"
            >
              <h2 className="font-serif text-xl font-bold">
                Interactive Laga Matra Syllable Builder
              </h2>
              <div className="flex flex-wrap items-center gap-4">
                <div
                  lang="pa"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="font-gurmukhi text-6xl font-bold rounded-2xl border px-6 py-4"
                >
                  {combinedSyllable}
                </div>
                <div className="space-y-1 text-xs sm:text-sm">
                  <div className="font-bold text-base">
                    {matraBaseLetter.name} + {activeMatra.name} ({activeMatra.gurmukhiName})
                  </div>
                  <p style={{ color: "var(--theme-text-muted)" }}>
                    <strong>Sound:</strong> {activeMatra.soundCue}
                  </p>
                  <p style={{ color: "var(--theme-text-muted)" }}>
                    <strong>Placement:</strong> {activeMatra.placement}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-[#C59B27]">
                  Choose Consonant
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {GURMUKHI_LETTERS.slice(3, 18).map((letter, offset) => {
                    const realIdx = offset + 3;
                    const active = matraBaseIdx === realIdx;
                    return (
                      <button
                        key={letter.id}
                        type="button"
                        onClick={() => setMatraBaseIdx(realIdx)}
                        style={
                          active
                            ? {
                                backgroundColor: "var(--accent-primary)",
                                color: "var(--cta-text)",
                              }
                            : {
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor: "var(--border-subtle)",
                              }
                        }
                        className="font-gurmukhi rounded-lg border px-3 py-1.5 text-lg font-bold"
                      >
                        {letter.char}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-[#C59B27]">
                  Choose Laga Matra
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {GURMUKHI_MATRAS.map((m, idx) => {
                    const active = selectedMatraIdx === idx;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMatraIdx(idx)}
                        style={
                          active
                            ? {
                                backgroundColor: "var(--text-primary)",
                                color: "var(--bg-primary)",
                              }
                            : {
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor: "var(--border-subtle)",
                              }
                        }
                        className="rounded-xl border p-2 text-center text-xs space-y-0.5"
                      >
                        <div lang="pa" className="font-gurmukhi text-base font-bold">
                          {m.gurmukhiName}
                        </div>
                        <div className="text-[10px] opacity-80">{m.exampleWithKakka} ({m.exampleTranslit})</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Letter Recognition Drill */}
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
              className="lg:col-span-5 rounded-2xl border p-5 sm:p-6 space-y-4"
            >
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#C59B27]">
                Self-Check Letter Recognition Drill
              </span>
              <div className="text-center py-4 space-y-2">
                <div lang="pa" className="font-gurmukhi text-6xl font-bold text-[#C59B27]">
                  {recognitionQuestion.target.char}
                </div>
                <p className="text-xs opacity-75">
                  Example word: {recognitionQuestion.target.exampleWord} ({recognitionQuestion.target.exampleMeaning})
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {recognitionQuestion.choices.map((ch, idx) => {
                  const chosen = quizAnswerIdx === idx;
                  const isCorrect = ch.id === recognitionQuestion.target.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setQuizAnswerIdx(idx);
                        if (isCorrect && !practisedIds.includes(ch.id)) {
                          void persistProgress([...practisedIds, ch.id]);
                        }
                      }}
                      style={{
                        backgroundColor: chosen
                          ? isCorrect
                            ? "rgba(16, 185, 129, 0.18)"
                            : "rgba(239, 68, 68, 0.16)"
                          : "var(--bg-tertiary)",
                        borderColor: chosen
                          ? isCorrect
                            ? "#10B981"
                            : "#EF4444"
                          : "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-3 text-left text-xs font-semibold"
                    >
                      <div>{ch.name}</div>
                      <div className="text-[11px] opacity-75">{ch.phonetic}</div>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setQuizIdx((q) => q + 3);
                  setQuizAnswerIdx(null);
                }}
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="w-full rounded-xl py-2.5 text-xs font-bold"
              >
                Next Letter Challenge →
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: VOCABULARY & READING COMPREHENSION */}
        {activeTab === "reading" && (
          <div className="space-y-6">
            <div className="flex items-center gap-2">
              {(["beginner", "intermediate"] as const).map((lvl) => {
                const active = level === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevel(lvl)}
                    style={
                      active
                        ? {
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }
                        : {
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }
                    }
                    className="rounded-xl border px-4 py-2 text-xs font-bold capitalize"
                  >
                    {lvl} Level
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredVocab.map((v) => (
                <CmsMagneticCard
                  key={v.id}
                  className="rounded-2xl border p-4 space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div lang="pa" className="font-gurmukhi text-xl font-bold text-[#C59B27]">
                    {v.word}
                  </div>
                  <div className="text-xs font-semibold">{v.translit}</div>
                  <p className="text-xs sm:text-sm">{v.meaning}</p>
                  <p className="text-[11px] opacity-65">{v.context}</p>
                </CmsMagneticCard>
              ))}
            </div>

            <div className="space-y-4">
              {filteredPassages.map((p) => {
                const selectedOpt = passageAnswers[p.id];
                const answered = typeof selectedOpt === "number";
                const isRight = selectedOpt === p.correctIndex;
                return (
                  <div
                    key={p.id}
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-5 sm:p-6 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-serif text-lg font-bold">{p.title}</h3>
                      <span className="text-xs font-semibold text-[#C59B27]">
                        {p.source}
                      </span>
                    </div>
                    <p lang="pa" className="font-gurmukhi text-xl font-bold leading-relaxed">
                      {p.gurmukhi}
                    </p>
                    <p className="text-xs italic opacity-80">{p.translit}</p>
                    <p className="text-sm">{p.translation}</p>

                    <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
                      <p className="text-xs font-bold">{p.question}</p>
                      <div className="flex flex-wrap gap-2">
                        {p.options.map((opt, idx) => {
                          const picked = selectedOpt === idx;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setPassageAnswers((prev) => ({ ...prev, [p.id]: idx }))
                              }
                              style={{
                                backgroundColor: picked
                                  ? idx === p.correctIndex
                                    ? "rgba(16,185,129,0.2)"
                                    : "rgba(239,68,68,0.18)"
                                  : "var(--bg-tertiary)",
                                borderColor: "var(--border-subtle)",
                              }}
                              className="rounded-xl border px-3.5 py-2 text-xs font-semibold"
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className="text-xs font-bold text-[#C59B27]">
                          {isRight
                            ? "Correct ✓ — Well read!"
                            : "Review the translation above and try again."}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
