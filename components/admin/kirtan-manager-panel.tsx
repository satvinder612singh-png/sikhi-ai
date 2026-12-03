"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
  type UploadTask,
} from "firebase/storage";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileAudio,
  Link2,
  Loader2,
  Music2,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { getFirebaseAuth, getFirebaseStorage } from "@/lib/firebase/client";
import {
  AUDIO_FOCUS_EVENT,
  KIRTAN_CATALOG_UPDATED_EVENT,
} from "@/components/kirtan-player";
import type { KirtanCatalogTrackRecord } from "@/app/api/kirtan-tracks/route";
import type {
  BaniDbShabadCandidate,
  KirtanClassificationResult,
} from "@/lib/kirtan-classifier";

const MAX_BATCH_FILES = 10;
const MAX_RESUMABLE_BYTES = 80 * 1024 * 1024; // 80 MiB
const ALLOWED_EXTS = new Set(["mp3", "m4a", "wav", "ogg", "flac", "aac", "webm"]);
const EXT_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  aac: "audio/aac",
  webm: "audio/webm",
};

type QueueItemStatus =
  | "queued"
  | "uploading"
  | "registering"
  | "done"
  | "error"
  | "cancelled";

interface UploadQueueItem {
  localId: string;
  file: File;
  title: string;
  artist: string;
  performedRaag: string;
  playlist: string;
  progress: number;
  status: QueueItemStatus;
  error?: string;
  resultTrackId?: string;
  confidence?: string;
  ang?: number | null;
}

function parseFilenameHint(name: string): { title: string; artist: string } {
  const stem = name.replace(/\.[^/.]+$/, "").replace(/[_]+/g, " ").trim();
  const parts = stem.split(/\s*(?:-|—|–)\s*/).filter(Boolean);
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), title: parts.slice(1).join(" - ").trim() };
  }
  return { artist: "Hazoori Ragi Jatha", title: stem || "Sacred Shabad Kirtan" };
}

function sanitizeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "kirtan-shabad"
  );
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  const auth = getFirebaseAuth();
  if (auth?.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      if (token) headers["Authorization"] = `Bearer ${token}`;
    } catch {
      // session cookie fallback
    }
  }
  return headers;
}

