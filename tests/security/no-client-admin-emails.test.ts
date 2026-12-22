/**
 * The browser must never decide admin status from an email address, and no real
 * email address may be written into code that can reach the browser bundle.
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const PLACEHOLDER = /@(?:[a-z0-9-]+\.)*example\.(?:com|org|net|test|invalid)$/i;
// Server-only module (imports firebase-admin; cannot be bundled for the browser).
const SERVER_ONLY = new Set([path.join("lib", "firebase", "admin.ts")]);

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

const candidates = ["app", "components", "lib"]
  .flatMap((d) => sourceFiles(path.join(ROOT, d)))
  .map((f) => path.relative(ROOT, f))
  .filter((f) => !f.startsWith(`app${path.sep}api${path.sep}`) && !SERVER_ONLY.has(f));

describe("no admin email addresses in browser-reachable code", () => {
  it("app pages, components and libraries contain no real email address", () => {
    const offenders = candidates.filter((f) => {
      const hits = (readFileSync(path.join(ROOT, f), "utf8").match(EMAIL) || []).filter((e) => !PLACEHOLDER.test(e));
      return hits.length > 0;
    });
    expect(offenders).toEqual([]);
  });

  it("nothing reads a public (NEXT_PUBLIC_) admin email setting", () => {
    const all = [...candidates, ...[...SERVER_ONLY]];
    const offenders = all.filter((f) => /NEXT_PUBLIC_FOUNDER_ADMIN_EMAIL/.test(readFileSync(path.join(ROOT, f), "utf8")));
    expect(offenders).toEqual([]);
  });

  it("the old email-based admin checks and the stealth-admin unlock are gone", () => {
    const offenders = candidates.filter((f) =>
      /isStealthAdminEmail|isOfficialAdminEmail|isStealthAdmin\b|setIsStealthAdmin/.test(readFileSync(path.join(ROOT, f), "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  it("the server-only admin module is never imported by client components", () => {
    const offenders = candidates.filter((f) => {
      const src = readFileSync(path.join(ROOT, f), "utf8");
      return /^\s*["']use client["']/.test(src) && /from\s+["']@\/lib\/firebase\/admin["']/.test(src);
    });
    expect(offenders).toEqual([]);
  });
});
