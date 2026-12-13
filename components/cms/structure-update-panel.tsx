"use client";

import { useId, useMemo, useState } from "react";
import { planStructureUpdate, type StructureChange } from "@/lib/cms-migrations";
import { useVisualCms } from "@/components/cms/visual-cms-provider";

const GROUPS: { area: StructureChange["area"]; kind: StructureChange["kind"]; title: string }[] = [
  { area: "menu", kind: "add", title: "Menu items that will be added" },
  { area: "menu", kind: "update", title: "Menu items that will change" },
  { area: "section", kind: "hide", title: "Sections that will be hidden from visitors" },
  { area: "menu", kind: "not-added", title: "Menu items that will not be added" },
  { area: "menu", kind: "keep", title: "Menu items kept exactly as you set them" },
  { area: "section", kind: "keep", title: "Sections kept exactly as you set them" },
];

/**
 * Founder-only review of the site structure update for an existing site. Nothing changes until the Founder ticks
 * "I have reviewed these changes" and presses Apply. "Undo menu update" reverses only what the update changed.
 */
export function StructureUpdatePanel() {
  const { published, draft, hasUnsavedChanges, capabilities, saving, applyStructureUpdate, revertStructureUpdate, structureUpdate } =
    useVisualCms();
  const plan = useMemo(
    () => planStructureUpdate({ navigation: published.navigation, sections: published.sections, recycleBin: published.recycleBin }),
    [published.navigation, published.sections, published.recycleBin]
  );
  const [reviewed, setReviewed] = useState(false);
  const reviewId = useId();
  const whyId = useId();
  const undoWhyId = useId();

  if (!capabilities?.isFounder) return null;

  const busyReason = draft
    ? "You have a saved draft (perhaps from another tab). Publish or discard it first, so it is not affected."
    : hasUnsavedChanges
      ? "You have unsaved changes. Save and publish, or undo them, first."
      : null;

  if (structureUpdate?.status === "applied") {
    return (
      <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-2 text-[11px]">
        <p className="font-bold">The site structure update is applied.</p>
        <p>
          “Undo menu update” puts back only the menu items and section settings the update changed, and only if nobody
          has changed them since. Your other content, design and drafts are not touched.
        </p>
        <button
          type="button"
          disabled={saving || Boolean(busyReason)}
          aria-describedby={busyReason ? undoWhyId : undefined}
          onClick={() => void revertStructureUpdate()}
          className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 font-semibold disabled:cursor-not-allowed disabled:opacity-50"
        >
          Undo menu update
        </button>
        {busyReason && <p id={undoWhyId} className="opacity-80">{busyReason}</p>}
      </div>
    );
  }

  if (plan.upToDate) return null;

  const blocker = busyReason ?? (!reviewed ? "Tick “I have reviewed these changes” to enable this button." : null);
  const headerAfter = plan.after.filter((n) => n.visible && n.location !== "footer").map((n) => n.label);
  const footerAfter = plan.after.filter((n) => n.visible && n.location !== "header").map((n) => n.label);

  return (
    <section aria-labelledby={`${reviewId}-title`} className="rounded-xl border border-amber-400/50 bg-amber-400/5 p-3 space-y-3 text-[11px]">
      <div className="space-y-1">
        <h3 id={`${reviewId}-title`} className="text-xs font-bold">Site structure update available</h3>
        <p>
          This brings your menu and a few sections in line with the simplified design. Every change is listed below.
          Nothing changes until you apply it, and “Undo menu update” can reverse it afterwards.
        </p>
      </div>

      <div className="space-y-1">
        <p className="font-semibold">Menu after the update</p>
        <p><span className="opacity-70">Top menu:</span> {headerAfter.join(" · ") || "(empty)"}</p>
        <p><span className="opacity-70">Footer:</span> {footerAfter.join(" · ") || "(empty)"}</p>
      </div>

      {GROUPS.map(({ area, kind, title }) => {
        const rows = plan.changes.filter((c) => c.area === area && c.kind === kind);
        if (rows.length === 0) return null;
        return (
          <div key={`${area}-${kind}`} className="space-y-1">
            <p className="font-semibold">{title}</p>
            <ul className="list-disc space-y-0.5 pl-4">
              {rows.map((c) => (
                <li key={c.id}>
                  <span className="font-medium">{c.label}</span>: {c.detail}
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      <div className="space-y-1">
        <p className="font-semibold">Not changed</p>
        <p>{plan.untouched.join("; ")}.</p>
      </div>

      <label htmlFor={`${reviewId}-check`} className="flex items-start gap-2">
        <input id={`${reviewId}-check`} type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} className="mt-0.5" />
        <span>I have reviewed these changes.</span>
      </label>
      <div className="space-y-1">
        <button
          type="button"
          disabled={Boolean(blocker) || saving}
          aria-describedby={blocker ? whyId : undefined}
          onClick={async () => {
            if (await applyStructureUpdate(plan.fingerprint)) setReviewed(false);
          }}
          className="rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-[#14120F] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Apply update
        </button>
        {blocker && <p id={whyId} className="opacity-80">{blocker}</p>}
      </div>
    </section>
  );
}
