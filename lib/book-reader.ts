import { permitsEdition } from "@/lib/library-rights";
import type {
  LicensingStatus,
  PuratanEditionRecord,
  PuratanLibraryWorkRecord,
} from "@/lib/puratan-library";
import {
  KNOWLEDGE_EDGES,
  KNOWLEDGE_NODES,
  getKnowledgeNodeById,
  type KnowledgeEdge,
  type KnowledgeNode,
} from "@/lib/sikh-knowledge-graph";

export type ReaderSourceKind =
  | "ia_iiif"
  | "direct_pdf"
  | "highres_image"
  | "google_drive_pdf"
  | "external_only";

export type ReaderLayoutMode = "single" | "double" | "continuous";
export type ReaderFitMode = "fit-width" | "fit-height" | "custom";
export type ReaderEngineMode =
  | "iiif"
  | "pdfjs"
  | "openseadragon"
  | "embed"
  | "ang"
  | "chapters"
  | "external";

export interface ResolvedEditionSource {
  kind: ReaderSourceKind;
  editionId: string;
  label: string;
  sourceUrl: string;
  embedUrl: string | null;
  archiveId: string | null;
  driveFileId: string | null;
  pdfUrl: string | null;
  imageUrl: string | null;
  infoJsonUrl: string | null;
  licensingStatus: LicensingStatus;
  canRenderNatively: boolean;
  reason: string;
}

export interface ReaderPageDescriptor {
  physicalPage: number;
  printedPageLabel: string | null;
  width: number;
  height: number;
  serviceId: string | null;
  directImageUrl: string | null;
  infoJsonUrl: string | null;
  thumbnailUrl: string;
  getImageUrl: (targetWidth: number) => string;
}

export interface InternetArchivePdfDerivative {
  name: string;
  format: string;
  url: string;
  sizeBytes: number;
}

export interface InternetArchiveBookData {
  identifier: string;
  title: string;
  creator: string;
  accessRestricted: boolean;
  restrictionReason: string | null;
  totalPages: number;
  pages: ReaderPageDescriptor[];
  pdfDerivative: InternetArchivePdfDerivative | null;
  embedUrl: string;
  detailsUrl: string;
  manifestUrl: string;
}

export interface PageLocation {
  physicalPage: number;
  totalPages: number;
  printedPageLabel: string | null;
  printedPageOffset: number;
  gurbaniAng: number | null;
}

export interface ReaderResumeEntry {
  workId: string;
  title: string;
  gurmukhiTitle?: string;
  author: string;
  editionId: string;
  editionLabel: string;
  physicalPage: number;
  totalPages: number;
  printedPage: string | null;
  gurbaniAng: number | null;
  mode: ReaderEngineMode;
  updatedAt: string;
}

export interface ReaderPageAnnotation {
  id: string;
  workId: string;
  editionId: string;
  physicalPage: number;
  printedPageLabel: string | null;
  gurbaniAng: number | null;
  quote?: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  syncedToWorkspace?: boolean;
}

export interface ReaderUserPrefs {
  layoutMode: ReaderLayoutMode;
  fitMode: ReaderFitMode;
  zoomPct: number;
  smoothTransitions: boolean;
  coverSoloInDouble: boolean;
  printedOffsets: Record<string, number>;
}

const RESUME_STORAGE_KEY = "learnsikhi_reader_resume_v1";
const ANNOTATIONS_STORAGE_KEY = "learnsikhi_reader_annotations_v1";
const PREFS_STORAGE_KEY = "learnsikhi_reader_prefs_v1";

export function scopedReaderStorageKey(baseKey: string, uid?: string | null): string {
  const cleanUid = typeof uid === "string" ? uid.trim().replace(/[^\w\-:.]/g, "") : "";
  return `${baseKey}:${cleanUid || "guest"}`;
}

/**
 * Validates user-supplied external document or comparison image URLs.
 * Enforces HTTPS only, blocks credentials/non-443 ports, and rejects localhost
 * or private/link-local/internal hosts.
 */
