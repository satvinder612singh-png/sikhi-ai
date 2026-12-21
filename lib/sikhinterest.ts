import {
  HERITAGE_EXHIBITION_ITEMS,
  type HeritageExhibitCategory,
} from "@/lib/heritage-exhibitions";
import type { SikhInterestPostRecord } from "@/app/api/sikhinterest/route";
import {
  canonicalAssetKey,
  exhibitToArtwork,
  sikhInterestToArtwork,
  type DiscoverArtworkItem,
} from "@/lib/discover-feed";
import {
  SIKHINTEREST_MUSEUM_ARTWORKS,
  buildCommonsFilePathUrl,
  buildCommonsFileSourceUrl,
} from "@/lib/sikhinterest-collection";
import { normalizeBoardName } from "@/components/discover/use-discover-saves";
import type { SavedWorkspaceItem } from "@/lib/user-workspace";

export type SikhInterestCategoryId =
  | "all"
  | Exclude<HeritageExhibitCategory, "all">
  | "textile"
  | "community";

export type SikhInterestTopicId =
  | SikhInterestCategoryId
  | "amritsar"
  | "lahore"
  | "anandpur"
  | "khalsa"
  | "kirtan"
  | "calligraphy"
  | "portraiture"
  | "nineteenth-century";

export type SikhInterestTone = "neutral" | "marigold" | "sage" | "lilac" | "peach";

export type SikhInterestTopicOption = {
  id: SikhInterestTopicId;
  kind: "all" | "category" | "topic";
  tone: SikhInterestTone;
  labelEn: string;
  labelPa: string;
  count: number;
};

export type SearchSuggestion = {
  query: string;
  labelEn: string;
  labelPa: string;
  count: number;
};

export type BoardSortId = "recent" | "most" | "alpha";
export type BoardItemSortId = "recent" | "title";

/**
 * Verified approximate height/width ratios measured from the actual Wikimedia
 * reproductions. Used strictly to balance column heights in masonry layout —
 * never applied as CSS cropping or distortion on the images themselves.
 */
const EXHIBIT_ASPECT_WEIGHTS: Record<string, number> = {
  "ex-darbar-sahib-arch": 1.33,
  "ex-kartarpur-folio": 0.58,
  "ex-khalsa-1699": 0.79,
  "ex-rabab-1680": 0.71,
  "ex-guru-arjan-painting": 1.51,
  "ex-sri-gur-sobha-lit": 1.26,
};

const TOPIC_DEFINITIONS: Array<{
  id: SikhInterestTopicId;
  kind: "all" | "category" | "topic";
  tone: SikhInterestTone;
  labelEn: string;
  labelPa: string;
  matches: (item: SikhInterestArtwork) => boolean;
}> = [
  {
    id: "all",
    kind: "all",
    tone: "neutral",
    labelEn: "All art",
    labelPa: "ਸਭ ਕਲਾ",
    matches: () => true,
  },
  {
    id: "architecture",
    kind: "category",
    tone: "marigold",
    labelEn: "Architecture",
    labelPa: "ਇਮਾਰਤਸਾਜ਼ੀ",
    matches: (item) => item.category === "architecture",
  },
  {
    id: "manuscript",
    kind: "category",
    tone: "sage",
    labelEn: "Manuscripts",
    labelPa: "ਹੱਥ-ਲਿਖਤਾਂ",
    matches: (item) => item.category === "manuscript",
  },
  {
    id: "painting",
    kind: "category",
    tone: "lilac",
    labelEn: "Paintings",
    labelPa: "ਚਿੱਤਰਕਲਾ",
    matches: (item) => item.category === "painting",
  },
  {
    id: "instrument",
    kind: "category",
    tone: "peach",
    labelEn: "Instruments",
    labelPa: "ਤੰਤੀ ਸਾਜ਼",
    matches: (item) => item.category === "instrument",
  },
  {
    id: "photography",
    kind: "category",
    tone: "lilac",
    labelEn: "Archival plates",
    labelPa: "ਪੁਰਾਤਨ ਤਸਵੀਰਾਂ",
    matches: (item) => item.category === "photography",
  },
  {
    id: "literature",
    kind: "category",
    tone: "peach",
    labelEn: "Chronicles",
    labelPa: "ਸਾਹਿਤ ਤੇ ਕਲਾ",
    matches: (item) => item.category === "literature",
  },
  {
    id: "textile",
    kind: "category",
    tone: "marigold",
    labelEn: "Textiles",
    labelPa: "ਫੁਲਕਾਰੀ ਤੇ ਕਲਾ",
    matches: (item) => item.category === "textile",
  },
  {
    id: "community",
    kind: "category",
    tone: "sage",
    labelEn: "Sangat notes",
    labelPa: "ਸੰਗਤ ਯੋਗਦਾਨ",
    matches: (item) => item.category === "community",
  },
  {
    id: "amritsar",
    kind: "topic",
    tone: "marigold",
    labelEn: "Amritsar",
    labelPa: "ਅੰਮ੍ਰਿਤਸਰ",
    matches: (item) =>
      `${item.provenancePlace || ""} ${item.title} ${item.subjects.join(" ")}`
        .toLowerCase()
        .includes("amritsar"),
  },
  {
    id: "lahore",
    kind: "topic",
    tone: "sage",
    labelEn: "Lahore",
    labelPa: "ਲਾਹੌਰ",
    matches: (item) =>
      `${item.provenancePlace || ""} ${item.title} ${item.subjects.join(" ")}`
        .toLowerCase()
        .includes("lahore"),
  },
  {
    id: "anandpur",
    kind: "topic",
    tone: "peach",
    labelEn: "Anandpur Sahib",
    labelPa: "ਅਨੰਦਪੁਰ ਸਾਹਿਬ",
    matches: (item) =>
      `${item.provenancePlace || ""} ${item.title} ${item.subjects.join(" ")}`
        .toLowerCase()
        .includes("anandpur"),
  },
  {
    id: "khalsa",
    kind: "topic",
    tone: "peach",
    labelEn: "Khalsa history",
    labelPa: "ਖ਼ਾਲਸਾ ਇਤਿਹਾਸ",
    matches: (item) =>
      `${item.title} ${item.description} ${item.subjects.join(" ")}`
        .toLowerCase()
        .includes("khalsa") || item.subjects.includes("sri-gur-sobha"),
  },
  {
    id: "kirtan",
    kind: "topic",
    tone: "peach",
    labelEn: "Rabab & Kirtan",
    labelPa: "ਰਬਾਬ ਤੇ ਕੀਰਤਨ",
    matches: (item) =>
      item.subjects.includes("rabab") || item.subjects.includes("kirtan"),
  },
  {
    id: "calligraphy",
    kind: "topic",
    tone: "sage",
    labelEn: "Calligraphy",
    labelPa: "ਸੁੰਦਰ ਲਿਖਾਈ",
    matches: (item) =>
      item.subjects.includes("calligraphy") ||
      item.subjects.includes("naqqashi") ||
      Boolean(item.gurmukhiCalligraphy),
  },
  {
    id: "portraiture",
    kind: "topic",
    tone: "lilac",
    labelEn: "Portraiture",
    labelPa: "ਚਿੱਤਰ ਪੋਰਟਰੇਟ",
    matches: (item) =>
      item.subjects.includes("portraiture") ||
      item.title.toLowerCase().includes("portrait") ||
      item.title.toLowerCase().includes("on horseback"),
  },
  {
    id: "nineteenth-century",
    kind: "topic",
    tone: "peach",
    labelEn: "19th century",
    labelPa: "19ਵੀਂ ਸਦੀ",
    matches: (item) =>
      `${item.dateLabel || ""}`.toLowerCase().includes("19th"),
  },
];

