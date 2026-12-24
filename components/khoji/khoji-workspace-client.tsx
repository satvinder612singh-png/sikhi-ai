"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  Clock,
  Globe2,
  LogOut,
  Network,
  ShieldCheck,
} from "lucide-react";
import "@/app/khoji-preview/khoji-preview.css";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { KhojiBeginnerJourneys } from "@/components/khoji/khoji-beginner-journeys";
import {
  KhojiEditorialStudio,
  type StudioSubTab,
} from "@/components/khoji/khoji-editorial-studio";
import {
  KhojiKnowledgeMap,
  type FocusDepth,
} from "@/components/khoji/khoji-knowledge-map";
import { KhojiParallelHistory } from "@/components/khoji/khoji-parallel-history";
import { KhojiResearchLibrary } from "@/components/khoji/khoji-research-library";
import { KhojiWorldAtlas } from "@/components/khoji/khoji-world-atlas";
import {
  replaceClaimInDataset,
  type ClaimUpdatePatch,
  type DocumentReviewPatch,
  type HistoricalClaim,
  type KnowledgeDataset,
  type ResearchDocumentRecord,
  type SourceVerificationItem,
  type VerificationUpdatePatch,
  type WorldHistoryRegion,
} from "@/lib/knowledge/schema";

type ActiveView = "map" | "atlas" | "parallel" | "library" | "studio";

function clampYear(y: number): number {
  if (!Number.isFinite(y)) return 1500;
  return Math.max(1469, Math.min(1539, Math.round(y)));
}

