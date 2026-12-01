"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CornerDownRight,
  Hash,
  Loader2,
  LogIn,
  MessageSquare,
  Pencil,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import { useAuth } from "@/components/auth-provider";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { SikhHeritageAvatar } from "@/components/sangat/profile-studio-modal";
import { ReportContentButton } from "@/components/social/report-content-button";
import {
  ROLE_META,
  checkContentWithAiModeration,
  normalizeRole,
  type SangatRole,
} from "@/lib/admin-command";
import { isOfficialAdminEmail } from "@/lib/samagam-flyers";
import {
  createVichaarDoc,
  deleteVichaarDoc,
  docToVichaar,
  STARTER_VICHAAR_MESSAGES,
  toggleVichaarReactionDoc,
  updateVichaarBodyDoc,
  VICHAAR_CHANNELS,
  VICHAAR_QUICK_REACTIONS,
  type VichaarChannelId,
  type VichaarRecord,
} from "@/lib/sangat-lounge";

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
  const isStaff = isOfficialAdminEmail(user?.email);

  const [activeChannel, setActiveChannel] = useState<VichaarChannelId>(() =>
    resolveValidChannel(initialChannel)
  );
  const [messages, setMessages] = useState<VichaarRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [composerText, setComposerText] = useState("");
  const [replyTarget, setReplyTarget] = useState<VichaarRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [myOfficialRole, setMyOfficialRole] = useState<SangatRole>("member");

  useEffect(() => {
    if (!user?.id) {
      setMyOfficialRole("member");
      return;
    }
    const db = getFirebaseDb();
    if (!db) {
      setMyOfficialRole(isStaff ? "founder" : "member");
      return;
    }
    let active = true;
    void getDoc(doc(db, "profiles", user.id))
      .then((snap) => {
        if (!active) return;
        const raw = snap.exists() ? snap.data()?.role : "member";
        setMyOfficialRole(normalizeRole(raw));
      })
      .catch(() => {
        if (active) setMyOfficialRole(isStaff ? "founder" : "member");
      });
    return () => {
      active = false;
    };
  }, [user?.id, isStaff]);

  useEffect(() => {
    if (initialChannel) {
      setActiveChannel(resolveValidChannel(initialChannel));
    }
  }, [initialChannel]);

  // Real-time Firestore listener for the selected `#channel`
  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);
    setReplyTarget(null);
    setEditingId(null);

    const db = getFirebaseDb();
    if (!db) {
      setMessages([]);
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
          if (!cancelled) setMessages([]);
        } finally {
          if (!cancelled) setLoading(false);
        }
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [activeChannel]);

  const channelInfo = useMemo(
    () =>
      VICHAAR_CHANNELS.find((c) => c.id === activeChannel) ||
      VICHAAR_CHANNELS[0],
    [activeChannel]
  );

  const displayMessages = useMemo(() => {
    if (messages.length > 0) return messages;
    return STARTER_VICHAAR_MESSAGES[activeChannel] || [];
  }, [messages, activeChannel]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) {
      setErrorMsg("Please sign in to post in the Sangat Lounge.");
      return;
    }
    const text = composerText.trim();
    if (text.length < 2) return;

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
      });

      setComposerText("");
      setReplyTarget(null);

      // Non-blocking debate-friendly AI moderation check
      void checkContentWithAiModeration({
        title: `#${activeChannel} Vichaar`,
        text,
        targetType: "vichaar",
        targetId: newId,
        authorUid: user.id,
        authorName,
        autoQueue: true,
      });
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
              <span className="text-sm font-bold truncate group-hover:text-[#C59B27] group-hover:underline">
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
              className="w-full rounded-xl border px-3.5 py-2.5 text-sm leading-[1.65] focus:border-[#C59B27] focus:outline-none"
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
          <p className="text-sm sm:text-[15px] leading-[1.65] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {msg.body}
          </p>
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
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold hover:border-[#C59B27] transition-colors disabled:opacity-60"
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
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#C59B27]">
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
                  onClick={() => setActiveChannel(ch.id)}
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
                      active ? "text-[#C59B27]" : "opacity-75"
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
                <Hash className="h-5 w-5 text-[#C59B27]" />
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
            {messages.length === 0 && !loading && (
              <span
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--card-border)",
                  color: "var(--accent-text, var(--accent-primary))",
                }}
                className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
              >
                <Sparkles className="h-3 w-3" />
                Open Topic Starter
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
                    <strong className="text-[#C59B27]">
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
                rows={3}
                maxLength={2000}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                placeholder={`Share a thought in #${channelInfo.label}…`}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--card-border)",
                  color: "var(--theme-text-primary)",
                }}
                className="w-full rounded-2xl border px-4 py-3 text-sm leading-[1.65] focus:border-[#C59B27] focus:outline-none"
              />

              {errorMsg && (
                <p className="text-xs font-semibold text-red-400">{errorMsg}</p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-[11px]"
                >
                  Posting as{" "}
                  <strong>
                    {myProfile?.display_name || user.email?.split("@")[0]}
                  </strong>{" "}
                  · {composerText.length}/2000
                </span>

                <button
                  type="submit"
                  disabled={submitting || composerText.trim().length < 2}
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
                href={`/?tab=lounge&channel=${encodeURIComponent(activeChannel)}`}
                onClick={(e) => {
                  e.preventDefault();
                  window.location.href = `/login?next=${encodeURIComponent(`/?tab=lounge&channel=${activeChannel}`)}`;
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
            ) : (
              <AnimatePresence initial={false}>
                {roots.map((root) => {
                  const childReplies = repliesByParent.get(root.id) || [];
                  return (
                    <motion.div
                      key={root.id}
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 6 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-2.5"
                    >
                      {renderMessageCard(root, false)}
                      {childReplies.map((reply) =>
                        renderMessageCard(reply, true)
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
