"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Download, Share2, X } from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";

export interface QuoteCardPayload {
  title: string;
  gurmukhi?: string;
  quoteText: string;
  citation: string;
  sourceUrl?: string;
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function QuoteCardModal({
  open,
  quote,
  onClose,
}: {
  open: boolean;
  quote: QuoteCardPayload | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !quote) return null;

  const formattedShareText = [
    quote.gurmukhi ? `${quote.gurmukhi}` : "",
    quote.quoteText ? `"${quote.quoteText}"` : "",
    `— ${quote.citation}`,
    quote.sourceUrl ? `Read on LearnSikhi.com: ${quote.sourceUrl}` : "LearnSikhi.com",
  ]
    .filter(Boolean)
    .join("\n\n");

  const handleCopy = async () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(formattedShareText).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPng = () => {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 760;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Heritage dark darbar backdrop
    const grad = ctx.createLinearGradient(0, 0, 1200, 760);
    grad.addColorStop(0, "#12151F");
    grad.addColorStop(1, "#1D1810");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 760);

    // Subtle double gold border
    ctx.strokeStyle = "rgba(197, 155, 39, 0.72)";
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, 1128, 688);
    ctx.strokeStyle = "rgba(197, 155, 39, 0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(48, 48, 1104, 664);

    // Eyebrow
    ctx.fillStyle = "#E5C158";
    ctx.font = "600 22px Georgia, serif";
    ctx.fillText(quote.title.toUpperCase(), 86, 110);

    let y = 175;
    if (quote.gurmukhi) {
      ctx.fillStyle = "#FAF8F5";
      ctx.font = "700 34px sans-serif";
      const gLines = wrapCanvasLines(ctx, quote.gurmukhi, 1020).slice(0, 3);
      for (const gl of gLines) {
        ctx.fillText(gl, 86, y);
        y += 50;
      }
      y += 20;
    }

    ctx.fillStyle = "#F5EFE3";
    ctx.font = "italic 30px Georgia, serif";
    const eLines = quote.quoteText ? wrapCanvasLines(ctx, `"${quote.quoteText}"`, 1020).slice(0, 6) : [];
    for (const el of eLines) {
      ctx.fillText(el, 86, y);
      y += 44;
    }

    // Citation footer
    ctx.fillStyle = "#C59B27";
    ctx.font = "600 22px sans-serif";
    ctx.fillText(quote.citation, 86, 650);
    ctx.fillStyle = "rgba(250, 248, 245, 0.65)";
    ctx.font = "500 18px sans-serif";
    ctx.fillText("LearnSikhi.com — Verified Educational Archive", 86, 686);

    const pngUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = "learnsikhi-quote-card.png";
    link.click();
  };

  return (
    <ModalPortal lockScroll>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shareable Quote Card"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-[210] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      >
        <div
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          className="w-full max-w-xl rounded-2xl border p-5 sm:p-6 shadow-2xl space-y-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-serif text-lg font-bold">
              <Share2 className="h-4 w-4 text-gold" />
              <span>Shareable Quote &amp; Citation Card</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quote card modal"
              style={{ borderColor: "var(--border-subtle)" }}
              className="rounded-lg border p-1.5 hover:border-gold"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            style={{
              background: "linear-gradient(135deg, #12151F 0%, #1D1810 100%)",
              borderColor: "rgba(197, 155, 39, 0.55)",
              color: "#FAF8F5",
            }}
            className="rounded-2xl border p-6 sm:p-7 space-y-4 shadow-inner"
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-light">
              {quote.title}
            </p>
            {quote.gurmukhi && (
              <p lang="pa" className="font-gurmukhi text-xl sm:text-2xl font-bold leading-relaxed">
                {quote.gurmukhi}
              </p>
            )}
            {quote.quoteText && (
              <blockquote className="font-serif text-base sm:text-lg italic leading-relaxed text-[#F5EFE3]">
                &ldquo;{quote.quoteText}&rdquo;
              </blockquote>
            )}
            <div className="border-t border-white/15 pt-3 text-xs space-y-0.5">
              <p className="font-semibold text-gold-light">{quote.citation}</p>
              <p className="opacity-70">LearnSikhi.com — Authentic Educational Reference</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handleCopy}
              style={{ borderColor: "var(--border-subtle)" }}
              className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold hover:border-gold"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied Quote & Citation" : "Copy Quote & Citation"}
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              style={{
                backgroundColor: "var(--accent-primary)",
                color: "var(--cta-text)",
              }}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold hover:brightness-105"
            >
              <Download className="h-3.5 w-3.5" />
              Download Image Card (PNG)
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
