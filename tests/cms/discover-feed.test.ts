import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  arrangeMasonryColumns,
  buildDiscoverFeed,
  canonicalAssetKey,
  getAvailableFilters,
} from "@/lib/discover-feed";

describe("discover-feed", () => {
  it("contains zero imports or fallbacks to starter content or AI-generated preview covers", () => {
    const filesToCheck = [
      "../../lib/discover-feed.ts",
      "../../app/page.tsx",
      "../../components/discover/discover-cards.tsx",
      "../../components/discover/discover-feed.tsx",
      "../../components/discover/discover-header.tsx",
      "../../components/discover/use-discover-saves.ts",
    ];
    for (const rel of filesToCheck) {
      const src = fs.readFileSync(path.resolve(__dirname, rel), "utf8");
      expect(src).not.toMatch(/starter-community-content|STARTER_SIKHSTACKS_ARTICLES/);
      expect(src).not.toMatch(/punjab-river/);
    }
    expect(
      fs.existsSync(path.resolve(__dirname, "../../public/preview-art/punjab-river-480.webp"))
    ).toBe(false);
    expect(
      fs.existsSync(path.resolve(__dirname, "../../public/preview-art/punjab-river-840.webp"))
    ).toBe(false);
    expect(
      fs.existsSync(path.resolve(__dirname, "../../public/preview-art/punjab-river-840.jpg"))
    ).toBe(false);
  });

  it("hides Stories, Kirtan, and Discussions when empty and renders history link as a colourful text card", () => {
    const items = buildDiscoverFeed({
      articles: [],
      articlesStatus: "ready",
      questions: [],
      questionsStatus: "ready",
      sikhInterestPosts: [],
      studyCircles: [],
      learningItems: [],
      playableKirtanTracks: [],
    });

    const filters = getAvailableFilters(items).map((f) => f.id);
    expect(filters).toEqual(["all", "new", "heritage"]);
    expect(filters).not.toContain("stories");
    expect(filters).not.toContain("kirtan");
    expect(filters).not.toContain("discussions");

    const prompt = items.find((i) => i.kind === "question");
    expect(prompt).toBeDefined();
    if (prompt && prompt.kind === "question") {
      expect(prompt.questionState).toBe("empty");
      expect(prompt.eyebrowEn).toBe("From LearnSikhi");
      expect(prompt.title).toBe("What would you like to ask about Sikhi?");
      expect(prompt.ctaLabelEn).toBe("Ask the Sangat");
      expect(prompt.href).toBe("/qna?ask=1");
    }

    const historyLink = items.find((i) => i.kind === "history_link");
    expect(historyLink).toBeDefined();
    if (historyLink && historyLink.kind === "history_link") {
      expect(historyLink.titleEn).toBe("Explore five eras of Sikh history");
      expect(historyLink.href).toBe("/history");
      expect(historyLink.filterCategories).toEqual([]);
      expect("creditEn" in historyLink).toBe(false);
    }

    const gurmukhi = items.find((i) => i.kind === "practice" && i.variant === "gurmukhi");
    expect(gurmukhi && gurmukhi.kind === "practice" ? gurmukhi.titleEn : "").toBe(
      "Meet the Gurmukhi alphabet"
    );
    expect(gurmukhi && gurmukhi.kind === "practice" ? gurmukhi.ctaLabelEn : "").toBe(
      "Explore Gurmukhi"
    );
  });

  it("separates Q&A and Stories loading, empty, and error states without claiming community is empty on failure", () => {
    const loadingItems = buildDiscoverFeed({
      articles: [],
      articlesStatus: "loading",
      questions: [],
      questionsStatus: "loading",
      sikhInterestPosts: [],
      studyCircles: [],
      learningItems: [],
      playableKirtanTracks: [],
    });
    const loadingQ = loadingItems.find((i) => i.kind === "question");
    expect(loadingQ && loadingQ.kind === "question" ? loadingQ.questionState : "").toBe(
      "loading"
    );
    expect(loadingItems.find((i) => i.kind === "history_link")).toBeUndefined();
    expect(loadingItems.filter((i) => i.kind === "story")).toHaveLength(0);

    const emptyItems = buildDiscoverFeed({
      articles: [],
      articlesStatus: "ready",
      questions: [],
      questionsStatus: "ready",
      sikhInterestPosts: [],
      studyCircles: [],
      learningItems: [],
      playableKirtanTracks: [],
    });
    const emptyQ = emptyItems.find((i) => i.kind === "question");
    expect(emptyQ && emptyQ.kind === "question" ? emptyQ.questionState : "").toBe("empty");
    expect(emptyItems.filter((i) => i.kind === "story")).toHaveLength(0);
    expect(getAvailableFilters(emptyItems).map((f) => f.id)).not.toContain("stories");

    const errorItems = buildDiscoverFeed({
      articles: [],
      articlesStatus: "error",
      questions: [],
      questionsStatus: "error",
      sikhInterestPosts: [],
      studyCircles: [],
      learningItems: [],
      playableKirtanTracks: [],
    });
    const errQ = errorItems.find((i) => i.kind === "question");
    expect(errQ && errQ.kind === "question" ? errQ.questionState : "").toBe("error");
    expect(errQ && errQ.kind === "question" ? errQ.title : "").not.toMatch(/no (community )?questions/i);
    expect(errQ && errQ.kind === "question" ? errQ.body : "").not.toMatch(/no (community )?questions/i);
    expect(errorItems.filter((i) => i.kind === "story")).toHaveLength(0);
    expect(getAvailableFilters(errorItems).map((f) => f.id)).not.toContain("stories");
  });

  it("includes full cleared attribution on heritage artworks, omits unsupported verification badges, and renders uncleared showcase posts as text cards", () => {
    const items = buildDiscoverFeed({
      articles: [],
      articlesStatus: "ready",
      questions: [],
      questionsStatus: "ready",
      sikhInterestPosts: [
        {
          id: "post-1",
          title: "Community Gurdwara Sketch",
          description: "Pencil drawing submitted by a member.",
          category: "Visual Art",
          image_url: "https://example.invalid/uncleared-upload.jpg",
          author_id: "u1",
          author_name: "Simranjit",
          author_handle: null,
          gurmukhi_calligraphy: null,
          likes_count: 3,
          created_at: "2026-12-18T10:00:00Z",
        },
      ],
      studyCircles: [],
      learningItems: [],
      playableKirtanTracks: [],
    });

    const artworks = items.filter((i) => i.kind === "artwork");
    expect(artworks.length).toBeGreaterThanOrEqual(7);

    const exhibitCards = artworks.filter((a) => a.id.startsWith("exhibit-"));
    for (const card of exhibitCards) {
      expect(card.reviewLabel).toBeNull();
      expect(card.creator).toBeTruthy();
      expect(card.sourceCredit).toBeTruthy();
      expect(card.sourceUrl).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
      expect(card.licence).toBeTruthy();
      expect(card.modificationNote).toBeTruthy();
    }

    const folio = exhibitCards.find((a) => a.id === "exhibit-ex-kartarpur-folio");
    expect(folio?.sourceCredit).toContain("Photo by Mohinder Singh");
    expect(folio?.creator).toContain("Scribe unknown");
    expect(folio?.dateLabel).not.toContain("1604");
    const portrait = exhibitCards.find((a) => a.id === "exhibit-ex-guru-arjan-painting");
    expect(portrait?.provenancePlace).toContain("Chandigarh");
    expect(portrait?.dateLabel).toBe("Circa 1800");
    expect(portrait?.creator).toBe("Artist unknown");
    const miniature = exhibitCards.find((a) => a.id === "exhibit-ex-sri-gur-sobha-lit");
    expect(miniature?.title).toContain("on horseback");
    expect(miniature?.dateLabel).not.toContain("1711");

    // Disputed historical captions held for human review
    const khalsa = exhibitCards.find((a) => a.id === "exhibit-ex-khalsa-1699");
    expect(khalsa?.captionReviewHeld).toBe(true);
    expect(khalsa?.transcriptionNote).toBeNull();

    const rabab = exhibitCards.find((a) => a.id === "exhibit-ex-rabab-1680");
    expect(rabab?.captionReviewHeld).toBe(true);
    expect(rabab?.transcriptionNote).toBeNull();

    // Uncleared community post renders as a colourful text card without imageUrl
    const communityCard = artworks.find((a) => a.id === "sikhinterest-post-1");
    expect(communityCard).toBeDefined();
    expect(communityCard?.imageUrl).toBeNull();
    expect(communityCard?.creator).toBe("Simranjit");
  });

  it("deduplicates canonical imagery across the first two visible desktop rows even with colliding story covers", () => {
    const collidingCover =
      "https://commons.wikimedia.org/wiki/Special:FilePath/Painting%20of%20the%20establishment%20of%20the%20Khalsa%20order%20and%20Panj%20Piare%20institution%20by%20Guru%20Gobind%20Singh%20and%20Mata%20Jito%20at%20Anandpur%20in%201699%2C%20circa%2019th%20century.jpg?width=1200";

    const items = buildDiscoverFeed({
      articles: [
        {
          id: "real-art-1",
          slug: "real-vaisakhi-essay",
          title: "Real Published Story",
          summary_short: "Published summary.",
          content_markdown: "Published markdown.",
          cover_image_url: collidingCover,
          author_id: "u1",
          author_name: "Author One",
          source_name: "Source One",
          source_url: null,
          category: "History",
          tags: [],
          status: "published",
          created_at: "2026-12-18T12:00:00Z",
          updated_at: "2026-12-18T12:00:00Z",
        },
      ],
      articlesStatus: "ready",
      questions: [],
      questionsStatus: "ready",
      sikhInterestPosts: [],
      studyCircles: [],
      learningItems: [],
      playableKirtanTracks: [],
    });

    const cols = arrangeMasonryColumns(items, 4, "all");
    expect(cols).toHaveLength(4);
    const topTwoAssets: string[] = [];
    for (const col of cols) {
      for (const item of col.slice(0, 2)) {
        if (item.kind === "artwork" && item.imageUrl) {
          topTwoAssets.push(canonicalAssetKey(item.imageUrl));
        } else if (item.kind === "story" && item.coverImageUrl) {
          topTwoAssets.push(canonicalAssetKey(item.coverImageUrl));
        }
      }
    }
    expect(new Set(topTwoAssets).size).toBe(topTwoAssets.length);
  });

  it("places Explore five eras of Sikh history in column 3 when Stories is empty and orders mobile Question -> Practice -> Artwork", () => {
    const items = buildDiscoverFeed({
      articles: [],
      articlesStatus: "ready",
      questions: [],
      questionsStatus: "ready",
      sikhInterestPosts: [],
      studyCircles: [],
      learningItems: [],
      playableKirtanTracks: [],
    });

    const desktopCols = arrangeMasonryColumns(items, 4, "all");
    expect(desktopCols[2][0].kind).toBe("history_link");

    const mobileCols = arrangeMasonryColumns(items, 1, "all");
    expect(mobileCols).toHaveLength(1);
    expect(mobileCols[0][0].kind).toBe("question");
    expect(mobileCols[0][1].kind).toBe("practice");
    expect(mobileCols[0][2].kind).toBe("artwork");
    expect(mobileCols[0][3].kind).toBe("history_link");
  });
});