export interface SikhInterestArtwork extends DiscoverArtworkItem {
  category: Exclude<SikhInterestCategoryId, "all">;
  subjects: string[];
  aspectWeight: number;
}

export interface RelatedArtworkMatch {
  artwork: SikhInterestArtwork;
  reasonEn: string;
  reasonPa: string;
}

export interface ArtworkBoardGroup {
  name: string;
  items: SavedWorkspaceItem[];
}

export function isArtworkSavedItem(
  item: Pick<SavedWorkspaceItem, "id">
): boolean {
  return (
    item.id.startsWith("exhibit-") || item.id.startsWith("sikhinterest-")
  );
}

const APPROVED_PUBLIC_DOMAIN_LICENCES = new Set([
  "public domain mark 1.0 (wikimedia commons)",
  "public domain reproduction (wikimedia commons)",
  "public domain (wikimedia commons)",
  "public domain mark 1.0",
  "cc0 1.0 universal",
  "cc0 1.0",
]);

const DISQUALIFYING_LICENCE_RE =
  /\b(not|non|no|unclear|unknown|pending|unverified|disputed|restricted|copyright|copyrighted|all rights|fair use|permission required|cc-by|nc|nd|sa)\b/i;

const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp|tiff?)$/i;

/**
 * Normalizes a board name using the exact same whitespace and 50-character
 * rules as workspace storage.
 */
export function normalizeSikhInterestBoardName(raw: string): string {
  return String(raw || "").trim().replace(/\s+/g, " ").slice(0, 50);
}

export type BoardNameCollisionResult = {
  normalized: string;
  isNoOp: boolean;
  collidingBoardName: string | null;
};

/**
 * Checks a candidate board name for Create or Rename against existing board
 * names using storage-equivalent normalization so unrelated boards are never
 * silently merged.
 */
export function findBoardNameCollision(params: {
  candidateName: string;
  existingBoardNames: Iterable<string>;
  currentBoardName?: string | null;
}): BoardNameCollisionResult {
  const normalized = normalizeSikhInterestBoardName(params.candidateName);
  if (!normalized) {
    return { normalized: "", isNoOp: false, collidingBoardName: null };
  }
  const normalizedCurrent = params.currentBoardName
    ? normalizeSikhInterestBoardName(params.currentBoardName)
    : "";
  if (normalizedCurrent && normalized === normalizedCurrent) {
    return { normalized, isNoOp: true, collidingBoardName: null };
  }
  for (const existing of params.existingBoardNames) {
    if (normalizeSikhInterestBoardName(existing) === normalized) {
      return { normalized, isNoOp: false, collidingBoardName: existing };
    }
  }
  return { normalized, isNoOp: false, collidingBoardName: null };
}

export type SelectionCapacityCheck = {
  newSavesCount: number;
  existingMovesCount: number;
  freeSlots: number;
  exceeds: boolean;
  messageEn: string | null;
  messagePa: string | null;
};