export function sanitizeCustomReaderUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== "443") return null;
  const host = parsed.hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata" ||
    host === "metadata.google.internal" ||
    host.includes(":") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) ||
    /^(?:0x[0-9a-f]+|\d+)$/i.test(host)
  ) {
    return null;
  }
  return parsed.toString().slice(0, 1500);
}

/**
 * Ensures any Universal Digital Library work (including metadata-only bulk
 * imports without an explicit `editions[]` array) exposes a primary edition
 * descriptor for the shared full-page reader.
 */
export function synthesizeWorkEditions(
  work: PuratanLibraryWorkRecord
): PuratanEditionRecord[] {
  if (Array.isArray(work.editions) && work.editions.length > 0) {
    return work.editions;
  }
  const sourceUrl = (work.source_url || work.pdf_embed_url || "").trim();
  if (!sourceUrl) return [];
  return [
    {
      id: "primary",
      label: work.edition_publication_date
        ? `Primary Edition (${work.edition_publication_date})`
        : "Primary Digital Edition",
      source_kind: work.source_kind,
      edition_date: work.edition_publication_date || null,
      publisher: work.publisher || null,
      language_script: work.language_script || null,
      archive_reference: work.manuscript_archive_ref || null,
      source_url: sourceUrl,
      embed_url: work.pdf_embed_url || null,
      licensing_status: work.licensing_status,
    },
  ];
}

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "Unknown size";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  return `${value >= 100 || unitIdx === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[unitIdx]}`;
}

export function extractInternetArchiveId(rawUrl: string | null | undefined): string | null {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === "iiif.archive.org") {
      const m = parsed.pathname.match(/\/iiif\/(?:2\/|3\/)?([^/]+)/i);
      return m?.[1] ? decodeURIComponent(m[1]) : null;
    }
    if (host === "archive.org" || host.endsWith(".archive.org")) {
      const m = parsed.pathname.match(
        /\/(?:details|embed|download|stream|metadata)\/([^/?#]+)/i
      );
      return m?.[1] ? decodeURIComponent(m[1]) : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function extractGoogleDriveFileId(rawUrl: string | null | undefined): string | null {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host !== "drive.google.com" &&
      host !== "docs.google.com" &&
      host !== "drive.usercontent.google.com"
    ) {
      return null;
    }
    const qId = parsed.searchParams.get("id");
    if (qId && /^[a-zA-Z0-9_-]{8,128}$/.test(qId)) return qId;
    const pathMatch = parsed.pathname.match(
      /\/(?:file\/d|d|open|uc)\/([a-zA-Z0-9_-]{8,128})/
    );
    return pathMatch?.[1] || null;
  } catch {
    return null;
  }
}

export function isLikelyPdfUrl(rawUrl: string | null | undefined): boolean {
  const trimmed = (rawUrl || "").trim().toLowerCase();
  if (!trimmed) return false;
  if (trimmed.endsWith(".pdf")) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.pathname.toLowerCase().endsWith(".pdf")) return true;
    if (parsed.searchParams.get("format")?.toLowerCase() === "pdf") return true;
  } catch {
    return false;
  }
  return false;
}

export function isLikelyHighResImageUrl(rawUrl: string | null | undefined): boolean {
  const trimmed = (rawUrl || "").trim().toLowerCase();
  if (!trimmed) return false;
  if (
    trimmed.endsWith("/info.json") ||
    /\.(jpg|jpeg|png|webp|tif|tiff|jp2)(\?.*)?$/i.test(trimmed)
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === "upload.wikimedia.org" || host === "commons.wikimedia.org") {
      return /\.(jpg|jpeg|png|webp|tif|tiff)/i.test(parsed.pathname);
    }
  } catch {
    return false;
  }
  return false;
}

