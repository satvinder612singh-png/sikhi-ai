import { describe, expect, it, vi } from "vitest";

let cookie: string | undefined;
let redirectedTo: string | null = null;
let reqHeaders = new Headers();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (cookie ? { value: cookie } : undefined) }), headers: async () => reqHeaders }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { redirectedTo = to; throw new Error("NEXT_REDIRECT"); } }));
vi.mock("@/components/ask/ask-page", () => ({ default: () => null }));

import AskGate from "@/app/ask/page";

const visit = async (query: Record<string, string | string[]>) => {
  redirectedTo = null;
  try { await AskGate({ searchParams: Promise.resolve(query) }); } catch { /* redirect */ }
  return redirectedTo as string | null;
};

describe("/ask sign-in gate", () => {
  it("signed out: sends to sign in with a RELATIVE address (same host) and every parameter, repeated ones included", async () => {
    cookie = undefined;
    const to = await visit({ q: "what is langar?", x: ["1", "2"] });
    expect(to).toBe("/login?next=" + encodeURIComponent("/ask?q=what+is+langar%3F&x=1&x=2"));
    expect(to!.startsWith("/")).toBe(true);
    expect(await visit({})).toBe("/login?next=%2Fask");
  });
  it("cannot be turned into an open redirect: the return address is always /ask", async () => {
    cookie = undefined;
    const to = await visit({ next: "https://evil.example", q: "//evil.example" });
    const back = decodeURIComponent(new URL(to!, "https://site.test").searchParams.get("next")!);
    expect(back.startsWith("/ask?")).toBe(true);
    expect(new URL(back, "https://site.test").origin).toBe("https://site.test");
  });
  it("signed in: no redirect", async () => {
    cookie = "session-cookie";
    expect(await visit({ q: "x" })).toBeNull();
  });
});

describe("/ask inside a visitor preview frame", () => {
  it("a signed-in Founder's cookie is ignored when the browser says the page is loading inside a frame", async () => {
    cookie = "founder-session";
    reqHeaders = new Headers({ "sec-fetch-dest": "iframe" });
    expect(await visit({ q: "x" })).toBe("/login?next=" + encodeURIComponent("/ask?q=x"));
    reqHeaders = new Headers({ "x-learnsikhi-visitor-preview": "1" });
    expect(await visit({})).toBe("/login?next=%2Fask");
    reqHeaders = new Headers({ "sec-fetch-dest": "document" });
    expect(await visit({ q: "x" })).toBeNull();
    reqHeaders = new Headers();
  });
});