/**
 * Pre-flight capacity check counting ONLY newly saved items (moving existing
 * saved items between boards consumes zero new workspace slots).
 */
export function checkSelectionCapacity(params: {
  selectedIds: string[];
  savedIds: ReadonlySet<string>;
  currentSavedCount: number;
  maxItems: number;
}): SelectionCapacityCheck {
  const uniqueSelected = Array.from(new Set(params.selectedIds));
  let newSavesCount = 0;
  let existingMovesCount = 0;
  for (const id of uniqueSelected) {
    if (params.savedIds.has(id)) {
      existingMovesCount += 1;
    } else {
      newSavesCount += 1;
    }
  }
  const freeSlots = Math.max(0, params.maxItems - params.currentSavedCount);
  const exceeds = newSavesCount > freeSlots;

  if (!exceeds) {
    return {
      newSavesCount,
      existingMovesCount,
      freeSlots,
      exceeds: false,
      messageEn: null,
      messagePa: null,
    };
  }

  const deselectCount = newSavesCount - freeSlots;
  const messageEn =
    freeSlots === 0
      ? `Your saved list is full (${params.currentSavedCount}/${params.maxItems} used, 0 free slots). Deselect ${deselectCount} new ${
          deselectCount === 1 ? "artwork" : "artworks"
        } or remove an older item before saving. Moving already-saved items between boards still works.`
      : `Only ${freeSlots} free ${
          freeSlots === 1 ? "slot remains" : "slots remain"
        } (${params.currentSavedCount}/${params.maxItems} saved), and you selected ${newSavesCount} new ${
          newSavesCount === 1 ? "artwork" : "artworks"
        }. Deselect ${deselectCount} new ${
          deselectCount === 1 ? "artwork" : "artworks"
        } before saving so no partial board is created.`;

  const messagePa =
    freeSlots === 0
      ? `ਤੁਹਾਡੀ ਸੰਭਾਲੀ ਸੂਚੀ ਭਰੀ ਹੋਈ ਹੈ (${params.currentSavedCount}/${params.maxItems} ਵਰਤੇ ਗਏ, 0 ਖਾਲੀ ਥਾਵਾਂ)। ਸੰਭਾਲਣ ਤੋਂ ਪਹਿਲਾਂ ${deselectCount} ਨਵੀਆਂ ਕਲਾਕ੍ਰਿਤੀਆਂ ਹਟਾਓ ਜਾਂ ਕੋਈ ਪੁਰਾਣੀ ਆਈਟਮ ਹਟਾਓ। ਪਹਿਲਾਂ ਤੋਂ ਸੰਭਾਲੀਆਂ ਕਲਾਕ੍ਰਿਤੀਆਂ ਦਾ ਬੋਰਡ ਬਦਲਣਾ ਹਾਲੇ ਵੀ ਕੰਮ ਕਰਦਾ ਹੈ।`
      : `ਸਿਰਫ਼ ${freeSlots} ਖਾਲੀ ${
          freeSlots === 1 ? "ਥਾਂ" : "ਥਾਵਾਂ"
        } ਬਾਕੀ ਹਨ (${params.currentSavedCount}/${params.maxItems} ਸੰਭਾਲੀਆਂ ਗਈਆਂ), ਅਤੇ ਤੁਸੀਂ ${newSavesCount} ਨਵੀਆਂ ਕਲਾਕ੍ਰਿਤੀਆਂ ਚੁਣੀਆਂ ਹਨ। ਅਧੂਰਾ ਬੋਰਡ ਬਣਨ ਤੋਂ ਬਚਾਉਣ ਲਈ ${deselectCount} ਨਵੀਆਂ ਕਲਾਕ੍ਰਿਤੀਆਂ ਦੀ ਚੋਣ ਹਟਾਓ।`;

  return {
    newSavesCount,
    existingMovesCount,
    freeSlots,
    exceeds: true,
    messageEn,
    messagePa,
  };
}

/**
 * Executes a sequential batch operation and returns separated succeeded and
 * failed items so callers can retry strictly the failed subset.
 */
export async function runBatchBoardOperations<T>(
  items: T[],
  execute: (item: T) => Promise<boolean>
): Promise<{ succeeded: T[]; failed: T[] }> {
  const succeeded: T[] = [];
  const failed: T[] = [];
  for (const item of items) {
    let ok = false;
    try {
      ok = await execute(item);
    } catch {
      ok = false;
    }
    if (ok) {
      succeeded.push(item);
    } else {
      failed.push(item);
    }
  }
  return { succeeded, failed };
}

const WORKSPACE_CAPACITY_MESSAGE_RE =
  /\bsaved\b.*\blimit\b|\blimit\b.*\breached\b|\b100\s+items\b|ਸੀਮਾ.*ਪੂਰੀ/i;

/**
 * Localizes workspace saved-limit messages at the SikhInterest display boundary
 * without modifying the shared saves hook or backend API. Preserves other errors.
 */
export function formatWorkspaceCapacityMessage(
  rawMessage: string | null | undefined,
  locale: "en" | "pa",
  maxItems = 100
): string | null {
  const trimmed = String(rawMessage || "").trim();
  if (!trimmed) return null;
  if (WORKSPACE_CAPACITY_MESSAGE_RE.test(trimmed)) {
    if (locale === "pa") {
      return `ਸੰਭਾਲਣ ਦੀ ਸੀਮਾ (${maxItems} ਆਈਟਮਾਂ) ਪੂਰੀ ਹੋ ਗਈ ਹੈ। ਨਵਾਂ ਸੰਭਾਲਣ ਲਈ ਪਹਿਲਾਂ ਕੋਈ ਪੁਰਾਣੀ ਆਈਟਮ ਹਟਾਓ।`;
    }
    return trimmed;
  }
  return trimmed;
}

