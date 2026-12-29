"use client";

import { type ReactNode, useState } from "react";

/** A source or a note that waits behind a small number. Pressing it shows the words in place. */
export function Cite({ say, children }: { say: string; children: ReactNode }) {
  const [open, set] = useState(false);
  return <span className="ck"><button type="button" className="ck-n" aria-expanded={open} aria-label={open ? "Close the source" : `Source: ${say}`} title={open ? undefined : say} onClick={() => set(!open)} />{open && <span className="ck-say">{children}</span>}</span>;
}
