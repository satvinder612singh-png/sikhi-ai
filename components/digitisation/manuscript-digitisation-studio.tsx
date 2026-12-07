"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Columns2,
  Crop,
  Download,
  FileJson,
  FileText,
  History,
  Image as ImageIcon,
  MessageSquarePlus,
  RotateCcw,
  RotateCw,
  ScanText,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { CmsSection, CmsText } from "@/components/cms/editable-text";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { useLocale } from "@/components/locale-provider";
import { useAuth } from "@/components/auth-provider";
import { permitsEdition } from "@/lib/library-rights";
import type { PuratanEditionRecord } from "@/lib/puratan-library";
import ocrAssets from "@/lib/ocr-assets.json";
import {
  DEFAULT_CROP_RECT,
  GURMUKHI_HELPER_TOKENS,
  PERMITTED_ARCHIVE_FOLIOS,
  TESSERACT_ASSET_PATH,
  TESSERACT_SCRIPT_URL,
  TESSERACT_CORE_PATH,
  TESSERACT_EVALUATION,
  TESSERACT_WORKER_URL,
  TRANSCRIPTION_STATUS_META,
  createInitialSessionForFolio,
  exportTranscriptionAsJson,
  exportTranscriptionAsText,
  loadLocalDigitisationDrafts,
  saveLocalDigitisationDraft,
  type CropRect,
  type DigitisationSession,
  type PageAnnotation,
  type TranscriptionRevision,
  type TranscriptionStatus,
} from "@/lib/manuscript-digitisation";

interface OcrWorker {
  recognize(image: string | HTMLCanvasElement): Promise<{ data?: { text?: string; confidence?: number } }>;
  terminate(): Promise<unknown>;
}

interface TesseractGlobal {
  createWorker: (
    lang: string, engineMode: number,
    options?: {
      workerPath?: string;
      corePath?: string;
      langPath?: string;
      logger?: (m: { status?: string; progress?: number }) => void;
    }
  ) => Promise<OcrWorker>;
}

declare global {
  interface Window {
    Tesseract?: TesseractGlobal;
  }
}

function loadTesseractScript(): Promise<TesseractGlobal> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("OCR requires a browser context."));
  }
  if (window.Tesseract) {
    return Promise.resolve(window.Tesseract);
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${TESSERACT_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener("load", () => {
        if (window.Tesseract) resolve(window.Tesseract);
        else reject(new Error("Tesseract script loaded without global API."));
      });
      existing.addEventListener("error", () =>
        reject(new Error("Could not load the optional local OCR engine. Manual transcription remains available."))
      );
      return;
    }

    const script = document.createElement("script");
    script.src = TESSERACT_SCRIPT_URL;
    script.integrity = ocrAssets.files["tesseract.min.js"];
    script.crossOrigin = "anonymous";
    script.async = true;
    script.onload = () => {
      if (window.Tesseract) {
        resolve(window.Tesseract);
      } else {
        script.remove();
        reject(new Error("Tesseract.js loaded, but OCR engine did not initialise."));
      }
    };
    script.onerror = () => {
      script.remove();
      reject(
        new Error(
          "Could not download Apache-2.0 Tesseract.js script (offline or network blocked). Manual transcription remains fully available."
        )
      );
    };
    document.head.appendChild(script);
  });
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ManuscriptDigitisationStudio() {
  const { user, authReady } = useAuth();
  const query = useSearchParams();
  if (!authReady) return null;
  const workId = query.get("work") || "";
  const editionId = query.get("edition") || "";
  const uid = user?.id || null;
  return <ScopedDigitisationStudio key={JSON.stringify([uid, workId, editionId])} uid={uid} workId={workId} editionId={editionId} />;
}