/**
 * Normalizes a Wikimedia Commons filename consistently across URL encoding,
 * spaces, underscores, and casing.
 */
function normalizeCommonsFilename(raw: string): string {
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return "";
  }
  return decoded.trim().replace(/[\s_]+/g, "_").toLowerCase();
}

const REVIEWED_EXHIBIT_DOWNLOAD_FILES: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  const filePathPrefix = "/wiki/Special:FilePath/";
  const sourcePrefix = "/wiki/File:";
  for (const ex of HERITAGE_EXHIBITION_ITEMS) {
    if (!ex.item.image_url || !ex.item.source_url) continue;
    try {
      const imgUrl = new URL(ex.item.image_url);
      const srcUrl = new URL(ex.item.source_url);
      if (
        imgUrl.hostname !== "commons.wikimedia.org" ||
        srcUrl.hostname !== "commons.wikimedia.org" ||
        !imgUrl.pathname.startsWith(filePathPrefix) ||
        !srcUrl.pathname.startsWith(sourcePrefix)
      ) {
        continue;
      }
      const imgFile = normalizeCommonsFilename(
        imgUrl.pathname.slice(filePathPrefix.length)
      );
      const srcFile = normalizeCommonsFilename(
        srcUrl.pathname.slice(sourcePrefix.length)
      );
      if (imgFile && srcFile && imgFile === srcFile) {
        map.set(`exhibit-${ex.id}`, imgFile);
      }
    } catch {
      // skip malformed exhibit entries
    }
  }
  for (const seed of SIKHINTEREST_MUSEUM_ARTWORKS) {
    const imgFile = normalizeCommonsFilename(seed.commonsFilename);
    if (imgFile) {
      map.set(seed.id, imgFile);
    }
  }
  return map;
})();

/**
 * Accepts only explicitly vetted public-domain licence strings and rejects
 * negated, uncertain, restricted, or attribution-encumbered labels.
 */
export function isPublicDomainLicenceCleared(
  licence: string | null | undefined
): boolean {
  if (!licence) return false;
  const normalized = licence.trim().replace(/\s+/g, " ").toLowerCase();
  if (!normalized) return false;
  if (DISQUALIFYING_LICENCE_RE.test(normalized)) {
    return false;
  }
  return APPROVED_PUBLIC_DOMAIN_LICENCES.has(normalized);
}

function hasPathTraversalSegment(pathname: string): boolean {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return true;
  }
  const segments = decoded.split("/");
  return segments.some((seg) => seg === ".." || seg === ".");
}

/**
 * Returns a direct Wikimedia download URL only when the item has a known
 * reviewed exhibit ID, non-empty source credit, explicitly cleared Public
 * Domain licence, and image/source URLs that refer to the exact same reviewed
 * Wikimedia Commons file for that ID.
 * Never proxies files through Firebase App Hosting or offers uncleared downloads.
 */
export function getPermittedDownloadUrl(
  artwork: Pick<SikhInterestArtwork, "imageUrl" | "sourceUrl" | "licence"> &
    Partial<Pick<SikhInterestArtwork, "id" | "category" | "sourceCredit">>
): string | null {
  if (artwork.category === "community") {
    return null;
  }
  if (!artwork.id || !artwork.id.startsWith("exhibit-")) {
    return null;
  }
  const expectedFile = REVIEWED_EXHIBIT_DOWNLOAD_FILES.get(artwork.id);
  if (!expectedFile) {
    return null;
  }
  if (!artwork.sourceCredit || !artwork.sourceCredit.trim()) {
    return null;
  }
  if (!artwork.imageUrl || !artwork.sourceUrl) {
    return null;
  }
  if (!isPublicDomainLicenceCleared(artwork.licence)) {
    return null;
  }

  let imgUrl: URL;
  let srcUrl: URL;
  try {
    imgUrl = new URL(artwork.imageUrl);
    srcUrl = new URL(artwork.sourceUrl);
  } catch {
    return null;
  }

  if (
    imgUrl.protocol !== "https:" ||
    imgUrl.username !== "" ||
    imgUrl.password !== "" ||
    imgUrl.port !== "" ||
    imgUrl.hostname !== "commons.wikimedia.org"
  ) {
    return null;
  }
  if (
    srcUrl.protocol !== "https:" ||
    srcUrl.username !== "" ||
    srcUrl.password !== "" ||
    srcUrl.port !== "" ||
    srcUrl.hostname !== "commons.wikimedia.org"
  ) {
    return null;
  }

  const filePathPrefix = "/wiki/Special:FilePath/";
  if (!imgUrl.pathname.startsWith(filePathPrefix)) {
    return null;
  }
  if (hasPathTraversalSegment(imgUrl.pathname)) {
    return null;
  }
  const rawFilename = imgUrl.pathname.slice(filePathPrefix.length);
  let decodedFilename = "";
  try {
    decodedFilename = decodeURIComponent(rawFilename).trim();
  } catch {
    return null;
  }
  if (
    !decodedFilename ||
    decodedFilename.includes("/") ||
    decodedFilename.includes("\\") ||
    !ALLOWED_IMAGE_EXT_RE.test(decodedFilename)
  ) {
    return null;
  }

  const sourcePrefix = "/wiki/File:";
  if (!srcUrl.pathname.startsWith(sourcePrefix)) {
    return null;
  }
  if (hasPathTraversalSegment(srcUrl.pathname)) {
    return null;
  }
  const rawSourceTitle = srcUrl.pathname.slice(sourcePrefix.length);
  let decodedSourceTitle = "";
  try {
    decodedSourceTitle = decodeURIComponent(rawSourceTitle).trim();
  } catch {
    return null;
  }
  if (
    !decodedSourceTitle ||
    decodedSourceTitle.includes("/") ||
    decodedSourceTitle.includes("\\")
  ) {
    return null;
  }

  const normalizedImgFile = normalizeCommonsFilename(rawFilename);
  const normalizedSrcFile = normalizeCommonsFilename(rawSourceTitle);
  if (
    !normalizedImgFile ||
    !normalizedSrcFile ||
    normalizedImgFile !== normalizedSrcFile ||
    normalizedImgFile !== expectedFile
  ) {
    return null;
  }

  return imgUrl.toString();
}

