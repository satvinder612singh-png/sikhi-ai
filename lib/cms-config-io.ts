import { sanitizeCmsPages } from "@/lib/cms-pages";
import { sanitizeRecords } from "@/lib/collections";
import {
  MAX_CMS_PAYLOAD_BYTES,
  estimateUtf8Bytes,
  sanitizeCmsAnnouncement,
  sanitizeCmsSections,
  sanitizeCmsSlots,
  sanitizeNavItems,
  sanitizeVisualTokens,
  type VisualCmsState,
} from "@/lib/visual-cms";

export const CMS_CONFIG_FORMAT = "learnsikhi-cms-config";
export const CMS_CONFIG_FORMAT_VERSION = 1;

export interface CmsConfigData {
  slots: VisualCmsState["slots"];
  navigation: VisualCmsState["navigation"];
  sections: VisualCmsState["sections"];
  announcement: VisualCmsState["announcement"];
  visualTokens: VisualCmsState["visualTokens"];
  pages: VisualCmsState["pages"];
  /** Absent in backups made before collections could be edited; those leave the collections as they are. */
  records?: VisualCmsState["records"];
}

export interface CmsConfigExport {
  format: typeof CMS_CONFIG_FORMAT;
  formatVersion: number;
  exportedAt: string;
  sourceVersion: number;
  data: CmsConfigData;
}

/**
 * Export contains only appearance and content configuration. It deliberately
 * excludes editor permissions, the recycle bin, security settings, user data and
 * any credentials, so a file can be shared or kept as a backup safely.
 */
export function buildConfigExport(state: VisualCmsState, nowIso = new Date().toISOString()): CmsConfigExport {
  return {
    format: CMS_CONFIG_FORMAT,
    formatVersion: CMS_CONFIG_FORMAT_VERSION,
    exportedAt: nowIso,
    sourceVersion: state.version,
    data: {
      slots: state.slots,
      navigation: state.navigation,
      sections: state.sections,
      announcement: state.announcement,
      visualTokens: state.visualTokens,
      pages: state.pages,
      records: state.records,
    },
  };
}

export type ConfigImportResult =
  | { ok: true; data: CmsConfigData; dropped: { slots: string[] } }
  | { ok: false; error: string };

/** Validates an uploaded file with the same sanitizers every normal save uses. */
export function parseConfigImport(raw: unknown, actor: string): ConfigImportResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "The file is not a LearnSikhi configuration export." };
  }
  const rec = raw as Record<string, unknown>;
  if (rec.format !== CMS_CONFIG_FORMAT) {
    return { ok: false, error: "The file is not a LearnSikhi configuration export." };
  }
  if (Number(rec.formatVersion) !== CMS_CONFIG_FORMAT_VERSION) {
    return { ok: false, error: `Unsupported export version ${String(rec.formatVersion)}.` };
  }
  if (estimateUtf8Bytes(rec) > MAX_CMS_PAYLOAD_BYTES) {
    return { ok: false, error: "The file is larger than the allowed configuration size." };
  }
  const d = rec.data;
  if (!d || typeof d !== "object" || Array.isArray(d)) {
    return { ok: false, error: "The file has no configuration data." };
  }
  const data = d as Record<string, unknown>;
  const { slots, rejectedKeys } = sanitizeCmsSlots(data.slots, actor);
  return {
    ok: true,
    data: {
      slots,
      navigation: sanitizeNavItems(data.navigation),
      sections: sanitizeCmsSections(data.sections),
      announcement: sanitizeCmsAnnouncement(data.announcement, {
        enabled: false,
        text: "",
        href: "",
      }),
      visualTokens: sanitizeVisualTokens(data.visualTokens),
      pages: sanitizeCmsPages(data.pages, actor),
      ...(data.records !== undefined ? { records: sanitizeRecords(data.records, actor) } : {}),
    },
    dropped: { slots: rejectedKeys },
  };
}
