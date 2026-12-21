import type { ArticleRecord, EditorialReviewStatus } from "@/lib/articles-store";
import type { SangatQuestionRecord } from "@/app/api/qna/route";
import type { SikhInterestPostRecord } from "@/app/api/sikhinterest/route";
import type { StudyCircleDirectorySummary } from "@/lib/study-circles";
import type { LearningItem } from "@/lib/learning-content";
import { GURMUKHI_LETTERS } from "@/lib/gurmukhi-academy-data";
import {
  HERITAGE_EXHIBITION_ITEMS,
  type HeritageExhibitRecord,
} from "@/lib/heritage-exhibitions";
import type { SavedItemKind } from "@/lib/user-workspace";

export type DiscoverFilterId =
  | "all"
  | "new"
  | "stories"
  | "heritage"
  | "kirtan"
  | "discussions";

export type DiscoverFilterOption = {
  id: DiscoverFilterId;
  labelEn: string;
  labelPa: string;
};

export const DISCOVER_FILTER_ORDER: DiscoverFilterOption[] = [
  { id: "all", labelEn: "All", labelPa: "ਸਭ" },
  { id: "new", labelEn: "New to Sikhi", labelPa: "ਸਿੱਖੀ ਦੀ ਸ਼ੁਰੂਆਤ" },
  { id: "stories", labelEn: "Stories", labelPa: "ਲੇਖ ਤੇ ਕਥਾਵਾਂ" },
  { id: "heritage", labelEn: "Art & Heritage", labelPa: "ਕਲਾ ਤੇ ਵਿਰਾਸਤ" },
  { id: "kirtan", labelEn: "Kirtan", labelPa: "ਕੀਰਤਨ" },
  { id: "discussions", labelEn: "Discussions", labelPa: "ਵਿਚਾਰ-ਚਰਚਾ" },
];

export type SourceLoadStatus = "loading" | "ready" | "error";

export type PlayableKirtanEntry = {
  id: string;
  title: string;
  gurmukhiTitle?: string | null;
  ragi: string;
  raag?: string | null;
  angCitation?: string | null;
  audioUrl: string;
  sourceKind: "catalog" | "local";
};

export type DiscoverArtworkItem = {
  id: string;
  kind: "artwork";
  filterCategories: DiscoverFilterId[];
  title: string;
  description: string;
  imageUrl: string | null;
  creator: string;
  sourceCredit: string;
  sourceUrl: string | null;
  licence: string | null;
  modificationNote: string | null;
  captionReviewHeld: boolean;
  dateLabel: string | null;
  provenancePlace: string | null;
  transcriptionNote: string | null;
  reviewLabel: null;
  gurmukhiCalligraphy: string | null;
  href: string;
  saveKind: SavedItemKind;
};

export type QuestionCardState = "loading" | "empty" | "populated" | "error";

export type DiscoverQuestionItem = {
  id: string;
  kind: "question";
  filterCategories: DiscoverFilterId[];
  questionState: QuestionCardState;
  isEditorialPrompt: boolean;
  eyebrowEn: string;
  eyebrowPa: string;
  title: string;
  titlePa?: string;
  body: string;
  bodyPa?: string;
  category: string | null;
  authorName: string | null;
  answersCount: number | null;
  hasScholarAnswer: boolean;
  ctaLabelEn: string;
  ctaLabelPa: string;
  href: string;
  saveKind: SavedItemKind;
};

export type DiscoverPracticeItem = {
  id: string;
  kind: "practice";
  filterCategories: DiscoverFilterId[];
  variant: "gurmukhi" | "foundations" | "lesson";
  titleEn: string;
  titlePa: string;
  subtitleEn: string;
  subtitlePa: string;
  letterChar: string | null;
  letterName: string | null;
  ctaLabelEn: string;
  ctaLabelPa: string;
  href: string;
  saveKind: SavedItemKind;
  isBeginnerFriendly: boolean;
};

export type DiscoverStoryItem = {
  id: string;
  kind: "story";
  filterCategories: DiscoverFilterId[];
  slug: string;
  title: string;
  summary: string;
  coverImageUrl: string | null;
  authorName: string;
  sourceName: string;
  category: string;
  reviewStatus: EditorialReviewStatus | null;
  href: string;
  saveKind: SavedItemKind;
};