export type BatchBoardResultSummary = {
  status: "all" | "partial" | "none";
  messageEn: string;
  messagePa: string;
};

/**
 * Produces clear EN/PA feedback when batch board operations (create, add, rename)
 * save all, only some, or none of the selected artworks.
 */
export function summarizeBatchBoardResult(params: {
  total: number;
  savedCount: number;
  failedTitles: string[];
  boardName: string;
  action: "create" | "add" | "rename";
  previousBoardName?: string;
  capacityReached?: boolean;
}): BatchBoardResultSummary {
  const { total, savedCount, failedTitles, boardName, action, previousBoardName, capacityReached } = params;
  const failedCount = Math.max(0, total - savedCount);
  const shownTitles = failedTitles.slice(0, 3).join(", ");
  const extraCount = failedTitles.length > 3 ? ` (+${failedTitles.length - 3} more)` : "";
  const extraCountPa = failedTitles.length > 3 ? ` (+${failedTitles.length - 3} ਹੋਰ)` : "";
  const titlesSuffixEn = shownTitles ? ` (${shownTitles}${extraCount})` : "";
  const titlesSuffixPa = shownTitles ? ` (${shownTitles}${extraCountPa})` : "";
  const limitSuffixEn = capacityReached
    ? " Your saved workspace limit (100 items) was reached — remove an older item to add more."
    : "";
  const limitSuffixPa = capacityReached
    ? " ਤੁਹਾਡੇ ਵਰਕਸਪੇਸ ਦੀ 100 ਆਈਟਮਾਂ ਦੀ ਸੀਮਾ ਪੂਰੀ ਹੋ ਗਈ ਹੈ — ਹੋਰ ਜੋੜਨ ਲਈ ਕੋਈ ਪੁਰਾਣੀ ਆਈਟਮ ਹਟਾਓ।"
    : "";

  if (savedCount >= total && total > 0) {
    return {
      status: "all",
      messageEn:
        action === "rename"
          ? `Renamed board to "${boardName}" (${savedCount} artworks moved).`
          : `Saved ${savedCount} of ${total} artworks to "${boardName}".`,
      messagePa:
        action === "rename"
          ? `ਬੋਰਡ ਦਾ ਨਾਂ "${boardName}" ਰੱਖਿਆ ਗਿਆ (${savedCount} ਕਲਾਕ੍ਰਿਤੀਆਂ ਭੇਜੀਆਂ ਗਈਆਂ)।`
          : `${total} ਵਿੱਚੋਂ ${savedCount} ਕਲਾਕ੍ਰਿਤੀਆਂ "${boardName}" ਵਿੱਚ ਸੰਭਾਲੀਆਂ ਗਈਆਂ।`,
    };
  }

  if (savedCount > 0 && failedCount > 0) {
    const renameContextEn =
      action === "rename" && previousBoardName
        ? ` The remaining ${failedCount} stayed in "${previousBoardName}"`
        : ` ${failedCount} could not be saved`;
    const renameContextPa =
      action === "rename" && previousBoardName
        ? ` ਬਾਕੀ ${failedCount} "${previousBoardName}" ਵਿੱਚ ਹੀ ਰਹੀਆਂ`
        : ` ${failedCount} ਸੰਭਾਲੀਆਂ ਨਹੀਂ ਜਾ ਸਕੀਆਂ`;
    return {
      status: "partial",
      messageEn: `Only ${savedCount} of ${total} artworks were ${
        action === "rename" ? "moved" : "saved"
      } to "${boardName}".${renameContextEn}${titlesSuffixEn}.${limitSuffixEn}`,
      messagePa: `"${boardName}" ਵਿੱਚ ${total} ਵਿੱਚੋਂ ਸਿਰਫ਼ ${savedCount} ਕਲਾਕ੍ਰਿਤੀਆਂ ${
        action === "rename" ? "ਭੇਜੀਆਂ" : "ਸੰਭਾਲੀਆਂ"
      } ਜਾ ਸਕੀਆਂ।${renameContextPa}${titlesSuffixPa}।${limitSuffixPa}`,
    };
  }

  return {
    status: "none",
    messageEn:
      action === "rename"
        ? `Could not rename board to "${boardName}". None of the ${total} artworks were moved.${limitSuffixEn}`
        : `Could not save to "${boardName}". None of the ${total} selected artworks were saved.${limitSuffixEn}`,
    messagePa:
      action === "rename"
        ? `ਬੋਰਡ ਦਾ ਨਾਂ "${boardName}" ਨਹੀਂ ਬਦਲਿਆ ਜਾ ਸਕਿਆ। ਕੋਈ ਵੀ ਕਲਾਕ੍ਰਿਤੀ ਨਹੀਂ ਭੇਜੀ ਗਈ।${limitSuffixPa}`
        : `"${boardName}" ਵਿੱਚ ਸੰਭਾਲਿਆ ਨਹੀਂ ਜਾ ਸਕਿਆ। ਚੁਣੀਆਂ ਹੋਈਆਂ ਕਲਾਕ੍ਰਿਤੀਆਂ ਵਿੱਚੋਂ ਕੋਈ ਵੀ ਸੰਭਾਲੀ ਨਹੀਂ ਗਈ।${limitSuffixPa}`,
  };
}