export function resolveEditionSource(
  edition: PuratanEditionRecord | null | undefined,
  workLicensing: LicensingStatus = "external_reference_only"
): ResolvedEditionSource {
  const sourceUrl = (edition?.source_url || "").trim();
  const hasExplicitRights = Boolean(edition?.rights);
  const rawLicense = edition?.licensing_status || workLicensing;
  const archiveCandidate = Boolean(
    extractInternetArchiveId(sourceUrl) || extractInternetArchiveId(edition?.embed_url)
  );
  const openPublicFallback =
    !edition?.rights_restricted &&
    !hasExplicitRights &&
    (rawLicense === "public_domain" || (rawLicense === "institutional_archive" && archiveCandidate));
  const native = edition?.rights_restricted ? false : hasExplicitRights ? permitsEdition(edition, "render") : openPublicFallback;
  const canEmbed = edition?.rights_restricted
    ? false
    : hasExplicitRights
      ? permitsEdition(edition, "embed")
      : Boolean(openPublicFallback && (edition?.embed_url || archiveCandidate || extractGoogleDriveFileId(sourceUrl)));
  const effectiveLicense = native || canEmbed ? rawLicense : "external_reference_only";
  const embedUrl = canEmbed ? (edition?.embed_url || "").trim() || null : null;
  const editionId = edition?.id || "primary";
  const label = edition?.label || "Primary Edition";

  if (!native && !canEmbed) {
    return {
      kind: "external_only",
      editionId,
      label,
      sourceUrl,
      embedUrl: null,
      archiveId: extractInternetArchiveId(sourceUrl),
      driveFileId: extractGoogleDriveFileId(sourceUrl),
      pdfUrl: null,
      imageUrl: null,
      infoJsonUrl: null,
      licensingStatus: effectiveLicense,
      canRenderNatively: false,
      reason:
        "Copyrighted external reference — opens on the original publisher's site without local mirroring.",
    };
  }

  const driveId = extractGoogleDriveFileId(sourceUrl) || extractGoogleDriveFileId(embedUrl);
  if (driveId) {
    return {
      kind: "google_drive_pdf",
      editionId,
      label,
      sourceUrl: sourceUrl || `https://drive.google.com/file/d/${driveId}/view`,
      embedUrl: canEmbed ? embedUrl || `https://drive.google.com/file/d/${driveId}/preview` : null,
      archiveId: null,
      driveFileId: driveId,
      pdfUrl: null,
      imageUrl: null,
      infoJsonUrl: null,
      licensingStatus: effectiveLicense,
      canRenderNatively: false,
      reason:
        "Google Drive blocks cross-origin byte-range requests in browsers; rendered in a full-viewport Google Drive preview without proxying through Firebase App Hosting.",
    };
  }

  if (native && isLikelyHighResImageUrl(sourceUrl)) {
    const isInfoJson = sourceUrl.toLowerCase().endsWith("/info.json");
    return {
      kind: "highres_image",
      editionId,
      label,
      sourceUrl,
      embedUrl: null,
      archiveId: null,
      driveFileId: null,
      pdfUrl: null,
      imageUrl: isInfoJson ? null : sourceUrl,
      infoJsonUrl: isInfoJson ? sourceUrl : null,
      licensingStatus: effectiveLicense,
      canRenderNatively: true,
      reason: "Permitted high-resolution manuscript image rendered via OpenSeadragon.",
    };
  }

  const archiveId =
    extractInternetArchiveId(sourceUrl) || extractInternetArchiveId(embedUrl);
  if (native && archiveId) {
    const directPdf = isLikelyPdfUrl(sourceUrl) ? sourceUrl : null;
    return {
      kind: "ia_iiif",
      editionId,
      label,
      sourceUrl: sourceUrl || `https://archive.org/details/${archiveId}`,
      embedUrl:
        canEmbed ? embedUrl || `https://archive.org/embed/${encodeURIComponent(archiveId)}?ui=embed#mode/2up` : null,
      archiveId,
      driveFileId: null,
      pdfUrl: directPdf,
      imageUrl: null,
      infoJsonUrl: null,
      licensingStatus: effectiveLicense,
      canRenderNatively: true,
      reason:
        "Internet Archive item loaded natively via IIIF page-image APIs (with PDF.js range streaming & official embed fallback).",
    };
  }

  if (native && isLikelyPdfUrl(sourceUrl)) {
    return {
      kind: "direct_pdf",
      editionId,
      label,
      sourceUrl,
      embedUrl: null,
      archiveId: null,
      driveFileId: null,
      pdfUrl: sourceUrl,
      imageUrl: null,
      infoJsonUrl: null,
      licensingStatus: effectiveLicense,
      canRenderNatively: true,
      reason:
        "Permitted PDF rendered directly in-browser via PDF.js with HTTP range requests.",
    };
  }

  if (embedUrl) {
    return {
      kind: "external_only",
      editionId,
      label,
      sourceUrl,
      embedUrl,
      archiveId: null,
      driveFileId: null,
      pdfUrl: null,
      imageUrl: null,
      infoJsonUrl: null,
      licensingStatus: effectiveLicense,
      canRenderNatively: false,
      reason: "Opened via permitted embed or original archive link.",
    };
  }

  return {
    kind: "external_only",
    editionId,
    label,
    sourceUrl,
    embedUrl: null,
    archiveId: null,
    driveFileId: null,
    pdfUrl: null,
    imageUrl: null,
    infoJsonUrl: null,
    licensingStatus: effectiveLicense,
    canRenderNatively: false,
    reason: "External archive source without direct CORS page streaming.",
  };
}