export type DiscoverHistoryLinkItem = {
  id: string;
  kind: "history_link";
  filterCategories: DiscoverFilterId[];
  eyebrowEn: string;
  eyebrowPa: string;
  titleEn: string;
  titlePa: string;
  descriptionEn: string;
  descriptionPa: string;
  ctaLabelEn: string;
  ctaLabelPa: string;
  href: string;
  saveKind: SavedItemKind;
};

export type DiscoverKirtanItem = {
  id: string;
  kind: "kirtan";
  filterCategories: DiscoverFilterId[];
  track: PlayableKirtanEntry;
  eyebrowEn: string;
  eyebrowPa: string;
  href: string;
  saveKind: SavedItemKind;
};

export type DiscoverDiscussionItem = {
  id: string;
  kind: "discussion";
  filterCategories: DiscoverFilterId[];
  title: string;
  excerpt: string;
  category: string;
  authorOrHost: string | null;
  answersCount: number | null;
  hasScholarAnswer: boolean;
  sourceType: "qna" | "circle";
  href: string;
  saveKind: SavedItemKind;
};

export type DiscoverFeedItem =
  | DiscoverArtworkItem
  | DiscoverQuestionItem
  | DiscoverPracticeItem
  | DiscoverStoryItem
  | DiscoverHistoryLinkItem
  | DiscoverKirtanItem
  | DiscoverDiscussionItem;

export interface BuildDiscoverFeedInput {
  articles: ArticleRecord[];
  articlesStatus?: SourceLoadStatus;
  questions: SangatQuestionRecord[];
  questionsStatus?: SourceLoadStatus;
  sikhInterestPosts: SikhInterestPostRecord[];
  studyCircles: StudyCircleDirectorySummary[];
  learningItems: Partial<LearningItem>[];
  playableKirtanTracks: PlayableKirtanEntry[];
}

type ClearedExhibitOverride = {
  title?: string;
  provenancePlace?: string;
  creator: string;
  sourceCredit: string;
  licence: string;
  modificationNote: string;
  captionReviewHeld: boolean;
  summary?: string;
  dateLabel?: string | null;
  transcriptionNote?: string | null;
};

