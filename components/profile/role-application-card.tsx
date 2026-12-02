"use client";

import React, { useEffect, useState } from "react";
import { BadgeCheck, BookOpen, ChevronDown, ChevronUp, Shield, Send } from "lucide-react";
import type {
  ApplicableRole,
  RoleApplicationRecord,
} from "@/app/api/role-applications/route";

interface Props {
  currentRole: string;
  defaultName: string;
}

const ROLE_OPTIONS: {
  id: ApplicableRole;
  label: string;
  subtitle: string;
}[] = [
  {
    id: "scholar",
    label: "Verified Scholar",
    subtitle:
      "Open to traditional Sikh scholars (Santhiya/Taksal/Vidyala/Giani), academic researchers, and independent Sikh historians.",
  },
  {
    id: "sevadar",
    label: "Volunteer Sevadar",
    subtitle:
      "Help uphold respectful Sangat dialogue, review reports, verify Samagam flyers, and support learners.",
  },
  {
    id: "verified_organizer",
    label: "Verified Organiser",
    subtitle:
      "Upload and manage verified Gurdwara Samagam, Kirtan, and community event flyers.",
  },
];

export function RoleApplicationCard({ currentRole, defaultName }: Props) {
  const [open, setOpen] = useState(false);
  const [myApps, setMyApps] = useState<RoleApplicationRecord[]>([]);
  const [requestedRole, setRequestedRole] = useState<ApplicableRole>("scholar");
  const [applicantName, setApplicantName] = useState(defaultName);
  const [statement, setStatement] = useState("");
  const [researchInterests, setResearchInterests] = useState("");
  const [academicAffiliations, setAcademicAffiliations] = useState("");
  const [traditionalEducation, setTraditionalEducation] = useState("");
  const [languagesScripts, setLanguagesScripts] = useState("");
  const [supportingLinks, setSupportingLinks] = useState("");
  const [contactNote, setContactNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    setApplicantName((prev) => prev || defaultName);
  }, [defaultName]);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#apply-role") {
      setOpen(true);
    }
    let cancelled = false;
    fetch("/api/role-applications?scope=mine", {
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data?.ok && Array.isArray(data.applications)) {
          setMyApps(data.applications as RoleApplicationRecord[]);
        }
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, []);

  if (currentRole === "founder") return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/role-applications", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requested_role: requestedRole,
          applicant_name: applicantName,
          statement,
          research_interests: researchInterests,
          academic_affiliations: academicAffiliations,
          traditional_education: traditionalEducation,
          languages_scripts: languagesScripts,
          supporting_links: supportingLinks,
          contact_note: contactNote,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && data.application) {
        setMyApps((prev) => [data.application as RoleApplicationRecord, ...prev]);
        setStatement("");
        setSupportingLinks("");
        setContactNote("");
        setFeedback({
          type: "ok",
          text: "Your private application has been submitted for Founder review.",
        });
      } else {
        setFeedback({
          type: "err",
          text: data?.error || "Could not submit application.",
        });
      }
    } catch {
      setFeedback({ type: "err", text: "Network error submitting application." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="apply-role"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
      className="rounded-2xl border p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-4 h-4 text-[#C59B27]" />
            <h2 className="font-serif text-base font-bold">
              Apply for Verified Scholar, Sevadar, or Organiser Role
            </h2>
          </div>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs leading-relaxed"
          >
            Formal university degrees are not required. Traditional Sikh scholars,
            independent historians, community Sevadars, and Gurdwara organisers are
            warmly welcomed. Applications are private and visible only to you and
            Founders.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold shrink-0 hover:border-[var(--accent-primary)]"
        >
          {open ? (
            <>
              Hide <ChevronUp className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              Apply <ChevronDown className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>

      {myApps.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider opacity-70">
            Your Private Applications
          </p>
          <div className="space-y-2">
            {myApps.map((app) => (
              <div
                key={app.id}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  {app.requested_role === "scholar" ? (
                    <BookOpen className="w-3.5 h-3.5 text-purple-400" />
                  ) : (
                    <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span className="font-semibold capitalize">
                    {app.requested_role.replace("_", " ")}
                  </span>
                  <span className="opacity-60">
                    ({new Date(app.created_at).toLocaleDateString()})
                  </span>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                    app.status === "approved"
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                      : app.status === "declined"
                        ? "border-red-500/40 bg-red-500/15 text-red-400"
                        : "border-amber-500/40 bg-amber-500/15 text-amber-400"
                  }`}
                >
                  {app.status}
                </span>
                {app.review_note && (
                  <p className="w-full text-[11px] opacity-80 pt-1">
                    Note: {app.review_note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {open && (
        <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {ROLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRequestedRole(opt.id)}
                style={{
                  backgroundColor:
                    requestedRole === opt.id
                      ? "var(--bg-tertiary)"
                      : "transparent",
                  borderColor:
                    requestedRole === opt.id
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                }}
                className="rounded-xl border p-3 text-left transition-colors"
              >
                <div className="text-xs font-bold">{opt.label}</div>
                <div
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-[11px] mt-1 leading-snug"
                >
                  {opt.subtitle}
                </div>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium opacity-80">Your Name</label>
              <input
                type="text"
                required
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium opacity-80">
                Languages & Scripts (optional)
              </label>
              <input
                type="text"
                value={languagesScripts}
                onChange={(e) => setLanguagesScripts(e.target.value)}
                placeholder="e.g., Gurmukhi, Braj, Persian, English, Punjabi"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium opacity-80">
              Background, Study & How You Wish to Contribute *
            </label>
            <textarea
              required
              minLength={20}
              rows={3}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              placeholder="Share your traditional Sikh education, independent research, academic background, or Seva experience..."
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
          </div>

          {requestedRole === "scholar" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-80">
                  Traditional Sikh Education & Experience (optional)
                </label>
                <input
                  type="text"
                  value={traditionalEducation}
                  onChange={(e) => setTraditionalEducation(e.target.value)}
                  placeholder="e.g., Santhiya, Katha, Vidyala, Taksal, Raag, independent study"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium opacity-80">
                  Academic / Institutional Affiliations (optional)
                </label>
                <input
                  type="text"
                  value={academicAffiliations}
                  onChange={(e) => setAcademicAffiliations(e.target.value)}
                  placeholder="University, institute, or Independent Researcher"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-medium opacity-80">
                  Research Interests (optional)
                </label>
                <input
                  type="text"
                  value={researchInterests}
                  onChange={(e) => setResearchInterests(e.target.value)}
                  placeholder="e.g., Puratan Janamsakhis, Gurbani grammar, 18th-century Sikh history"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium opacity-80">
                Supporting Links / Published Works (optional, one per line)
              </label>
              <textarea
                rows={2}
                value={supportingLinks}
                onChange={(e) => setSupportingLinks(e.target.value)}
                placeholder="https://..."
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium opacity-80">
                Private Verification Note / Reference (optional)
              </label>
              <textarea
                rows={2}
                value={contactNote}
                onChange={(e) => setContactNote(e.target.value)}
                placeholder="Optional Gurdwara reference or private note for Founders only"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
            </div>
          </div>

          {feedback && (
            <p
              className={`text-xs font-medium ${
                feedback.type === "ok" ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {feedback.text}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--cta-text)",
            }}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold hover:brightness-105 disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? "Submitting..." : "Submit Private Application"}
          </button>
        </form>
      )}
    </section>
  );
}