function cleanPrintedLabel(raw: unknown, physicalPage: number): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const s = String(raw).trim();
  if (!s) return null;
  if (s === "0" && physicalPage === 1) return null;
  // Filter out Archive.org auto-generated leaf labels like "Leaf 14", "n14", "p0014"
  if (/^(?:leaf|fol\.?|image|img|scan|page_?)\s*0*\d+$/i.test(s)) {
    return null;
  }
  if (/^n\d+$/i.test(s)) return null;
  if (s === String(physicalPage)) return s;
  return s;
}

function buildIiifImageUrl(
  serviceId: string | null,
  directImageUrl: string | null,
  targetWidth: number,
  intrinsicWidth: number
): string {
  if (!serviceId) return directImageUrl || "";
  const clamped = Math.max(160, Math.min(2400, Math.round(targetWidth)));
  const isV3 = serviceId.includes("/iiif/3/");
  if (intrinsicWidth > 0 && clamped >= intrinsicWidth) {
    if (isV3) return `${serviceId}/full/max/0/default.jpg`;
    return `${serviceId}/full/${intrinsicWidth},/0/default.jpg`;
  }
  return `${serviceId}/full/${clamped},/0/default.jpg`;
}

function normalizeIiifServiceId(rawId: string): string {
  return rawId.replace(/\/info\.json$/i, "").replace(/\/+$/, "");
}