const CLEARED_EXHIBIT_OVERRIDES: Record<string, ClearedExhibitOverride> = {
  "ex-darbar-sahib-arch": {
    dateLabel: "Late 19th century (approximate)",
    provenancePlace: "Depicted location · Amritsar",
    creator: "Artist unknown (documented)",
    sourceCredit: "Artist unknown • Roseberys, via Wikimedia Commons",
    licence: "Public Domain Mark 1.0 (Wikimedia Commons)",
    modificationNote: "Resized to 1200 px width via Wikimedia Special:FilePath; uncropped.",
    captionReviewHeld: true,
    summary:
      "Architectural view of Sri Harmandir Sahib set at the centre of the Amrit Sarovar, connected via the Darshani Deori causeway. Additional historical tradition details are held for human review.",
    transcriptionNote: null,
  },
  "ex-kartarpur-folio": {
    creator: "Scribe unknown · Photograph by Mohinder Singh",
    sourceCredit: "Scribe unknown · Photo by Mohinder Singh · Sri Darbar Sahib, Amritsar · Wikimedia Commons",
    dateLabel: "Manuscript dated broadly to the 17th–19th centuries",
    provenancePlace: "Sri Darbar Sahib, Amritsar",
    licence: "Public domain reproduction (Wikimedia Commons)",
    modificationNote: "Resized to 1200 px width via Wikimedia Special:FilePath; uncropped.",
    captionReviewHeld: false,
  },
  "ex-khalsa-1699": {
    dateLabel: "19th-century painting of the events of 1699",
    provenancePlace: "Depicted location · Anandpur Sahib",
    creator: "Artist unknown (documented)",
    sourceCredit: "Artist unknown • Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    modificationNote: "Resized to 1200 px width via Wikimedia Special:FilePath; uncropped.",
    captionReviewHeld: true,
    summary:
      "A later painting of the founding of the Khalsa at Anandpur Sahib.",
    transcriptionNote: null,
  },
  "ex-rabab-1680": {
    title: "Guru Nanak Dev Ji listening to musicians",
    provenancePlace: "Guru Ram Rai Darbar Sahib collection, Dehradun",
    creator: "Artist unknown (documented)",
    sourceCredit:
      "Artist unknown · House of Nanak, Davinder Singh Toor / UKPHA · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    modificationNote: "Resized to 1200 px width via Wikimedia Special:FilePath; uncropped.",
    dateLabel: "Attributed c. 1680 CE (dating held for review)",
    captionReviewHeld: true,
    summary:
      "Historical miniature painting depicting Guru Nanak Dev Ji listening to musicians. Detailed dating and musician attribution held for human review.",
    transcriptionNote: null,
  },
  "ex-guru-arjan-painting": {
    title: "Portrait of Guru Arjan Dev Ji",
    creator: "Artist unknown",
    dateLabel: "Circa 1800",
    provenancePlace: "Government Museum and Art Gallery, Chandigarh · Acc. 1846",
    summary: "A painting of Guru Arjan Dev Ji from the collection in Chandigarh.",
    sourceCredit:
      "Artist unknown · Reproduced in a study by Atsushi Ikeda · Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    modificationNote: "Resized to 1200 px width via Wikimedia Special:FilePath; uncropped.",
    captionReviewHeld: false,
  },
  "ex-sri-gur-sobha-lit": {
    title: "Guru Gobind Singh Ji on horseback",
    dateLabel: "Mid-19th century",
    provenancePlace: "Punjab Plains",
    summary: "A miniature of Guru Gobind Singh Ji on horseback. The exhibition pairs this painting with a study of Sri Gur Sobha.",
    creator: "Artist unknown (documented)",
    sourceCredit: "Artist unknown • Christie’s, via Wikimedia Commons",
    licence: "Public domain reproduction (Wikimedia Commons)",
    modificationNote: "Resized to 1200 px width via Wikimedia Special:FilePath; uncropped.",
    captionReviewHeld: false,
  },
};

/**
 * Normalizes an image asset URL to a canonical identifier so Wikimedia Special:FilePath URLs
 * with different encodings (%2C vs , or %20 vs _) or ?width= params are recognized as the same asset.
 */
export function canonicalAssetKey(url: string | null | undefined): string {
  if (!url || !url.trim()) return "";
  const withoutQuery = url.trim().split("?")[0].split("#")[0];
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    decoded = withoutQuery;
  }
  const normalizedPath = decoded.replace(/\\/g, "/").toLowerCase();
  const baseName = normalizedPath.split("/").pop() || normalizedPath;
  return baseName.replace(/[\s_]+/g, "_");
}

function getItemAssetKey(item: DiscoverFeedItem | undefined): string {
  if (!item) return "";
  if (item.kind === "artwork") return canonicalAssetKey(item.imageUrl);
  if (item.kind === "story") return canonicalAssetKey(item.coverImageUrl);
  return "";
}

export function exhibitToArtwork(ex: HeritageExhibitRecord): DiscoverArtworkItem {
  const { item } = ex;
  const override = CLEARED_EXHIBIT_OVERRIDES[ex.id];
  const hasClearedOverride = Boolean(override && item.image_url && item.source_url);
  return {
    id: `exhibit-${ex.id}`,
    kind: "artwork",
    filterCategories: ["heritage"],
    title: override?.title ?? item.title,
    description: override?.summary ?? item.summary,
    imageUrl: hasClearedOverride ? item.image_url || null : null,
    creator: override?.creator ?? "Creator unknown (documented)",
    sourceCredit:
      override?.sourceCredit ||
      item.source_attribution ||
      "Wikimedia Commons Public Domain Archive",
    sourceUrl: item.source_url || null,
    licence: override?.licence ?? item.copyright_status ?? null,
    modificationNote: hasClearedOverride ? override.modificationNote : null,
    captionReviewHeld: override?.captionReviewHeld ?? false,
    dateLabel:
      override && "dateLabel" in override ? override.dateLabel ?? null : ex.dateLabel,
    provenancePlace: override?.provenancePlace ?? ex.provenancePlace,
    transcriptionNote:
      override && "transcriptionNote" in override
        ? override.transcriptionNote ?? null
        : item.transcription_note || null,
    reviewLabel: null,
    gurmukhiCalligraphy: item.gurmukhi_text || null,
    href: "/exhibitions",
    saveKind: "history",
  };
}

