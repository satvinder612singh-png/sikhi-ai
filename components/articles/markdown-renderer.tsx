"use client";

import React from "react";
import { sanitizeMarkdownHref } from "@/lib/citations";

const GURMUKHI_RE = /[\u0A00-\u0A7F]/;

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRe =
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]\n]+\]\([^)\s]+\)|\[\^[a-zA-Z0-9_-]{1,20}\])/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`b-${key++}`} className="font-bold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={`i-${key++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`c-${key++}`}
          style={{
            backgroundColor: "var(--theme-card-darker)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded px-1.5 py-0.5 text-[0.9em] font-mono border break-all"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("[^") && token.endsWith("]")) {
      const fnId = token.slice(2, -1);
      parts.push(
        <sup key={`fn-${key++}`} className="mx-0.5">
          <a
            href={`#fn-${encodeURIComponent(fnId)}`}
            id={`fnref-${encodeURIComponent(fnId)}`}
            style={{ color: "var(--accent-text, var(--accent-primary))" }}
            className="font-bold hover:underline"
          >
            [{fnId}]
          </a>
        </sup>
      );
    } else if (token.startsWith("[") && token.includes("](") && token.endsWith(")")) {
      const splitIdx = token.indexOf("](");
      const label = token.slice(1, splitIdx);
      const rawUrl = token.slice(splitIdx + 2, -1);
      const safeHref = sanitizeMarkdownHref(rawUrl);
      if (safeHref) {
        const isExternal = /^https?:\/\//i.test(safeHref);
        parts.push(
          <a
            key={`a-${key++}`}
            href={safeHref}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer nofollow" : undefined}
            style={{ color: "var(--accent-text, var(--accent-primary))" }}
            className="underline underline-offset-2 hover:opacity-80 break-words"
          >
            {label}
          </a>
        );
      } else {
        // Unsafe URL scheme (e.g., javascript:, data:) rendered strictly as plain text
        parts.push(label);
      }
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }
  return parts;
}