function parseIiifManifestCanvases(manifest: Record<string, unknown>): ReaderPageDescriptor[] {
  const pages: ReaderPageDescriptor[] = [];

  // IIIF Presentation v2 (`sequences[0].canvases`)
  const sequences = Array.isArray(manifest.sequences) ? manifest.sequences : [];
  if (sequences.length > 0 && sequences[0] && typeof sequences[0] === "object") {
    const canvases = Array.isArray((sequences[0] as Record<string, unknown>).canvases)
      ? ((sequences[0] as Record<string, unknown>).canvases as Record<string, unknown>[])
      : [];

    canvases.forEach((canvas, idx) => {
      const physicalPage = idx + 1;
      const width = Number(canvas.width) > 0 ? Number(canvas.width) : 1200;
      const height = Number(canvas.height) > 0 ? Number(canvas.height) : 1700;
      const images = Array.isArray(canvas.images)
        ? (canvas.images as Record<string, unknown>[])
        : [];
      const firstImage = images[0];
      const resource =
        firstImage && typeof firstImage.resource === "object"
          ? (firstImage.resource as Record<string, unknown>)
          : null;
      const serviceRaw = resource?.service;
      const serviceObj = Array.isArray(serviceRaw)
        ? (serviceRaw[0] as Record<string, unknown> | undefined)
        : (serviceRaw as Record<string, unknown> | undefined);

      const rawServiceId =
        (typeof serviceObj?.["@id"] === "string" && serviceObj["@id"]) ||
        (typeof serviceObj?.id === "string" && serviceObj.id) ||
        "";
      const serviceId = rawServiceId ? normalizeIiifServiceId(rawServiceId) : null;
      const directImageUrl =
        (typeof resource?.["@id"] === "string" && resource["@id"]) ||
        (typeof resource?.id === "string" && resource.id) ||
        null;

      if (!serviceId && !directImageUrl) return;

      const getImageUrl = (targetWidth: number) =>
        buildIiifImageUrl(serviceId, directImageUrl, targetWidth, width);

      pages.push({
        physicalPage,
        printedPageLabel: cleanPrintedLabel(canvas.label, physicalPage),
        width,
        height,
        serviceId,
        directImageUrl,
        infoJsonUrl: serviceId ? `${serviceId}/info.json` : null,
        thumbnailUrl: getImageUrl(220),
        getImageUrl,
      });
    });
  }

  if (pages.length > 0) return pages;

  // IIIF Presentation v3 (`items`)
  const items = Array.isArray(manifest.items)
    ? (manifest.items as Record<string, unknown>[])
    : [];

  items.forEach((canvas, idx) => {
    const physicalPage = idx + 1;
    const width = Number(canvas.width) > 0 ? Number(canvas.width) : 1200;
    const height = Number(canvas.height) > 0 ? Number(canvas.height) : 1700;
    const annPages = Array.isArray(canvas.items)
      ? (canvas.items as Record<string, unknown>[])
      : [];
    const firstPage = annPages[0];
    const anns = Array.isArray(firstPage?.items)
      ? (firstPage.items as Record<string, unknown>[])
      : [];
    const body =
      anns[0] && typeof anns[0].body === "object"
        ? (anns[0].body as Record<string, unknown>)
        : null;
    const serviceArr = Array.isArray(body?.service)
      ? (body.service as Record<string, unknown>[])
      : [];
    const serviceObj = serviceArr[0] || (body?.service as Record<string, unknown> | undefined);
    const rawServiceId =
      (typeof serviceObj?.id === "string" && serviceObj.id) ||
      (typeof serviceObj?.["@id"] === "string" && serviceObj["@id"]) ||
      "";
    const serviceId = rawServiceId ? normalizeIiifServiceId(rawServiceId) : null;
    const directImageUrl =
      (typeof body?.id === "string" && body.id) ||
      (typeof body?.["@id"] === "string" && body["@id"]) ||
      null;

    if (!serviceId && !directImageUrl) return;

    const labelVal = canvas.label;
    let labelText: string | null = null;
    if (typeof labelVal === "string") {
      labelText = labelVal;
    } else if (labelVal && typeof labelVal === "object") {
      const firstKey = Object.keys(labelVal as Record<string, unknown>)[0];
      const arr = firstKey ? (labelVal as Record<string, unknown>)[firstKey] : null;
      if (Array.isArray(arr) && typeof arr[0] === "string") {
        labelText = arr[0];
      }
    }

    const getImageUrl = (targetWidth: number) =>
      buildIiifImageUrl(serviceId, directImageUrl, targetWidth, width);

    pages.push({
      physicalPage,
      printedPageLabel: cleanPrintedLabel(labelText, physicalPage),
      width,
      height,
      serviceId,
      directImageUrl,
      infoJsonUrl: serviceId ? `${serviceId}/info.json` : null,
      thumbnailUrl: getImageUrl(220),
      getImageUrl,
    });
  });

  return pages;
}