export function sikhInterestToArtwork(post: SikhInterestPostRecord): DiscoverArtworkItem {
  // Community showcase posts without cleared licence/source records render as colourful text cards
  return {
    id: `sikhinterest-${post.id}`,
    kind: "artwork",
    filterCategories: ["heritage"],
    title: post.title,
    description: post.description,
    imageUrl: null,
    creator: post.author_name || "Creator unknown (documented)",
    sourceCredit: `${post.author_name || "Creator unknown (documented)"} · ${post.category}`,
    sourceUrl: null,
    licence: null,
    modificationNote: null,
    captionReviewHeld: false,
    dateLabel: null,
    provenancePlace: null,
    transcriptionNote: null,
    reviewLabel: null,
    gurmukhiCalligraphy: post.gurmukhi_calligraphy || null,
    href: "/sangat",
    saveKind: "other",
  };
}

function storyFromArticle(article: ArticleRecord): DiscoverStoryItem {
  return {
    id: `story-${article.id}`,
    kind: "story",
    filterCategories: ["stories"],
    slug: article.slug,
    title: article.title,
    summary: article.summary_short,
    coverImageUrl: article.cover_image_url || null,
    authorName: article.author_name,
    sourceName: article.source_name,
    category: article.category,
    reviewStatus: article.review_status ?? null,
    href: `/articles/${encodeURIComponent(article.slug)}`,
    saveKind: "article",
  };
}