export function ArticleMarkdownRenderer({ content }: { content: string }) {
  const rawLines = content.replace(/\r\n/g, "\n").split("\n");
  const footnotes: { id: string; text: string }[] = [];
  const lines: string[] = [];

  // Extract Markdown footnote definitions (`[^1]: Footnote text`)
  for (const line of rawLines) {
    const fnMatch = line.match(/^\[\^([a-zA-Z0-9_-]{1,20})\]:\s*(.+)$/);
    if (fnMatch) {
      footnotes.push({ id: fnMatch[1], text: fnMatch[2].trim() });
    } else {
      lines.push(line);
    }
  }
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(
        <hr
          key={`hr-${blockKey++}`}
          style={{ borderColor: "var(--border-subtle)" }}
          className="my-8 border-t"
        />
      );
      i += 1;
      continue;
    }

    // Fenced code block (``` ... ```)
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith("```")) {
        i += 1;
      }
      blocks.push(
        <div
          key={`pre-${blockKey++}`}
          style={{
            backgroundColor: "var(--theme-card-darker)",
            borderColor: "var(--card-border)",
          }}
          className="my-4 w-full max-w-full overflow-x-auto rounded-xl border"
        >
          <pre className="p-4 text-xs sm:text-sm font-mono leading-relaxed">
            <code>{codeLines.join("\n")}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Pipe Markdown table (| col | col |)
    if (
      trimmed.startsWith("|") &&
      trimmed.includes("|", 1) &&
      i + 1 < lines.length &&
      /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(lines[i + 1].trim())
    ) {
      const splitRow = (line: string) =>
        line
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((cell) => cell.trim());

      const headers = splitRow(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }

      blocks.push(
        <div
          key={`tbl-${blockKey++}`}
          style={{
            borderColor: "var(--card-border)",
            backgroundColor: "var(--bg-surface)",
          }}
          className="my-5 w-full max-w-full overflow-x-auto rounded-xl border"
        >
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--card-border)",
              }}
              className="border-b"
            >
              <tr>
                {headers.map((h, hIdx) => (
                  <th key={hIdx} className="px-3.5 py-2.5 font-bold whitespace-nowrap">
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-black/10 dark:divide-white/10">
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {headers.map((_, cIdx) => (
                    <td key={cIdx} className="px-3.5 py-2.5 align-top">
                      {renderInlineMarkdown(row[cIdx] || "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const hasGurmukhi = GURMUKHI_RE.test(headingText);
      if (level === 1) {
        blocks.push(
          <h2
            key={`h1-${blockKey++}`}
            lang={hasGurmukhi ? "pa" : undefined}
            className={`${
              hasGurmukhi ? "font-gurmukhi" : "font-serif"
            } text-2xl sm:text-3xl font-bold tracking-tight pt-4`}
          >
            {renderInlineMarkdown(headingText)}
          </h2>
        );
      } else if (level === 2) {
        blocks.push(
          <h3
            key={`h2-${blockKey++}`}
            lang={hasGurmukhi ? "pa" : undefined}
            className={`${
              hasGurmukhi ? "font-gurmukhi" : "font-serif"
            } text-xl sm:text-2xl font-bold tracking-tight pt-3`}
          >
            {renderInlineMarkdown(headingText)}
          </h3>
        );
      } else {
        blocks.push(
          <h4
            key={`h3-${blockKey++}`}
            lang={hasGurmukhi ? "pa" : undefined}
            className={`${
              hasGurmukhi ? "font-gurmukhi" : "font-serif"
            } text-lg sm:text-xl font-bold pt-2`}
          >
            {renderInlineMarkdown(headingText)}
          </h4>
        );
      }
      i += 1;
      continue;
    }

    // Gurbani Pankti / Editorial Blockquote (> ...)
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      const combined = quoteLines.join("\n");
      const hasGurmukhi = GURMUKHI_RE.test(combined);
      blocks.push(
        <blockquote
          key={`bq-${blockKey++}`}
          style={{
            backgroundColor: "var(--theme-card-darker)",
            borderColor: "var(--border-subtle)",
          }}
          className="my-5 rounded-2xl border border-l-4 border-l-[#C59B27] px-5 py-4 space-y-2"
        >
          {quoteLines.map((qLine, idx) => {
            const lineIsGurmukhi = GURMUKHI_RE.test(qLine);
            return (
              <p
                key={idx}
                lang={lineIsGurmukhi ? "pa" : undefined}
                className={
                  lineIsGurmukhi
                    ? "font-gurmukhi text-xl sm:text-2xl font-bold leading-[1.7] text-[var(--theme-text-primary)]"
                    : hasGurmukhi
                      ? "text-sm sm:text-base italic leading-[1.65] text-[var(--theme-text-primary)]"
                      : "font-serif text-lg sm:text-xl italic leading-[1.65] text-[var(--theme-text-primary)]"
                }
              >
                {renderInlineMarkdown(qLine)}
              </p>
            );
          })}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${blockKey++}`} className="my-4 space-y-2.5 pl-1">
          {listItems.map((item, idx) => {
            const hasPa = GURMUKHI_RE.test(item);
            return (
              <li
                key={idx}
                lang={hasPa ? "pa" : undefined}
                className={`flex items-start gap-3 text-base sm:text-lg leading-[1.65] text-[var(--theme-text-primary)] ${
                  hasPa ? "font-gurmukhi" : ""
                }`}
              >
                <span
                  aria-hidden="true"
                  style={{ color: "var(--accent-text, var(--accent-primary))" }}
                  className="mt-1 font-bold"
                >
                  •
                </span>
                <span>{renderInlineMarkdown(item)}</span>
              </li>
            );
          })}
        </ul>
      );
      continue;
    }

    // Standard paragraph (collect consecutive non-special lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,3}\s+|>|[-*•]\s+|-{3,}|\*{3,}|```|\|)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    const paraText = paraLines.join(" ");
    const isGurmukhi = GURMUKHI_RE.test(paraText);
    blocks.push(
      <p
        key={`p-${blockKey++}`}
        lang={isGurmukhi ? "pa" : undefined}
        className={`text-base sm:text-[1.08rem] leading-[1.65] text-[var(--theme-text-primary)] break-words [overflow-wrap:anywhere] ${
          isGurmukhi ? "font-gurmukhi text-lg sm:text-xl" : ""
        }`}
      >
        {renderInlineMarkdown(paraText)}
      </p>
    );
  }

  return (
    <div className="space-y-4 prose-reading min-w-0 max-w-full break-words [overflow-wrap:anywhere]">
      {blocks}
      {footnotes.length > 0 && (
        <section
          aria-label="Footnotes"
          style={{ borderColor: "var(--border-subtle)" }}
          className="mt-8 pt-5 border-t space-y-2"
        >
          <p className="text-xs font-extrabold uppercase tracking-wider opacity-70">
            Footnotes
          </p>
          <ol className="space-y-1.5 text-xs sm:text-sm leading-relaxed">
            {footnotes.map((fn) => (
              <li
                key={fn.id}
                id={`fn-${encodeURIComponent(fn.id)}`}
                className="flex items-start gap-2"
              >
                <a
                  href={`#fnref-${encodeURIComponent(fn.id)}`}
                  style={{ color: "var(--accent-text, var(--accent-primary))" }}
                  className="font-bold shrink-0 hover:underline"
                >
                  [{fn.id}]
                </a>
                <span>{renderInlineMarkdown(fn.text)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
