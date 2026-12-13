import React from "react";
(globalThis as unknown as { React: typeof React }).React = React;
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetState, state } from "../security/helpers/mock-admin";

vi.mock("@/lib/firebase/admin", async () => (await import("../security/helpers/mock-admin")).adminModuleFactory());
vi.mock("@/lib/public-content-cache", async () => (await import("../security/helpers/mock-admin")).publicContentCacheFactory());
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/components/header", () => ({ Header: () => null }));
vi.mock("@/components/footer", () => ({ Footer: () => null }));
vi.mock("@/components/cms/cms-page-renderer", () => ({ CmsPageRenderer: () => null }));

import CustomPage from "@/app/p/[slug]/page";

const page = (slug: string, hidden = false) => ({ id: slug, slug, title: slug, description: "", template: "blank", blocks: [], hidden, updatedAt: "" });
const render = (slug: string) => CustomPage({ params: Promise.resolve({ slug }) });

beforeEach(() => {
  resetState();
  state.db.seed("site_settings/visual_cms", { version: 3, pages: [page("live-page"), page("secret-page", true)] });
});

describe("custom pages return a real 404 when absent", () => {
  it("a missing page is not-found (HTTP 404), not a 200 with fallback text", async () => {
    await expect(render("no-such-page")).rejects.toThrow("NEXT_NOT_FOUND");
  });
  it("a hidden page is not-found", async () => {
    await expect(render("secret-page")).rejects.toThrow("NEXT_NOT_FOUND");
  });
  it("a published page renders, case-insensitively", async () => {
    await expect(render("Live-Page")).resolves.toBeTruthy();
  });
});

describe("phone/tablet visitor preview answers as a signed-out visitor", () => {
  const renderAs = (slug: string, query: Record<string, string>) => CustomPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve(query) });
  it("a signed-in Founder sees the labelled editor preview of a hidden page in the normal view", async () => {
    const { signInAs, FOUNDER_EMAIL } = await import("../security/helpers/mock-admin");
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    await expect(renderAs("secret-page", {})).resolves.toBeTruthy();
  });
  it("the same Founder in the visitor preview frame gets a real 404 for that hidden page", async () => {
    const { signInAs, FOUNDER_EMAIL } = await import("../security/helpers/mock-admin");
    signInAs({ uid: "f1", email: FOUNDER_EMAIL });
    await expect(renderAs("secret-page", { "cms-device": "1" })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
