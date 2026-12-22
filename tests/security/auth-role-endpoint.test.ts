/** /api/auth/role tells the browser its verified role, and nothing that identifies the account. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/firebase/admin", async () => (await import("./helpers/mock-admin")).adminModuleFactory());

import { GET } from "@/app/api/auth/role/route";
import { FOUNDER_EMAIL, resetState, signInAs } from "./helpers/mock-admin";

const get = () => GET(new NextRequest("http://127.0.0.1:3000/api/auth/role"));
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

describe("GET /api/auth/role", () => {
  beforeEach(() => resetState());

  it("signed out: no role, not cached", async () => {
    signInAs(null);
    const res = await get();
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(await res.json()).toMatchObject({ ok: true, signedIn: false, isFounder: false, isPageEditor: false });
  });

  it("verified Founder account: isFounder, with no email or account id in the response", async () => {
    signInAs({ uid: "fixture-founder", email: FOUNDER_EMAIL, emailVerified: true });
    const res = await get();
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ signedIn: true, role: "founder", isFounder: true, isModerator: true });
    expect(text).not.toMatch(EMAIL);
    expect(text).not.toContain("fixture-founder");
  });

  it("Founder address with an unverified email is not the Founder (and is told to verify)", async () => {
    signInAs({ uid: "fixture-founder", email: FOUNDER_EMAIL, emailVerified: false });
    expect(await (await get()).json()).toMatchObject({ isFounder: false, founderNeedsEmailVerification: true });
  });

  it("page editor role comes from the server's verified role, not from anything the browser sends", async () => {
    signInAs({ uid: "fixture-editor", email: "editor@example.test", emailVerified: true, role: "page_editor" });
    expect(await (await get()).json()).toMatchObject({ isFounder: false, isPageEditor: true, role: "page_editor", founderNeedsEmailVerification: false });
  });

  it("an ordinary member is just a member", async () => {
    signInAs({ uid: "fixture-member", email: "member@example.test", emailVerified: true });
    expect(await (await get()).json()).toMatchObject({ signedIn: true, role: "member", isFounder: false, isPageEditor: false });
  });
});
