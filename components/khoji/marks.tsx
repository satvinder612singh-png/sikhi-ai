import { BookOpen, CalendarDays, Compass, Globe2, Landmark, Lightbulb, MapPin, ScrollText, UserRound, Users } from "lucide-react";
import type { KhojiEvidence, KhojiKind, KhojiLinkClass } from "@/lib/khoji/types";
import { EVIDENCE_META } from "@/lib/khoji/types";

const ICON = {
  person: UserRound, place: MapPin, site: Landmark, event: CalendarDays, journey: Compass, bani: BookOpen,
  manuscript: ScrollText, idea: Lightbulb, tradition: Users, world: Globe2,
} satisfies Record<KhojiKind, unknown>;
export function KindIcon({ kind, size = 20 }: { kind: KhojiKind; size?: number }) {
  const Icon = ICON[kind];
  return <Icon size={size} aria-hidden strokeWidth={1.75} />;
}

/** One shape per evidence class, so the meaning never depends on colour alone. */
export function EvidenceMark({ evidence, size = 16 }: { evidence: KhojiEvidence | KhojiLinkClass; size?: number }) {
  const shape = evidence === "documented" ? <circle cx="8" cy="8" r="6" className="kj-fill" />
    : evidence === "literary" ? <path d="M8 1.2 14.8 8 8 14.8 1.2 8Z" className="kj-fill" />
    : evidence === "tradition" ? <circle cx="8" cy="8" r="5.2" className="kj-line" />
    : evidence === "disputed" ? <path d="M8 1.8 14.8 14H1.2Z" className="kj-fill" />
    : evidence === "commemorative" ? <rect x="2.4" y="2.4" width="11.2" height="11.2" rx="1.4" className="kj-fill" />
    : evidence === "symbolic" ? <path d="M8 1 9.8 6.2 15 8 9.8 9.8 8 15 6.2 9.8 1 8 6.2 6.2Z" className="kj-fill" />
    : <circle cx="8" cy="8" r="3.4" className="kj-fill" />;
  return <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden className={`kj-mark kj-ev-${evidence}`}>{shape}</svg>;
}
export function EvidenceTag({ evidence, pa }: { evidence: KhojiEvidence; pa?: boolean }) {
  const meta = EVIDENCE_META[evidence];
  return <span className="kj-tag" title={meta.blurb}><EvidenceMark evidence={evidence} size={13} />{pa ? meta.pa : meta.en}</span>;
}
/** Shows Gurmukhi inside an English label in the site's Gurmukhi typeface, so signs such as ੴ keep their own width. */
export function Name({ text }: { text: string }) {
  return <>{text.split(/([\u0A00-\u0A7F]+(?:[\s·/]+[\u0A00-\u0A7F]+)*)/).map((part, i) => (i % 2 ? <span key={i} lang="pa" className="kj-gurmukhi kj-inline">{part}</span> : part))}</>;
}
/** A closing bracket is dropped from a name where room is tight. The reader always shows the full name. */
export const short = (title: string) => title.replace(/\s*\([^)]*\)\s*$/, "");