/**
 * Determines whether opening an artwork detail view should push a new history
 * entry (entering from grid/board) or replace the current one (switching between
 * Related works inside the already-open modal).
 */
export function getArtworkOpenHistoryAction(hasOpenArtwork: boolean): "push" | "replace" {
  return hasOpenArtwork ? "replace" : "push";
}

/**
 * Determines whether closing an artwork detail view should pop the pushed entry
 * via `history.back()` (so pressing browser Back later never reopens it) or
 * replace the current URL in place (for direct `?art=` deep-links/reloads).
 */
export function getArtworkCloseHistoryAction(pushedDepth: number): "back" | "replace" {
  return pushedDepth > 0 ? "back" : "replace";
}

/**
 * Builds the deduplicated SikhInterest catalogue starting from the 6 credited
 * exhibits and appending any live community posts (text-only when uncleared).
 */
export function buildSikhInterestCatalog(
  sikhInterestPosts: SikhInterestPostRecord[] = []
): SikhInterestArtwork[] {
  const orderedExhibits = [...HERITAGE_EXHIBITION_ITEMS].sort((a, b) => {
    if (a.id === "ex-darbar-sahib-arch") return -1;
    if (b.id === "ex-darbar-sahib-arch") return 1;
    return 0;
  });

  const result: SikhInterestArtwork[] = [];
  const seenImageKeys = new Set<string>();

  for (const exhibit of orderedExhibits) {
    const base = exhibitToArtwork(exhibit);
    const key = canonicalAssetKey(base.imageUrl);
    if (key && seenImageKeys.has(key)) {
      continue;
    }
    if (key) {
      seenImageKeys.add(key);
    }
    result.push({
      ...base,
      href: `/sikhinterest?art=${encodeURIComponent(base.id)}`,
      category: exhibit.category,
      subjects: [...(exhibit.item.tags || []), exhibit.category],
      aspectWeight: EXHIBIT_ASPECT_WEIGHTS[exhibit.id] ?? 1,
    });
  }

  for (const seed of SIKHINTEREST_MUSEUM_ARTWORKS) {
    const imageUrl = buildCommonsFilePathUrl(seed.commonsFilename);
    const sourceUrl = buildCommonsFileSourceUrl(seed.commonsFilename);
    const key = canonicalAssetKey(imageUrl);
    if (key && seenImageKeys.has(key)) {
      continue;
    }
    if (key) {
      seenImageKeys.add(key);
    }
    result.push({
      id: seed.id,
      kind: "artwork",
      filterCategories: ["heritage"],
      title: seed.title,
      description: seed.description,
      imageUrl,
      creator: seed.creator,
      sourceCredit: seed.sourceCredit,
      sourceUrl,
      licence: seed.licence,
      modificationNote:
        "Resized to 1200 px width via Wikimedia Special:FilePath; uncropped.",
      captionReviewHeld: seed.captionReviewHeld,
      dateLabel: seed.dateLabel,
      provenancePlace: seed.provenancePlace,
      transcriptionNote: null,
      reviewLabel: null,
      gurmukhiCalligraphy: null,
      href: `/sikhinterest?art=${encodeURIComponent(seed.id)}`,
      saveKind: "history",
      category: seed.category,
      subjects: [...seed.subjects],
      aspectWeight: seed.aspectWeight,
    });
  }

  for (const post of sikhInterestPosts) {
    if (!post.title && !post.description) continue;
    const base = sikhInterestToArtwork(post);
    const key = canonicalAssetKey(base.imageUrl);
    if (key && seenImageKeys.has(key)) {
      continue;
    }
    if (key) {
      seenImageKeys.add(key);
    }
    result.push({
      ...base,
      href: `/sikhinterest?art=${encodeURIComponent(base.id)}`,
      category: "community",
      subjects: post.category ? [post.category.toLowerCase()] : [],
      aspectWeight: 0.9,
    });
  }

  return result;
}

/**
 * Offers only populated category & topic filters (count >= 1).
 * Cross-cutting topics require >= 2 matching works so every chip meaningfully groups art.
 */
