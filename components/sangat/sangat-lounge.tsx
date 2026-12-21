"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CornerDownRight,
  Film,
  Hash,
  ImagePlus,
  Loader2,
  LogIn,
  MessageSquare,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import {
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client-db";
import { useAuth } from "@/components/auth-provider";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { SikhHeritageAvatar } from "@/components/sangat/sikh-heritage-avatar";
import { ReportContentButton } from "@/components/social/report-content-button";
import { ModalPortal } from "@/components/ui/modal-portal";
import {
  ROLE_META,
  checkContentWithAiModeration,
  useCurrentUserRole,
  type SangatRole,
} from "@/lib/admin-command";
import { isOfficialAdminEmail } from "@/lib/samagam-flyers";
import {
  ALLOWED_LOUNGE_IMAGE_TYPES,
  createVichaarDoc,
  deleteVichaarDoc,
  docToVichaar,
  MAX_LOUNGE_IMAGE_BYTES,
  toggleVichaarReactionDoc,
  updateVichaarBodyDoc,
  uploadLoungeImage,
  VICHAAR_CHANNELS,
  VICHAAR_QUICK_REACTIONS,
  type VichaarChannelId,
  type VichaarMediaType,
  type VichaarRecord,
} from "@/lib/sangat-lounge";

const LOUNGE_EMOJI_GROUPS: { label: string; emojis: string[] }[] = [
  {
    label: "Sikhi & Blessings",
    emojis: ["🙏", "☬", "🪯", "💛", "🧡", "✨", "🕊️", "🌟", "📖", "🎵", "🪷", "🪔"],
  },
  {
    label: "Sangat & Warmth",
    emojis: ["❤️", "🙌", "😊", "🥰", "🤝", "👏", "🫶", "🎉", "🌸", "🌿", "☕", "🍲"],
  },
  {
    label: "Study & Chardi Kala",
    emojis: ["💡", "📚", "✍️", "🌍", "🏛️", "🎼", "🎙️", "🔔", "✅", "🔥", "🌅", "🏔️"],
  },
];

interface LoungeGifPreset {
  id: string;
  label: string;
  mood: string;
  url: string;
}

const CURATED_LOUNGE_GIFS: LoungeGifPreset[] = [
  {
    id: "gif-applause",
    label: "Warm Applause",
    mood: "Celebration",
    url: "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif",
  },
  {
    id: "gif-peace-tea",
    label: "Peaceful Tea",
    mood: "Peace",
    url: "https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif",
  },
  {
    id: "gif-gratitude",
    label: "Heartfelt Thanks",
    mood: "Gratitude",
    url: "https://media.giphy.com/media/xT9IgG50Fb7Mi0prBC/giphy.gif",
  },
  {
    id: "gif-celebrate",
    label: "Chardi Kala Joy",
    mood: "Celebration",
    url: "https://media.giphy.com/media/26u4cqiYI30juCOGY/giphy.gif",
  },
  {
    id: "gif-welcome",
    label: "Welcome Sangat",
    mood: "Community",
    url: "https://media.giphy.com/media/11sBLVxNs7v6WA/giphy.gif",
  },
  {
    id: "gif-inspire",
    label: "Inspired Reading",
    mood: "Study",
    url: "https://media.giphy.com/media/3oz8xAFtqoOUUrsh7W/giphy.gif",
  },
];

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "just now";
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays <= 14) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function resolveValidChannel(raw?: string | null): VichaarChannelId {
  const found = VICHAAR_CHANNELS.find((c) => c.id === raw);
  return found ? found.id : "open-thoughts";
}

