import { VIEW_NAME, type Debate } from "@/lib/gurus/types";

/** Where the sources differ: the approved wording first, then every view with its source, kept apart by kind of evidence. It opens without any script. */
export function DebateBox({ d }: { d: Debate }) {
  return (
    <section className="gr-debate" id="debate" aria-label={d.label}>
      <h2>{d.label}</h2>
      <p>{d.statement}</p>
      <details className="dr-part">
        <summary><h3>{d.title}</h3></summary>
        <div>
          {d.groups.map((g) => (
            <section key={g.kind} data-kind={g.kind}>
              <h4>{VIEW_NAME[g.kind][0]}</h4><p className="dr-muted">{VIEW_NAME[g.kind][1]}</p>
              <ul>{g.rows.map((r, i) => <li key={i}><b>{r.date}</b><p>{r.says}</p><p className="gr-from">{r.link ? <a className="wd-link" href={r.link} target="_blank" rel="noopener noreferrer">{r.source}</a> : r.source}. Written: {r.written.charAt(0).toLowerCase() + r.written.slice(1)}.</p><p className="gr-from"><span className="gr-pill">{r.evidence} evidence</span> {r.how}</p></li>)}</ul>
            </section>
          ))}
          {d.note && <p>{d.note}</p>}
          <h4>Correction history</h4>
          <ul className="gr-was">{d.changes.map((c, i) => <li key={i}><b>{c.on}</b><p>Before: &ldquo;{c.was}&rdquo;</p><p>Now: &ldquo;{c.now}&rdquo;</p><p>{c.why}</p></li>)}</ul>
        </div>
      </details>
    </section>
  );
}