export function getSikhInterestTopicFilters(
  items: SikhInterestArtwork[]
): SikhInterestTopicOption[] {
  const options: SikhInterestTopicOption[] = [];

  for (const def of TOPIC_DEFINITIONS) {
    const count = items.filter((item) => def.matches(item)).length;
    if (count === 0) continue;
    if (def.kind === "topic" && count < 2) continue;
    options.push({
      id: def.id,
      kind: def.kind,
      tone: def.tone,
      labelEn: def.labelEn,
      labelPa: def.labelPa,
      count,
    });
  }

  return options;
}

/**
 * Backward-compatible alias returning populated category filters.
 */
export function getSikhInterestFilters(
  items: SikhInterestArtwork[]
): SikhInterestTopicOption[] {
  return getSikhInterestTopicFilters(items).filter(
    (opt) => opt.kind === "all" || opt.kind === "category"
  );
}

/**
 * Derives truthful search suggestion chips strictly from existing catalogue
 * metadata (locations, periods, creators, and subjects). Omits empty matches.
 */
export function getSearchSuggestions(
  items: SikhInterestArtwork[]
): SearchSuggestion[] {
  const candidates: Array<{ query: string; labelEn: string; labelPa: string }> = [
    { query: "Amritsar", labelEn: "Amritsar", labelPa: "ਅੰਮ੍ਰਿਤਸਰ" },
    { query: "Lahore", labelEn: "Lahore", labelPa: "ਲਾਹੌਰ" },
    { query: "Chandigarh", labelEn: "Chandigarh", labelPa: "ਚੰਡੀਗੜ੍ਹ" },
    { query: "Dehradun", labelEn: "Dehradun", labelPa: "ਦੇਹਰਾਦੂਨ" },
    { query: "19th century", labelEn: "19th century", labelPa: "19ਵੀਂ ਸਦੀ" },
    { query: "Victoria and Albert", labelEn: "Victoria and Albert", labelPa: "V&A ਸੰਗ੍ਰਹਿ" },
    { query: "Metropolitan Museum", labelEn: "Metropolitan Museum", labelPa: "ਮੈਟਰੋਪੋਲਿਟਨ ਮਿਊਜ਼ੀਅਮ" },
    { query: "Mohinder Singh", labelEn: "Mohinder Singh", labelPa: "ਮੋਹਿੰਦਰ ਸਿੰਘ" },
    { query: "Rabab", labelEn: "Rabab", labelPa: "ਰਬਾਬ" },
  ];

  const out: SearchSuggestion[] = [];
  for (const cand of candidates) {
    const count = filterSikhInterestArtworks(items, { query: cand.query }).length;
    if (count > 0) {
      out.push({ ...cand, count });
    }
  }
  return out;
}

/**
 * Matches multi-word search queries where every whitespace-separated token
 * appears in the artwork's verified metadata (title, creator, credit,
 * provenance, date, description, Gurmukhi text, category, or subjects).
 */