export async function loadInternetArchiveBook(
  identifier: string,
  externalSignal?: AbortSignal
): Promise<InternetArchiveBookData> {
  const cleanId = identifier.trim();
  const detailsUrl = `https://archive.org/details/${encodeURIComponent(cleanId)}`;
  const embedUrl = `https://archive.org/embed/${encodeURIComponent(cleanId)}?ui=embed#mode/2up`;
  const manifestUrl = `https://iiif.archive.org/iiif/${encodeURIComponent(cleanId)}/manifest.json`;
  const metadataUrl = `https://archive.org/metadata/${encodeURIComponent(cleanId)}`;

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 25_000);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  try {
    const fetchManifestWithRetry = async () => {
      const first = await fetch(manifestUrl, {
        signal: controller.signal,
        mode: "cors",
      }).catch(() => null);
      if (first && first.ok) return first;
      if (!controller.signal.aborted && (!first || first.status >= 500)) {
        return fetch(manifestUrl, {
          signal: controller.signal,
          mode: "cors",
        }).catch(() => null);
      }
      return first;
    };

    const [metaRes, manifestRes] = await Promise.all([
      fetch(metadataUrl, { signal: controller.signal, mode: "cors" }).catch(() => null),
      fetchManifestWithRetry(),
    ]);

    const metaJson =
      metaRes && metaRes.ok
        ? ((await metaRes.json().catch(() => null)) as Record<string, unknown> | null)
        : null;
    const manifestJson =
      manifestRes && manifestRes.ok
        ? ((await manifestRes.json().catch(() => null)) as Record<string, unknown> | null)
        : null;

    if (!metaJson && !manifestJson) {
      throw new Error(
        "Unable to reach Internet Archive IIIF or Metadata APIs (network or CORS restriction)."
      );
    }

    const itemMeta =
      metaJson && typeof metaJson.metadata === "object"
        ? (metaJson.metadata as Record<string, unknown>)
        : {};

    const restrictedFlag =
      itemMeta["access-restricted-item"] === "true" ||
      itemMeta["access-restricted-item"] === true ||
      itemMeta["access-restricted-item"] === "1" ||
      Boolean(itemMeta["lending___status"] && String(itemMeta["lending___status"]) !== "open");

    const collections = Array.isArray(itemMeta.collection)
      ? itemMeta.collection.map((c) => String(c).toLowerCase())
      : typeof itemMeta.collection === "string"
        ? [itemMeta.collection.toLowerCase()]
        : [];
    const hasLendingCollection =
      collections.some((c) => c === "inlibrary" || c === "printdisabled") &&
      restrictedFlag;

    const accessRestricted = Boolean(!metaJson || !Object.keys(itemMeta).length || restrictedFlag || hasLendingCollection ||
      collections.includes("inlibrary") || collections.includes("printdisabled"));
    const restrictionReason = accessRestricted
      ? "This Internet Archive item is marked access-restricted / controlled lending. Learn Sikhi respects archive borrowing rules and will not bypass restrictions."
      : null;

    const pages =
      !accessRestricted && manifestJson
        ? parseIiifManifestCanvases(manifestJson)
        : [];

    // Locate best public PDF derivative if present
    let pdfDerivative: InternetArchivePdfDerivative | null = null;
    const files = Array.isArray(metaJson?.files)
      ? (metaJson.files as Record<string, unknown>[])
      : [];

    if (!accessRestricted && files.length > 0) {
      const pdfFiles = files
        .filter((f) => {
          const name = String(f.name || "").toLowerCase();
          const fmt = String(f.format || "").toLowerCase();
          const priv = String(f.private || "").toLowerCase();
          return (
            priv !== "true" &&
            (name.endsWith(".pdf") || fmt.includes("pdf"))
          );
        })
        .map((f) => ({
          name: String(f.name || ""),
          format: String(f.format || "PDF"),
          sizeBytes: Number(f.size) || 0,
        }));

      pdfFiles.sort((a, b) => {
        const rank = (fmt: string) =>
          fmt === "Text PDF" ? 3 : fmt === "Additional Text PDF" ? 2 : 1;
        const diff = rank(b.format) - rank(a.format);
        if (diff !== 0) return diff;
        return b.sizeBytes - a.sizeBytes;
      });

      if (pdfFiles[0]) {
        pdfDerivative = {
          ...pdfFiles[0],
          url: `https://archive.org/download/${encodeURIComponent(cleanId)}/${pdfFiles[0].name
            .split("/")
            .map((seg) => encodeURIComponent(seg))
            .join("/")}`,
        };
      }
    }

    const title =
      (typeof itemMeta.title === "string" && itemMeta.title) ||
      (typeof manifestJson?.label === "string" && manifestJson.label) ||
      cleanId;
    const creator =
      (typeof itemMeta.creator === "string" && itemMeta.creator) || "";

    return {
      identifier: cleanId,
      title,
      creator,
      accessRestricted,
      restrictionReason,
      totalPages: pages.length,
      pages,
      pdfDerivative,
      embedUrl,
      detailsUrl,
      manifestUrl,
    };
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function resolvePrintedPageDisplay(loc: PageLocation): string | null {
  if (loc.printedPageLabel) return loc.printedPageLabel;
  if (loc.printedPageOffset !== 0) {
    const computed = loc.physicalPage - loc.printedPageOffset;
    if (computed > 0) return String(computed);
  }
  return null;
}

export function formatScholarlyPageSummary(loc: PageLocation): string {
  const parts: string[] = [`Leaf ${loc.physicalPage}`];
  const printed = resolvePrintedPageDisplay(loc);
  if (printed) parts.push(`Printed p. ${printed}`);
  if (loc.gurbaniAng && loc.gurbaniAng >= 1 && loc.gurbaniAng <= 1430) {
    parts.push(`Ang ${loc.gurbaniAng}`);
  }
  return parts.join(" · ");
}

export function buildReaderDeepLink(
  workId: string,
  params: {
    edition?: string;
    page?: number;
    ang?: number | null;
    mode?: ReaderEngineMode;
    compare?: string;
    customUrl?: string;
    customTitle?: string;
    customAuthor?: string;
  } = {}
): string {
  const sp = new URLSearchParams();
  if (params.edition) sp.set("edition", params.edition);
  if (params.page && params.page > 0) sp.set("page", String(params.page));
  if (params.ang && params.ang >= 1 && params.ang <= 1430) {
    sp.set("ang", String(params.ang));
  }
  if (params.mode) sp.set("mode", params.mode);
  if (params.compare) sp.set("compare", params.compare);
  if (params.customUrl) sp.set("url", params.customUrl);
  if (params.customTitle) sp.set("title", params.customTitle);
  if (params.customAuthor) sp.set("author", params.customAuthor);
  const qs = sp.toString();
  return `/granths/read/${encodeURIComponent(workId)}${qs ? `?${qs}` : ""}`;
}

export function loadResumeMap(uid?: string | null): Record<string, ReaderResumeEntry> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(scopedReaderStorageKey(RESUME_STORAGE_KEY, uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, ReaderResumeEntry>)
      : {};
  } catch {
    return {};
  }
}

