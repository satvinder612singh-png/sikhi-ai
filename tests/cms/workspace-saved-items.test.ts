import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { FakeFirestore } from "../security/helpers/fake-firestore";

vi.mock("@/lib/firebase/admin", async () =>
  (await import("../security/helpers/mock-admin")).adminModuleFactory()
);

import {
  canMutateSavedWorkspace,
  normalizeBoardName,
} from "@/components/discover/use-discover-saves";
import { MAX_SAVED_ITEMS, type SavedWorkspaceItem } from "@/lib/user-workspace";
import { GET as workspaceGet, PATCH as workspacePatch } from "@/app/api/workspace/route";
import { getAdminDb } from "@/lib/firebase/admin";
import { resetState, signInAs } from "../security/helpers/mock-admin";

function makeSavedItem(index: number, overrides: Partial<SavedWorkspaceItem> = {}): SavedWorkspaceItem {
  return {
    id: `existing-${index}`,
    kind: index % 2 === 0 ? "article" : "history",
    title: `Existing Item ${index}`,
    href: `/articles/item-${index}`,
    subtitle: `Author ${index} · Source ${index}`,
    folder: index % 3 === 0 ? "History Notes" : "Reading List",
    tags: [`tag-${index}`, "preserved"],
    saved_at: `2026-12-01T00:${String(index % 60).padStart(2, "0")}:00.000Z`,
    ...overrides,
  };
}