function ScopedDigitisationStudio({ uid, workId, editionId }: { uid: string | null; workId: string; editionId: string }) {
  const { locale } = useLocale();
  const isPunjabi = locale === "pa";
  const searchParams = useSearchParams();
  const requestedFolioId = searchParams.get("folio");
  const [approvedEdition, setApprovedEdition] = useState<PuratanEditionRecord | null>(null);

  const initialFolio = useMemo(() => {
    if (requestedFolioId) {
      const match = PERMITTED_ARCHIVE_FOLIOS.find((f) => f.id === requestedFolioId);
      if (match) return match;
    }
    return PERMITTED_ARCHIVE_FOLIOS[0];
  }, [requestedFolioId]);

  const [selectedFolioId, setSelectedFolioId] = useState<string>(initialFolio.id);
  const [session, setSession] = useState<DigitisationSession>(() =>
    createInitialSessionForFolio(initialFolio)
  );
  const [catalogueSession, setCatalogueSession] = useState<DigitisationSession | null>(null);
  const [localUploadUrl, setLocalUploadUrl] = useState<string | null>(null);
  const [localUploadName, setLocalUploadName] = useState<string | null>(null);
  const [croppedPreviewUrl, setCroppedPreviewUrl] = useState<string | null>(null);

  // Image transform state
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [showCropControls, setShowCropControls] = useState<boolean>(false);
  const [cropRect, setCropRect] = useState<CropRect>(DEFAULT_CROP_RECT);
  const [sideBySide, setSideBySide] = useState<boolean>(true);
  const [imageError, setImageError] = useState<boolean>(false);

  // Annotation & revision UI state
  const [newLineRef, setNewLineRef] = useState("");
  const [newAnnotationNote, setNewAnnotationNote] = useState("");
  const [revisionNote, setRevisionNote] = useState("");
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // Optional OCR state (zero auto-load!)
  const [showOcrDisclosure, setShowOcrDisclosure] = useState(false);
  const [ocrConsentChecked, setOcrConsentChecked] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgressPct, setOcrProgressPct] = useState<number>(0);
  const [ocrError, setOcrError] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const localUrlRef = useRef<string | null>(null);
  const ocrWorker = useRef<OcrWorker | null>(null);
  const ocrAttempt = useRef(0);

  // Load saved local draft whenever archive folio changes
  useEffect(() => {
    const folio =
      PERMITTED_ARCHIVE_FOLIOS.find((f) => f.id === selectedFolioId) ||
      PERMITTED_ARCHIVE_FOLIOS[0];
    const drafts = loadLocalDigitisationDrafts(uid);
    const saved = drafts[folio.id];
    setSession(saved || createInitialSessionForFolio(folio));
    setRotationDeg(0);
    setZoomPct(100);
    setCropRect(DEFAULT_CROP_RECT);
    setCroppedPreviewUrl(null);
    setImageError(false);
    setOcrError(null);
  }, [selectedFolioId, uid]);

  // Sync URL query param ?folio=... or ?imageUrl=... from Universal Library
  useEffect(() => {
    if (requestedFolioId) {
      const match = PERMITTED_ARCHIVE_FOLIOS.find((f) => f.id === requestedFolioId);
      if (match) setSelectedFolioId(match.id);
    }
  }, [requestedFolioId]);

  useEffect(() => {
    if (!workId || !editionId) return;
    const controller = new AbortController();
    void fetch("/api/library/" + encodeURIComponent(workId), { cache: "no-store", signal: controller.signal })
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (controller.signal.aborted || data?.work?.status !== "approved") return;
        const edition = (data.work.editions as PuratanEditionRecord[]).find(item => item.id === editionId);
        if (!edition?.rights?.folio_url || !permitsEdition(edition, "render")) return;
        setApprovedEdition(edition);
        const folioId = "catalogue:" + JSON.stringify([workId, editionId]);
        setCatalogueSession(loadLocalDigitisationDrafts(uid)[folioId] || {
          ...createInitialSessionForFolio(initialFolio),
          transcriptionText: "", revisions: [], annotations: [],
          metadata: {
            folioId, title: data.work.title_english, folioReference: edition.label, sourceAttribution: data.work.author,
            sourceUrl: edition.source_url, copyrightStatus: "Documented edition rights", isPermittedArchive: true,
          },
        });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [workId, editionId, uid, initialFolio]);

  useEffect(() => {
    if (catalogueSession && !localUrlRef.current) setSession(catalogueSession);
  }, [catalogueSession]);

  // Cleanup browser object URLs on unmount
  useEffect(() => {
    return () => {
      if (localUrlRef.current) {
        URL.revokeObjectURL(localUrlRef.current);
        localUrlRef.current = null;
      }
    };
  }, []);

  const currentArchiveFolio = useMemo(
    () =>
      PERMITTED_ARCHIVE_FOLIOS.find((f) => f.id === selectedFolioId) ||
      PERMITTED_ARCHIVE_FOLIOS[0],
    [selectedFolioId]
  );

  const archiveImage = approvedEdition?.rights?.folio_url;
  const remoteProxySrc = archiveImage && permitsEdition(approvedEdition, "render")
    ? (uid ? "/api/media-stream?work=" + encodeURIComponent(workId) + "&edition=" + encodeURIComponent(editionId) : archiveImage)
    : "";
  const canTranscribe = !workId || Boolean(localUploadUrl) || permitsEdition(approvedEdition, "transcribe");
  const canModify = Boolean(localUploadUrl) || permitsEdition(approvedEdition, "modify");
  const canExport = !workId || Boolean(localUploadUrl) || permitsEdition(approvedEdition, "export");

  const activeImageSrc = croppedPreviewUrl || localUploadUrl || remoteProxySrc;
  useEffect(() => {
    setOcrRunning(false);
    return () => {
      ocrAttempt.current++;
      void ocrWorker.current?.terminate().catch(() => {});
      ocrWorker.current = null;
    };
  }, [activeImageSrc]);

  const updateSession = useCallback(
    (updater: (prev: DigitisationSession) => DigitisationSession) => {
      if (!canTranscribe) return;
      setSession((prev) => {
        const next = updater(prev);
        const stamped = { ...next, updatedAt: new Date().toISOString() };
        saveLocalDigitisationDraft(uid, stamped);
        return stamped;
      });
    },
    [uid, canTranscribe]
  );

  const handleLocalFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (localUrlRef.current) {
      URL.revokeObjectURL(localUrlRef.current);
    }
    if (file.size > 20 * 1024 * 1024) {
      setStatusFeedback("Choose a local image under 20 MB.");
      return;
    }
    const objUrl = URL.createObjectURL(file);
    localUrlRef.current = objUrl;
    setLocalUploadUrl(objUrl);
    setLocalUploadName(file.name);
    setCroppedPreviewUrl(null);
    setImageError(false);
    setRotationDeg(0);
    setZoomPct(100);
    setCropRect(DEFAULT_CROP_RECT);
    setOcrError(null);

    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer()).catch(() => null);
    if (!digest) {
      setStatusFeedback("This browser could not open the local draft securely.");
      clearLocalUpload();
      return;
    }
    if (localUrlRef.current !== objUrl) return;
    const uploadId = "local-" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    const saved = loadLocalDigitisationDrafts(uid)[uploadId];
    setSession(saved || {
      metadata: {
        folioId: uploadId,
        title: `Local Folio Upload: ${file.name}`,
        folioReference: "Browser-local manuscript image (not uploaded to server storage)",
        sourceAttribution: "User-provided local image (verify archival reproduction rights)",
        sourceUrl: "",
        copyrightStatus: "User-asserted permitted research copy",
        isPermittedArchive: false,
      },
      status: "draft_manual",
      ocrUsed: false,
      ocrEngine: null,
      transcriptionText: "",
      annotations: [],
      revisions: [],
      updatedAt: new Date().toISOString(),
    });
    setStatusFeedback(
      "Loaded image strictly in browser memory — never uploaded to Firebase Storage."
    );
  };

  const clearLocalUpload = () => {
    if (localUrlRef.current) {
      URL.revokeObjectURL(localUrlRef.current);
      localUrlRef.current = null;
    }
    setLocalUploadUrl(null);
    setLocalUploadName(null);
    setCroppedPreviewUrl(null);
    const folio = currentArchiveFolio;
    const drafts = loadLocalDigitisationDrafts(uid);
    setSession(catalogueSession ? drafts[catalogueSession.metadata.folioId] || catalogueSession :
      drafts[folio.id] || createInitialSessionForFolio(folio));
  };

  const renderTransformedCanvas = useCallback((): HTMLCanvasElement | null => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;

    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const rad = ((rotationDeg % 360) * Math.PI) / 180;
    const swapDims = Math.abs(rotationDeg % 180) === 90;
    const rotW = swapDims ? nh : nw;
    const rotH = swapDims ? nw : nh;

    const rotCanvas = document.createElement("canvas");
    rotCanvas.width = rotW;
    rotCanvas.height = rotH;
    const rCtx = rotCanvas.getContext("2d");
    if (!rCtx) return null;
    rCtx.translate(rotW / 2, rotH / 2);
    rCtx.rotate(rad);
    rCtx.drawImage(img, -nw / 2, -nh / 2);

    const sx = Math.max(0, Math.floor((cropRect.xPct / 100) * rotW));
    const sy = Math.max(0, Math.floor((cropRect.yPct / 100) * rotH));
    const sw = Math.max(16, Math.floor((cropRect.widthPct / 100) * rotW));
    const sh = Math.max(16, Math.floor((cropRect.heightPct / 100) * rotH));

    const outCanvas = document.createElement("canvas");
    outCanvas.width = Math.min(sw, rotW - sx);
    outCanvas.height = Math.min(sh, rotH - sy);
    const oCtx = outCanvas.getContext("2d");
    if (!oCtx) return null;
    oCtx.drawImage(
      rotCanvas,
      sx,
      sy,
      outCanvas.width,
      outCanvas.height,
      0,
      0,
      outCanvas.width,
      outCanvas.height
    );
    return outCanvas;
  }, [rotationDeg, cropRect]);

  const applyCropPreview = () => {
    if (!canModify) return;
    try {
      const canvas = renderTransformedCanvas();
      if (!canvas) {
        setStatusFeedback("Wait for the folio image to finish loading before cropping.");
        return;
      }
      const dataUrl = canvas.toDataURL("image/png");
      setCroppedPreviewUrl(dataUrl);
      setRotationDeg(0);
      setCropRect(DEFAULT_CROP_RECT);
      setShowCropControls(false);
      setStatusFeedback("Applied crop & rotation preview locally in browser.");
    } catch {
      setStatusFeedback(
        "Cross-origin canvas cropping is restricted by the remote host for this archive file; use a local file upload for pixel cropping, or inspect visually using zoom & rotation."
      );
    }
  };

  const exportCroppedPng = () => {
    if (!canModify || !canExport) return;
    try {
      const canvas = renderTransformedCanvas();
      if (!canvas) {
        setStatusFeedback("Wait for the folio image to finish loading before exporting PNG.");
        return;
      }
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${session.metadata.folioId}-crop.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setStatusFeedback("Exported cropped folio PNG locally.");
      }, "image/png");
    } catch {
      setStatusFeedback(
        "Cannot export cropped PNG due to remote host CORS restrictions on this image."
      );
    }
  };

  const insertGurmukhiToken = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      updateSession((prev) => ({
        ...prev,
        transcriptionText: prev.transcriptionText + token,
      }));
      return;
    }
    const start = el.selectionStart ?? session.transcriptionText.length;
    const end = el.selectionEnd ?? session.transcriptionText.length;
    const nextText =
      session.transcriptionText.slice(0, start) +
      token +
      session.transcriptionText.slice(end);
    updateSession((prev) => ({ ...prev, transcriptionText: nextText }));
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const handleRunOptionalOcr = async () => {
    if (!canTranscribe || !activeImageSrc || !ocrConsentChecked) return;
    const attempt = ++ocrAttempt.current;
    let worker: OcrWorker | undefined;
    setOcrError(null);
    setOcrRunning(true);
    setOcrProgressPct(5);
    try {
      const Tesseract = await loadTesseractScript();
      if (attempt !== ocrAttempt.current) return;
      setOcrProgressPct(25);

      let ocrInput: string | HTMLCanvasElement = activeImageSrc;
      try {
        const canvas = canModify ? renderTransformedCanvas() : null;
        if (canvas) ocrInput = canvas;
      } catch {
        // Fallback to URL if canvas tainted by external CORS
      }

      worker = await Tesseract.createWorker("pan", 1, {
        workerPath: new URL(TESSERACT_WORKER_URL, window.location.origin).href,
        corePath: new URL(TESSERACT_CORE_PATH, window.location.origin).href,
        langPath: new URL(TESSERACT_ASSET_PATH, window.location.origin).href,
        logger: (msg) => {
          if (attempt === ocrAttempt.current && typeof msg?.progress === "number") {
            setOcrProgressPct(Math.max(25, Math.min(99, Math.round(msg.progress * 100))));
          }
        },
      });
      if (attempt !== ocrAttempt.current) return;
      ocrWorker.current = worker;
      const result = await worker.recognize(ocrInput);
      if (attempt !== ocrAttempt.current) return;

      const extracted = (result?.data?.text || "").trim();
      const confidence =
        typeof result?.data?.confidence === "number"
          ? Math.round(result.data.confidence)
          : null;

      if (!extracted) {
        setOcrError(
          "Tesseract OCR returned no legible Gurmukhi characters on this folio crop (common with calligraphy or ornamental borders). Please transcribe manually in the editor."
        );
        return;
      }

      const stamp = new Date().toISOString();
      updateSession((prev) => ({
        ...prev,
        ocrUsed: true,
        ocrEngine: `Tesseract.js 5 (pan${confidence !== null ? `, ~${confidence}% raw conf.` : ""})`,
        status: "unverified_ocr",
        transcriptionText: extracted,
        revisions: [
          {
            id: `rev-ocr-${Date.now()}`,
            timestamp: stamp,
            authorNote: "Automated client-side OCR output (unverified)",
            status: "unverified_ocr",
            text: extracted,
          },
          ...prev.revisions,
        ],
      }));
      setStatusFeedback(
        "Unverified OCR output inserted into draft. Inspect carefully against the folio before marking Human-Corrected."
      );
    } catch (err) {
      if (attempt !== ocrAttempt.current) return;
      setOcrError(
        err instanceof Error
          ? err.message
          : "Client-side OCR could not complete. Manual Gurmukhi transcription remains active."
      );
    } finally {
      if (ocrWorker.current === worker) ocrWorker.current = null;
      await worker?.terminate().catch(() => {});
      if (attempt === ocrAttempt.current) {
        setOcrRunning(false);
        setOcrProgressPct(0);
      }
    }
  };

  const handleSaveRevision = () => {
    const note = revisionNote.trim() || "Manual transcription checkpoint";
    const rev: TranscriptionRevision = {
      id: `rev-${Date.now()}`,
      timestamp: new Date().toISOString(),
      authorNote: note,
      status: session.status,
      text: session.transcriptionText,
    };
    updateSession((prev) => ({
      ...prev,
      revisions: [rev, ...prev.revisions].slice(0, 30),
    }));
    setRevisionNote("");
    setStatusFeedback("Saved timestamped revision snapshot locally.");
  };

  const handleRestoreRevision = (rev: TranscriptionRevision) => {
    updateSession((prev) => ({
      ...prev,
      transcriptionText: rev.text,
      status: rev.status,
    }));
    setStatusFeedback(`Restored revision from ${new Date(rev.timestamp).toLocaleString()}.`);
  };

  const handleAddAnnotation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAnnotationNote.trim()) return;
    const ann: PageAnnotation = {
      id: `ann-${Date.now()}`,
      lineRef: newLineRef.trim() || "Folio Margin",
      note: newAnnotationNote.trim(),
      createdAt: new Date().toISOString(),
    };
    updateSession((prev) => ({
      ...prev,
      annotations: [ann, ...prev.annotations],
    }));
    setNewLineRef("");
    setNewAnnotationNote("");
  };

  const handleDeleteAnnotation = (id: string) => {
    updateSession((prev) => ({
      ...prev,
      annotations: prev.annotations.filter((a) => a.id !== id),
    }));
  };

  const statusMeta = TRANSCRIPTION_STATUS_META[session.status];

  return (
    <div
      style={{ backgroundColor: "var(--theme-bg)", color: "var(--theme-text)" }}
      className="min-h-screen flex flex-col"
    >
      <Header />
      <main id="main-content" className="flex-1">
        <CmsSection
          sectionKey="digitisation_studio_page"
          label="Manuscript Digitisation Studio"
          className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6"
        >
          {/* Page Header */}
          <header className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B27]/40 bg-[#C59B27]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#C59B27]">
                <ScanText className="h-3.5 w-3.5" />
                {isPunjabi ? "ਹੱਥ-ਲਿਖਤ ਡਿਜੀਟਾਈਜ਼ੇਸ਼ਨ ਸਟੂਡੀਓ" : "Manuscript Digitisation Studio"}
              </span>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Link
                  href="/exhibitions"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
                  className="rounded-xl border px-3 py-1.5 font-semibold hover:border-[#C59B27]"
                >
                  Browse Exhibitions
                </Link>
                <Link
                  href="/research"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
                  className="rounded-xl border px-3 py-1.5 font-semibold hover:border-[#C59B27]"
                >
                  Open Research Studio
                </Link>
              </div>
            </div>

            <CmsText
              slotKey="digitisation_heading"
              label="Digitisation Studio Heading"
              as="h1"
              defaultText="Transcribe & Annotate Sikh Historical Manuscripts"
              defaultTextPa="ਇਤਿਹਾਸਕ ਸਿੱਖ ਹੱਥ-ਲਿਖਤ ਬੀੜਾਂ ਦਾ ਲਿਖਤੀ ਉਤਾਰਾ ਅਤੇ ਸੰਭਾਲ"
              className="font-serif text-2xl sm:text-3xl font-bold tracking-tight"
            />
            <CmsText
              slotKey="digitisation_subtitle"
              label="Digitisation Studio Subtitle"
              as="p"
              defaultText="Inspect permitted archival folios or browser-local uploads side by side with a manual Gurmukhi workspace, optional opt-in Apache-2.0 Tesseract.js OCR, page-level annotations, revision snapshots, and plain-text / JSON exports."
              defaultTextPa="ਪ੍ਰਮਾਣਿਤ ਵਿਰਾਸਤੀ ਪੱਤਰਿਆਂ ਜਾਂ ਸਥਾਨਕ ਚਿੱਤਰਾਂ ਨੂੰ ਆਹਮੋ-ਸਾਹਮਣੇ ਰੱਖ ਕੇ ਗੁਰਮੁਖੀ ਉਤਾਰਾ, ਟਿੱਪਣੀਆਂ, ਸੰਸਕਰਣ ਇਤਿਹਾਸ ਅਤੇ ਟੈਕਸਟ/JSON ਨਿਰਯਾਤ ਕਰੋ।"
              className="text-sm sm:text-base max-w-4xl opacity-85"
            />
          </header>

          {/* Scriptural Safeguard + Privacy Banner */}
          <div
            role="note"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  Canonical Gurbani Protection &amp; Browser-Local Upload Privacy
                </p>
                <p className="opacity-80">
                  Draft transcriptions here never alter canonical Sri Guru Granth Sahib Ji Gurbani. Any local image file you open stays strictly inside your browser (`URL.createObjectURL`) and is never uploaded to Firebase Storage.
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-3 py-1 font-bold ${
                session.status === "unverified_ocr"
                  ? "bg-amber-500/15 text-amber-500"
                  : session.status === "human_corrected" ||
                      session.status === "ready_for_scholar_review"
                    ? "bg-emerald-500/15 text-emerald-500"
                    : "bg-[#C59B27]/15 text-[#C59B27]"
              }`}
            >
              {isPunjabi ? statusMeta.labelPa : statusMeta.labelEn}
            </span>
          </div>

          {statusFeedback && (
            <div
              role="status"
              aria-live="polite"
              style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "#C59B27" }}
              className="rounded-xl border px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-3"
            >
              <span>{statusFeedback}</span>
              <button
                type="button"
                onClick={() => setStatusFeedback(null)}
                className="text-[11px] opacity-75 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Source Selection Bar */}
          <section
            aria-label="Folio source selection"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            className="rounded-2xl border p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end"
          >
            <div className="lg:col-span-6 space-y-1.5">
              <label htmlFor="archive-folio-select" className="text-xs font-bold block">
                Archive reference
              </label>
              <select
                id="archive-folio-select"
                disabled={Boolean(workId)}
                value={selectedFolioId}
                onChange={(e) => {
                  clearLocalUpload();
                  setSelectedFolioId(e.target.value);
                }}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="w-full min-h-[42px] rounded-xl border px-3 text-sm"
              >
                {PERMITTED_ARCHIVE_FOLIOS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title} ({f.dateLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-4 space-y-1.5">
              <label htmlFor="local-folio-upload" className="text-xs font-bold block">
                Or Open Local Image File (Browser-Only)
              </label>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="local-folio-upload"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="flex-1 min-h-[42px] cursor-pointer inline-flex items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold hover:border-[#C59B27]"
                >
                  <Upload className="h-4 w-4 text-[#C59B27]" />
                  <span className="truncate">
                    {localUploadName || "Choose PNG / JPG / WebP…"}
                  </span>
                </label>
                <input
                  id="local-folio-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLocalFileChange}
                  className="sr-only"
                />
                {localUploadUrl && (
                  <button
                    type="button"
                    onClick={clearLocalUpload}
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="min-h-[42px] rounded-xl border px-3 text-xs font-semibold hover:border-[#C59B27]"
                  >
                    Revert Archive
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSideBySide((s) => !s)}
                aria-pressed={sideBySide}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold hover:border-[#C59B27]"
              >
                <Columns2 className="h-4 w-4 text-[#C59B27]" />
                <span>{sideBySide ? "Side-by-Side" : "Stacked"}</span>
              </button>
            </div>
          </section>

          {/* Main Side-by-Side Manuscript & Transcription Workspace */}
          <div
            className={`grid grid-cols-1 ${
              sideBySide ? "lg:grid-cols-12" : ""
            } gap-5 items-start`}
          >
            {/* Left Column: Image Viewer & Transform Controls */}
            <section
              aria-label="Manuscript folio viewer"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
              className={`${sideBySide ? "lg:col-span-6" : ""} rounded-2xl border p-4 space-y-3`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#C59B27] inline-flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5" />
                  Folio Viewer ({rotationDeg}° · {zoomPct}%)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRotationDeg((d) => (d - 90 + 360) % 360)}
                    aria-label="Rotate folio left 90 degrees"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:border-[#C59B27]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> -90°
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotationDeg((d) => (d + 90) % 360)}
                    aria-label="Rotate folio right 90 degrees"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:border-[#C59B27]"
                  >
                    <RotateCw className="h-3.5 w-3.5" /> +90°
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomPct((z) => Math.max(50, z - 25))}
                    aria-label="Zoom out"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}
                    className="min-h-[36px] rounded-lg border px-2 text-xs font-semibold hover:border-[#C59B27]"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomPct((z) => Math.min(250, z + 25))}
                    aria-label="Zoom in"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}
                    className="min-h-[36px] rounded-lg border px-2 text-xs font-semibold hover:border-[#C59B27]"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCropControls((v) => !v)}
                    aria-pressed={showCropControls}
                    style={{
                      borderColor: showCropControls ? "#C59B27" : "var(--border-subtle)",
                      backgroundColor: "var(--bg-tertiary)",
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold hover:border-[#C59B27]"
                  >
                    <Crop className="h-3.5 w-3.5" /> Crop
                  </button>
                  {(rotationDeg !== 0 || zoomPct !== 100 || croppedPreviewUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setRotationDeg(0);
                        setZoomPct(100);
                        setCropRect(DEFAULT_CROP_RECT);
                        setCroppedPreviewUrl(null);
                      }}
                      className="min-h-[36px] px-2 text-xs font-bold text-[#C59B27] hover:underline"
                    >
                      Reset View
                    </button>
                  )}
                </div>
              </div>

              {/* Crop Controls Panel */}
              {showCropControls && (
                <div
                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                  className="rounded-xl border p-3 space-y-2.5 text-xs"
                >
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <label className="space-y-1">
                      <span className="font-semibold">Left X ({cropRect.xPct}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        value={cropRect.xPct}
                        onChange={(e) => {
                          const x = Number(e.target.value);
                          setCropRect((r) => ({
                            ...r,
                            xPct: x,
                            widthPct: Math.min(r.widthPct, 100 - x),
                          }));
                        }}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">Top Y ({cropRect.yPct}%)</span>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        value={cropRect.yPct}
                        onChange={(e) => {
                          const y = Number(e.target.value);
                          setCropRect((r) => ({
                            ...r,
                            yPct: y,
                            heightPct: Math.min(r.heightPct, 100 - y),
                          }));
                        }}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">Width ({cropRect.widthPct}%)</span>
                      <input
                        type="range"
                        min={20}
                        max={100 - cropRect.xPct}
                        value={cropRect.widthPct}
                        onChange={(e) =>
                          setCropRect((r) => ({ ...r, widthPct: Number(e.target.value) }))
                        }
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">Height ({cropRect.heightPct}%)</span>
                      <input
                        type="range"
                        min={20}
                        max={100 - cropRect.yPct}
                        value={cropRect.heightPct}
                        onChange={(e) =>
                          setCropRect((r) => ({ ...r, heightPct: Number(e.target.value) }))
                        }
                        className="w-full"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={applyCropPreview}
                      style={{ backgroundColor: "var(--accent-primary)", color: "var(--cta-text)" }}
                      className="rounded-lg px-3 py-1.5 font-bold"
                    >
                      Apply Crop Preview
                    </button>
                    <button
                      type="button"
                      disabled={!canModify || !canExport}
                      onClick={exportCroppedPng}
                      style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
                      className="rounded-lg border px-3 py-1.5 font-bold hover:border-[#C59B27]"
                    >
                      Export Cropped PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCropRect(DEFAULT_CROP_RECT);
                        setCroppedPreviewUrl(null);
                      }}
                      className="font-semibold opacity-80 hover:opacity-100"
                    >
                      Reset Crop Bounds
                    </button>
                  </div>
                </div>
              )}

              {/* Canvas / Image Viewport */}
              <div
                style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                className="relative overflow-auto rounded-xl border min-h-[340px] max-h-[540px] flex items-center justify-center p-4"
              >
                {imageError || !activeImageSrc ? (
                  <div className="text-center p-6 space-y-2 max-w-sm">
                    <p className="text-sm font-bold">
                      Remote folio preview could not load offline or behind firewall.
                    </p>
                    <p className="text-xs opacity-75">
                      You can still select a local image file above or practise manual Gurmukhi transcription in the editor.
                    </p>
                  </div>
                ) : (
                  <div
                    className="relative inline-block transition-transform duration-150"
                    style={{
                      transform: `scale(${zoomPct / 100}) rotate(${rotationDeg}deg)`,
                      transformOrigin: "center center",
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      ref={imgRef}
                      src={activeImageSrc}
                      alt={session.metadata.title}
                      onError={() => setImageError(true)}
                      className="max-h-[460px] w-auto rounded-lg object-contain shadow"
                    />
                    {showCropControls && (
                      <div
                        aria-hidden="true"
                        style={{
                          left: `${cropRect.xPct}%`,
                          top: `${cropRect.yPct}%`,
                          width: `${cropRect.widthPct}%`,
                          height: `${cropRect.heightPct}%`,
                        }}
                        className="absolute border-2 border-dashed border-[#C59B27] bg-[#C59B27]/15 pointer-events-none"
                      />
                    )}
                  </div>
                )}
              </div>

              <p className="text-xs opacity-80 leading-relaxed">
                <strong>Archival Context:</strong> {currentArchiveFolio.referenceNote}
              </p>
            </section>

            {/* Right Column: Manual Editor + Optional OCR + Review Status */}
            <section
              aria-label="Manual Gurmukhi transcription editor"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
              className={`${sideBySide ? "lg:col-span-6" : ""} rounded-2xl border p-4 space-y-4`}
            >
              {/* Unverified OCR Warning Banner */}
              {session.status === "unverified_ocr" && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-500/60 bg-amber-500/15 p-3 space-y-2 text-xs"
                >
                  <div className="flex items-start gap-2 font-bold text-amber-600 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      UNVERIFIED OCR OUTPUT — Automated Gurmukhi OCR often misses subtle Sihari/Aunkar matras and Larivaar spacing on historical calligraphy. Compare word by word against the folio.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateSession((prev) => ({
                        ...prev,
                        status: "human_corrected",
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-1.5 font-bold hover:brightness-105"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Visually Checked &amp; Human-Corrected
                  </button>
                </div>
              )}

              {/* Editor Header & Status Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="gurmukhi-transcription-editor"
                  className="text-xs font-extrabold uppercase tracking-wider text-[#C59B27] inline-flex items-center gap-1.5"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Gurmukhi Transcription Workspace
                </label>

                <select
                  aria-label="Transcription review status"
                  value={session.status}
                  onChange={(e) =>
                    updateSession((prev) => ({
                      ...prev,
                      status: e.target.value as TranscriptionStatus,
                    }))
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="min-h-[36px] rounded-lg border px-2.5 text-xs font-bold"
                >
                  {(Object.keys(TRANSCRIPTION_STATUS_META) as TranscriptionStatus[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {TRANSCRIPTION_STATUS_META[key].labelEn}
                      </option>
                    )
                  )}
                </select>
              </div>

              {/* Gurmukhi Diacritic Helper Bar */}
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Insert Gurmukhi characters">
                <span className="text-[11px] font-semibold opacity-75 mr-1">
                  Quick Gurmukhi:
                </span>
                {GURMUKHI_HELPER_TOKENS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => insertGurmukhiToken(item.token)}
                    title={item.label}
                    aria-label={`Insert ${item.label}`}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="min-h-[32px] min-w-[32px] rounded-lg border px-2 font-gurmukhi text-sm font-bold hover:border-[#C59B27]"
                  >
                    {item.token}
                  </button>
                ))}
              </div>

              <textarea
                id="gurmukhi-transcription-editor"
                readOnly={!canTranscribe}
                ref={textareaRef}
                lang="pa"
                rows={8}
                value={session.transcriptionText}
                onChange={(e) =>
                  updateSession((prev) => ({
                    ...prev,
                    transcriptionText: e.target.value,
                  }))
                }
                placeholder="ਇੱਥੇ ਹੱਥ-ਲਿਖਤ ਪੱਤਰੇ ਦਾ ਗੁਰਮੁਖੀ ਉਤਾਰਾ ਲਿਖੋ (Transcribe Gurmukhi folio text here)..."
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="w-full rounded-xl border p-3.5 font-gurmukhi text-base leading-relaxed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
              />

              {/* Optional Client-Side OCR Disclosure & Opt-In Panel */}
              <div
                style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                className="rounded-xl border p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold">
                    <Sparkles className="h-4 w-4 text-[#C59B27]" />
                    <span>
                      Optional Client-Side Gurmukhi OCR ({TESSERACT_EVALUATION.packageName} · {TESSERACT_EVALUATION.license})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowOcrDisclosure((v) => !v)}
                    aria-expanded={showOcrDisclosure}
                    className="text-xs font-bold text-[#C59B27] hover:underline"
                  >
                    {showOcrDisclosure ? "Hide OCR Tool" : "Configure Optional OCR"}
                  </button>
                </div>

                {showOcrDisclosure && (
                  <div className="space-y-2.5 text-xs pt-1 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                    <p className="opacity-85 leading-relaxed">
                      Not loaded automatically on page open (0 kB initial overhead). Clicking below downloads open-source Apache-2.0 <code>{TESSERACT_EVALUATION.packageName}</code> + Punjabi Gurmukhi <code>{TESSERACT_EVALUATION.trainedDataCode}</code> traineddata (~{TESSERACT_EVALUATION.estimatedDownloadMb}) solely inside your browser.{" "}
                      <strong>Caveat:</strong> {TESSERACT_EVALUATION.limitations}
                    </p>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ocrConsentChecked}
                        onChange={(e) => setOcrConsentChecked(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        I consent to download Apache-2.0 Tesseract.js (`pan`) in my browser and understand output will be tagged <strong>Unverified OCR</strong>.
                      </span>
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={!canTranscribe || !activeImageSrc || !ocrConsentChecked || ocrRunning}
                        onClick={handleRunOptionalOcr}
                        style={{
                          backgroundColor: "var(--accent-primary)",
                          color: "var(--cta-text)",
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-bold disabled:opacity-45"
                      >
                        <ScanText className="h-4 w-4" />
                        {ocrRunning
                          ? `Running Browser OCR (${ocrProgressPct}%)…`
                          : "Load & Run Optional Client-Side OCR"}
                      </button>
                    </div>
                    {ocrError && (
                      <p role="alert" className="text-amber-500 font-semibold">
                        {ocrError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Save Revision + Exports */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    value={revisionNote}
                    onChange={(e) => setRevisionNote(e.target.value)}
                    placeholder="Revision note (e.g. checked line 1–3 matras)..."
                    aria-label="Revision snapshot note"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="flex-1 min-h-[38px] rounded-lg border px-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSaveRevision}
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border px-3 text-xs font-bold hover:border-[#C59B27]"
                  >
                    <History className="h-3.5 w-3.5 text-[#C59B27]" />
                    Save Snapshot
                  </button>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canExport}
                    onClick={() =>
                      triggerFileDownload(
                        `${session.metadata.folioId}-transcription.txt`,
                        exportTranscriptionAsText(session),
                        "text/plain;charset=utf-8"
                      )
                    }
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border px-3 text-xs font-bold hover:border-[#C59B27]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#C59B27]" />
                    Export .TXT
                  </button>
                  <button
                    type="button"
                    disabled={!canExport}
                    onClick={() =>
                      triggerFileDownload(
                        `${session.metadata.folioId}-transcription.json`,
                        exportTranscriptionAsJson(session),
                        "application/json;charset=utf-8"
                      )
                    }
                    style={{ backgroundColor: "var(--accent-primary)", color: "var(--cta-text)" }}
                    className="min-h-[38px] inline-flex items-center gap-1 rounded-lg px-3 text-xs font-bold hover:brightness-105"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    Export .JSON
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Bottom Panels: Provenance & Copyright Metadata + Page Annotations + Revision Log */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Provenance & Rights Metadata */}
            <section
              aria-label="Provenance and copyright attribution"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
              className="rounded-2xl border p-4 space-y-3"
            >
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#C59B27] inline-flex items-center gap-1.5">
                <Download className="h-3.5 w-3.5" />
                Provenance &amp; Export Attribution
              </h2>
              <div className="space-y-2 text-xs">
                <label className="block space-y-1">
                  <span className="font-semibold">Folio Title</span>
                  <input
                    type="text"
                    value={session.metadata.title}
                    onChange={(e) =>
                      updateSession((prev) => ({
                        ...prev,
                        metadata: { ...prev.metadata, title: e.target.value },
                      }))
                    }
                    style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                    className="w-full min-h-[36px] rounded-lg border px-2.5"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">Source Attribution</span>
                  <input
                    type="text"
                    value={session.metadata.sourceAttribution}
                    onChange={(e) =>
                      updateSession((prev) => ({
                        ...prev,
                        metadata: { ...prev.metadata, sourceAttribution: e.target.value },
                      }))
                    }
                    style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                    className="w-full min-h-[36px] rounded-lg border px-2.5"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">Copyright / Licence Status</span>
                  <input
                    type="text"
                    value={session.metadata.copyrightStatus}
                    onChange={(e) =>
                      updateSession((prev) => ({
                        ...prev,
                        metadata: { ...prev.metadata, copyrightStatus: e.target.value },
                      }))
                    }
                    style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                    className="w-full min-h-[36px] rounded-lg border px-2.5"
                  />
                </label>
              </div>
            </section>

            {/* Page-Level Annotations */}
            <section
              aria-label="Page-level manuscript annotations"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
              className="rounded-2xl border p-4 space-y-3"
            >
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#C59B27] inline-flex items-center gap-1.5">
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Page-Level Annotations ({session.annotations.length})
              </h2>
              <form onSubmit={handleAddAnnotation} className="space-y-2 text-xs">
                <input
                  type="text"
                  value={newLineRef}
                  onChange={(e) => setNewLineRef(e.target.value)}
                  placeholder="Line / folio ref (e.g. Line 2, Top margin)"
                  aria-label="Annotation line reference"
                  style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                  className="w-full min-h-[36px] rounded-lg border px-2.5"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newAnnotationNote}
                    onChange={(e) => setNewAnnotationNote(e.target.value)}
                    placeholder="Paleographic, scribal or ink note..."
                    aria-label="Annotation note"
                    style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                    className="flex-1 min-h-[36px] rounded-lg border px-2.5"
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: "var(--accent-primary)", color: "var(--cta-text)" }}
                    className="min-h-[36px] rounded-lg px-3 font-bold"
                  >
                    Add
                  </button>
                </div>
              </form>
              {session.annotations.length === 0 ? (
                <p className="text-xs opacity-70">No page annotations added yet.</p>
              ) : (
                <ul className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
                  {session.annotations.map((ann) => (
                    <li
                      key={ann.id}
                      style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                      className="rounded-lg border p-2 flex items-start justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <span className="font-bold text-[#C59B27]">{ann.lineRef}</span>
                        <p className="opacity-90">{ann.note}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAnnotation(ann.id)}
                        aria-label={`Delete annotation ${ann.lineRef}`}
                        className="opacity-60 hover:opacity-100 text-rose-500 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Transcription Revision History */}
            <section
              aria-label="Transcription revision history"
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
              className="rounded-2xl border p-4 space-y-3"
            >
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#C59B27] inline-flex items-center gap-1.5">
                <History className="h-3.5 w-3.5" />
                Revision History ({session.revisions.length})
              </h2>
              {session.revisions.length === 0 ? (
                <p className="text-xs opacity-70">
                  Save snapshots while transcribing to track scribal checks and restore earlier states.
                </p>
              ) : (
                <ul className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
                  {session.revisions.map((rev) => (
                    <li
                      key={rev.id}
                      style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                      className="rounded-lg border p-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold truncate">{rev.authorNote}</span>
                        <button
                          type="button"
                          onClick={() => handleRestoreRevision(rev)}
                          className="text-[11px] font-bold text-[#C59B27] hover:underline shrink-0"
                        >
                          Restore
                        </button>
                      </div>
                      <p lang="pa" className="font-gurmukhi text-[11px] opacity-80 truncate">
                        {rev.text || "(Empty)"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </CmsSection>
      </main>
      <Footer />
    </div>
  );
}

export default ManuscriptDigitisationStudio;