export function getResumeEntry(workId: string, uid?: string | null): ReaderResumeEntry | null {
  const map = loadResumeMap(uid);
  return map[workId] || null;
}

export function saveResumeEntry(entry: ReaderResumeEntry, uid?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    const key = scopedReaderStorageKey(RESUME_STORAGE_KEY, uid);
    const map = loadResumeMap(uid);
    map[entry.workId] = entry;
    // Keep most recent 40 works
    const entries = Object.entries(map)
      .sort((a, b) => Date.parse(b[1].updatedAt) - Date.parse(a[1].updatedAt))
      .slice(0, 40);
    window.localStorage.setItem(key, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota errors
  }
}

export function listRecentResumeEntries(limit = 6, uid?: string | null): ReaderResumeEntry[] {
  return Object.values(loadResumeMap(uid))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, limit);
}

export function loadAnnotationsForWork(workId: string, uid?: string | null): ReaderPageAnnotation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      scopedReaderStorageKey(ANNOTATIONS_STORAGE_KEY, uid)
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, ReaderPageAnnotation[]>;
    const list = parsed?.[workId];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveAnnotationsForWork(
  workId: string,
  items: ReaderPageAnnotation[],
  uid?: string | null
): void {
  if (typeof window === "undefined") return;
  try {
    const key = scopedReaderStorageKey(ANNOTATIONS_STORAGE_KEY, uid);
    const raw = window.localStorage.getItem(key);
    const parsed = raw
      ? (JSON.parse(raw) as Record<string, ReaderPageAnnotation[]>)
      : {};
    parsed[workId] = items.slice(0, 150);
    window.localStorage.setItem(key, JSON.stringify(parsed));
  } catch {
    // ignore quota errors
  }
}

