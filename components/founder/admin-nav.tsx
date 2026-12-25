"use client";

export type NavGroup = { label: string; items: { id: string; label: string; count?: number }[] };

/** One menu for the whole of Admin: a list beside the page, or a drop-down on a phone. */
export function AdminNav({ groups, current, onPick, note }: { groups: NavGroup[]; current: string; onPick: (id: string) => void; note?: React.ReactNode }) {
  return (
    <nav className="fa fa-nav" aria-label="Admin">
      <label className="fa-nav-small"><span>Section</span><select value={current} onChange={(e) => onPick(e.target.value)}>{groups.map((g) => <optgroup key={g.label} label={g.label}>{g.items.map((i) => <option key={i.id} value={i.id}>{i.label}{i.count ? ` (${i.count})` : ""}</option>)}</optgroup>)}</select></label>
      <div className="fa-nav-list">{groups.map((g) => <section key={g.label} aria-label={g.label}><h2>{g.label}</h2><ul>{g.items.map((i) => <li key={i.id}><a href={`/admin?tab=${i.id}`} aria-current={current === i.id ? "page" : undefined} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onPick(i.id); }}>{i.label}{i.count ? <b aria-label={`${i.count} waiting`}>{i.count}</b> : null}</a></li>)}</ul></section>)}{note}</div>
    </nav>
  );
}
