import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  arrangeArtColumns,
  buildSikhInterestCatalog,
  checkSelectionCapacity,
  filterArtworkBoards,
  filterSikhInterestArtworks,
  findBoardNameCollision,
  formatWorkspaceCapacityMessage,
  getArtworkCloseHistoryAction,
  getArtworkOpenHistoryAction,
  getPermittedDownloadUrl,
  getRelatedArtworks,
  getSearchSuggestions,
  getSikhInterestFilters,
  getSikhInterestTopicFilters,
  groupArtworkBoards,
  isArtworkSavedItem,
  isPublicDomainLicenceCleared,
  normalizeSikhInterestBoardName,
  runBatchBoardOperations,
  sortArtworkBoards,
  sortBoardItems,
  summarizeBatchBoardResult,
} from "@/lib/sikhinterest";
import { canonicalAssetKey } from "@/lib/discover-feed";
import type { SavedWorkspaceItem } from "@/lib/user-workspace";

describe("sikhinterest", () => {
  it("contains zero starter content imports, AI covers, or live Kirtan dependencies", () => {
    const filesToCheck = [
      "../../lib/sikhinterest.ts",
      "../../lib/sikhinterest-collection.ts",
      "../../components/discover/sikhinterest.tsx",
      "../../components/discover/sikhinterest-modals.tsx",
      "../../app/sikhinterest/page.tsx",
      "../../app/sikhinterest/sikhinterest.css",
    ];
    for (const rel of filesToCheck) {
      const src = fs.readFileSync(path.resolve(__dirname, rel), "utf8");
      expect(src).not.toMatch(/starter-community-content|STARTER_SIKHSTACKS_ARTICLES/);
      expect(src).not.toMatch(/punjab-river|api\/kirtan|api\/media-stream/);
      expect(src).not.toMatch(/likes_count|followers_count|views_count/);
    }
    const pageSrc = fs.readFileSync(
      path.resolve(__dirname, "../../app/sikhinterest/page.tsx"),
      "utf8"
    );
    expect(pageSrc).toContain("<SikhInterest />");
    expect(pageSrc).not.toMatch(/isHomePreviewEnabled|notFound\(\)|index: false/);
  });

  it("avoids duplicate Browse art CTA label collisions in empty boards state", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../../components/discover/sikhinterest.tsx"),
      "utf8"
    );
    const browseArtMatches = src.match(/"Browse art"/g) || [];
    expect(browseArtMatches).toHaveLength(1);
    expect(src).toContain('"Explore the catalogue"');
    expect(src).toContain('"Create your first board"');
    expect(src).toContain('"Return to art catalogue"');
  });

  it("silences duplicate status announcements when dialog announces capacity", () => {
    const hookSrc = fs.readFileSync(
      path.resolve(__dirname, "../../components/discover/use-discover-saves.ts"),
      "utf8"
    );
    expect(hookSrc).toContain("capacityAnnouncedByDialog = false");
    expect(hookSrc).toContain("setStatusMessage(capacityAnnouncedByDialog ? null : msg)");

    const previewSrc = fs.readFileSync(
      path.resolve(__dirname, "../../components/discover/sikhinterest.tsx"),
      "utf8"
    );
    expect(previewSrc).toContain(
      "useDiscoverSaves(undefined, { capacityAnnouncedByDialog: true })"
    );
  });

  it("curates 28 unique Public Domain and CC0 museum artworks, holds disputed details, and keeps uncleared community posts text-only", () => {
    const catalog = buildSikhInterestCatalog([
      {
        id: "post-art-1",
        title: "Calligraphy Study",
        description: "Personal Ek Onkar calligraphy practice.",
        category: "Calligraphy",
        image_url: "https://example.invalid/uncleared.jpg",
        author_id: "u1",
        author_name: "Harpreet",
        author_handle: null,
        gurmukhi_calligraphy: "ੴ",
        likes_count: 4,
        created_at: "2026-12-18T12:00:00Z",
      },
    ]);

    expect(catalog).toHaveLength(29);
    const exhibits = catalog.filter((a) => a.id.startsWith("exhibit-"));
    expect(exhibits).toHaveLength(28);

    const seenIds = new Set<string>();
    const seenAssets = new Set<string>();
    for (const ex of exhibits) {
      expect(seenIds.has(ex.id)).toBe(false);
      seenIds.add(ex.id);
      const assetKey = canonicalAssetKey(ex.imageUrl);
      expect(assetKey).toBeTruthy();
      expect(seenAssets.has(assetKey)).toBe(false);
      seenAssets.add(assetKey);

      expect(ex.imageUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
      expect(ex.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(ex.creator).toBeTruthy();
      expect(ex.sourceCredit).toBeTruthy();
      expect(ex.description).toBeTruthy();
      expect(ex.licence).toBeTruthy();
      expect(isPublicDomainLicenceCleared(ex.licence)).toBe(true);
      expect(getPermittedDownloadUrl(ex)).toMatch(
        /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//
      );
      expect(ex.modificationNote).toBeTruthy();
      expect(ex.reviewLabel).toBeNull();
      expect(ex.aspectWeight).toBeGreaterThan(0);
    }

    const community = catalog.find((a) => a.id === "sikhinterest-post-art-1");
    expect(community).toBeDefined();
    expect(community?.imageUrl).toBeNull();

    // Disputed historical details held on exhibits
    expect(catalog.find((a) => a.id === "exhibit-ex-khalsa-1699")?.captionReviewHeld).toBe(true);
    expect(catalog.find((a) => a.id === "exhibit-ex-rabab-1680")?.captionReviewHeld).toBe(true);
    expect(catalog.find((a) => a.id === "exhibit-si-hazur-sahib-1880")?.captionReviewHeld).toBe(true);
    expect(catalog.find((a) => a.id === "exhibit-si-illuminated-ggs-folio-19c")?.captionReviewHeld).toBe(true);
  });

  it("offers only populated category & topic filters with accurate counts", () => {
    const catalog = buildSikhInterestCatalog([]);
    const catIds = getSikhInterestFilters(catalog).map((f) => f.id);
    expect(catIds).toContain("all");
    expect(catIds).toContain("architecture");
    expect(catIds).toContain("manuscript");
    expect(catIds).toContain("textile");
    expect(catIds).not.toContain("community"); // hidden when no live posts

    const topicOptions = getSikhInterestTopicFilters(catalog);
    const validTones = new Set(["neutral", "marigold", "sage", "lilac", "peach"]);
    for (const opt of topicOptions) {
      expect(opt.count).toBeGreaterThan(0);
      expect(validTones.has(opt.tone)).toBe(true);
      if (opt.kind === "topic") {
        expect(opt.count).toBeGreaterThanOrEqual(2);
      }
    }
    const topicIds = topicOptions.map((o) => o.id);
    expect(topicIds).toContain("amritsar");
    expect(topicIds).toContain("lahore");
    expect(topicIds).toContain("kirtan");
    expect(topicIds).toContain("portraiture");
    expect(topicIds).toContain("nineteenth-century");
    expect(topicIds).not.toContain("community");
    expect(topicOptions.find((o) => o.id === "kirtan")?.count).toBe(3);
  });

  it("allows downloads only for vetted Public Domain Wikimedia exhibit URLs", () => {
    const catalog = buildSikhInterestCatalog([]);
    const exhibits = catalog.filter((a) => a.id.startsWith("exhibit-"));
    expect(exhibits).toHaveLength(28);
    for (const ex of exhibits) {
      expect(isPublicDomainLicenceCleared(ex.licence)).toBe(true);
      expect(getPermittedDownloadUrl(ex)).toMatch(
        /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//
      );
    }

    const sample = exhibits[0];
    // Missing or invalid source / licence
    expect(
      getPermittedDownloadUrl({
        ...sample,
        sourceUrl: null,
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        licence: "All rights reserved",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        licence: "Not in the public domain",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        licence: "Public domain status pending review",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        licence: "Public domain — unverified",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        licence: "CC-BY-NC 4.0",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        licence: "Public domain reproduction (Wikimedia Commons) — disputed",
      })
    ).toBeNull();
    expect(isPublicDomainLicenceCleared("CC0 1.0 Universal")).toBe(true);
    expect(isPublicDomainLicenceCleared("Public Domain Mark 1.0")).toBe(true);
    expect(isPublicDomainLicenceCleared("Copyrighted by museum")).toBe(false);

    // Community / non-exhibit / missing attribution
    expect(
      getPermittedDownloadUrl({
        ...sample,
        id: "sikhinterest-post-1",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        category: "community",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        sourceCredit: "   ",
      })
    ).toBeNull();

    // URL host, scheme, userinfo, port, path, traversal & extension checks
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: "https://commons.wikimedia.org.evil.example/wiki/Special:FilePath/a.jpg",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: "https://commons.wikimedia.org@evil.example/wiki/Special:FilePath/a.jpg",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: "http://commons.wikimedia.org/wiki/Special:FilePath/a.jpg",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: "https://commons.wikimedia.org:8443/wiki/Special:FilePath/a.jpg",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: "https://commons.wikimedia.org/wiki/File:NotDirect.jpg",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/..%2Fsecret.jpg",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/page.html",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/vector.svg",
      })
    ).toBeNull();
    expect(
      getPermittedDownloadUrl({
        ...sample,
        sourceUrl: "https://commons.wikimedia.org/wiki/Main_Page",
      })
    ).toBeNull();

    // Strict exhibit-ID + filename + credit pairing checks
    const second = exhibits[1];
    // Mismatched pair: exhibit 1 imageUrl + exhibit 2 sourceUrl
    expect(
      getPermittedDownloadUrl({
        ...sample,
        sourceUrl: second.sourceUrl,
      })
    ).toBeNull();
    // Swapped valid pair: exhibit 2 imageUrl + exhibit 2 sourceUrl under exhibit 1 id
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: second.imageUrl,
        sourceUrl: second.sourceUrl,
      })
    ).toBeNull();
    // Missing exhibit ID
    expect(
      getPermittedDownloadUrl({
        imageUrl: sample.imageUrl,
        sourceUrl: sample.sourceUrl,
        licence: sample.licence,
        sourceCredit: sample.sourceCredit,
      })
    ).toBeNull();
    // Unknown exhibit ID
    expect(
      getPermittedDownloadUrl({
        ...sample,
        id: "exhibit-unknown-fake",
      })
    ).toBeNull();
    // Missing sourceCredit (undefined)
    expect(
      getPermittedDownloadUrl({
        id: sample.id,
        category: sample.category,
        imageUrl: sample.imageUrl,
        sourceUrl: sample.sourceUrl,
        licence: sample.licence,
      })
    ).toBeNull();
    // URL encoding / spaces / underscores normalization matches the reviewed file
    const encodedSpacesImage = sample.imageUrl!.replace(/_/g, "%20");
    const underscoreSource = sample.sourceUrl!.replace(/%20/g, "_");
    expect(
      getPermittedDownloadUrl({
        ...sample,
        imageUrl: encodedSpacesImage,
        sourceUrl: underscoreSource,
      })
    ).toBeTruthy();
  });

  it("detects board name collisions with storage-equivalent whitespace and 50-char normalization", () => {
    const existing = ["Original collection", "New collection"];

    expect(normalizeSikhInterestBoardName("  Original   collection  ")).toBe(
      "Original collection"
    );

    // Exact collision on Create
    expect(
      findBoardNameCollision({
        candidateName: "Original collection",
        existingBoardNames: existing,
      })
    ).toEqual({
      normalized: "Original collection",
      isNoOp: false,
      collidingBoardName: "Original collection",
    });

    // Extra spaces collision on Rename
    expect(
      findBoardNameCollision({
        candidateName: "   Original    collection  ",
        existingBoardNames: existing,
        currentBoardName: "New collection",
      })
    ).toEqual({
      normalized: "Original collection",
      isNoOp: false,
      collidingBoardName: "Original collection",
    });

    // 50-character truncation collision
    const longBase = "A".repeat(48) + "BC";
    expect(
      findBoardNameCollision({
        candidateName: `${longBase}EXTRA_IGNORED`,
        existingBoardNames: [longBase],
        currentBoardName: "Other",
      })
    ).toEqual({
      normalized: longBase,
      isNoOp: false,
      collidingBoardName: longBase,
    });

    // Unchanged current board name is a no-op
    expect(
      findBoardNameCollision({
        candidateName: "  New   collection ",
        existingBoardNames: existing,
        currentBoardName: "New collection",
      })
    ).toEqual({
      normalized: "New collection",
      isNoOp: true,
      collidingBoardName: null,
    });

    // Normal distinct rename passes
    expect(
      findBoardNameCollision({
        candidateName: "Portraits study",
        existingBoardNames: existing,
        currentBoardName: "New collection",
      })
    ).toEqual({
      normalized: "Portraits study",
      isNoOp: false,
      collidingBoardName: null,
    });
  });

  it("checks selection capacity counting only new saves while allowing moves at 100", () => {
    const saved = new Set(["exhibit-a", "exhibit-b"]);

    // 99/100 + 2 new selections -> exceeds (1 free slot remains)
    const over99 = checkSelectionCapacity({
      selectedIds: ["exhibit-new-1", "exhibit-new-2"],
      savedIds: saved,
      currentSavedCount: 99,
      maxItems: 100,
    });
    expect(over99.exceeds).toBe(true);
    expect(over99.freeSlots).toBe(1);
    expect(over99.newSavesCount).toBe(2);
    expect(over99.existingMovesCount).toBe(0);
    expect(over99.messageEn).toContain("Only 1 free slot remains (99/100 saved)");
    expect(over99.messageEn).toContain("Deselect 1 new artwork");
    expect(over99.messagePa).toContain("ਸਿਰਫ਼ 1 ਖਾਲੀ ਥਾਂ");
    expect(over99.messagePa).toContain("99/100");

    // 99/100 + 1 new selection -> allowed
    const ok99 = checkSelectionCapacity({
      selectedIds: ["exhibit-new-1"],
      savedIds: saved,
      currentSavedCount: 99,
      maxItems: 100,
    });
    expect(ok99.exceeds).toBe(false);
    expect(ok99.messageEn).toBeNull();

    // 100/100 + moving existing item -> allowed (0 new saves)
    const moveAt100 = checkSelectionCapacity({
      selectedIds: ["exhibit-a"],
      savedIds: saved,
      currentSavedCount: 100,
      maxItems: 100,
    });
    expect(moveAt100.exceeds).toBe(false);
    expect(moveAt100.freeSlots).toBe(0);
    expect(moveAt100.newSavesCount).toBe(0);
    expect(moveAt100.existingMovesCount).toBe(1);

    // 100/100 + 1 new selection -> blocked with 0 free slots message
    const over100 = checkSelectionCapacity({
      selectedIds: ["exhibit-new-1"],
      savedIds: saved,
      currentSavedCount: 100,
      maxItems: 100,
    });
    expect(over100.exceeds).toBe(true);
    expect(over100.freeSlots).toBe(0);
    expect(over100.messageEn).toContain("0 free slots");
    expect(over100.messageEn).toContain("Moving already-saved items between boards still works");
    expect(over100.messagePa).toContain("0 ਖਾਲੀ ਥਾਵਾਂ");
  });

  it("retries strictly failed items on partial batch failures for Create and Rename", async () => {
    const firstCalls: string[] = [];
    const firstRun = await runBatchBoardOperations(
      ["item-1", "item-2"],
      async (id) => {
        firstCalls.push(id);
        return id === "item-1";
      }
    );
    expect(firstCalls).toEqual(["item-1", "item-2"]);
    expect(firstRun.succeeded).toEqual(["item-1"]);
    expect(firstRun.failed).toEqual(["item-2"]);

    const retryCalls: string[] = [];
    const retryRun = await runBatchBoardOperations(
      firstRun.failed,
      async (id) => {
        retryCalls.push(id);
        return true;
      }
    );
    expect(retryCalls).toEqual(["item-2"]); // never re-sends item-1
    expect(retryRun.succeeded).toEqual(["item-2"]);
    expect(retryRun.failed).toEqual([]);

    // 3-item rename where #2 fails transiently
    const renameCalls: string[] = [];
    const renameFirst = await runBatchBoardOperations(
      ["r-1", "r-2", "r-3"],
      async (id) => {
        renameCalls.push(id);
        return id !== "r-2";
      }
    );
    expect(renameFirst.succeeded).toEqual(["r-1", "r-3"]);
    expect(renameFirst.failed).toEqual(["r-2"]);

    const renameRetryCalls: string[] = [];
    const renameRetry = await runBatchBoardOperations(
      renameFirst.failed,
      async (id) => {
        renameRetryCalls.push(id);
        return true;
      }
    );
    expect(renameRetryCalls).toEqual(["r-2"]);
    expect(renameRetry.failed).toEqual([]);
  });

  it("localizes workspace capacity errors at the SikhInterest boundary without altering other errors", () => {
    const server409 =
      "Saved limit reached (100 items). Remove an item from your saved list before adding another.";
    const paMsg = formatWorkspaceCapacityMessage(server409, "pa", 100);
    expect(paMsg).toBe(
      "ਸੰਭਾਲਣ ਦੀ ਸੀਮਾ (100 ਆਈਟਮਾਂ) ਪੂਰੀ ਹੋ ਗਈ ਹੈ। ਨਵਾਂ ਸੰਭਾਲਣ ਲਈ ਪਹਿਲਾਂ ਕੋਈ ਪੁਰਾਣੀ ਆਈਟਮ ਹਟਾਓ।"
    );
    expect(paMsg).not.toMatch(/[A-Za-z]/);

    // Preserves EN message in EN mode
    expect(formatWorkspaceCapacityMessage(server409, "en", 100)).toBe(server409);

    // Preserves unrelated errors untouched in PA mode
    expect(formatWorkspaceCapacityMessage("Network timeout", "pa", 100)).toBe(
      "Network timeout"
    );
    expect(formatWorkspaceCapacityMessage(null, "pa", 100)).toBeNull();
  });

  it("summarizes full, partial, and failed batch board operations in EN and PA", () => {
    const allOk = summarizeBatchBoardResult({
      total: 2,
      savedCount: 2,
      failedTitles: [],
      boardName: "Amritsar",
      action: "create",
    });
    expect(allOk.status).toBe("all");
    expect(allOk.messageEn).toContain("Saved 2 of 2");

    const partial = summarizeBatchBoardResult({
      total: 3,
      savedCount: 1,
      failedTitles: ["Work B", "Work C"],
      boardName: "Amritsar",
      action: "create",
      capacityReached: true,
    });
    expect(partial.status).toBe("partial");
    expect(partial.messageEn).toContain("Only 1 of 3");
    expect(partial.messageEn).toContain("Work B, Work C");
    expect(partial.messageEn).toContain("100 items");
    expect(partial.messagePa).toContain("ਸਿਰਫ਼ 1");
    expect(partial.messagePa).toContain("100");

    const renamePartial = summarizeBatchBoardResult({
      total: 2,
      savedCount: 1,
      failedTitles: ["Work B"],
      boardName: "New Name",
      previousBoardName: "Old Name",
      action: "rename",
    });
    expect(renamePartial.status).toBe("partial");
    expect(renamePartial.messageEn).toContain('stayed in "Old Name"');
    expect(renamePartial.messagePa).toContain("Old Name");

    const none = summarizeBatchBoardResult({
      total: 2,
      savedCount: 0,
      failedTitles: ["Work A", "Work B"],
      boardName: "Amritsar",
      action: "add",
      capacityReached: false,
    });
    expect(none.status).toBe("none");
    expect(none.messageEn).toContain("None of the 2");
    expect(none.messagePa).toContain("ਕੋਈ ਵੀ ਸੰਭਾਲੀ ਨਹੀਂ ਗਈ");
  });

  it("uses replace/back history transitions so browser Back never reopens closed artwork", () => {
    expect(getArtworkOpenHistoryAction(false)).toBe("push");
    expect(getArtworkOpenHistoryAction(true)).toBe("replace");
    expect(getArtworkCloseHistoryAction(1)).toBe("back");
    expect(getArtworkCloseHistoryAction(2)).toBe("back");
    expect(getArtworkCloseHistoryAction(0)).toBe("replace");
  });

  it("derives non-empty search suggestions strictly from verified catalogue metadata", () => {
    const catalog = buildSikhInterestCatalog([]);
    const suggestions = getSearchSuggestions(catalog);
    expect(suggestions.length).toBeGreaterThan(0);
    for (const s of suggestions) {
      expect(s.count).toBeGreaterThan(0);
      expect(s.labelEn).toBeTruthy();
      expect(s.labelPa).toBeTruthy();
      const matched = filterSikhInterestArtworks(catalog, { query: s.query });
      expect(matched).toHaveLength(s.count);
    }
  });

  it("supports multi-word token search across title, creator, provenance, date, and subjects", () => {
    const catalog = buildSikhInterestCatalog([]);

    const bySubject = filterSikhInterestArtworks(catalog, { query: "rabab" });
    expect(bySubject.map((a) => a.id)).toContain("exhibit-ex-rabab-1680");

    const byCredit = filterSikhInterestArtworks(catalog, { query: "Mohinder Singh" });
    expect(byCredit.map((a) => a.id)).toEqual(["exhibit-ex-kartarpur-folio"]);

    const multiWord = filterSikhInterestArtworks(catalog, {
      query: "Amritsar 19th",
    });
    expect(multiWord.map((a) => a.id)).toContain("exhibit-ex-darbar-sahib-arch");

    const topicFilter = filterSikhInterestArtworks(catalog, {
      category: "amritsar",
    });
    expect(topicFilter.length).toBeGreaterThanOrEqual(2);
    expect(topicFilter.map((a) => a.id)).toContain("exhibit-ex-darbar-sahib-arch");
    expect(topicFilter.map((a) => a.id)).toContain("exhibit-ex-kartarpur-folio");

    const none = filterSikhInterestArtworks(catalog, {
      query: "nonexistent-xyz-token",
    });
    expect(none).toHaveLength(0);
  });

  it("ranks related works with truthful EN/PA reasons excluding self and balances masonry columns by height weight", () => {
    const catalog = buildSikhInterestCatalog([]);
    const target = catalog.find((a) => a.id === "exhibit-ex-darbar-sahib-arch")!;
    const related = getRelatedArtworks(target, catalog, 4);
    expect(related).toHaveLength(4);
    expect(related.some((r) => r.artwork.id === target.id)).toBe(false);
    // Top related work should share Amritsar architecture heritage
    expect(related[0].artwork.provenancePlace?.toLowerCase()).toContain("amritsar");
    for (const r of related) {
      expect(r.reasonEn).toBeTruthy();
      expect(r.reasonPa).toBeTruthy();
    }

    const cols4 = arrangeArtColumns(catalog, 4);
    expect(cols4).toHaveLength(4);
    expect(cols4.flat()).toHaveLength(catalog.length);

    const cols3 = arrangeArtColumns(catalog, 3);
    expect(cols3).toHaveLength(3);
    expect(cols3.flat()).toHaveLength(catalog.length);
  });

  it("shows only artwork in boards grouped by folder while ignoring non-artwork saves", () => {
    const saved: SavedWorkspaceItem[] = [
      {
        id: "exhibit-ex-darbar-sahib-arch",
        kind: "history",
        title: "Sri Harmandir Sahib",
        href: "/sikhinterest?art=exhibit-ex-darbar-sahib-arch",
        folder: "Architecture",
        tags: ["amritsar"],
        saved_at: "2026-12-18T12:00:00Z",
      },
      {
        id: "story-some-article",
        kind: "article",
        title: "Some Non-Artwork Article",
        href: "/articles/some-article",
        folder: "Reading List",
        tags: [],
        saved_at: "2026-12-18T12:05:00Z",
      },
      {
        id: "sikhinterest-post-1",
        kind: "other",
        title: "Community Note",
        href: "/sikhinterest?art=sikhinterest-post-1",
        folder: "Architecture",
        tags: [],
        saved_at: "2026-12-18T12:10:00Z",
      },
      {
        id: "qna-thread-1",
        kind: "qna",
        title: "A Q&A Thread",
        href: "/qna",
        folder: "Questions",
        tags: [],
        saved_at: "2026-12-18T12:15:00Z",
      },
    ];

    expect(isArtworkSavedItem(saved[0])).toBe(true);
    expect(isArtworkSavedItem(saved[1])).toBe(false);
    expect(isArtworkSavedItem(saved[2])).toBe(true);
    expect(isArtworkSavedItem(saved[3])).toBe(false);

    const boards = groupArtworkBoards(saved);
    expect(boards).toHaveLength(1);
    expect(boards[0].name).toBe("Architecture");
    expect(boards[0].items.map((i) => i.id)).toEqual([
      "exhibit-ex-darbar-sahib-arch",
      "sikhinterest-post-1",
    ]);
  });

  it("sorts and filters boards and saved board items accurately", () => {
    const saved: SavedWorkspaceItem[] = [
      {
        id: "exhibit-ex-darbar-sahib-arch",
        kind: "history",
        title: "Sri Harmandir Sahib",
        subtitle: "Amritsar",
        href: "/sikhinterest?art=exhibit-ex-darbar-sahib-arch",
        folder: "Zebra Archive",
        tags: [],
        saved_at: "2026-12-20T12:00:00Z", // newest overall
      },
      {
        id: "exhibit-ex-kartarpur-folio",
        kind: "history",
        title: "Kartarpur Folio",
        subtitle: "Manuscript",
        href: "/sikhinterest?art=exhibit-ex-kartarpur-folio",
        folder: "Middle Collection",
        tags: [],
        saved_at: "2026-12-19T10:00:00Z",
      },
      {
        id: "exhibit-ex-rabab-1680",
        kind: "history",
        title: "Alpha Study",
        subtitle: "Dehradun",
        href: "/sikhinterest?art=exhibit-ex-rabab-1680",
        folder: "Middle Collection",
        tags: [],
        saved_at: "2026-12-18T08:00:00Z",
      },
      {
        id: "exhibit-ex-khalsa-1699",
        kind: "history",
        title: "Khalsa Painting",
        subtitle: "Anandpur Sahib",
        href: "/sikhinterest?art=exhibit-ex-khalsa-1699",
        folder: "Alpha Folio",
        tags: [],
        saved_at: "2026-12-17T08:00:00Z", // oldest
      },
    ];

    const boards = groupArtworkBoards(saved);
    expect(sortArtworkBoards(boards, "alpha").map((b) => b.name)).toEqual([
      "Alpha Folio",
      "Middle Collection",
      "Zebra Archive",
    ]);
    expect(sortArtworkBoards(boards, "most").map((b) => b.name)).toEqual([
      "Middle Collection",
      "Alpha Folio",
      "Zebra Archive",
    ]);
    expect(sortArtworkBoards(boards, "recent").map((b) => b.name)).toEqual([
      "Zebra Archive",
      "Middle Collection",
      "Alpha Folio",
    ]);

    expect(filterArtworkBoards(boards, "zebra").map((b) => b.name)).toEqual([
      "Zebra Archive",
    ]);
    expect(filterArtworkBoards(boards, "dehradun").map((b) => b.name)).toEqual([
      "Middle Collection",
    ]);
    expect(filterArtworkBoards(boards, "nonexistent")).toHaveLength(0);

    const middleItems = boards.find((b) => b.name === "Middle Collection")!.items;
    expect(sortBoardItems(middleItems, "recent").map((i) => i.id)).toEqual([
      "exhibit-ex-kartarpur-folio",
      "exhibit-ex-rabab-1680",
    ]);
    expect(sortBoardItems(middleItems, "title").map((i) => i.id)).toEqual([
      "exhibit-ex-rabab-1680",
      "exhibit-ex-kartarpur-folio",
    ]);
  });
});
