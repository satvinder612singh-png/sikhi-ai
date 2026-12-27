"use client";

import React, { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { KhojiEditorialStudio, type StudioSubTab } from "@/components/khoji/khoji-editorial-studio";
import { ChapterEditor } from "@/components/khoji/preview/chapter-editor";
import { Corrections } from "@/components/khoji/preview/corrections";
import { MergedResearch } from "@/components/khoji/preview/merged-research";
import { ResearchImport } from "@/components/khoji/preview/research-import";
import { replaceClaimInDataset, type ClaimUpdatePatch, type DocumentReviewPatch, type KnowledgeDataset, type VerificationUpdatePatch } from "@/lib/knowledge/schema";
import type { MergeView } from "@/lib/knowledge/merge-view";
import type { DocumentCard } from "@/lib/knowledge/views";

export type StudioTab = "corrections" | "edit" | "import" | "merged" | StudioSubTab;
export const STUDIO_TABS: { id: StudioTab; label: string }[] = [{ id: "corrections", label: "Corrections" }, { id: "edit", label: "Edit a chapter" }, { id: "import", label: "Add research" }, { id: "merged", label: "What was merged" }, { id: "review", label: "Chapters and claims" }, { id: "verification", label: "To verify" }, { id: "coverage", label: "Coverage" }, { id: "missing", label: "Missing research" }, { id: "essays", label: "Essay plans" }];

export function Studio({ initial, cards, tab: first, chapter, merged }: { initial: KnowledgeDataset; cards: DocumentCard[]; tab: StudioTab; chapter: string | null; merged: MergeView | null }) {
  const router = useRouter(), [data, setData] = useState(initial), [tab, setTab] = useState<StudioTab>(first), [error, setError] = useState<string | null>(null);
  const save = useCallback(async (url: string, body: object) => { try { const r = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), d = await r.json(); return r.ok && d.ok ? { ok: true as const, d } : { ok: false as const, error: (d.error as string) || "This was not saved." }; } catch { return { ok: false as const, error: "This was not saved. Check that the preview is still running." }; } }, []);
  const choose = (t: StudioTab) => { setTab(t); const u = new URL(window.location.href); u.search = `?tab=${t}`; window.history.replaceState(null, "", u); };
  const count: Partial<Record<StudioTab, number>> = { corrections: initial.corrections?.filter((c) => !c.partOf).length, verification: data.verificationQueue?.length, missing: data.missingResearch?.length, essays: data.sikhStacksEssays?.length };
  return (
    <div className="ks-page">
      <div className="ks-title"><h1>Editorial Studio</h1><p>Only you can see this. Nothing here publishes anything.</p></div>
      <div role="tablist" aria-label="Editorial Studio" className="ks-tabs">{STUDIO_TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => choose(t.id)}>{t.label}{count[t.id] !== undefined && <span>{count[t.id]}</span>}</button>)}</div>
      {error && <p className="ks-warning" role="alert">{error}</p>}
      {tab === "corrections" ? <Corrections initial={initial.corrections ?? []} documents={cards} claims={Object.fromEntries(data.claims.map((c) => [c.id, c.assertion]))} chapter={chapter} />
        : tab === "edit" ? <ChapterEditor cards={cards} chapter={chapter} />
        : tab === "import" ? <ResearchImport />
        : tab === "merged" ? <MergedResearch view={merged} />
        : <KhojiEditorialStudio dataset={data} activeSubTab={tab} onFocusEntityInMap={(id) => router.push(`/khoji-preview/map?node=${encodeURIComponent(id)}`)} onOpenInParallel={() => router.push("/khoji-preview/parallel")}
            onUpdateDocumentReview={async (slug: string, patch: DocumentReviewPatch) => { const r = await save("/api/khoji/documents", { slug, patch }); if (r.ok) setData((p) => ({ ...p, documents: p.documents.map((d) => (d.slug === slug ? { ...r.d.document, fullMarkdown: "", levels: [] } : d)) })); return r.ok ? { ok: true } : r; }}
            onUpdateClaim={async (claimId: string, patch: ClaimUpdatePatch) => { const r = await save("/api/khoji/claims", { claimId, patch }); setError(r.ok ? null : r.error); if (r.ok) setData((p) => replaceClaimInDataset(p, r.d.claim)); }}
            onUpdateVerification={async (itemId: string, patch: VerificationUpdatePatch) => { const r = await save("/api/khoji/verification", { itemId, patch }); if (r.ok) setData((p) => ({ ...p, verificationQueue: (p.verificationQueue ?? []).map((v) => (v.id === itemId ? r.d.item : v)) })); return r.ok ? { ok: true } : r; }} />}
    </div>
  );
}