export function buildDiscoverFeed(input: BuildDiscoverFeedInput): DiscoverFeedItem[] {
  const items: DiscoverFeedItem[] = [];
  const articlesStatus = input.articlesStatus ?? "ready";
  const questionsStatus = input.questionsStatus ?? "ready";

  // 1. Primary Question Card — separates loading, error, empty 200, and real Q&A threads
  const publicQuestions = (input.questions || []).filter((q) => !q.is_hidden);
  if (publicQuestions.length > 0) {
    const primaryQ = publicQuestions[0];
    items.push({
      id: `qna-lead-${primaryQ.id}`,
      kind: "question",
      filterCategories: ["discussions", "new"],
      questionState: "populated",
      isEditorialPrompt: false,
      eyebrowEn: "Sangat question",
      eyebrowPa: "ਸੰਗਤ ਸਵਾਲ",
      title: primaryQ.title,
      body: primaryQ.body,
      category: primaryQ.category || null,
      authorName: primaryQ.author_name || null,
      answersCount:
        typeof primaryQ.answers_count === "number" ? primaryQ.answers_count : null,
      hasScholarAnswer: Boolean(primaryQ.has_scholar_answer),
      ctaLabelEn: "Join the discussion",
      ctaLabelPa: "ਵਿਚਾਰ ਵਿੱਚ ਸ਼ਾਮਲ ਹੋਵੋ",
      href: `/qna?question=${encodeURIComponent(primaryQ.id)}`,
      saveKind: "qna",
    });
  } else if (questionsStatus === "loading") {
    items.push({
      id: "qna-loading-card",
      kind: "question",
      filterCategories: [],
      questionState: "loading",
      isEditorialPrompt: true,
      eyebrowEn: "From LearnSikhi",
      eyebrowPa: "LearnSikhi ਵੱਲੋਂ",
      title: "Loading Sangat discussions…",
      titlePa: "ਸੰਗਤ ਦੇ ਸਵਾਲ ਲੋਡ ਹੋ ਰਹੇ ਹਨ…",
      body: "",
      bodyPa: "",
      category: null,
      authorName: null,
      answersCount: null,
      hasScholarAnswer: false,
      ctaLabelEn: "Ask the Sangat",
      ctaLabelPa: "ਸੰਗਤ ਨੂੰ ਪੁੱਛੋ",
      href: "/qna?ask=1",
      saveKind: "qna",
    });
  } else if (questionsStatus === "error") {
    items.push({
      id: "qna-error-card",
      kind: "question",
      filterCategories: [],
      questionState: "error",
      isEditorialPrompt: true,
      eyebrowEn: "From LearnSikhi",
      eyebrowPa: "LearnSikhi ਵੱਲੋਂ",
      title: "Sangat questions could not be loaded right now",
      titlePa: "ਸੰਗਤ ਦੇ ਸਵਾਲ ਇਸ ਵੇਲੇ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੇ",
      body: "Try refreshing the feed, or visit the Q&A board directly.",
      bodyPa: "ਫੀਡ ਦੁਬਾਰਾ ਲੋਡ ਕਰਕੇ ਵੇਖੋ, ਜਾਂ ਸਿੱਧਾ ਸਵਾਲ-ਜਵਾਬ ਪੰਨਾ ਖੋਲ੍ਹੋ।",
      category: null,
      authorName: null,
      answersCount: null,
      hasScholarAnswer: false,
      ctaLabelEn: "Ask the Sangat",
      ctaLabelPa: "ਸੰਗਤ ਨੂੰ ਪੁੱਛੋ",
      href: "/qna?ask=1",
      saveKind: "qna",
    });
  } else {
    items.push({
      id: "editorial-prompt-welcome",
      kind: "question",
      filterCategories: [],
      questionState: "empty",
      isEditorialPrompt: true,
      eyebrowEn: "From LearnSikhi",
      eyebrowPa: "LearnSikhi ਵੱਲੋਂ",
      title: "What would you like to ask about Sikhi?",
      titlePa: "ਤੁਸੀਂ ਸਿੱਖੀ ਬਾਰੇ ਕੀ ਪੁੱਛਣਾ ਚਾਹੋਗੇ?",
      body: "",
      bodyPa: "",
      category: null,
      authorName: null,
      answersCount: null,
      hasScholarAnswer: false,
      ctaLabelEn: "Ask the Sangat",
      ctaLabelPa: "ਸੰਗਤ ਨੂੰ ਪੁੱਛੋ",
      href: "/qna?ask=1",
      saveKind: "qna",
    });
  }

  // 2. Beginner Practice Cards (genuine Gurmukhi Akhar & Foundations)
  const firstLetter = GURMUKHI_LETTERS[0];
  items.push({
    id: "practice-gurmukhi-alphabet",
    kind: "practice",
    filterCategories: ["new"],
    variant: "gurmukhi",
    titleEn: "Meet the Gurmukhi alphabet",
    titlePa: "ਗੁਰਮੁਖੀ ਵਰਣਮਾਲਾ ਨਾਲ ਜੁੜੋ",
    subtitleEn: `${firstLetter.name} · Painti Akhar`,
    subtitlePa: `${firstLetter.name} · ਪੈਂਤੀ ਅੱਖਰੀ`,
    letterChar: firstLetter.char,
    letterName: firstLetter.name,
    ctaLabelEn: "Explore Gurmukhi",
    ctaLabelPa: "ਗੁਰਮੁਖੀ ਖੋਲ੍ਹੋ",
    href: "/gurmukhi",
    saveKind: "other",
    isBeginnerFriendly: true,
  });

  items.push({
    id: "practice-foundations",
    kind: "practice",
    filterCategories: ["new"],
    variant: "foundations",
    titleEn: "Sikhi Foundations & Pathways",
    titlePa: "ਸਿੱਖੀ ਬੁਨਿਆਦ ਤੇ ਅਧਿਐਨ ਮਾਰਗ",
    subtitleEn:
      "Clear introductory lessons, core vocabulary, and structured beginner study paths.",
    subtitlePa: "ਸ਼ੁਰੂਆਤੀ ਪਾਠ, ਮੂਲ ਸ਼ਬਦਾਵਲੀ ਅਤੇ ਕ੍ਰਮਵਾਰ ਅਧਿਐਨ।",
    letterChar: null,
    letterName: null,
    ctaLabelEn: "Explore Foundations",
    ctaLabelPa: "ਬੁਨਿਆਦ ਖੋਲ੍ਹੋ",
    href: "/foundations",
    saveKind: "other",
    isBeginnerFriendly: true,
  });

  // Include approved published beginner lesson if available from /api/learning
  const publishedBeginnerLessons = (input.learningItems || []).filter(
    (item) =>
      item.kind === "lesson" &&
      item.title &&
      item.difficulty === "beginner"
  );
  if (publishedBeginnerLessons.length > 0) {
    const lesson = publishedBeginnerLessons[0];
    items.push({
      id: `practice-lesson-${lesson.id || "reviewed"}`,
      kind: "practice",
      filterCategories: ["new"],
      variant: "lesson",
      titleEn: String(lesson.title),
      titlePa: String(lesson.title),
      subtitleEn: lesson.category
        ? `${lesson.category} · Reviewed lesson`
        : "Reviewed lesson",
      subtitlePa: lesson.category
        ? `${lesson.category} · ਸਮੀਖਿਆ ਪ੍ਰਾਪਤ ਪਾਠ`
        : "ਸਮੀਖਿਆ ਪ੍ਰਾਪਤ ਪਾਠ",
      letterChar: null,
      letterName: null,
      ctaLabelEn: "Open lesson",
      ctaLabelPa: "ਪਾਠ ਖੋਲ੍ਹੋ",
      href: "/learn",
      saveKind: "other",
      isBeginnerFriendly: true,
    });
  }

  // 3. Real Published Stories ONLY (never starter articles)
  const liveArticles = (input.articles || []).filter((a) => a.status === "published");
  const storyItems = liveArticles
    .slice(0, 4)
    .map((article) => storyFromArticle(article));
  items.push(...storyItems);

  // When there are no published stories yet, show a colourful text card for Sikh history in column 3
  // (explicitly kept out of Stories filters).
  if (articlesStatus !== "loading" && storyItems.length === 0) {
    items.push({
      id: "editorial-history-timeline",
      kind: "history_link",
      filterCategories: [],
      eyebrowEn: "SIKH HISTORY · TIMELINE",
      eyebrowPa: "ਸਿੱਖ ਇਤਿਹਾਸ · ਸਮਾਂ-ਰੇਖਾ",
      titleEn: "Explore five eras of Sikh history",
      titlePa: "ਸਿੱਖ ਇਤਿਹਾਸ ਦੇ ਪੰਜ ਯੁੱਗ ਖੋਜੋ",
      descriptionEn:
        "From the Guru period to today, follow the people, places and sources behind each event.",
      descriptionPa:
        "ਗੁਰੂ ਕਾਲ ਤੋਂ ਅੱਜ ਤੱਕ, ਹਰ ਘਟਨਾ ਦੇ ਪਿੱਛੇ ਸ਼ਖ਼ਸੀਅਤਾਂ, ਅਸਥਾਨਾਂ ਅਤੇ ਸਰੋਤਾਂ ਨੂੰ ਵੇਖੋ।",
      ctaLabelEn: "Explore the timeline",
      ctaLabelPa: "ਸਮਾਂ-ਰੇਖਾ ਵੇਖੋ",
      href: "/history",
      saveKind: "history",
    });
  }

  // 4. Art & Heritage (live SikhInterest posts + cleared public-domain curated heritage exhibits)
  const sikhInterestArt = (input.sikhInterestPosts || [])
    .filter((p) => Boolean(p.image_url || p.description))
    .map((p) => sikhInterestToArtwork(p));

  const orderedExhibits = [...HERITAGE_EXHIBITION_ITEMS].sort((a, b) => {
    if (a.id === "ex-darbar-sahib-arch") return -1;
    if (b.id === "ex-darbar-sahib-arch") return 1;
    return 0;
  });
  const exhibitArt = orderedExhibits.map((ex) => exhibitToArtwork(ex));

  items.push(...sikhInterestArt, ...exhibitArt);

  // 5. Kirtan (kept empty when isolated; only populated when caller supplies verified playable tracks)
  const playableTracks = (input.playableKirtanTracks || []).filter(
    (t) => Boolean(t.audioUrl && t.audioUrl.trim())
  );
  for (const track of playableTracks.slice(0, 3)) {
    items.push({
      id: `kirtan-${track.id}`,
      kind: "kirtan",
      filterCategories: ["kirtan"],
      track,
      eyebrowEn: "Kirtan of the day",
      eyebrowPa: "ਅੱਜ ਦਾ ਕੀਰਤਨ",
      href: "/granths?tab=kirtan",
      saveKind: "other",
    });
  }

  // 6. Additional real Discussions (remaining public Q&A + public Study Circles)
  for (const q of publicQuestions.slice(1, 4)) {
    items.push({
      id: `discussion-qna-${q.id}`,
      kind: "discussion",
      filterCategories: ["discussions"],
      title: q.title,
      excerpt: q.body,
      category: q.category || "Sangat Q&A",
      authorOrHost: q.author_name || null,
      answersCount: typeof q.answers_count === "number" ? q.answers_count : null,
      hasScholarAnswer: Boolean(q.has_scholar_answer),
      sourceType: "qna",
      href: `/qna?question=${encodeURIComponent(q.id)}`,
      saveKind: "qna",
    });
  }

  for (const circle of (input.studyCircles || []).slice(0, 3)) {
    items.push({
      id: `discussion-circle-${circle.id}`,
      kind: "discussion",
      filterCategories: ["discussions"],
      title: circle.title,
      excerpt: circle.description,
      category: "Study Circle",
      authorOrHost: circle.host_name || null,
      answersCount: null,
      hasScholarAnswer: false,
      sourceType: "circle",
      href: `/circles`,
      saveKind: "other",
    });
  }

  return items;
}

