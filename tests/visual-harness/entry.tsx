import React from "react";
import { createRoot } from "react-dom/client";
import { LocaleProvider } from "@/components/locale-provider";
import { VisualCmsProvider, useVisualCms } from "@/components/cms/visual-cms-provider";
import { CmsSection, CmsText } from "@/components/cms/editable-text";

/** A realistic page assembled from the real CMS building blocks (inside a plain block <main>, like most pages). */
function Page() {
  const { editMode, setEditMode, canEdit } = useVisualCms();
  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-3">
        <b className="font-serif text-xl">LearnSikhi</b>
        <button id="toggle-edit" disabled={!canEdit} onClick={() => setEditMode(!editMode)} className="rounded-full border px-4 py-1.5 text-sm font-semibold">{editMode ? "Exit editing" : "Edit this page"}</button>
      </header>
      <main className="mx-auto max-w-5xl space-y-8 px-6 py-10">
        <CmsSection sectionKey="demo.hero" label="Hero banner" defaultOrder={0} className="rounded-3xl border border-[var(--border-subtle)] p-10">
          <CmsText slotKey="demo.hero.title" as="h1" className="font-serif text-4xl font-bold" defaultText="Learn Sikhi with calm, trusted guidance" />
          <CmsText slotKey="demo.hero.sub" as="p" className="mt-3 text-lg opacity-80" defaultText="Lessons, quizzes and a verified Granth reader in one place." />
        </CmsSection>
        <CmsSection sectionKey="demo.cards" label="Featured cards" defaultOrder={1}>
          <div className="grid gap-4 sm:grid-cols-3">{["Learn", "Read", "Explore"].map((t) => <div key={t} className="rounded-2xl border border-[var(--border-subtle)] p-5"><b>{t}</b><p className="text-sm opacity-70">Sample card text.</p></div>)}</div>
        </CmsSection>
        <CmsSection sectionKey="demo.reader" label="Granth reader" defaultOrder={2} protectedReason="This holds the verified Granth reader. Its scripture text cannot be edited or removed here. You can still move it." locked={["hide", "remove"]}>
          <div className="rounded-2xl border border-[var(--border-subtle)] p-6">Verified reader placeholder</div>
        </CmsSection>
        <CmsSection sectionKey="demo.news" label="Latest news" defaultOrder={3}>
          <div className="rounded-2xl border border-[var(--border-subtle)] p-6">News list placeholder</div>
        </CmsSection>
        <CmsSection sectionKey="tucked.extra" label="Tucked-away section" defaultOrder={9} defaultHidden><p>Tucked-away content</p></CmsSection>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<LocaleProvider><VisualCmsProvider><Page /></VisualCmsProvider></LocaleProvider>);
