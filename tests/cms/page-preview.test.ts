import { describe, expect, it, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({
  auth: { user: null as unknown, isRestricted: false, isAdmin: false, isPageEditor: false },
}));

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/firebase/admin", () => ({
  getVerifiedUserWithRole: async () => state.auth,
  getSafeAdminDb: () => ({
    db: {
      collection: () => ({
        doc: (id: string) => ({
          get: async () => ({
            exists: true,
            data: () => ({
              pages: { secret: { slug: "secret", title: "Secret draft", hidden: true, sections: [], updatedAt: 1 } },
              _id: id,
            }),
          }),
        }),
      }),
    },
  }),
}));

import { readEditorPreviewPage } from "@/lib/cms-server";

describe("editor-only preview of unpublished pages", () => {
  beforeEach(() => {
    state.auth = { user: null, isRestricted: false, isAdmin: false, isPageEditor: false };
  });

  it("returns nothing to guests", async () => {
    expect(await readEditorPreviewPage("secret")).toBeNull();
  });

  it("returns nothing to ordinary signed-in members", async () => {
    state.auth = { user: { uid: "m" }, isRestricted: false, isAdmin: false, isPageEditor: false };
    expect(await readEditorPreviewPage("secret")).toBeNull();
  });

  it("returns nothing to restricted editors", async () => {
    state.auth = { user: { uid: "e" }, isRestricted: true, isAdmin: false, isPageEditor: true };
    expect(await readEditorPreviewPage("secret")).toBeNull();
  });

  it("returns the page to a Founder or Page Editor", async () => {
    state.auth = { user: { uid: "f" }, isRestricted: false, isAdmin: true, isPageEditor: false };
    expect((await readEditorPreviewPage("secret"))?.title).toBe("Secret draft");
    state.auth = { user: { uid: "p" }, isRestricted: false, isAdmin: false, isPageEditor: true };
    expect((await readEditorPreviewPage("secret"))?.title).toBe("Secret draft");
  });
});