export function KirtanManagerPanel() {
  const [tracks, setTracks] = useState<KirtanCatalogTrackRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [filterScope, setFilterScope] = useState<
    "all" | "published" | "hidden" | "unmatched"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [addMode, setAddMode] = useState<"upload" | "url">("upload");

  // Upload queue state
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [defaultPlaylist, setDefaultPlaylist] = useState("");
  const [batchRunning, setBatchRunning] = useState(false);
  const activeTasksRef = useRef<Map<string, UploadTask>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // External / Drive URL form state
  const [extTitle, setExtTitle] = useState("");
  const [extGurmukhi, setExtGurmukhi] = useState("");
  const [extArtist, setExtArtist] = useState("");
  const [extPerformedRaag, setExtPerformedRaag] = useState("");
  const [extPlaylist, setExtPlaylist] = useState("");
  const [extUrl, setExtUrl] = useState("");
  const [extSourceKind, setExtSourceKind] = useState<
    "external_approved" | "google_drive"
  >("external_approved");
  const [extPreview, setExtPreview] =
    useState<KirtanClassificationResult | null>(null);
  const [extClassifying, setExtClassifying] = useState(false);
  const [extSaving, setExtSaving] = useState(false);
  const [extError, setExtError] = useState<string | null>(null);

  // Inline edit state
  const [editingTrack, setEditingTrack] =
    useState<KirtanCatalogTrackRecord | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [busyTrackId, setBusyTrackId] = useState<string | null>(null);

  // Preview audio state (single isolated instance)
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);

  const notifyCatalogUpdated = useCallback(() => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(KIRTAN_CATALOG_UPDATED_EVENT));
    }
  }, []);

  const fetchTracks = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch("/api/kirtan-tracks?scope=all", {
        cache: "no-store",
        credentials: "include",
        headers,
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        tracks?: KirtanCatalogTrackRecord[];
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setLoadError(data?.error || "Could not load Kirtan catalogue.");
        return;
      }
      setTracks(Array.isArray(data.tracks) ? data.tracks : []);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Network error loading Kirtan."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchTracks();
  }, [fetchTracks]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onAudioFocus = (e: Event) => {
      const owner = (e as CustomEvent<{ owner?: string }>).detail?.owner;
      if (owner && owner !== "admin-kirtan-preview" && previewAudioRef.current) {
        previewAudioRef.current.pause();
        setPreviewTrackId(null);
      }
    };
    window.addEventListener(AUDIO_FOCUS_EVENT, onAudioFocus);
    return () => {
      window.removeEventListener(AUDIO_FOCUS_EVENT, onAudioFocus);
      previewAudioRef.current?.pause();
    };
  }, []);

  const togglePreview = useCallback(
    (track: KirtanCatalogTrackRecord) => {
      if (typeof window === "undefined") return;
      if (!previewAudioRef.current) {
        previewAudioRef.current = new Audio();
        previewAudioRef.current.onended = () => setPreviewTrackId(null);
        previewAudioRef.current.onerror = () => setPreviewTrackId(null);
      }
      const audio = previewAudioRef.current;
      if (previewTrackId === track.id && !audio.paused) {
        audio.pause();
        setPreviewTrackId(null);
        return;
      }
      window.dispatchEvent(
        new CustomEvent(AUDIO_FOCUS_EVENT, {
          detail: { owner: "admin-kirtan-preview" },
        })
      );
      audio.pause();
      audio.src = track.audio_url;
      audio.load();
      setPreviewTrackId(track.id);
      void audio.play().catch(() => setPreviewTrackId(null));
    },
    [previewTrackId]
  );

  const handleSelectFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList).slice(0, MAX_BATCH_FILES);
    const nextItems: UploadQueueItem[] = incoming.map((file, idx) => {
      const ext = file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || "";
      const validType =
        ALLOWED_EXTS.has(ext) || (file.type || "").startsWith("audio/");
      const validSize = file.size > 0 && file.size <= MAX_RESUMABLE_BYTES;
      const hint = parseFilenameHint(file.name);
      return {
        localId: `q-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        title: hint.title,
        artist: hint.artist,
        performedRaag: "",
        playlist: defaultPlaylist.trim(),
        progress: 0,
        status: !validType || !validSize ? "error" : "queued",
        error: !validType
          ? "Unsupported format (use MP3, M4A, WAV, OGG, FLAC, AAC, or WebM)."
          : !validSize
            ? "File exceeds 80 MB limit or is empty."
            : undefined,
      };
    });
    setQueue((prev) => [...prev, ...nextItems].slice(0, MAX_BATCH_FILES));
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const updateQueueItem = useCallback(
    (localId: string, patch: Partial<UploadQueueItem>) => {
      setQueue((prev) =>
        prev.map((item) =>
          item.localId === localId ? { ...item, ...patch } : item
        )
      );
    },
    []
  );

  const cancelQueueItem = (localId: string) => {
    const task = activeTasksRef.current.get(localId);
    if (task) {
      task.cancel();
      activeTasksRef.current.delete(localId);
    }
    updateQueueItem(localId, {
      status: "cancelled",
      error: "Upload cancelled.",
    });
  };

  const uploadSingleQueueItem = useCallback(
    async (item: UploadQueueItem) => {
      if (!rightsConfirmed) {
        updateQueueItem(item.localId, {
          status: "error",
          error: "Confirm recording permissions before uploading.",
        });
        return;
      }

      const ext =
        item.file.name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || "mp3";
      const safeExt = ALLOWED_EXTS.has(ext) ? ext : "mp3";
      const mimeType =
        item.file.type && item.file.type.startsWith("audio/")
          ? item.file.type
          : EXT_MIME[safeExt] || "audio/mpeg";

      updateQueueItem(item.localId, {
        status: "uploading",
        progress: 2,
        error: undefined,
      });

      const storage = getFirebaseStorage();
      const headers = await buildAuthHeaders();

      // Primary path: direct resumable Firebase Storage upload (bypasses Cloud Run 32 MiB limit)
      if (storage) {
        try {
          const storagePath = `kirtan-audio/${Date.now()}-${sanitizeSlug(item.title || item.file.name)}.${safeExt}`;
          const fileRef = storageRef(storage, storagePath);
          const task = uploadBytesResumable(fileRef, item.file, {
            contentType: mimeType,
            cacheControl: "public, max-age=31536000",
          });
          activeTasksRef.current.set(item.localId, task);

          const downloadUrl = await new Promise<string>((resolve, reject) => {
            task.on(
              "state_changed",
              (snap) => {
                const pct = snap.totalBytes
                  ? Math.round((snap.bytesTransferred / snap.totalBytes) * 90)
                  : 10;
                updateQueueItem(item.localId, { progress: Math.max(5, pct) });
              },
              (err) => reject(err),
              async () => {
                try {
                  const url = await getDownloadURL(task.snapshot.ref);
                  resolve(url);
                } catch (e) {
                  reject(e);
                }
              }
            );
          });
          activeTasksRef.current.delete(item.localId);

          updateQueueItem(item.localId, {
            status: "registering",
            progress: 94,
          });

          const res = await fetch("/api/kirtan-tracks", {
            method: "POST",
            credentials: "include",
            headers: {
              ...headers,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              title: item.title.trim() || item.file.name,
              artist: item.artist.trim() || "Hazoori Ragi Jatha",
              source_kind: "firebase_storage",
              audio_url: downloadUrl,
              storage_path: storagePath,
              file_name: item.file.name,
              mime_type: mimeType,
              file_size_bytes: item.file.size,
              performed_raag: item.performedRaag.trim() || undefined,
              playlist: item.playlist.trim() || undefined,
              rights_confirmed: true,
            }),
          });

          const data = (await res.json().catch(() => null)) as {
            ok?: boolean;
            track?: KirtanCatalogTrackRecord;
            error?: string;
          } | null;

          if (!res.ok || !data?.ok || !data.track) {
            updateQueueItem(item.localId, {
              status: "error",
              error:
                data?.error ||
                `Catalogue registration failed (HTTP ${res.status}).`,
            });
            return;
          }

          updateQueueItem(item.localId, {
            status: "done",
            progress: 100,
            resultTrackId: data.track.id,
            confidence: data.track.match_confidence,
            ang: data.track.ang ?? null,
          });
          return;
        } catch (err) {
          activeTasksRef.current.delete(item.localId);
          const msg = err instanceof Error ? err.message : "Upload failed.";
          if (msg.toLowerCase().includes("canceled")) {
            updateQueueItem(item.localId, {
              status: "cancelled",
              error: "Upload cancelled.",
            });
            return;
          }
          // Fall through to server-proxy fallback only for files <= 28 MiB
          if (item.file.size > 28 * 1024 * 1024) {
            updateQueueItem(item.localId, {
              status: "error",
              error: `Direct resumable upload failed: ${msg}`,
            });
            return;
          }
        }
      }

      // Server-proxy fallback for <= 28 MiB files
      try {
        const fd = new FormData();
        fd.append("file", item.file);
        fd.append("title", item.title.trim() || item.file.name);
        fd.append("ragi", item.artist.trim() || "Hazoori Ragi Jatha");
        if (item.performedRaag.trim()) fd.append("raag", item.performedRaag.trim());
        if (item.playlist.trim()) fd.append("playlist", item.playlist.trim());
        fd.append("rightsConfirmed", "true");

        updateQueueItem(item.localId, { progress: 45 });
        const res = await fetch("/api/kirtan-upload", {
          method: "POST",
          credentials: "include",
          headers,
          body: fd,
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          track?: KirtanCatalogTrackRecord;
          error?: string;
        } | null;

        if (!res.ok || !data?.ok || !data.track) {
          updateQueueItem(item.localId, {
            status: "error",
            error: data?.error || `Upload failed (HTTP ${res.status}).`,
          });
          return;
        }

        updateQueueItem(item.localId, {
          status: "done",
          progress: 100,
          resultTrackId: data.track.id,
          confidence: data.track.match_confidence,
          ang: data.track.ang ?? null,
        });
      } catch (err) {
        updateQueueItem(item.localId, {
          status: "error",
          error: err instanceof Error ? err.message : "Network error during upload.",
        });
      }
    },
    [rightsConfirmed, updateQueueItem]
  );

  const startBatchUpload = async () => {
    if (!rightsConfirmed) {
      setStatusNotice(
        "Please tick the recording permission confirmation checkbox before uploading."
      );
      return;
    }
    const runnable = queue.filter(
      (q) => q.status === "queued" || q.status === "error" || q.status === "cancelled"
    );
    if (runnable.length === 0) return;
    setBatchRunning(true);
    setStatusNotice(null);
    for (const item of runnable) {
      await uploadSingleQueueItem(item);
    }
    setBatchRunning(false);
    await fetchTracks();
    notifyCatalogUpdated();
    setStatusNotice("Kirtan upload queue finished and catalogue refreshed.");
  };

  const handleClassifyExternal = async () => {
    if (!extTitle.trim()) {
      setExtError("Enter a Shabad title first to run BaniDB matching.");
      return;
    }
    setExtClassifying(true);
    setExtError(null);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch("/api/kirtan-tracks/classify", {
        method: "POST",
        credentials: "include",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: extTitle.trim(),
          artist: extArtist.trim() || undefined,
          performedRaagHint: extPerformedRaag.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        classification?: KirtanClassificationResult;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok || !data.classification) {
        setExtError(data?.error || "Could not preview BaniDB match.");
        return;
      }
      setExtPreview(data.classification);
      if (!extGurmukhi.trim() && data.classification.gurmukhiText) {
        setExtGurmukhi(data.classification.gurmukhiText);
      }
    } catch (err) {
      setExtError(err instanceof Error ? err.message : "Classification failed.");
    } finally {
      setExtClassifying(false);
    }
  };

  const handleAddExternalUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtError(null);
    if (!rightsConfirmed) {
      setExtError("Please confirm rights/permission to share this recording.");
      return;
    }
    if (!extTitle.trim() || !extUrl.trim()) {
      setExtError("Title and approved streaming audio URL are required.");
      return;
    }
    setExtSaving(true);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch("/api/kirtan-tracks", {
        method: "POST",
        credentials: "include",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          title: extTitle.trim(),
          gurmukhi_title: extGurmukhi.trim() || undefined,
          artist: extArtist.trim() || "Sangat Raagi",
          source_kind: extSourceKind,
          audio_url: extUrl.trim(),
          performed_raag: extPerformedRaag.trim() || undefined,
          playlist: extPlaylist.trim() || undefined,
          rights_confirmed: true,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setExtError(data?.error || "Could not add track.");
        return;
      }
      setExtTitle("");
      setExtGurmukhi("");
      setExtArtist("");
      setExtPerformedRaag("");
      setExtPlaylist("");
      setExtUrl("");
      setExtPreview(null);
      setStatusNotice("Kirtan track published to the Sanctuary catalogue.");
      await fetchTracks();
      notifyCatalogUpdated();
    } catch (err) {
      setExtError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setExtSaving(false);
    }
  };

  const handleToggleVisibility = async (track: KirtanCatalogTrackRecord) => {
    setBusyTrackId(track.id);
    try {
      const headers = await buildAuthHeaders();
      const action = track.status === "hidden" ? "restore" : "hide";
      const res = await fetch("/api/kirtan-tracks", {
        method: "PATCH",
        credentials: "include",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ id: track.id, action }),
      });
      if (res.ok) {
        await fetchTracks();
        notifyCatalogUpdated();
        setStatusNotice(
          action === "hide"
            ? `Hid "${track.title}" from public visitors.`
            : `Restored "${track.title}" to the public Kirtan player.`
        );
      }
    } finally {
      setBusyTrackId(null);
    }
  };

  const handleConfirmCandidate = async (
    trackId: string,
    candidate: BaniDbShabadCandidate
  ) => {
    setBusyTrackId(trackId);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch("/api/kirtan-tracks", {
        method: "PATCH",
        credentials: "include",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: trackId,
          action: "confirm_candidate",
          candidate,
        }),
      });
      if (res.ok) {
        await fetchTracks();
        notifyCatalogUpdated();
        setStatusNotice(
          `Confirmed BaniDB match (Ang ${candidate.ang ?? "—"} · ${candidate.prescribedRaag || "Gurbani"}).`
        );
      }
    } finally {
      setBusyTrackId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTrack) return;
    setEditSaving(true);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch("/api/kirtan-tracks", {
        method: "PATCH",
        credentials: "include",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingTrack.id,
          action: "update",
          title: editingTrack.title,
          gurmukhi_title: editingTrack.gurmukhi_title || "",
          artist: editingTrack.artist,
          performed_raag: editingTrack.performed_raag || "",
          prescribed_raag: editingTrack.prescribed_raag || "",
          ang: editingTrack.ang ?? null,
          playlist: editingTrack.playlist || "",
        }),
      });
      if (res.ok) {
        setEditingTrack(null);
        await fetchTracks();
        notifyCatalogUpdated();
        setStatusNotice("Track metadata saved.");
      }
    } finally {
      setEditSaving(false);
    }
  };

  const counts = useMemo(() => {
    const published = tracks.filter((t) => t.status === "published").length;
    const hidden = tracks.filter((t) => t.status === "hidden").length;
    const unmatched = tracks.filter(
      (t) =>
        !t.manually_confirmed &&
        (t.match_confidence === "unmatched" ||
          t.match_confidence === "low" ||
          t.match_confidence === "multi_shabad")
    ).length;
    return { all: tracks.length, published, hidden, unmatched };
  }, [tracks]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((t) => {
      if (filterScope === "published" && t.status !== "published") return false;
      if (filterScope === "hidden" && t.status !== "hidden") return false;
      if (
        filterScope === "unmatched" &&
        (t.manually_confirmed ||
          (t.match_confidence !== "unmatched" &&
            t.match_confidence !== "low" &&
            t.match_confidence !== "multi_shabad"))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        (t.performed_raag || "").toLowerCase().includes(q) ||
        (t.prescribed_raag || "").toLowerCase().includes(q) ||
        (t.playlist || "").toLowerCase().includes(q) ||
        (typeof t.ang === "number" && `ang ${t.ang}`.includes(q))
      );
    });
  }, [tracks, filterScope, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header & Automation Status */}
      <div
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        className="rounded-2xl border p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent-text)",
                }}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
              >
                <Music2 className="h-3 w-3" />
                Kirtan Catalogue &amp; BaniDB Matcher
              </span>
              <span
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--theme-text-muted)",
                }}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold"
              >
                Stage A/B BaniDB Active · Stage C Audio AI Disabled (Zero Cost)
              </span>
            </div>
            <h2 className="text-xl font-serif font-bold">
              Kirtan Library &amp; Resumable Upload Manager
            </h2>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-xs max-w-2xl"
            >
              Upload single or multiple Kirtan recordings (up to 80 MB each via
              resumable storage), attach approved Drive/Archive streams, and
              review automated BaniDB Shabad &amp; Raag matches. Prescribed SGGS
              Raags and Performed Raags are always stored separately.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchTracks()}
            disabled={loading}
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold hover:border-[var(--accent-primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAddMode("upload")}
            style={
              addMode === "upload"
                ? {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }
                : {
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-transparent px-3.5 py-2 text-xs font-bold"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Audio Files (Single / Batch)
          </button>
          <button
            type="button"
            onClick={() => setAddMode("url")}
            style={
              addMode === "url"
                ? {
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }
                : {
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-transparent px-3.5 py-2 text-xs font-bold"
          >
            <Link2 className="h-3.5 w-3.5" />
            Add Approved External / Drive URL
          </button>
        </div>

        {/* Mandatory Rights / Permission Confirmation */}
        <label
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: rightsConfirmed
              ? "var(--accent-primary)"
              : "var(--border-subtle)",
          }}
          className="flex items-start gap-2.5 rounded-xl border p-3 text-xs cursor-pointer"
        >
          <input
            type="checkbox"
            checked={rightsConfirmed}
            onChange={(e) => setRightsConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
          />
          <span>
            <strong>Rights &amp; Seva Permission Confirmed:</strong> I confirm
            these Kirtan recordings are freely sharable for non-commercial Sikh
            educational listening (e.g., original Seva recording, archival
            release, or authorised source).
          </span>
        </label>

        {addMode === "upload" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac,.webm"
                multiple
                onChange={(e) => handleSelectFiles(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold hover:border-[var(--accent-primary)]"
              >
                <FileAudio className="h-4 w-4 text-[var(--accent-primary)]" />
                Select Audio Files (up to {MAX_BATCH_FILES} files, 80 MB max each)
              </button>
              <input
                type="text"
                value={defaultPlaylist}
                onChange={(e) => setDefaultPlaylist(e.target.value)}
                placeholder="Optional playlist tag (e.g., Amrit Vela Asa Di Vaar)"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="flex-1 min-w-[220px] rounded-xl border px-3 py-2 text-xs"
              />
              {queue.length > 0 && (
                <button
                  type="button"
                  disabled={batchRunning || !rightsConfirmed}
                  onClick={() => void startBatchUpload()}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold disabled:opacity-50"
                >
                  {batchRunning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  {batchRunning ? "Uploading…" : `Upload ${queue.filter((q) => q.status !== "done").length} Queued`}
                </button>
              )}
            </div>

            {queue.length > 0 && (
              <div className="space-y-2">
                {queue.map((item) => (
                  <div
                    key={item.localId}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-xl border p-3 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold truncate max-w-md">
                        {item.file.name} (
                        {(item.file.size / (1024 * 1024)).toFixed(1)} MB)
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider">
                          {item.status === "done"
                            ? `Saved${item.ang ? ` · Ang ${item.ang}` : ""} (${item.confidence || "indexed"})`
                            : item.status === "uploading"
                              ? `Uploading ${item.progress}%`
                              : item.status === "registering"
                                ? "Matching BaniDB & Saving…"
                                : item.status}
                        </span>
                        {item.status === "uploading" && (
                          <button
                            type="button"
                            onClick={() => cancelQueueItem(item.localId)}
                            className="rounded-lg border border-red-400/40 px-2 py-0.5 text-[11px] text-red-400"
                          >
                            Cancel
                          </button>
                        )}
                        {(item.status === "error" || item.status === "cancelled") && (
                          <button
                            type="button"
                            onClick={() => void uploadSingleQueueItem(item)}
                            className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold"
                          >
                            <RotateCcw className="h-3 w-3" /> Retry
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setQueue((prev) =>
                              prev.filter((q) => q.localId !== item.localId)
                            )
                          }
                          aria-label="Remove from queue"
                          className="p-1 opacity-70 hover:opacity-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {item.status !== "done" && (
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          value={item.title}
                          onChange={(e) =>
                            updateQueueItem(item.localId, { title: e.target.value })
                          }
                          placeholder="Shabad title"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={item.artist}
                          onChange={(e) =>
                            updateQueueItem(item.localId, { artist: e.target.value })
                          }
                          placeholder="Raagi / Jatha"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={item.performedRaag}
                          onChange={(e) =>
                            updateQueueItem(item.localId, {
                              performedRaag: e.target.value,
                            })
                          }
                          placeholder="Performed Raag (optional)"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          value={item.playlist}
                          onChange={(e) =>
                            updateQueueItem(item.localId, {
                              playlist: e.target.value,
                            })
                          }
                          placeholder="Playlist (optional)"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-lg border px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    )}

                    {(item.status === "uploading" ||
                      item.status === "registering") && (
                      <div className="h-1.5 w-full rounded-full bg-black/20 overflow-hidden">
                        <div
                          style={{
                            width: `${item.progress}%`,
                            backgroundColor: "var(--accent-primary)",
                          }}
                          className="h-full transition-all duration-200"
                        />
                      </div>
                    )}

                    {item.error && (
                      <p role="alert" className="text-red-400 font-semibold">
                        {item.error}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleAddExternalUrl} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                value={extTitle}
                onChange={(e) => setExtTitle(e.target.value)}
                placeholder="Shabad Title (e.g. Lakh Khushian Patshahian) *"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-3 py-2"
              />
              <input
                type="text"
                lang="pa"
                value={extGurmukhi}
                onChange={(e) => setExtGurmukhi(e.target.value)}
                placeholder="Gurmukhi Title (optional)"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-3 py-2 font-gurmukhi"
              />
              <input
                type="text"
                required
                value={extArtist}
                onChange={(e) => setExtArtist(e.target.value)}
                placeholder="Raagi / Jatha *"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-3 py-2"
              />
              <input
                type="url"
                required
                value={extUrl}
                onChange={(e) => setExtUrl(e.target.value)}
                placeholder="Approved HTTPS Audio URL (Archive, Drive, Storage) *"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-3 py-2 sm:col-span-2"
              />
              <select
                value={extSourceKind}
                onChange={(e) =>
                  setExtSourceKind(
                    e.target.value as "external_approved" | "google_drive"
                  )
                }
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-3 py-2"
              >
                <option value="external_approved">Approved External Archive</option>
                <option value="google_drive">Google Drive Stream</option>
              </select>
              <input
                type="text"
                value={extPerformedRaag}
                onChange={(e) => setExtPerformedRaag(e.target.value)}
                placeholder="Performed Raag (optional)"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-3 py-2"
              />
              <input
                type="text"
                value={extPlaylist}
                onChange={(e) => setExtPlaylist(e.target.value)}
                placeholder="Playlist (optional)"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-3 py-2"
              />
            </div>

            {extPreview && (
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--accent-primary)",
                }}
                className="rounded-xl border p-3 space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2 font-bold">
                  <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>BaniDB Preview: {extPreview.confidence.toUpperCase()}</span>
                  {extPreview.ang && <span>· Ang {extPreview.ang}</span>}
                  {extPreview.prescribedRaag && (
                    <span>· Prescribed Raag: {extPreview.prescribedRaag}</span>
                  )}
                  {extPreview.writer && <span>· {extPreview.writer}</span>}
                </div>
                {extPreview.gurmukhiText && (
                  <p lang="pa" className="font-gurmukhi text-sm">
                    {extPreview.gurmukhiText}
                  </p>
                )}
                <p style={{ color: "var(--theme-text-muted)" }}>
                  {extPreview.evidence}
                </p>
              </div>
            )}

            {extError && (
              <p role="alert" className="text-red-400 font-semibold">
                {extError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={extClassifying}
                onClick={() => void handleClassifyExternal()}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-bold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {extClassifying ? "Checking BaniDB…" : "Preview BaniDB Match"}
              </button>
              <button
                type="submit"
                disabled={extSaving || !rightsConfirmed}
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-extrabold disabled:opacity-50"
              >
                {extSaving ? "Publishing…" : "Publish Kirtan Track"}
              </button>
            </div>
          </form>
        )}

        {statusNotice && (
          <div
            role="status"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--accent-primary)",
            }}
            className="rounded-xl border px-3.5 py-2 text-xs font-semibold flex items-center justify-between gap-2"
          >
            <span>✓ {statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Catalogue & 1-Click BaniDB Review Queue */}
      <div
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
        className="rounded-2xl border p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: `All (${counts.all})` },
                { id: "published", label: `Published (${counts.published})` },
                { id: "hidden", label: `Hidden (${counts.hidden})` },
                {
                  id: "unmatched",
                  label: `Needs BaniDB Review (${counts.unmatched})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterScope(tab.id)}
                style={
                  filterScope === tab.id
                    ? {
                        backgroundColor: "var(--accent-primary)",
                        color: "var(--cta-text)",
                      }
                    : {
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }
                }
                className="rounded-xl border border-transparent px-3 py-1.5 text-xs font-bold"
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 opacity-60" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, Raagi, Raag, Ang, playlist…"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="w-full rounded-xl border pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
        </div>

        {loadError && (
          <div role="alert" className="rounded-xl border border-red-400/50 bg-red-500/10 p-3 text-xs text-red-400">
            {loadError}
          </div>
        )}

        {loading ? (
          <div className="space-y-2 py-4">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 rounded-xl skeleton-pulse" />
            ))}
          </div>
        ) : filteredTracks.length === 0 ? (
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-center py-8 text-xs"
          >
            No Kirtan tracks in this view yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {filteredTracks.map((track) => {
              const isPreviewing = previewTrackId === track.id;
              const needsReview =
                !track.manually_confirmed &&
                (track.match_confidence === "unmatched" ||
                  track.match_confidence === "low" ||
                  track.match_confidence === "multi_shabad");

              return (
                <div
                  key={track.id}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: needsReview
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                  }}
                  className="rounded-xl border p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => togglePreview(track)}
                        aria-label={isPreviewing ? "Pause preview" : "Play preview"}
                        style={{
                          backgroundColor: isPreviewing
                            ? "var(--accent-primary)"
                            : "var(--bg-surface)",
                          color: isPreviewing
                            ? "var(--cta-text)"
                            : "var(--text-primary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="h-9 w-9 rounded-full border flex items-center justify-center shrink-0"
                      >
                        {isPreviewing ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5 translate-x-0.5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-serif text-sm font-bold truncate">
                            {track.title}
                          </span>
                          {track.gurmukhi_title && (
                            <span
                              lang="pa"
                              style={{ color: "var(--accent-text)" }}
                              className="font-gurmukhi text-xs"
                            >
                              {track.gurmukhi_title}
                            </span>
                          )}
                          {track.status === "hidden" && (
                            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                              Hidden
                            </span>
                          )}
                        </div>
                        <div
                          style={{ color: "var(--theme-text-muted)" }}
                          className="flex flex-wrap items-center gap-2 text-[11px]"
                        >
                          <span className="font-semibold text-[var(--text-primary)]">
                            {track.artist}
                          </span>
                          {track.performed_raag && (
                            <span>· Performed: {track.performed_raag}</span>
                          )}
                          {track.prescribed_raag && (
                            <span>· Prescribed: {track.prescribed_raag}</span>
                          )}
                          {typeof track.ang === "number" && (
                            <span>· Ang {track.ang}</span>
                          )}
                          {track.playlist && <span>· Playlist: {track.playlist}</span>}
                          <span>· Match: {track.match_confidence}</span>
                          {track.manually_confirmed && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-500 font-bold">
                              <CheckCircle2 className="h-3 w-3" /> Verified
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingTrack({ ...track })}
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-bold hover:border-[var(--accent-primary)]"
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyTrackId === track.id}
                        onClick={() => void handleToggleVisibility(track)}
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-bold hover:border-[var(--accent-primary)] disabled:opacity-50"
                      >
                        {track.status === "hidden" ? (
                          <>
                            <Eye className="h-3 w-3" /> Restore
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3" /> Hide
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* 1-Click BaniDB Candidate Review Strip */}
                  {needsReview &&
                    Array.isArray(track.match_candidates) &&
                    track.match_candidates.length > 0 && (
                      <div
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-lg border p-2.5 space-y-2"
                      >
                        <p className="text-[11px] font-bold">
                          1-Click BaniDB Shabad Suggestions{" "}
                          {track.is_multi_shabad ? "(Multi-Shabad Recording)" : ""}:
                        </p>
                        <div className="space-y-1.5">
                          {track.match_candidates.slice(0, 3).map((cand) => (
                            <div
                              key={cand.shabadId}
                              className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="min-w-0">
                                <span
                                  lang="pa"
                                  className="font-gurmukhi font-semibold mr-2"
                                >
                                  {cand.gurmukhi}
                                </span>
                                <span style={{ color: "var(--theme-text-muted)" }}>
                                  {cand.title}
                                  {cand.ang ? ` · Ang ${cand.ang}` : ""}
                                  {cand.prescribedRaag
                                    ? ` · ${cand.prescribedRaag}`
                                    : ""}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={busyTrackId === track.id}
                                onClick={() =>
                                  void handleConfirmCandidate(track.id, cand)
                                }
                                style={{
                                  backgroundColor: "var(--accent-primary)",
                                  color: "var(--cta-text)",
                                }}
                                className="rounded-lg px-2.5 py-1 text-[11px] font-extrabold shrink-0 disabled:opacity-50"
                              >
                                Confirm Match
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Metadata Edit Modal */}
      {editingTrack && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Kirtan Track Metadata"
          className="fixed inset-0 z-[55] bg-black/70 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveEdit}
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            className="w-full max-w-lg rounded-2xl border p-5 space-y-3 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between border-b pb-2 border-[var(--border-subtle)]">
              <h3 className="text-base font-serif font-bold">
                Edit Kirtan Metadata
              </h3>
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
                className="p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="font-bold">Title</span>
                <input
                  type="text"
                  required
                  value={editingTrack.title}
                  onChange={(e) =>
                    setEditingTrack({ ...editingTrack, title: e.target.value })
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-lg border px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Gurmukhi Title</span>
                <input
                  type="text"
                  lang="pa"
                  value={editingTrack.gurmukhi_title || ""}
                  onChange={(e) =>
                    setEditingTrack({
                      ...editingTrack,
                      gurmukhi_title: e.target.value,
                    })
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-lg border px-2.5 py-1.5 font-gurmukhi"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Raagi / Jatha</span>
                <input
                  type="text"
                  required
                  value={editingTrack.artist}
                  onChange={(e) =>
                    setEditingTrack({ ...editingTrack, artist: e.target.value })
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-lg border px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Playlist</span>
                <input
                  type="text"
                  value={editingTrack.playlist || ""}
                  onChange={(e) =>
                    setEditingTrack({ ...editingTrack, playlist: e.target.value })
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-lg border px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Performed Raag</span>
                <input
                  type="text"
                  value={editingTrack.performed_raag || ""}
                  onChange={(e) =>
                    setEditingTrack({
                      ...editingTrack,
                      performed_raag: e.target.value,
                    })
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-lg border px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Prescribed SGGS Raag</span>
                <input
                  type="text"
                  value={editingTrack.prescribed_raag || ""}
                  onChange={(e) =>
                    setEditingTrack({
                      ...editingTrack,
                      prescribed_raag: e.target.value,
                    })
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-lg border px-2.5 py-1.5"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Ang (1–1430)</span>
                <input
                  type="number"
                  min={1}
                  max={1430}
                  value={editingTrack.ang ?? ""}
                  onChange={(e) =>
                    setEditingTrack({
                      ...editingTrack,
                      ang: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="w-full rounded-lg border px-2.5 py-1.5"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
                style={{ borderColor: "var(--border-subtle)" }}
                className="rounded-xl border px-3.5 py-2 font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="rounded-xl px-4 py-2 font-extrabold disabled:opacity-50"
              >
                {editSaving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