export function KhojiWorkspaceClient({
  initialDataset,
  initialView = "map",
  initialNodeId = null,
}: {
  initialDataset: KnowledgeDataset;
  initialView?: ActiveView;
  initialNodeId?: string | null;
}) {
  const [dataset, setDataset] = useState<KnowledgeDataset>(initialDataset);
  const [activeView, setActiveView] = useState<ActiveView>(initialView);
  const [studioSubTab, setStudioSubTab] = useState<StudioSubTab>("review");
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(
    initialNodeId ?? "guru-nanak"
  );
  const [focusDepth, setFocusDepth] = useState<FocusDepth>("all");
  const [activeYear, setActiveYear] = useState<number>(1500);
  const [activeRegion, setActiveRegion] = useState<"all" | WorldHistoryRegion>("all");
  const [activeThemeId, setActiveThemeId] = useState<string | null>(null);
  const [claimBusyId, setClaimBusyId] = useState<string | null>(null);
  const [claimFeedback, setClaimFeedback] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const v = params.get("view");
    const st = params.get("studioTab");
    const n = params.get("node");
    const d = params.get("depth");
    const y = params.get("year");
    const r = params.get("region");
    const t = params.get("theme");

    if (
      v === "map" ||
      v === "atlas" ||
      v === "parallel" ||
      v === "library" ||
      v === "studio"
    ) {
      setActiveView(v);
    }
    if (
      st === "review" ||
      st === "coverage" ||
      st === "verification" ||
      st === "essays" ||
      st === "missing"
    ) {
      setStudioSubTab(st);
    }
    if (n && initialDataset.entities.some((e) => e.id === n)) {
      setSelectedEntityId(n);
    }
    if (d === "all" || d === "1" || d === "2") setFocusDepth(d);
    if (y) setActiveYear(clampYear(Number(y)));
    if (
      r === "all" ||
      r === "punjab-south-asia" ||
      r === "europe" ||
      r === "middle-east-central-asia" ||
      r === "east-southeast-asia" ||
      r === "africa" ||
      r === "americas"
    ) {
      setActiveRegion(r);
    }
    if (t) setActiveThemeId(t);
  }, [initialDataset.entities]);

  const updateUrlParam = useCallback((updates: Record<string, string | null>) => {
    const url = new URL(window.location.href);
    for (const [k, v] of Object.entries(updates)) {
      if (v === null || v === "") url.searchParams.delete(k);
      else url.searchParams.set(k, v);
    }
    window.history.replaceState({}, "", url.toString());
  }, []);

  const handleSelectEntity = useCallback(
    (id: string | null) => {
      setSelectedEntityId(id);
      updateUrlParam({ node: id });
    },
    [updateUrlParam]
  );

  const handleChangeFocusDepth = useCallback(
    (depth: FocusDepth) => {
      setFocusDepth(depth);
      updateUrlParam({ depth: depth === "all" ? null : depth });
    },
    [updateUrlParam]
  );

  const handleChangeYear = useCallback(
    (year: number) => {
      const clamped = clampYear(year);
      setActiveYear(clamped);
      updateUrlParam({ year: String(clamped) });
    },
    [updateUrlParam]
  );

  const handleChangeRegion = useCallback(
    (region: "all" | WorldHistoryRegion) => {
      setActiveRegion(region);
      updateUrlParam({ region: region === "all" ? null : region });
    },
    [updateUrlParam]
  );

  const handleChangeThemeId = useCallback(
    (themeId: string | null) => {
      setActiveThemeId(themeId);
      updateUrlParam({ theme: themeId });
    },
    [updateUrlParam]
  );

  const handleSwitchView = useCallback(
    (view: ActiveView) => {
      setActiveView(view);
      updateUrlParam({ view });
    },
    [updateUrlParam]
  );

  const handleChangeStudioSubTab = useCallback(
    (tab: StudioSubTab) => {
      setStudioSubTab(tab);
      updateUrlParam({ view: "studio", studioTab: tab });
    },
    [updateUrlParam]
  );

  const handleFocusEntityInMap = useCallback(
    (entityId: string, depth?: FocusDepth) => {
      setSelectedEntityId(entityId);
      if (depth) setFocusDepth(depth);
      setActiveView("map");
      updateUrlParam({
        view: "map",
        node: entityId,
        depth: depth && depth !== "all" ? depth : null,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [updateUrlParam]
  );

  const handleOpenInAtlas = useCallback(
    (entityId: string, year?: number) => {
      setSelectedEntityId(entityId);
      const nextYear = year ? clampYear(year) : activeYear;
      setActiveYear(nextYear);
      setActiveView("atlas");
      updateUrlParam({ view: "atlas", node: entityId, year: String(nextYear) });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [activeYear, updateUrlParam]
  );

  const handleOpenInParallel = useCallback(
    (entityId: string, year?: number) => {
      setSelectedEntityId(entityId);
      const nextYear = year ? clampYear(year) : activeYear;
      setActiveYear(nextYear);
      setActiveView("parallel");
      updateUrlParam({ view: "parallel", node: entityId, year: String(nextYear) });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [activeYear, updateUrlParam]
  );

  const handleLaunchParallelJourney = useCallback(
    (params: { year?: number; themeId?: string | null; region?: "all" }) => {
      const nextYear = params.year ? clampYear(params.year) : activeYear;
      setActiveYear(nextYear);
      if (params.themeId !== undefined) setActiveThemeId(params.themeId);
      if (params.region) setActiveRegion(params.region);
      setActiveView("parallel");
      updateUrlParam({
        view: "parallel",
        year: String(nextYear),
        theme: params.themeId ?? null,
        region: null,
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [activeYear, updateUrlParam]
  );

  const handleLockPreview = useCallback(async () => {
    await fetch("/api/khoji/access", { method: "DELETE" });
    window.location.reload();
  }, []);

  const handleUpdateClaim = useCallback(
    async (claimId: string, patch: ClaimUpdatePatch) => {
      setClaimBusyId(claimId);
      setClaimFeedback(null);
      try {
        const res = await fetch("/api/khoji/claims", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ claimId, patch }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          claim?: HistoricalClaim;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.claim) {
          setClaimFeedback(data.error || "Could not update claim.");
          return;
        }
        setDataset((prev) => replaceClaimInDataset(prev, data.claim!));
        setClaimFeedback(
          "Claim updated in preview — all Khoji views & Editorial Studio synced."
        );
      } catch {
        setClaimFeedback("Network error while updating claim.");
      } finally {
        setClaimBusyId(null);
      }
    },
    []
  );

  const handleUpdateDocumentReview = useCallback(
    async (slug: string, patch: DocumentReviewPatch) => {
      try {
        const res = await fetch("/api/khoji/documents", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, patch }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          document?: ResearchDocumentRecord;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.document) {
          return { ok: false, error: data.error || "Update blocked." };
        }
        setDataset((prev) => ({
          ...prev,
          documents: prev.documents.map((d) =>
            d.slug === data.document!.slug ? data.document! : d
          ),
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error while saving document review." };
      }
    },
    []
  );

  const handleUpdateVerification = useCallback(
    async (itemId: string, patch: VerificationUpdatePatch) => {
      try {
        const res = await fetch("/api/khoji/verification", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ itemId, patch }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          item?: SourceVerificationItem;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.item) {
          return { ok: false, error: data.error || "Inspection update blocked." };
        }
        setDataset((prev) => ({
          ...prev,
          verificationQueue: (prev.verificationQueue ?? []).map((v) =>
            v.id === data.item!.id ? data.item! : v
          ),
        }));
        return { ok: true };
      } catch {
        return { ok: false, error: "Network error while saving verification log." };
      }
    },
    []
  );

  const tabItems: { id: ActiveView; label: string; icon: React.ReactNode }[] = [
    { id: "map", label: "Knowledge Map", icon: <Network className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "atlas", label: "World Atlas", icon: <Globe2 className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "parallel", label: "Parallel History", icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "library", label: `Research Library (${dataset.documents.length})`, icon: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> },
    { id: "studio", label: "Editorial Studio", icon: <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" /> },
  ];

  return (
    <div className="discover-preview-root khoji-preview-root min-h-screen">
      <header
        style={{
          backgroundColor: "var(--dp-bg)",
          borderColor: "var(--dp-border)",
        }}
        className="sticky top-0 z-40 w-full border-b backdrop-blur-md"
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-5 min-w-0">
            <Link
              href="/"
              className="discover-focus-ring inline-flex shrink-0 items-center gap-2.5 rounded-xl py-0.5"
            >
              <BrandLogo size="sm" adaptiveBackdrop={false} />
              <span
                style={{ color: "var(--dp-ink)" }}
                className="font-serif text-[21px] sm:text-[23px] font-bold tracking-tight"
              >
                LearnSikhi
              </span>
            </Link>

            <nav
              aria-label="Preview sections"
              className="hidden md:flex items-center gap-5 text-sm"
            >
              <Link
                href="/"
                style={{ color: "var(--dp-ink-muted)" }}
                className="discover-focus-ring rounded font-medium hover:opacity-90"
              >
                Discover
              </Link>
              <Link
                href="/khoji"
                style={{ color: "var(--dp-ink-muted)" }}
                className="discover-focus-ring rounded font-medium hover:opacity-90"
              >
                Khoji
              </Link>
              <span
                style={{
                  color: "var(--dp-ink)",
                  borderColor: "var(--dp-nav-underline)",
                }}
                className="inline-flex min-h-[38px] items-center border-b-2 font-bold"
              >
                Khoji Workspace
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
              <span className="hidden sm:inline">Discover</span>
            </Link>
            <button
              type="button"
              onClick={handleLockPreview}
              title="Sign out of private Khoji preview session"
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Lock</span>
            </button>
            <ThemeSwitcher />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <section className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span
                style={{
                  backgroundColor: "var(--dp-marigold-bg)",
                  borderColor: "var(--dp-marigold-border)",
                  color: "var(--kp-badge-draft-fg)",
                }}
                className="inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold"
              >
                Khoji Platform · Phase 3 Private Preview
              </span>
              <span
                style={{
                  backgroundColor: "var(--dp-surface-subtle)",
                  borderColor: "var(--dp-border)",
                  color: "var(--dp-ink-muted)",
                }}
                className="inline-flex items-center gap-1 rounded-full border px-3 py-0.5 text-xs font-medium"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Server-gated · zero auto-approvals</span>
              </span>
            </div>

            <h1 className="font-serif text-3xl sm:text-[42px] font-bold leading-[1.1] tracking-tight">
              {activeView === "atlas"
                ? "Historical World Atlas (1469–1539)"
                : activeView === "parallel"
                ? "Meanwhile in the World (1469–1539)"
                : activeView === "library"
                ? "Historical Research Library"
                : activeView === "studio"
                ? "Editorial Integrity & Review Studio"
                : "Historical Research & Knowledge Map"}
            </h1>
            <p
              style={{ color: "var(--dp-ink-muted)" }}
              className="text-sm sm:text-base leading-relaxed"
            >
              Synchronised across {dataset.entities.length} entities,{" "}
              {dataset.relations.length} typed links, {dataset.claims.length} claims,{" "}
              {dataset.parallelWorldHistory.length} world events,{" "}
              {dataset.verificationQueue?.length ?? 0} verification items, and{" "}
              {dataset.inventoryStats.draftDocuments} drafts plus Audit 01 (
              {dataset.inventoryStats.totalWordCount.toLocaleString("en-GB")} verbatim words).
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Khoji synchronised views"
            style={{
              backgroundColor: "var(--dp-surface)",
              borderColor: "var(--dp-border)",
            }}
            className="flex flex-wrap items-center gap-1 rounded-2xl border p-1.5 self-start xl:self-auto"
          >
            {tabItems.map((tab) => {
              const selected = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleSwitchView(tab.id)}
                  style={{
                    backgroundColor: selected
                      ? "var(--dp-pill-active-bg)"
                      : "transparent",
                    color: selected
                      ? "var(--dp-pill-active-fg)"
                      : "var(--dp-ink)",
                  }}
                  className="discover-focus-ring inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition whitespace-nowrap"
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Beginner Guided Journeys — collapsed automatically inside Editorial Studio */}
        {activeView !== "studio" && (
          <KhojiBeginnerJourneys
            defaultOpen={activeView === "map"}
            onLaunchAtlas={handleOpenInAtlas}
            onLaunchParallel={handleLaunchParallelJourney}
            onLaunchMap={handleFocusEntityInMap}
          />
        )}

        {activeView === "map" && (
          <KhojiKnowledgeMap
            entities={dataset.entities}
            relations={dataset.relations}
            claims={dataset.claims}
            selectedEntityId={selectedEntityId}
            onSelectEntity={handleSelectEntity}
            focusDepth={focusDepth}
            onChangeFocusDepth={handleChangeFocusDepth}
            onOpenInAtlas={handleOpenInAtlas}
            onOpenInParallel={handleOpenInParallel}
            onUpdateClaim={handleUpdateClaim}
            claimBusyId={claimBusyId}
            claimFeedback={claimFeedback}
          />
        )}

        {activeView === "atlas" && (
          <KhojiWorldAtlas
            entities={dataset.entities}
            routes={dataset.atlasRoutes ?? []}
            polities={dataset.historicalPolities ?? []}
            activeYear={activeYear}
            onChangeYear={handleChangeYear}
            selectedEntityId={selectedEntityId}
            onSelectEntity={handleSelectEntity}
            onOpenInMap={handleFocusEntityInMap}
            onOpenInParallel={handleOpenInParallel}
          />
        )}

        {activeView === "parallel" && (
          <KhojiParallelHistory
            events={dataset.parallelWorldHistory}
            regionalEssays={dataset.regionalEssays ?? []}
            comparativeThemes={dataset.comparativeThemes ?? []}
            parallelSources={dataset.parallelSources ?? []}
            pendingFlags={dataset.pendingVerificationFlags ?? []}
            activeYear={activeYear}
            onChangeYear={handleChangeYear}
            activeRegion={activeRegion}
            onChangeRegion={handleChangeRegion}
            activeThemeId={activeThemeId}
            onChangeThemeId={handleChangeThemeId}
            selectedEventId={selectedEntityId}
            onSelectEvent={handleSelectEntity}
            onOpenInMap={handleFocusEntityInMap}
            onOpenInAtlas={handleOpenInAtlas}
          />
        )}

        {activeView === "library" && (
          <KhojiResearchLibrary
            documents={dataset.documents}
            entities={dataset.entities}
            claims={dataset.claims}
            inventoryStats={dataset.inventoryStats}
            onFocusEntityInMap={handleFocusEntityInMap}
          />
        )}

        {activeView === "studio" && (
          <KhojiEditorialStudio
            dataset={dataset}
            activeSubTab={studioSubTab}
            onChangeSubTab={handleChangeStudioSubTab}
            onUpdateDocumentReview={handleUpdateDocumentReview}
            onUpdateClaim={handleUpdateClaim}
            onUpdateVerification={handleUpdateVerification}
            onFocusEntityInMap={handleFocusEntityInMap}
            onOpenInParallel={(themeId) =>
              handleLaunchParallelJourney({ year: 1526, themeId: themeId ?? null })
            }
          />
        )}
      </main>
    </div>
  );
}