/**
 * Only offer filters where real content actually exists.
 */
export function getAvailableFilters(items: DiscoverFeedItem[]): DiscoverFilterOption[] {
  return DISCOVER_FILTER_ORDER.filter((option) => {
    if (option.id === "all" || option.id === "new") {
      return true;
    }
    return items.some((item) => item.filterCategories.includes(option.id));
  });
}

export function filterFeedItems(
  items: DiscoverFeedItem[],
  activeFilter: DiscoverFilterId
): DiscoverFeedItem[] {
  if (activeFilter === "all") return items;
  return items.filter((item) => item.filterCategories.includes(activeFilter));
}

function orderAllForMobile(items: DiscoverFeedItem[]): DiscoverFeedItem[] {
  const leadQuestion = items.find((i) => i.kind === "question");
  const firstActivity = items.find((i) => i.kind === "practice");
  const firstArtwork = items.find((i) => i.kind === "artwork");
  const col3Feature = items.find((i) => i.kind === "story" || i.kind === "history_link");
  const firstKirtan = items.find((i) => i.kind === "kirtan");

  const candidates: (DiscoverFeedItem | undefined)[] = [
    leadQuestion,
    firstActivity,
    firstArtwork,
    col3Feature,
    firstKirtan,
  ];
  const pinned = candidates.filter((x): x is DiscoverFeedItem => Boolean(x));

  const seen = new Set(pinned.map((p) => p.id));
  const rest = items.filter((i) => !seen.has(i.id));
  return [...pinned, ...rest];
}