const DEFAULT_PREFS: ReaderUserPrefs = {
  layoutMode: "single",
  fitMode: "fit-width",
  zoomPct: 100,
  smoothTransitions: true,
  coverSoloInDouble: true,
  printedOffsets: {},
};

export function loadReaderPrefs(uid?: string | null): ReaderUserPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(
      scopedReaderStorageKey(PREFS_STORAGE_KEY, uid)
    );
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<ReaderUserPrefs>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      printedOffsets:
        parsed?.printedOffsets && typeof parsed.printedOffsets === "object"
          ? parsed.printedOffsets
          : {},
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveReaderPrefs(prefs: ReaderUserPrefs, uid?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      scopedReaderStorageKey(PREFS_STORAGE_KEY, uid),
      JSON.stringify(prefs)
    );
  } catch {
    // ignore
  }
}

const WORK_TO_GRAPH_IDS: Record<string, string[]> = {
  "sggs-darpan": [
    "ms-damdama-bir",
    "vocab-ik-oankaar",
    "vocab-naam-seva",
    "guru-nanak",
    "guru-arjan",
  ],
  "panth-prakash": [
    "pers-bhai-mani-singh",
    "event-khalsa-1699",
    "event-muktsar-1705",
    "guru-gobind-singh",
  ],
  "suraj-prakash": [
    "event-adi-granth-1604",
    "gurd-harmandir-sahib",
    "guru-arjan",
    "guru-hargobind",
  ],
  "puratan-sggs-manuscript": [
    "ms-kartarpur-bir",
    "ms-damdama-bir",
    "ex-kartarpur-folio",
    "pers-bhai-gurdas",
  ],
  "pracheen-reet-ratnavli": [
    "gurd-harmandir-sahib",
    "guru-arjan",
    "ms-kartarpur-bir",
  ],
  "khalsa-dharam-shastar": [
    "event-khalsa-1699",
    "gurd-anandpur-sahib",
    "guru-gobind-singh",
  ],
};

export function getRelatedKnowledgeNodesForWork(
  work: Pick<
    PuratanLibraryWorkRecord,
    "id" | "title_english" | "summary" | "author" | "knowledge_node_ids"
  >
): { nodes: KnowledgeNode[]; edges: KnowledgeEdge[] } {
  const mappedIds = [
    ...(Array.isArray(work.knowledge_node_ids) ? work.knowledge_node_ids : []),
    ...(WORK_TO_GRAPH_IDS[work.id] || []),
  ];
  const matchedNodes: KnowledgeNode[] = [];
  const seenIds = new Set<string>();

  for (const id of mappedIds) {
    const node = getKnowledgeNodeById(id);
    if (node && !seenIds.has(node.id)) {
      seenIds.add(node.id);
      matchedNodes.push(node);
    }
  }

  if (matchedNodes.length === 0) {
    const hay = `${work.title_english} ${work.author} ${work.summary}`.toLowerCase();
    for (const node of KNOWLEDGE_NODES) {
      if (
        node.tags.some((t) => hay.includes(t.replace(/-/g, " "))) ||
        hay.includes(node.labelEn.toLowerCase())
      ) {
        if (!seenIds.has(node.id)) {
          seenIds.add(node.id);
          matchedNodes.push(node);
        }
      }
      if (matchedNodes.length >= 5) break;
    }
  }

  if (matchedNodes.length === 0) {
    const fallback = getKnowledgeNodeById("ms-kartarpur-bir");
    if (fallback) {
      seenIds.add(fallback.id);
      matchedNodes.push(fallback);
    }
  }

  const edges = KNOWLEDGE_EDGES.filter(
    (e) => seenIds.has(e.sourceId) || seenIds.has(e.targetId)
  ).slice(0, 8);

  return { nodes: matchedNodes, edges };
}