export function filterSikhInterestArtworks(
  items: SikhInterestArtwork[],
  opts: {
    query?: string;
    category?: SikhInterestTopicId;
  }
): SikhInterestArtwork[] {
  const activeTopicId = opts.category ?? "all";
  const topicDef =
    TOPIC_DEFINITIONS.find((def) => def.id === activeTopicId) ??
    TOPIC_DEFINITIONS[0];
  const tokens = (opts.query || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return items.filter((item) => {
    if (!topicDef.matches(item)) {
      return false;
    }
    if (tokens.length === 0) return true;

    const haystack = [
      item.title,
      item.creator,
      item.sourceCredit,
      item.description,
      item.provenancePlace || "",
      item.dateLabel || "",
      item.licence || "",
      item.gurmukhiCalligraphy || "",
      item.category,
      ...item.subjects,
    ]
      .join(" ")
      .toLowerCase();

    return tokens.every((token) => haystack.includes(token));
  });
}

function getMetadataSignals(item: SikhInterestArtwork) {
  const text = `${item.provenancePlace || ""} ${item.dateLabel || ""} ${item.title} ${item.subjects.join(" ")}`.toLowerCase();
  return {
    amritsar: text.includes("amritsar"),
    lahore: text.includes("lahore"),
    anandpur: text.includes("anandpur"),
    punjab: text.includes("punjab"),
    century19: text.includes("19th"),
    hasGurmukhi: Boolean(item.gurmukhiCalligraphy),
  };
}

/**
 * Ranks related artworks using verified metadata (category, subjects, region,
 * era, and script) and returns concise, truthful match reasons in EN/PA.
 */
export function getRelatedArtworks(
  target: SikhInterestArtwork,
  allItems: SikhInterestArtwork[],
  limit = 4
): RelatedArtworkMatch[] {
  const others = allItems.filter((item) => item.id !== target.id);
  const targetSubjects = new Set(target.subjects.map((s) => s.toLowerCase()));
  const targetSig = getMetadataSignals(target);

  const scored = others.map((candidate, index) => {
    let score = 0;
    let reasonEn = "Heritage archive";
    let reasonPa = "ਵਿਰਾਸਤੀ ਸੰਗ੍ਰਹਿ";

    const candSig = getMetadataSignals(candidate);
    const sharedSubjects = candidate.subjects.filter((s) =>
      targetSubjects.has(s.toLowerCase())
    );

    if (candidate.category === target.category) {
      score += 4;
      const catDef = TOPIC_DEFINITIONS.find((d) => d.id === candidate.category);
      if (catDef) {
        reasonEn = `Same type · ${catDef.labelEn}`;
        reasonPa = `ਇੱਕੋ ਸ਼੍ਰੇਣੀ · ${catDef.labelPa}`;
      }
    }

    if (sharedSubjects.length > 0) {
      score += sharedSubjects.length * 3;
      if (score <= sharedSubjects.length * 3) {
        reasonEn = "Shared subject";
        reasonPa = "ਸਾਂਝਾ ਵਿਸ਼ਾ";
      }
    }

    if (targetSig.amritsar && candSig.amritsar) {
      score += 3;
      if (candidate.category !== target.category) {
        reasonEn = "Amritsar heritage";
        reasonPa = "ਅੰਮ੍ਰਿਤਸਰ ਵਿਰਾਸਤ";
      }
    }

    if (targetSig.lahore && candSig.lahore) {
      score += 3;
      if (candidate.category !== target.category) {
        reasonEn = "Lahore heritage";
        reasonPa = "ਲਾਹੌਰ ਵਿਰਾਸਤ";
      }
    }

    if (targetSig.anandpur && candSig.anandpur) {
      score += 3;
      if (candidate.category !== target.category) {
        reasonEn = "Anandpur Sahib";
        reasonPa = "ਅਨੰਦਪੁਰ ਸਾਹਿਬ";
      }
    }

    if (targetSig.hasGurmukhi && candSig.hasGurmukhi) {
      score += 2;
      if (score === 2) {
        reasonEn = "Gurmukhi text";
        reasonPa = "ਗੁਰਮੁਖੀ ਪਾਠ";
      }
    }

    if (targetSig.century19 && candSig.century19) {
      score += 2;
      if (reasonEn === "Heritage archive") {
        reasonEn = "19th-century work";
        reasonPa = "19ਵੀਂ ਸਦੀ ਦੀ ਕਲਾ";
      }
    }

    if (targetSig.punjab && candSig.punjab) {
      score += 1;
      if (reasonEn === "Heritage archive") {
        reasonEn = "Punjab provenance";
        reasonPa = "ਪੰਜਾਬ ਵਿਰਾਸਤ";
      }
    }

    if (candidate.imageUrl) {
      score += 1;
    }

    return {
      candidate,
      score,
      index,
      reasonEn,
      reasonPa,
    };
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, limit).map((s) => ({
    artwork: s.candidate,
    reasonEn: s.reasonEn,
    reasonPa: s.reasonPa,
  }));
}

/**
 * Distributes artworks into the shortest estimated column so Pinterest-style
 * masonry stays visually balanced across 2, 3, or 4 columns.
 */
export function arrangeArtColumns(
  items: SikhInterestArtwork[],
  columnCount: 2 | 3 | 4
): SikhInterestArtwork[][] {
  const cols: SikhInterestArtwork[][] = Array.from({ length: columnCount }, () => []);
  const heights = Array.from({ length: columnCount }, () => 0);

  for (const item of items) {
    let shortestIdx = 0;
    for (let i = 1; i < columnCount; i += 1) {
      if (heights[i] < heights[shortestIdx]) {
        shortestIdx = i;
      }
    }
    cols[shortestIdx].push(item);
    heights[shortestIdx] += (item.aspectWeight || 1) + 0.38;
  }

  return cols;
}

export function groupArtworkBoards(
  savedItems: SavedWorkspaceItem[]
): ArtworkBoardGroup[] {
  const artworkOnly = savedItems.filter(isArtworkSavedItem);
  const map = new Map<string, SavedWorkspaceItem[]>();

  for (const item of artworkOnly) {
    const board = normalizeBoardName(item.folder);
    const list = map.get(board) || [];
    list.push(item);
    map.set(board, list);
  }

  return Array.from(map.entries()).map(([name, items]) => ({
    name,
    items,
  }));
}

function getLatestSavedAt(board: ArtworkBoardGroup): number {
  let latest = 0;
  for (const item of board.items) {
    const t = Date.parse(item.saved_at || "");
    if (!Number.isNaN(t) && t > latest) {
      latest = t;
    }
  }
  return latest;
}

export function sortArtworkBoards(
  boards: ArtworkBoardGroup[],
  sortBy: BoardSortId
): ArtworkBoardGroup[] {
  const copy = [...boards];
  if (sortBy === "alpha") {
    copy.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sortBy === "most") {
    copy.sort(
      (a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name)
    );
  } else {
    copy.sort(
      (a, b) =>
        getLatestSavedAt(b) - getLatestSavedAt(a) || a.name.localeCompare(b.name)
    );
  }
  return copy;
}

export function filterArtworkBoards(
  boards: ArtworkBoardGroup[],
  query: string
): ArtworkBoardGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return boards;
  return boards.filter((board) => {
    if (board.name.toLowerCase().includes(q)) return true;
    return board.items.some((item) =>
      `${item.title} ${item.subtitle || ""}`.toLowerCase().includes(q)
    );
  });
}

export function sortBoardItems(
  items: SavedWorkspaceItem[],
  sortBy: BoardItemSortId
): SavedWorkspaceItem[] {
  const copy = [...items];
  if (sortBy === "title") {
    copy.sort((a, b) => a.title.localeCompare(b.title));
  } else {
    copy.sort((a, b) => {
      const ta = Date.parse(a.saved_at || "") || 0;
      const tb = Date.parse(b.saved_at || "") || 0;
      return tb - ta;
    });
  }
  return copy;
}