function distributeRoundRobin(
  items: DiscoverFeedItem[],
  columnCount: number
): DiscoverFeedItem[][] {
  const cols: DiscoverFeedItem[][] = Array.from({ length: columnCount }, () => []);
  items.forEach((item, index) => {
    cols[index % columnCount].push(item);
  });
  return cols;
}

function pickUniqueArtwork(
  artworks: DiscoverArtworkItem[],
  usedIds: Set<string>,
  seenAssets: Set<string>
): DiscoverArtworkItem | undefined {
  const strict = artworks.find((a) => {
    if (usedIds.has(a.id)) return false;
    const key = getItemAssetKey(a);
    return !key || !seenAssets.has(key);
  });
  if (strict) return strict;
  return artworks.find((a) => !usedIds.has(a.id));
}

/**
 * Distributes cards into 1 (mobile), 2 (tablet), or 4 (desktop) columns
 * preserving natural keyboard/DOM order and deduplicating imagery across the top two visible rows.
 */
export function arrangeMasonryColumns(
  items: DiscoverFeedItem[],
  columnCount: 1 | 2 | 4,
  activeFilter: DiscoverFilterId
): DiscoverFeedItem[][] {
  const filtered = filterFeedItems(items, activeFilter);

  if (columnCount === 1) {
    return [activeFilter === "all" ? orderAllForMobile(filtered) : filtered];
  }

  if (activeFilter !== "all") {
    return distributeRoundRobin(filtered, columnCount);
  }

  const artworks = filtered.filter(
    (i): i is DiscoverArtworkItem => i.kind === "artwork"
  );
  const questions = filtered.filter((i) => i.kind === "question");
  const practices = filtered.filter((i) => i.kind === "practice");
  const stories = filtered.filter(
    (i): i is DiscoverStoryItem => i.kind === "story"
  );
  const historyLink = filtered.find((i) => i.kind === "history_link");
  const kirtans = filtered.filter((i) => i.kind === "kirtan");
  const discussions = filtered.filter((i) => i.kind === "discussion");

  if (columnCount === 2) {
    const col0: DiscoverFeedItem[] = [];
    const col1: DiscoverFeedItem[] = [];
    const used = new Set<string>();
    const topTwoAssets = new Set<string>();

    const pushTo = (col: DiscoverFeedItem[], item: DiscoverFeedItem | undefined) => {
      if (!item || used.has(item.id)) return;
      used.add(item.id);
      if (col.length < 2) {
        const key = getItemAssetKey(item);
        if (key) topTwoAssets.add(key);
      }
      col.push(item);
    };

    pushTo(col0, artworks[0]);
    pushTo(col1, questions[0]);
    pushTo(col1, practices[0]);
    pushTo(col0, stories[0] ?? historyLink);
    pushTo(col1, kirtans[0] ?? pickUniqueArtwork(artworks, used, topTwoAssets));

    const remaining = filtered.filter((i) => !used.has(i.id));
    remaining.forEach((item) => {
      if (col0.length <= col1.length) {
        pushTo(col0, item);
      } else {
        pushTo(col1, item);
      }
    });

    return [col0, col1];
  }

  // 4 staggered columns on wide desktop matching LearnSikhi-Discover.png:
  // Col 1: Featured Artwork -> Secondary unique Artwork
  // Col 2: Marigold Question/Invitation -> Lilac Gurmukhi Practice -> Foundations Practice
  // Col 3: Real Story (or History Timeline cover when no stories) -> Secondary unique Artwork / Story
  // Col 4: Kirtan (when enabled) or unique Heritage Artwork -> Secondary unique Artwork / Discussions
  const cols: DiscoverFeedItem[][] = [[], [], [], []];
  const used = new Set<string>();
  const topTwoAssets = new Set<string>();

  const pushCol = (colIndex: number, item: DiscoverFeedItem | undefined) => {
    if (!item || used.has(item.id)) return;
    used.add(item.id);
    if (cols[colIndex].length < 2) {
      const key = getItemAssetKey(item);
      if (key) topTwoAssets.add(key);
    }
    cols[colIndex].push(item);
  };

  // Row 0 across all 4 columns (never repeating asset keys)
  pushCol(0, artworks[0]);
  pushCol(1, questions[0]);
  pushCol(2, stories[0] ?? historyLink);
  pushCol(3, kirtans[0] ?? pickUniqueArtwork(artworks, used, topTwoAssets));

  // Row 1 across all 4 columns (still strictly avoiding any duplicate image in top 2 rows!)
  pushCol(1, practices[0]);
  pushCol(0, pickUniqueArtwork(artworks, used, topTwoAssets));

  const col2Second =
    stories.find((s) => {
      if (used.has(s.id)) return false;
      const key = getItemAssetKey(s);
      return !key || !topTwoAssets.has(key);
    }) ?? pickUniqueArtwork(artworks, used, topTwoAssets);
  pushCol(2, col2Second);

  const col3Second =
    pickUniqueArtwork(artworks, used, topTwoAssets) ?? discussions[0];
  pushCol(3, col3Second);

  // Additional cards balanced into shortest columns
  const remaining = filtered.filter((i) => !used.has(i.id));
  remaining.forEach((item, idx) => {
    let targetCol = idx % 4;
    let minLen = cols[targetCol].length;
    for (let c = 0; c < 4; c += 1) {
      if (cols[c].length < minLen) {
        minLen = cols[c].length;
        targetCol = c;
      }
    }
    pushCol(targetCol, item);
  });

  return cols;
}