export function SangatLounge({
  initialChannel,
}: {
  initialChannel?: string | null;
}) {
  const { user } = useAuth();
  const prefersReducedMotion = useReducedMotion();
  const { myProfile, openProfileCard } = useSangatSocial();
  const { role: myOfficialRole, isModerator } = useCurrentUserRole();
  const isStaff = isModerator || isOfficialAdminEmail(user?.email);

  const [activeChannel, setActiveChannel] = useState<VichaarChannelId>(() =>
    resolveValidChannel(initialChannel)
  );
  const [messages, setMessages] = useState<VichaarRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedError, setFeedError] = useState(false);
  const [feedReloadKey, setFeedReloadKey] = useState(0);
  const [composerText, setComposerText] = useState("");
  const [replyTarget, setReplyTarget] = useState<VichaarRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Rich media composer & lightbox state
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarContainerRef = useRef<HTMLDivElement | null>(null);
  const [attachedMedia, setAttachedMedia] = useState<{
    url: string;
    type: VichaarMediaType;
    label: string;
  } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState("");
  const [customGifUrl, setCustomGifUrl] = useState("");
  const [remoteGifs, setRemoteGifs] = useState<LoungeGifPreset[]>([]);
  const [searchingGifs, setSearchingGifs] = useState(false);
  const [failedGifIds, setFailedGifIds] = useState<Record<string, boolean>>({});
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    type: VichaarMediaType;
    caption?: string;
  } | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        toolbarContainerRef.current &&
        !toolbarContainerRef.current.contains(e.target as Node)
      ) {
        setShowEmojiPicker(false);
        setShowGifPicker(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowEmojiPicker(false);
        setShowGifPicker(false);
        setLightboxMedia(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (initialChannel) {
      const next = resolveValidChannel(initialChannel);
      setActiveChannel((prev) => (prev === next ? prev : next));
    }
  }, [initialChannel]);

  // Real-time Firestore listener for the selected `#channel`
  useEffect(() => {
    setLoading(true);
    setFeedError(false);
    setErrorMsg(null);
    setReplyTarget(null);
    setEditingId(null);

    const db = getFirebaseDb();
    if (!db) {
      setMessages([]);
      setFeedError(true);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const q = query(
      collection(db, "vichaars"),
      where("channel", "==", activeChannel),
      orderBy("created_at", "desc"),
      limit(60)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        if (cancelled) return;
        const list: VichaarRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(
            docToVichaar(docSnap.id, docSnap.data() as Record<string, unknown>)
          );
        });
        setMessages(list);
        setFeedError(false);
        setLoading(false);
      },
      async () => {
        // Fallback if composite index is still building: unordered channel filter
        try {
          const fallbackSnap = await getDocs(
            query(
              collection(db, "vichaars"),
              where("channel", "==", activeChannel),
              limit(60)
            )
          );
          if (cancelled) return;
          const list = fallbackSnap.docs
            .map((d) =>
              docToVichaar(d.id, d.data() as Record<string, unknown>)
            )
            .sort(
              (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
            );
          setMessages(list);
        } catch {
          if (!cancelled) {
            setMessages([]);
            setFeedError(true);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [activeChannel, feedReloadKey]);

  const channelInfo = useMemo(
    () =>
      VICHAAR_CHANNELS.find((c) => c.id === activeChannel) ||
      VICHAAR_CHANNELS[0],
    [activeChannel]
  );

  // Only real members' messages are shown. The pre-launch sample messages are
  // kept for editorial review in lib/editorial-review and never displayed.
  const displayMessages = messages;

  const { roots, repliesByParent } = useMemo(() => {
    const parentSet = new Set(displayMessages.map((m) => m.id));
    const replyMap = new Map<string, VichaarRecord[]>();
    const topRoots: VichaarRecord[] = [];

    for (const item of displayMessages) {
      if (item.parent_id && parentSet.has(item.parent_id)) {
        const list = replyMap.get(item.parent_id) || [];
        list.push(item);
        replyMap.set(item.parent_id, list);
      } else {
        topRoots.push(item);
      }
    }

    for (const [k, list] of replyMap.entries()) {
      replyMap.set(
        k,
        [...list].sort(
          (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)
        )
      );
    }

    return { roots: topRoots, repliesByParent: replyMap };
  }, [displayMessages]);

  const insertEmojiAtCursor = (emoji: string) => {
    const el = composerTextareaRef.current;
    if (!el) {
      setComposerText((prev) => `${prev}${emoji}`.slice(0, 2000));
      return;
    }
    const start = el.selectionStart ?? composerText.length;
    const end = el.selectionEnd ?? composerText.length;
    const next = `${composerText.slice(0, start)}${emoji}${composerText.slice(end)}`.slice(
      0,
      2000
    );
    setComposerText(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const caret = Math.min(next.length, start + emoji.length);
      el.setSelectionRange(caret, caret);
    });
  };

  const handleImageFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_LOUNGE_IMAGE_TYPES.has(file.type.toLowerCase())) {
      setErrorMsg("Unsupported file type. Please choose JPG, PNG, WebP, or GIF.");
      return;
    }
    if (file.size > MAX_LOUNGE_IMAGE_BYTES) {
      setErrorMsg("Image exceeds the 5 MB limit for Sangat Lounge uploads.");
      return;
    }

    setErrorMsg(null);
    setUploadingImage(true);
    setShowEmojiPicker(false);
    setShowGifPicker(false);
    try {
      const url = await uploadLoungeImage(file);
      setAttachedMedia({
        url,
        type: file.type.toLowerCase() === "image/gif" ? "gif" : "image",
        label: file.name,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not upload image."
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSearchGifs = async (queryText: string) => {
    const q = queryText.trim();
    if (!q) {
      setRemoteGifs([]);
      return;
    }
    const giphyKey = process.env.NEXT_PUBLIC_GIPHY_API_KEY?.trim();
    const tenorKey = process.env.NEXT_PUBLIC_TENOR_API_KEY?.trim();
    if (!giphyKey && !tenorKey) {
      setRemoteGifs([]);
      return;
    }

    setSearchingGifs(true);
    try {
      if (giphyKey) {
        const res = await fetch(
          `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(
            giphyKey
          )}&q=${encodeURIComponent(q)}&limit=8&rating=g`
        );
        const json = (await res.json().catch(() => null)) as {
          data?: Array<{
            id?: string;
            title?: string;
            images?: { fixed_height?: { url?: string } };
          }>;
        } | null;
        if (Array.isArray(json?.data)) {
          setRemoteGifs(
            json.data
              .filter((g) => g.images?.fixed_height?.url)
              .map((g, idx) => ({
                id: `giphy-${g.id || idx}`,
                label: g.title || q,
                mood: "GIPHY",
                url: String(g.images?.fixed_height?.url || ""),
              }))
          );
          return;
        }
      }
      if (tenorKey) {
        const res = await fetch(
          `https://tenor.googleapis.com/v2/search?key=${encodeURIComponent(
            tenorKey
          )}&q=${encodeURIComponent(q)}&limit=8&media_filter=gif`
        );
        const json = (await res.json().catch(() => null)) as {
          results?: Array<{
            id?: string;
            content_description?: string;
            media_formats?: { gif?: { url?: string } };
          }>;
        } | null;
        if (Array.isArray(json?.results)) {
          setRemoteGifs(
            json.results
              .filter((g) => g.media_formats?.gif?.url)
              .map((g, idx) => ({
                id: `tenor-${g.id || idx}`,
                label: g.content_description || q,
                mood: "Tenor",
                url: String(g.media_formats?.gif?.url || ""),
              }))
          );
        }
      }
    } catch {
      // Fallback to curated GIF presets
    } finally {
      setSearchingGifs(false);
    }
  };

  const handleAttachCustomGifUrl = () => {
    const trimmed = customGifUrl.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith("https://")) {
      setErrorMsg("GIF URL must begin with https://");
      return;
    }
    setErrorMsg(null);
    setAttachedMedia({
      url: trimmed.slice(0, 2500),
      type: "gif",
      label: "Custom GIF",
    });
    setCustomGifUrl("");
    setShowGifPicker(false);
  };

  const visibleGifs = useMemo(() => {
    if (remoteGifs.length > 0) return remoteGifs;
    const q = gifQuery.trim().toLowerCase();
    if (!q) return CURATED_LOUNGE_GIFS;
    return CURATED_LOUNGE_GIFS.filter(
      (g) =>
        g.label.toLowerCase().includes(q) || g.mood.toLowerCase().includes(q)
    );
  }, [gifQuery, remoteGifs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      setErrorMsg("Please sign in to post in the Sangat Lounge.");
      return;
    }
    const text = composerText.trim();
    if (text.length < 2 && !attachedMedia) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const authorName =
        myProfile?.display_name || user.email?.split("@")[0] || "Sangat Member";
      const authorHandle =
        myProfile?.handle ||
        user.email?.split("@")[0]?.toLowerCase() ||
        `member_${user.id.slice(0, 6)}`;
      const authorRole: SangatRole = isStaff ? "founder" : myOfficialRole;

      const newId = await createVichaarDoc({
        channel: activeChannel,
        parentId: replyTarget ? replyTarget.id : null,
        uid: user.id,
        authorName,
        authorHandle,
        authorRole,
        avatarPreset: myProfile?.avatar_preset || "khanda-crest",
        avatarUrl: myProfile?.custom_avatar_data_url || null,
        body: text,
        mediaUrl: attachedMedia?.url || null,
        mediaType: attachedMedia?.type || null,
      });

      setComposerText("");
      setAttachedMedia(null);
      setReplyTarget(null);
      setShowEmojiPicker(false);
      setShowGifPicker(false);

      // Non-blocking debate-friendly AI moderation check
      if (text.length >= 2) {
        void checkContentWithAiModeration({
          title: `#${activeChannel} Vichaar`,
          text,
          targetType: "vichaar",
          targetId: newId,
          authorUid: user.id,
          authorName,
          autoQueue: true,
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Could not send message. Your account may be restricted or offline."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveEdit = async (vichaarId: string) => {
    const trimmed = editBody.trim();
    if (trimmed.length < 2) return;
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      await updateVichaarBodyDoc(vichaarId, trimmed);
      setEditingId(null);
      setEditBody("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not save message edit."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (msg: VichaarRecord) => {
    if (msg.isStarterSeed) return;
    if (!window.confirm("Remove this message from the Sangat Lounge?")) return;
    try {
      await deleteVichaarDoc(msg.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not delete message."
      );
    }
  };

  const handleReaction = async (msg: VichaarRecord, emoji: string) => {
    if (msg.isStarterSeed) return;
    if (!user?.id) {
      setErrorMsg("Sign in to react to Sangat Lounge messages.");
      return;
    }
    try {
      await toggleVichaarReactionDoc(msg.id, emoji, user.id, msg.reactions);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not toggle reaction."
      );
    }
  };

  const renderMessageCard = (msg: VichaarRecord, isReply = false) => {
    const roleMeta = ROLE_META[msg.author_role] || ROLE_META.member;
    const isOwner = Boolean(
      !msg.isStarterSeed && user?.id && msg.author_uid === user.id
    );
    const canDelete = Boolean(
      !msg.isStarterSeed && (isOwner || isStaff)
    );

    return (
      <div
        key={msg.id}
        style={{
          backgroundColor: isReply ? "var(--bg-tertiary)" : "var(--bg-surface)",
          borderColor: "var(--card-border)",
        }}
        className={`rounded-2xl border p-3.5 sm:p-5 space-y-2.5 transition-colors min-w-0 max-w-full ${
          isReply ? "ml-3 sm:ml-8" : ""
        }`}
      >
        {/* Message Author Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() =>
                openProfileCard({
                  uid: msg.isStarterSeed ? null : msg.author_uid,
                  displayName: msg.author_name,
                  handle: msg.author_handle,
                  roleBadge: roleMeta.label,
                  avatarPreset: msg.author_avatar_preset,
                  customAvatarUrl: msg.author_avatar_url,
                })
              }
              className="flex items-center gap-2 text-left group min-w-0"
            >
              <SikhHeritageAvatar
                preset={msg.author_avatar_preset || "khanda-crest"}
                customDataUrl={msg.author_avatar_url}
                size="sm"
                className="!h-7 !w-7 !rounded-full !border shrink-0"
              />
              <span className="text-sm font-bold truncate group-hover:text-gold group-hover:underline">
                {msg.author_name}
              </span>
            </button>

            <span
              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${roleMeta.colorClass}`}
            >
              {roleMeta.label}
            </span>

            <span
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px]"
            >
              @{msg.author_handle} · {formatRelativeTime(msg.created_at)}
            </span>

            {msg.edited_at && (
              <span
                title={new Date(msg.edited_at).toLocaleString()}
                style={{ color: "var(--theme-text-muted)" }}
                className="text-[10px] font-medium"
              >
                · Edited
              </span>
            )}
          </div>
        </div>

        {/* Message Body or Inline Edit */}
        {editingId === msg.id ? (
          <div className="space-y-2.5 pt-1">
            <textarea
              rows={3}
              maxLength={2000}
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--card-border)",
                color: "var(--theme-text-primary)",
              }}
              className="w-full rounded-xl border px-3.5 py-2.5 text-sm leading-[1.65] focus:border-gold focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => {
                  setEditingId(null);
                  setEditBody("");
                }}
                style={{ borderColor: "var(--card-border)" }}
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit || editBody.trim().length < 2}
                onClick={() => void handleSaveEdit(msg.id)}
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold disabled:opacity-50"
              >
                {savingEdit ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        ) : (
          <>
            {msg.body && (
              <p className="text-sm sm:text-[15px] leading-[1.65] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {msg.body}
              </p>
            )}
            {msg.media_url && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxMedia({
                      url: msg.media_url || "",
                      type: msg.media_type === "gif" ? "gif" : "image",
                      caption: msg.body || `Shared by ${msg.author_name}`,
                    })
                  }
                  aria-label="Enlarge attached image or GIF"
                  className="group relative inline-block max-w-full overflow-hidden rounded-xl border border-[var(--card-border)] bg-black/25 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={msg.media_url}
                    alt={msg.body || `Media shared by ${msg.author_name}`}
                    loading="lazy"
                    decoding="async"
                    className="max-h-72 sm:max-h-80 w-auto max-w-full object-contain rounded-xl transition-transform duration-200 group-hover:scale-[1.01]"
                  />
                  {msg.media_type === "gif" && (
                    <span className="absolute top-2 left-2 rounded-md bg-black/75 border border-white/20 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                      GIF
                    </span>
                  )}
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white opacity-0 group-hover:opacity-100 transition-opacity">
                    <ZoomIn className="h-3 w-3" />
                    Zoom
                  </span>
                </button>
              </div>
            )}
          </>
        )}

        {/* Reactions & Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {VICHAAR_QUICK_REACTIONS.map((emoji) => {
              const reactors = msg.reactions[emoji] || [];
              const active = Boolean(user?.id && reactors.includes(user.id));
              return (
                <button
                  key={emoji}
                  type="button"
                  disabled={msg.isStarterSeed}
                  onClick={() => void handleReaction(msg, emoji)}
                  style={
                    active
                      ? {
                          backgroundColor:
                            "color-mix(in srgb, var(--accent-primary) 16%, var(--bg-tertiary))",
                          borderColor: "var(--accent-primary)",
                          color: "var(--theme-text-primary)",
                        }
                      : {
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--card-border)",
                          color: "var(--theme-text-muted)",
                        }
                  }
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold hover:border-gold transition-colors disabled:opacity-60"
                >
                  <span>{emoji}</span>
                  {reactors.length > 0 && (
                    <span className="text-[11px] tabular-nums">
                      {reactors.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {!isReply && !msg.isStarterSeed && (
              <button
                type="button"
                onClick={() => setReplyTarget(msg)}
                style={{ color: "var(--theme-text-muted)" }}
                className="inline-flex items-center gap-1 font-medium hover:text-[var(--theme-text-primary)]"
              >
                <CornerDownRight className="h-3.5 w-3.5" />
                Reply
              </button>
            )}

            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  if (editingId === msg.id) {
                    setEditingId(null);
                    setEditBody("");
                  } else {
                    setEditingId(msg.id);
                    setEditBody(msg.body);
                  }
                }}
                style={{ color: "var(--accent-text, var(--accent-primary))" }}
                className="inline-flex items-center gap-1 font-medium hover:underline"
              >
                <Pencil className="h-3 w-3" />
                {editingId === msg.id ? "Cancel Edit" : "Edit"}
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={() => void handleDelete(msg)}
                className="inline-flex items-center gap-1 font-medium text-red-400 hover:underline"
              >
                <Trash2 className="h-3 w-3" />
                Delete
              </button>
            )}

            {!msg.isStarterSeed && (
              <ReportContentButton
                targetType="vichaar"
                targetId={msg.id}
                targetTitle={`#${activeChannel} by ${msg.author_name}`}
                contentExcerpt={msg.body}
                targetAuthorUid={msg.author_uid}
                targetAuthorName={msg.author_name}
                compact
              />
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Open Sangat Vichaar Lounge"
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: "var(--card-border)",
      }}
      className="theme-card rounded-3xl border overflow-hidden shadow-sm min-w-0 max-w-full"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 min-h-[540px] min-w-0 max-w-full">
        {/* Left Topic Channels Sidebar */}
        <aside
          aria-label="Sangat Lounge Channels"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--card-border)",
          }}
          className="md:col-span-4 lg:col-span-3 border-b md:border-b-0 md:border-r p-3.5 sm:p-4 space-y-4 min-w-0 max-w-full"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-gold">
              <MessageSquare className="h-3.5 w-3.5" />
              Sangat Lounge
            </span>
            <h2 className="font-serif text-lg font-bold">Open Channels</h2>
            <p
              style={{ color: "var(--theme-text-muted)" }}
              className="text-[11px] leading-relaxed"
            >
              Respectful debate, Gurbani vichaar, history &amp; community chat.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Topic channels"
            className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full md:flex-col gap-1.5 pb-1 md:pb-0 min-w-0"
          >
            {VICHAAR_CHANNELS.map((ch) => {
              const active = activeChannel === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    React.startTransition(() => setActiveChannel(ch.id))
                  }
                  style={
                    active
                      ? {
                          backgroundColor: "var(--card-bg)",
                          borderColor: "var(--accent-primary)",
                          color: "var(--theme-text-primary)",
                        }
                      : {
                          backgroundColor: "transparent",
                          borderColor: "transparent",
                          color: "var(--theme-text-muted)",
                        }
                  }
                  className="shrink-0 min-h-[44px] md:min-h-0 flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold hover:text-[var(--theme-text-primary)] transition-colors"
                >
                  <Hash
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? "text-gold" : "opacity-75"
                    }`}
                  />
                  <span className="truncate">{ch.label}</span>
                </button>
              );
            })}
          </div>

          <div
            style={{
              backgroundColor: "var(--card-bg)",
              borderColor: "var(--card-border)",
              color: "var(--theme-text-muted)",
            }}
            className="hidden md:flex items-start gap-2 rounded-xl border p-3 text-[11px] leading-relaxed"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Protected by debate-friendly moderation: respectful disagreement
              and questions are welcome.
            </span>
          </div>
        </aside>

        {/* Right Channel Stream & Composer */}
        <div className="md:col-span-8 lg:col-span-9 flex flex-col justify-between p-3.5 sm:p-6 space-y-5 min-w-0 max-w-full">
          {/* Active Channel Banner */}
          <div
            style={{ borderColor: "var(--card-border)" }}
            className="flex flex-wrap items-center justify-between gap-3 border-b pb-4"
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Hash className="h-5 w-5 text-gold" />
                <h3 className="font-serif text-xl sm:text-2xl font-bold">
                  {channelInfo.label}
                </h3>
              </div>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="text-xs sm:text-sm"
              >
                {channelInfo.description}
              </p>
            </div>
            {messages.length === 0 && !loading && !feedError && (
              <span
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--card-border)",
                  color: "var(--accent-text, var(--accent-primary))",
                }}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
              >
                <Sparkles className="h-3 w-3" />
                New channel
              </span>
            )}
          </div>

          {/* Composer */}
          {user ? (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
              {replyTarget && (
                <div
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--accent-primary)",
                  }}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                >
                  <span className="truncate">
                    Replying to{" "}
                    <strong className="text-gold">
                      @{replyTarget.author_handle}
                    </strong>
                    : “{replyTarget.body.slice(0, 72)}…”
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    aria-label="Cancel reply"
                    className="p-0.5 hover:text-red-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <textarea
                ref={composerTextareaRef}
                rows={3}
                maxLength={2000}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                placeholder={`Share a thought, photo, or GIF in #${channelInfo.label}…`}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--card-border)",
                  color: "var(--theme-text-primary)",
                }}
                className="w-full rounded-2xl border px-4 py-3 text-sm leading-[1.65] focus:border-gold focus:outline-none"
              />

              {attachedMedia && (
                <div
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--card-border)",
                  }}
                  className="inline-flex items-center gap-3 rounded-xl border p-2 max-w-full"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={attachedMedia.url}
                    alt={attachedMedia.label}
                    className="h-16 w-16 rounded-lg object-cover shrink-0 border border-white/10"
                  />
                  <div className="min-w-0 pr-1">
                    <span className="inline-block rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">
                      {attachedMedia.type === "gif" ? "GIF Attached" : "Photo Attached"}
                    </span>
                    <p className="text-xs font-medium truncate max-w-[180px] sm:max-w-[260px] mt-0.5">
                      {attachedMedia.label}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedMedia(null)}
                    aria-label="Remove attachment"
                    className="rounded-lg p-1.5 hover:bg-red-500/15 text-red-400 shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {errorMsg && (
                <p className="text-xs font-semibold text-red-400">{errorMsg}</p>
              )}

              <div
                ref={toolbarContainerRef}
                className="relative flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => void handleImageFileSelected(e)}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setShowEmojiPicker((v) => !v);
                      setShowGifPicker(false);
                    }}
                    title="Insert emoji"
                    aria-label="Insert emoji"
                    aria-expanded={showEmojiPicker}
                    style={{
                      backgroundColor: showEmojiPicker
                        ? "color-mix(in srgb, var(--accent-primary) 18%, var(--bg-tertiary))"
                        : "var(--bg-tertiary)",
                      borderColor: showEmojiPicker
                        ? "var(--accent-primary)"
                        : "var(--card-border)",
                      color: "var(--theme-text-primary)",
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold hover:border-gold transition-colors"
                  >
                    <Smile className="h-3.5 w-3.5 text-gold" />
                    <span className="hidden sm:inline">Emoji</span>
                  </button>

                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => imageInputRef.current?.click()}
                    title="Attach image (max 5 MB)"
                    aria-label="Attach image (max 5 MB)"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--card-border)",
                      color: "var(--theme-text-primary)",
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold hover:border-gold transition-colors disabled:opacity-50"
                  >
                    {uploadingImage ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-gold" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-gold" />
                    )}
                    <span className="hidden sm:inline">
                      {uploadingImage ? "Uploading…" : "Photo"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowGifPicker((v) => !v);
                      setShowEmojiPicker(false);
                    }}
                    title="Attach GIF"
                    aria-label="Attach GIF"
                    aria-expanded={showGifPicker}
                    style={{
                      backgroundColor: showGifPicker
                        ? "color-mix(in srgb, var(--accent-primary) 18%, var(--bg-tertiary))"
                        : "var(--bg-tertiary)",
                      borderColor: showGifPicker
                        ? "var(--accent-primary)"
                        : "var(--card-border)",
                      color: "var(--theme-text-primary)",
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold hover:border-gold transition-colors"
                  >
                    <Film className="h-3.5 w-3.5 text-gold" />
                    <span>GIF</span>
                  </button>

                  <span
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-[11px] pl-1"
                  >
                    <strong>
                      {myProfile?.display_name || user.email?.split("@")[0]}
                    </strong>{" "}
                    · {composerText.length}/2000
                  </span>
                </div>

                {/* Categorized Emoji Popover */}
                {showEmojiPicker && (
                  <div
                    role="dialog"
                    aria-label="Choose an emoji"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--card-border)",
                      color: "var(--theme-text-primary)",
                    }}
                    className="absolute left-0 bottom-full mb-2 z-30 w-72 sm:w-80 max-w-full rounded-2xl border p-3 shadow-2xl space-y-2.5 backdrop-blur-md"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-gold">
                        Quick Emojis
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker(false)}
                        aria-label="Close emoji picker"
                        className="p-0.5 hover:text-gold"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                      {LOUNGE_EMOJI_GROUPS.map((group) => (
                        <div key={group.label} className="space-y-1">
                          <p
                            style={{ color: "var(--theme-text-muted)" }}
                            className="text-[10px] font-bold uppercase tracking-wider"
                          >
                            {group.label}
                          </p>
                          <div className="grid grid-cols-6 gap-1">
                            {group.emojis.map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => insertEmojiAtCursor(em)}
                                className="h-8 rounded-lg hover:bg-gold/15 text-base flex items-center justify-center transition-colors"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* GIF Picker & Paste URL Popover */}
                {showGifPicker && (
                  <div
                    role="dialog"
                    aria-label="Choose or paste a GIF"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--card-border)",
                      color: "var(--theme-text-primary)",
                    }}
                    className="absolute left-0 bottom-full mb-2 z-30 w-80 sm:w-96 max-w-full rounded-2xl border p-3 shadow-2xl space-y-2.5 backdrop-blur-md"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-gold">
                        Reactions &amp; GIFs
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowGifPicker(false)}
                        aria-label="Close GIF picker"
                        className="p-0.5 hover:text-gold"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="search"
                        value={gifQuery}
                        onChange={(e) => {
                          setGifQuery(e.target.value);
                          void handleSearchGifs(e.target.value);
                        }}
                        placeholder="Filter GIFs (e.g., celebration, tea)…"
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--card-border)",
                          color: "var(--theme-text-primary)",
                        }}
                        className="flex-1 rounded-xl border px-2.5 py-1.5 text-xs focus:border-gold focus:outline-none"
                      />
                    </div>

                    {searchingGifs ? (
                      <div className="py-6 flex items-center justify-center text-xs gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-gold" />
                        <span>Searching GIFs…</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-1.5 max-h-48 overflow-y-auto">
                        {visibleGifs.map((gif) => (
                          <button
                            key={gif.id}
                            type="button"
                            onClick={() => {
                              setAttachedMedia({
                                url: gif.url,
                                type: "gif",
                                label: gif.label,
                              });
                              setShowGifPicker(false);
                            }}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--card-border)",
                            }}
                            className="group relative h-20 rounded-xl border overflow-hidden hover:border-gold transition-colors"
                          >
                            {failedGifIds[gif.id] ? (
                              <span className="flex h-full w-full items-center justify-center p-1.5 text-center text-[10px] font-semibold">
                                {gif.label}
                              </span>
                            ) : (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={gif.url}
                                alt={gif.label}
                                loading="lazy"
                                onError={() =>
                                  setFailedGifIds((prev) => ({
                                    ...prev,
                                    [gif.id]: true,
                                  }))
                                }
                                className="h-full w-full object-cover"
                              />
                            )}
                            <span className="absolute inset-x-0 bottom-0 bg-black/70 px-1 py-0.5 text-[9px] font-semibold text-white truncate">
                              {gif.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="pt-1 border-t border-white/10 space-y-1">
                      <label
                        style={{ color: "var(--theme-text-muted)" }}
                        className="block text-[10px] font-bold uppercase tracking-wider"
                      >
                        Or Paste Direct GIF URL
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          value={customGifUrl}
                          onChange={(e) => setCustomGifUrl(e.target.value)}
                          placeholder="https://media.giphy.com/.../giphy.gif"
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--card-border)",
                            color: "var(--theme-text-primary)",
                          }}
                          className="flex-1 rounded-xl border px-2.5 py-1.5 text-xs focus:border-gold focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAttachCustomGifUrl}
                          disabled={!customGifUrl.trim()}
                          className="rounded-xl bg-gold px-2.5 py-1.5 text-[11px] font-extrabold text-on-gold hover:brightness-105 disabled:opacity-45"
                        >
                          Attach
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    uploadingImage ||
                    (composerText.trim().length < 2 && !attachedMedia)
                  }
                  style={{
                    background:
                      "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold shadow-sm hover:brightness-105 disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Sending…
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      Post to #{channelInfo.label}
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--card-border)",
              }}
              className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-bold">
                  Join #{channelInfo.label} with the Sangat
                </p>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-xs"
                >
                  Anyone can read open Lounge discussions. Sign in to post thoughts, reply, and react.
                </p>
              </div>
              <Link
                href={`/sangat?tab=lounge&channel=${encodeURIComponent(activeChannel)}`}
                onClick={(e) => {
                  e.preventDefault();
                  window.location.href = `/login?next=${encodeURIComponent(`/sangat?tab=lounge&channel=${activeChannel}`)}`;
                }}
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In to Post
              </Link>
            </div>
          )}

          {/* Live Channel Feed */}
          <div className="space-y-3.5">
            {loading ? (
              <div className="space-y-3">
                {[0, 1].map((idx) => (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--card-border)",
                    }}
                    className="rounded-2xl border p-5 space-y-2 animate-pulse"
                  >
                    <div className="h-4 w-40 rounded bg-current opacity-15" />
                    <div className="h-3.5 w-full rounded bg-current opacity-10" />
                  </div>
                ))}
              </div>
            ) : feedError && roots.length === 0 ? (
              <div
                role="alert"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--card-border)",
                }}
                className="rounded-2xl border p-6 sm:p-8 text-center space-y-3"
              >
                <p className="font-serif text-lg font-bold">
                  Messages in #{channelInfo.label} could not load
                </p>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-xs sm:text-sm max-w-sm mx-auto"
                >
                  This is usually a brief connection problem. Check your
                  connection and try again.
                </p>
                <button
                  type="button"
                  onClick={() => setFeedReloadKey((k) => k + 1)}
                  style={{ borderColor: "var(--accent-primary)", color: "var(--accent-text, var(--accent-primary))" }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Try again
                </button>
              </div>
            ) : roots.length === 0 ? (
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--card-border)",
                }}
                className="rounded-2xl border border-dashed p-6 sm:p-8 text-center space-y-2"
              >
                <Hash className="mx-auto h-6 w-6 text-gold" aria-hidden="true" />
                <p className="font-serif text-lg font-bold">
                  No messages in #{channelInfo.label} yet
                </p>
                <p
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-xs sm:text-sm max-w-sm mx-auto"
                >
                  {user
                    ? "Start the conversation: share a question or reflection with the Sangat."
                    : "Sign in to start the conversation with a question or reflection."}
                </p>
              </div>
            ) : (
              <div key={activeChannel} className="space-y-3.5">
                {roots.map((root) => {
                  const childReplies = repliesByParent.get(root.id) || [];
                  return (
                    <div key={root.id} className="space-y-2.5">
                      {renderMessageCard(root, false)}
                      {childReplies.map((reply) =>
                        renderMessageCard(reply, true)
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rich Media Lightbox Modal */}
      <ModalPortal lockScroll={Boolean(lightboxMedia)}>
        <AnimatePresence>
          {lightboxMedia && (
            <motion.div
              key="lounge-media-lightbox"
              role="dialog"
              aria-modal="true"
              aria-label={lightboxMedia.caption || "Shared Sangat Lounge media"}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.1 : 0.18 }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setLightboxMedia(null);
              }}
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
            >
              <motion.div
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.96 }
                }
                animate={{ opacity: 1, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, scale: 0.97 }
                }
                transition={{ duration: 0.18 }}
                style={{
                  backgroundColor: "var(--card-bg)",
                  borderColor: "var(--card-border)",
                  color: "var(--theme-text-primary)",
                }}
                className="relative max-w-4xl max-h-[88dvh] flex flex-col overflow-hidden rounded-2xl border p-3 sm:p-4 shadow-2xl"
              >
                <div className="flex items-center justify-between gap-3 pb-2.5 shrink-0">
                  <span className="text-xs font-semibold truncate">
                    {lightboxMedia.caption || "Sangat Lounge Attachment"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLightboxMedia(null)}
                    aria-label="Close media preview"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-black/40 text-white hover:border-gold"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex-1 overflow-auto flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={lightboxMedia.url}
                    alt={lightboxMedia.caption || "Sangat Lounge attachment"}
                    className="max-h-[75dvh] w-auto max-w-full rounded-xl object-contain"
                  />
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>
    </section>
  );
}
