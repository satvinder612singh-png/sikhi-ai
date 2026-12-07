"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Clock,
  GraduationCap,
  RotateCcw,
} from "lucide-react";
import { CmsMagneticCard, CmsSection, CmsText } from "@/components/cms/editable-text";
import { useLearningProgress } from "@/lib/use-learning-progress";
import {
  LEARNING_PATHWAYS,
} from "@/lib/learning-pathways";

export function LearningPathwaysHub() {
  const { ids: completedIds, save, notice: syncLabel } = useLearningProgress("pathways");
  const toggleLesson = (id: string) => save(completedIds.includes(id)
    ? completedIds.filter(topic => topic !== id) : [...completedIds, id]);
  const resetProgress = () => save([]);

  const totalLessons = LEARNING_PATHWAYS.reduce(
    (sum, p) => sum + p.lessons.length,
    0
  );
  const completedCount = LEARNING_PATHWAYS.reduce(
    (sum, p) =>
      sum + p.lessons.filter((l) => completedIds.includes(l.id)).length,
    0
  );

  return (
    <CmsSection
      sectionKey="foundations.learning_pathways"
      label="Structured Learning Pathways"
      defaultOrder={1}
      className="mt-8 space-y-5"
    >
      <div
        id="pathways"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
        className="rounded-2xl border p-5 sm:p-6 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#C59B27]">
              <GraduationCap className="h-4 w-4" />
              Guided Study · No Account Required
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold">
              <CmsText
                slotKey="foundations.pathways.heading"
                label="Learning Pathways Heading"
                as="span"
                defaultText="Structured Learning Pathways"
              />
            </h2>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs sm:text-sm max-w-2xl"
            >
              Follow step-by-step lessons with primary sources. Your progress is saved privately in this browser automatically and syncs to your{" "}
              <Link href="/workspace" className="underline text-[#C59B27] font-semibold">
                Personal Workspace
              </Link>{" "}
              whenever you sign in.
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <span className="text-xs font-bold">
              {completedCount} / {totalLessons} Lessons Complete
            </span>
            {syncLabel && (
              <span className="text-[11px] font-semibold text-emerald-500">
                {syncLabel}
              </span>
            )}
            {completedCount > 0 && (
              <button
                type="button"
                onClick={resetProgress}
                className="inline-flex items-center gap-1 text-[11px] opacity-75 hover:opacity-100 underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Progress
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {LEARNING_PATHWAYS.map((pathway) => {
          const doneInPath = pathway.lessons.filter((l) =>
            completedIds.includes(l.id)
          ).length;
          const pct = Math.round(
            (doneInPath / Math.max(1, pathway.lessons.length)) * 100
          );

          return (
            <CmsMagneticCard
              key={pathway.id}
              className="rounded-2xl border p-5 flex flex-col justify-between gap-4"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#C59B27]"
                  >
                    {pathway.level}
                  </span>
                  <span className="text-xs font-semibold opacity-80">
                    {doneInPath}/{pathway.lessons.length} ({pct}%)
                  </span>
                </div>

                <div>
                  <h3 className="font-serif text-lg font-bold leading-snug">
                    {pathway.title}
                  </h3>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="mt-1 text-xs leading-relaxed"
                  >
                    {pathway.subtitle}
                  </p>
                </div>

                {/* Progress Bar */}
                <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                  <div
                    style={{
                      width: `${pct}%`,
                      backgroundColor: "var(--accent-primary)",
                    }}
                    className="h-full transition-all duration-300"
                  />
                </div>

                {/* Lesson Checklist */}
                <div className="space-y-2 pt-1">
                  {pathway.lessons.map((lesson) => {
                    const checked = completedIds.includes(lesson.id);
                    return (
                      <div
                        key={lesson.id}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-xl border p-3 text-xs space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void toggleLesson(lesson.id)}
                            aria-pressed={checked}
                            className="flex items-start gap-2 text-left font-semibold hover:text-[#C59B27]"
                          >
                            {checked ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="h-4 w-4 opacity-50 shrink-0 mt-0.5" />
                            )}
                            <span className={checked ? "line-through opacity-75" : ""}>
                              {lesson.title}
                            </span>
                          </button>
                          <span className="inline-flex items-center gap-0.5 text-[10px] opacity-70 shrink-0">
                            <Clock className="h-3 w-3" />
                            {lesson.estimatedMinutes}m
                          </span>
                        </div>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="pl-6 text-[11px] leading-relaxed"
                        >
                          {lesson.summary}
                        </p>
                        <div className="pl-6 flex items-center justify-between gap-2 text-[10px]">
                          <span className="opacity-70 truncate">
                            {lesson.reference}
                          </span>
                          <Link
                            href={lesson.href}
                            className="font-bold text-[#C59B27] hover:underline shrink-0 inline-flex items-center gap-0.5"
                          >
                            Open <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CmsMagneticCard>
          );
        })}
      </div>
    </CmsSection>
  );
}