function makePatchReq(body: unknown) {
  return new NextRequest("http://127.0.0.1:3000/api/workspace", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeGetReq() {
  return new NextRequest("http://127.0.0.1:3000/api/workspace", {
    method: "GET",
  });
}

describe("workspace saved-items durability & concurrency", () => {
  beforeEach(() => {
    resetState();
    signInAs({
      uid: "user-saved-test",
      email: "reader@example.test",
      emailVerified: true,
    });
  });

  it("preserves 80 existing saves and all metadata when adding 1 new item (no 60-item cap)", async () => {
    const db = getAdminDb() as unknown as FakeFirestore;
    const initial80 = Array.from({ length: 80 }, (_, idx) => makeSavedItem(idx + 1));
    db.seed("user_workspaces/user-saved-test", {
      uid: "user-saved-test",
      saved_items: initial80,
      updated_at: "2026-12-18T10:00:00.000Z",
    });

    const getRes = await workspaceGet(makeGetReq());
    expect(getRes.status).toBe(200);
    const getData = await getRes.json();
    expect(getData.workspace.saved_items).toHaveLength(80);

    const patchRes = await workspacePatch(
      makePatchReq({
        saved_item_operation: {
          action: "add",
          item: {
            id: "exhibit-ex-darbar-sahib-arch",
            kind: "history",
            title: "Sri Harmandir Sahib & Amrit Sarovar Sacred Complex",
            href: "/exhibitions",
            subtitle: "Artist unknown · Roseberys, via Wikimedia Commons",
            folder: "Discover",
            tags: [],
          },
        },
      })
    );

    expect(patchRes.status).toBe(200);
    const patchData = await patchRes.json();
    expect(patchData.ok).toBe(true);
    expect(patchData.workspace.saved_items).toHaveLength(81);
    expect(patchData.workspace.saved_items[0].id).toBe("exhibit-ex-darbar-sahib-arch");

    // Every single one of the 80 original items and its metadata stays intact
    for (const original of initial80) {
      const found = patchData.workspace.saved_items.find(
        (entry: SavedWorkspaceItem) => entry.id === original.id
      );
      expect(found).toEqual(original);
    }
  });

  it("rejects adds on a full 100-item account with 409 without dropping items, and allows add after remove", async () => {
    const db = getAdminDb() as unknown as FakeFirestore;
    const initial100 = Array.from({ length: MAX_SAVED_ITEMS }, (_, idx) =>
      makeSavedItem(idx + 1)
    );
    db.seed("user_workspaces/user-saved-test", {
      uid: "user-saved-test",
      saved_items: initial100,
      updated_at: "2026-12-18T10:00:00.000Z",
    });

    const fullRes = await workspacePatch(
      makePatchReq({
        saved_item_operation: {
          action: "add",
          item: {
            id: "item-101",
            kind: "article",
            title: "Item 101",
            href: "/articles/item-101",
          },
        },
      })
    );

    expect(fullRes.status).toBe(409);
    const fullData = await fullRes.json();
    expect(fullData.code).toBe("SAVED_ITEMS_LIMIT_REACHED");
    expect(fullData.count).toBe(100);
    expect(fullData.workspace.saved_items).toHaveLength(100);
    expect(
      fullData.workspace.saved_items.some((i: SavedWorkspaceItem) => i.id === "item-101")
    ).toBe(false);

    // Removing one frees space while preserving the other 99
    const removeRes = await workspacePatch(
      makePatchReq({
        saved_item_operation: {
          action: "remove",
          id: "existing-50",
        },
      })
    );
    expect(removeRes.status).toBe(200);
    const removeData = await removeRes.json();
    expect(removeData.workspace.saved_items).toHaveLength(99);

    // Now item-101 succeeds
    const retryRes = await workspacePatch(
      makePatchReq({
        saved_item_operation: {
          action: "add",
          item: {
            id: "item-101",
            kind: "article",
            title: "Item 101",
            href: "/articles/item-101",
          },
        },
      })
    );
    expect(retryRes.status).toBe(200);
    const retryData = await retryRes.json();
    expect(retryData.workspace.saved_items).toHaveLength(100);
    expect(retryData.workspace.saved_items[0].id).toBe("item-101");
  });

  it("blocks client mutations before a clean read completes or on read error / owner mismatch", () => {
    expect(
      canMutateSavedWorkspace({
        authReady: true,
        loadState: "loading",
        loadedOwnerKey: null,
        currentOwnerKey: "user-saved-test",
      })
    ).toBe(false);

    expect(
      canMutateSavedWorkspace({
        authReady: true,
        loadState: "error",
        loadedOwnerKey: null,
        currentOwnerKey: "user-saved-test",
      })
    ).toBe(false);

    expect(
      canMutateSavedWorkspace({
        authReady: true,
        loadState: "ready",
        loadedOwnerKey: "other-user",
        currentOwnerKey: "user-saved-test",
      })
    ).toBe(false);

    expect(
      canMutateSavedWorkspace({
        authReady: false,
        loadState: "ready",
        loadedOwnerKey: "user-saved-test",
        currentOwnerKey: "user-saved-test",
      })
    ).toBe(false);

    expect(
      canMutateSavedWorkspace({
        authReady: true,
        loadState: "ready",
        loadedOwnerKey: "user-saved-test",
        currentOwnerKey: "user-saved-test",
      })
    ).toBe(true);
  });

  it("preserves both changes across simultaneous add+add and add+remove PATCH requests", async () => {
    const db = getAdminDb() as unknown as FakeFirestore;
    const initial = [makeSavedItem(1), makeSavedItem(2), makeSavedItem(3)];
    db.seed("user_workspaces/user-saved-test", {
      uid: "user-saved-test",
      saved_items: initial,
      updated_at: "2026-12-18T10:00:00.000Z",
    });

    // Simultaneous add + add
    const [resA, resB] = await Promise.all([
      workspacePatch(
        makePatchReq({
          saved_item_operation: {
            action: "add",
            item: {
              id: "concurrent-a",
              kind: "history",
              title: "Concurrent A",
              href: "/exhibitions",
            },
          },
        })
      ),
      workspacePatch(
        makePatchReq({
          saved_item_operation: {
            action: "add",
            item: {
              id: "concurrent-b",
              kind: "qna",
              title: "Concurrent B",
              href: "/qna",
            },
          },
        })
      ),
    ]);

    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);

    // Simultaneous add + remove
    const [resC, resRm] = await Promise.all([
      workspacePatch(
        makePatchReq({
          saved_item_operation: {
            action: "add",
            item: {
              id: "concurrent-c",
              kind: "article",
              title: "Concurrent C",
              href: "/articles/c",
            },
          },
        })
      ),
      workspacePatch(
        makePatchReq({
          saved_item_operation: {
            action: "remove",
            id: "existing-1",
          },
        })
      ),
    ]);

    expect(resC.status).toBe(200);
    expect(resRm.status).toBe(200);

    const verifyRes = await workspaceGet(makeGetReq());
    const verifyData = await verifyRes.json();
    const ids = verifyData.workspace.saved_items.map((i: SavedWorkspaceItem) => i.id);

    expect(ids).toContain("concurrent-a");
    expect(ids).toContain("concurrent-b");
    expect(ids).toContain("concurrent-c");
    expect(ids).toContain("existing-2");
    expect(ids).toContain("existing-3");
    expect(ids).not.toContain("existing-1");
    expect(ids).toHaveLength(5);
  });

  it("moves an artwork to a chosen board preserving tags/metadata, even on a full 100-item account, and handles concurrent move+add", async () => {
    const db = getAdminDb() as unknown as FakeFirestore;
    const initial100 = Array.from({ length: MAX_SAVED_ITEMS }, (_, idx) =>
      makeSavedItem(idx + 1)
    );
    const targetOriginal = initial100[9]; // existing-10 with tags & custom saved_at
    db.seed("user_workspaces/user-saved-test", {
      uid: "user-saved-test",
      saved_items: initial100,
      updated_at: "2026-12-18T10:00:00.000Z",
    });

    // Moving an existing item works at 100/100 capacity and preserves tags/saved_at/subtitle
    const moveFullRes = await workspacePatch(
      makePatchReq({
        saved_item_operation: {
          action: "move",
          id: targetOriginal.id,
          folder: "Architecture Study",
        },
      })
    );
    expect(moveFullRes.status).toBe(200);
    const moveFullData = await moveFullRes.json();
    expect(moveFullData.workspace.saved_items).toHaveLength(100);
    const movedEntry = moveFullData.workspace.saved_items.find(
      (i: SavedWorkspaceItem) => i.id === targetOriginal.id
    );
    expect(movedEntry).toEqual({
      ...targetOriginal,
      folder: "Architecture Study",
    });

    // Unknown item move returns 404; empty folder returns 400
    const missingMove = await workspacePatch(
      makePatchReq({
        saved_item_operation: {
          action: "move",
          id: "does-not-exist",
          folder: "Manuscripts",
        },
      })
    );
    expect(missingMove.status).toBe(404);

    const emptyFolderMove = await workspacePatch(
      makePatchReq({
        saved_item_operation: {
          action: "move",
          id: targetOriginal.id,
          folder: "   ",
        },
      })
    );
    expect(emptyFolderMove.status).toBe(400);

    // Free one slot and test simultaneous two-tab add + move
    await workspacePatch(
      makePatchReq({
        saved_item_operation: { action: "remove", id: "existing-1" },
      })
    );
    const [resAdd, resMove] = await Promise.all([
      workspacePatch(
        makePatchReq({
          saved_item_operation: {
            action: "add",
            item: {
              id: "exhibit-ex-darbar-sahib-arch",
              kind: "history",
              title: "Sri Harmandir Sahib",
              href: "/sikhinterest?art=exhibit-ex-darbar-sahib-arch",
              folder: "Darbar Sahib",
            },
          },
        })
      ),
      workspacePatch(
        makePatchReq({
          saved_item_operation: {
            action: "move",
            id: "existing-2",
            folder: "Puratan Miniatures",
          },
        })
      ),
    ]);
    expect(resAdd.status).toBe(200);
    expect(resMove.status).toBe(200);

    const after = await (await workspaceGet(makeGetReq())).json();
    expect(after.workspace.saved_items).toHaveLength(100);
    expect(
      after.workspace.saved_items.find(
        (i: SavedWorkspaceItem) => i.id === "exhibit-ex-darbar-sahib-arch"
      )?.folder
    ).toBe("Darbar Sahib");
    expect(
      after.workspace.saved_items.find((i: SavedWorkspaceItem) => i.id === "existing-2")
        ?.folder
    ).toBe("Puratan Miniatures");
    expect(normalizeBoardName("   Harmandir   Sahib  ")).toBe("Harmandir Sahib");
    expect(normalizeBoardName("")).toBe("Discover");
  });
});
