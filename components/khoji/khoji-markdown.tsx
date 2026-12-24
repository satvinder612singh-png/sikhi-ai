"use client";

import React, { useMemo } from "react";

function headingId(text: string): string {
  const clean = text
    .replace(/\*\*|\*|`/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `sec-${clean.slice(0, 48)}`;
}

/** Wraps Gurmukhi Unicode runs in lang="pa" for clean typography & screen-reader parity. */
function renderWithGurmukhi(str: string, keyPrefix: string): React.ReactNode {
  const gurmukhiRegex = /([\u0A00-\u0A7F][\u0A00-\u0A7F\s।॥,;:!?'"()\-]*[\u0A00-\u0A7F।॥]?)/g;
  if (!gurmukhiRegex.test(str)) return str;
  gurmukhiRegex.lastIndex = 0;

  const out: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  let idx = 0;
  while ((m = gurmukhiRegex.exec(str)) !== null) {
    if (m.index > last) out.push(str.slice(last, m.index));
    out.push(
      <span key={`${keyPrefix}-pa-${idx++}`} lang="pa" className="kp-gurmukhi">
        {m[0]}
      </span>
    );
    last = m.index + m[0].length;
  }
  if (last < str.length) out.push(str.slice(last));
  return out;
}

function renderInline(
  text: string,
  onCitationClick?: (ref: string) => void
): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  // Matches bold, italic, inline code, markdown links, and bracketed/coded source citations
  const tokenRegex =
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\[(?:ASSAM-[A-Z]\d+|H0[58][A-Z]?-[A-Z0-9-]+|HC-U?\d+|\d{1,2})\]|\b(?:H05G-W[S]?\d+|H08A-P01-\d+|WS\d{3})\b)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(renderWithGurmukhi(text.slice(lastIndex, match.index), `t${keyIdx}`));
    }
    const tok = match[0];
    if (tok.startsWith("**") && tok.endsWith("**")) {
      parts.push(
        <strong key={keyIdx++} className="font-bold">
          {renderWithGurmukhi(tok.slice(2, -2), `b${keyIdx}`)}
        </strong>
      );
    } else if (tok.startsWith("*") && tok.endsWith("*")) {
      parts.push(
        <em key={keyIdx++} className="italic">
          {renderWithGurmukhi(tok.slice(1, -1), `i${keyIdx}`)}
        </em>
      );
    } else if (tok.startsWith("`") && tok.endsWith("`")) {
      const inner = tok.slice(1, -1);
      if (/^(?:H05G-W[S]?\d+|H08A-P01-\d+|WS\d{3}|HC-U?\d+|ASSAM-[A-Z]\d+)$/i.test(inner)) {
        parts.push(
          <a
            key={keyIdx++}
            href="#evidence-register"
            onClick={(e) => {
              if (onCitationClick) {
                e.preventDefault();
                onCitationClick(inner);
              }
            }}
            className="kp-citation-chip discover-focus-ring"
            title={`Jump to evidence / source entry for ${inner}`}
          >
            {inner}
          </a>
        );
      } else {
        parts.push(
          <code
            key={keyIdx++}
            style={{
              backgroundColor: "var(--dp-surface-subtle)",
              borderColor: "var(--dp-border)",
            }}
            className="rounded border px-1 py-0.5 text-[0.86em] font-mono"
          >
            {inner}
          </code>
        );
      }
    } else if (tok.includes("](")) {
      const lm = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (lm) {
        parts.push(
          <a
            key={keyIdx++}
            href={lm[2]}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--dp-link)" }}
            className="discover-focus-ring rounded underline underline-offset-4 hover:opacity-85"
          >
            {lm[1]}
          </a>
        );
      } else {
        parts.push(tok);
      }
    } else {
      const refClean = tok.replace(/^\[|\]$/g, "");
      parts.push(
        <a
          key={keyIdx++}
          href="#evidence-register"
          onClick={(e) => {
            if (onCitationClick) {
              e.preventDefault();
              onCitationClick(refClean);
            }
          }}
          className="kp-citation-chip discover-focus-ring"
          title={`Jump to source reference ${refClean}`}
        >
          {tok}
        </a>
      );
    }
    lastIndex = match.index + tok.length;
  }

  if (lastIndex < text.length) {
    parts.push(renderWithGurmukhi(text.slice(lastIndex), `e${keyIdx}`));
  }
  return parts;
}

type Block =
  | { type: "heading"; level: number; text: string; id: string }
  | { type: "hr" }
  | { type: "blockquote"; lines: string[] }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "paragraph"; text: string };

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: Block[] = [];
  const seenHeadingIds = new Map<string, number>();
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (/^-{3,}$|^\*{3,}$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    const hm = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      const text = hm[2].trim();
      const base = headingId(text);
      const count = seenHeadingIds.get(base) || 0;
      seenHeadingIds.set(base, count + 1);
      const id = count === 0 ? base : `${base}-${count + 1}`;
      blocks.push({ type: "heading", level: hm[1].length, text, id });
      i += 1;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: qLines });
      continue;
    }

    if (trimmed.startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i += 1;
      }
      const parsedRows = tableLines
        .map((ln) =>
          ln
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split(/(?<!\\)\|/)
            .map((c) => c.replace(/\\\|/g, "|").trim())
        )
        .filter((cells) => !cells.every((c) => /^:?-{2,}:?$/.test(c)));
      if (parsedRows.length > 0) {
        blocks.push({
          type: "table",
          headers: parsedRows[0],
          rows: parsedRows.slice(1),
        });
      }
      continue;
    }

    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (ulMatch || olMatch) {
      const ordered = Boolean(olMatch);
      const items: string[] = [];
      while (i < lines.length) {
        const t = lines[i].trim();
        const m = ordered
          ? t.match(/^\d+[.)]\s+(.+)$/)
          : t.match(/^[-*]\s+(.+)$/);
        if (!m) break;
        items.push(m[1]);
        i += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    const pLines: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,4}\s|>|\||[-*]\s|\d+[.)]\s|-{3,}$|\*{3,}$)/.test(lines[i].trim())
    ) {
      pLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: "paragraph", text: pLines.join(" ") });
  }

  return blocks;
}

export function KhojiMarkdown({
  markdown,
  className = "",
  onCitationClick,
}: {
  markdown: string;
  className?: string;
  onCitationClick?: (ref: string) => void;
}) {
  const blocks = useMemo(() => parseBlocks(markdown), [markdown]);

  return (
    <div className={`kp-markdown kp-wrap-anywhere text-[15.5px] sm:text-[16.5px] ${className}`}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case "hr":
            return (
              <hr
                key={idx}
                style={{ borderColor: "var(--dp-border)" }}
                className="my-7 border-t"
              />
            );
          case "heading": {
            const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
            return (
              <Tag key={idx} id={block.id}>
                {renderInline(block.text, onCitationClick)}
              </Tag>
            );
          }
          case "blockquote":
            return (
              <blockquote key={idx}>
                {block.lines.map((ln, j) => (
                  <p key={j} className={j === block.lines.length - 1 ? "mb-0" : "mb-2"}>
                    {renderInline(ln, onCitationClick)}
                  </p>
                ))}
              </blockquote>
            );
          case "list":
            if (block.ordered) {
              return (
                <ol key={idx}>
                  {block.items.map((item, j) => (
                    <li key={j}>{renderInline(item, onCitationClick)}</li>
                  ))}
                </ol>
              );
            }
            return (
              <ul key={idx}>
                {block.items.map((item, j) => (
                  <li key={j}>{renderInline(item, onCitationClick)}</li>
                ))}
              </ul>
            );
          case "table":
            return (
              <div key={idx} className="kp-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {block.headers.map((h, hi) => (
                        <th key={hi}>{renderInline(h, onCitationClick)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => (
                          <td key={ci}>{renderInline(cell, onCitationClick)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "paragraph":
            return <p key={idx}>{renderInline(block.text, onCitationClick)}</p>;
        }
      })}
    </div>
  );
}
