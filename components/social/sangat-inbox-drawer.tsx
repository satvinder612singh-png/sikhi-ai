"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  Clock,
  Loader2,
  Lock,
  MessageCircle,
  Search,
  Send,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  collection,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import { useAuth } from "@/components/auth-provider";
import { useLanguage } from "@/components/language-provider";
import { ModalPortal } from "@/components/ui/modal-portal";
import { SikhHeritageAvatar } from "@/components/sangat/profile-studio-modal";
import {
  useSangatSocial,
  type InboxTab,
} from "@/components/social/sangat-social-provider";
import {
  formatChatTimestamp,
  searchSangatProfiles,
  summaryToSnapshot,
  toIsoTimestamp,
  type DmMessageRecord,
  type SocialUserSnapshot,
  type SocialUserSummary,
} from "@/lib/sangat-social";
import { FUTURISTIC_EASE, FUTURISTIC_SPRING } from "@/lib/motion-presets";

export function SangatInboxDrawer({
  isOpen,
  onClose,
  activeTab,
  onTabChange,
  activeThreadId,
  onSelectThread,
  pendingChatTarget,
}: {
  isOpen: boolean;
  onClose: () => void;
  activeTab: InboxTab;
  onTabChange: (tab: InboxTab) => void;
  activeThreadId: string | null;
  onSelectThread: (
    threadId: string | null,
    target?: SocialUserSnapshot | null
  ) => void;
  pendingChatTarget: SocialUserSnapshot | null;
}) {
  const { user } = useAuth();
  const { dict } = useLanguage();
  const prefersReducedMotion = useReducedMotion();
  const {
    friends,
    incomingRequests,
    outgoingRequests,
    threads,
    totalUnreadDms,
    getRelationship,
    openProfileCard,
    sendFriendRequest,
    cancelFriendRequest,
    acceptFriendRequest,
    declineFriendRequest,
    unfriend,
    openDirectMessage,
    sendDirectMessage,
    markThreadRead,
  } = useSangatSocial();

  const [messages, setMessages] = useState<DmMessageRecord[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [composerText, setComposerText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Member directory search (inside Friends tab)
  const [searchQuery, setSearchQuery] = useState("");
  const [directoryResults, setDirectoryResults] = useState<SocialUserSummary[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || null,
    [threads, activeThreadId]
  );

  // Resolve the other participant in the currently open DM thread
  const activePeer: SocialUserSnapshot | null = useMemo(() => {
    if (!user?.id) return null;
    if (activeThread) {
      const otherUid =
        activeThread.participants.find((id) => id !== user.id) || "";
      if (otherUid && activeThread.participant_profiles[otherUid]) {
        return activeThread.participant_profiles[otherUid];
      }
      const friendMatch = friends.find((f) => f.id === activeThread.id);
      if (friendMatch) {
        return friendMatch.from_uid === user.id
          ? friendMatch.to_profile
          : friendMatch.from_profile;
      }
    }
    if (pendingChatTarget && activeThreadId) {
      return pendingChatTarget;
    }
    return null;
  }, [activeThread, activeThreadId, friends, pendingChatTarget, user?.id]);

  const peerRelationship = getRelationship(activePeer?.uid);
  const isPeerStillFriend = peerRelationship.status === "accepted";

  // Live Firestore onSnapshot listener for messages in the open thread
  useEffect(() => {
    if (!isOpen || !activeThreadId || !user?.id || !isPeerStillFriend) {
      setMessages([]);
      setMessagesLoading(false);
      return;
    }

    const db = getFirebaseDb();
    if (!db) return;

    setMessagesLoading(true);
    setChatError(null);

    const q = query(
      collection(db, "dm_threads", activeThreadId, "messages"),
      orderBy("created_at", "asc"),
      limitToLast(100)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: DmMessageRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, unknown>;
          list.push({
            id: docSnap.id,
            sender_uid: String(data.sender_uid || ""),
            text: String(data.text || ""),
            created_at: toIsoTimestamp(data.created_at),
          });
        });
        setMessages(list);
        setMessagesLoading(false);
        void markThreadRead(activeThreadId);
      },
      (err) => {
        setMessagesLoading(false);
        setChatError(
          err?.message || "Direct messages are locked until both users are friends."
        );
      }
    );

    return () => unsub();
  }, [isOpen, activeThreadId, user?.id, isPeerStillFriend, markThreadRead]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (!activeThreadId || messages.length === 0) return;
    messagesEndRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "end",
    });
  }, [activeThreadId, messages.length, prefersReducedMotion]);

  // Load searchable Sangat member directory when Friends tab is open
  useEffect(() => {
    if (!isOpen || activeTab !== "friends" || !user?.id) return;
    let cancelled = false;
    setDirectoryLoading(true);
    const timer = window.setTimeout(() => {
      void searchSangatProfiles(searchQuery, user.id)
        .then((res) => {
          if (!cancelled) setDirectoryResults(res);
        })
        .catch(() => {
          if (!cancelled) setDirectoryResults([]);
        })
        .finally(() => {
          if (!cancelled) setDirectoryLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, activeTab, searchQuery, user?.id]);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activePeer || !composerText.trim() || sendingMsg || !isPeerStillFriend) {
      return;
    }
    const text = composerText.trim();
    setSendingMsg(true);
    setChatError(null);
    setComposerText("");
    try {
      await sendDirectMessage(activePeer, text);
    } catch (err) {
      setComposerText(text);
      setChatError(
        err instanceof Error ? err.message : "Failed to send message."
      );
    } finally {
      setSendingMsg(false);
    }
  };

  const runRowAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } catch {
      // Errors surface gracefully
    } finally {
      setBusyId(null);
    }
  };

  const tabs: { id: InboxTab; label: string; count?: number }[] = [
    { id: "messages", label: dict.inbox.tabMessages, count: totalUnreadDms },
    { id: "friends", label: dict.inbox.tabFriends, count: friends.length },
    { id: "requests", label: dict.inbox.tabRequests, count: incomingRequests.length },
  ];

  return (
    <ModalPortal lockScroll={Boolean(isOpen && user)}>
      <AnimatePresence>
        {isOpen && user && (
          <motion.div
            key="sangat-inbox-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.2 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
            className="fixed inset-0 z-[102] h-[100dvh] w-full flex justify-end bg-black/60 backdrop-blur-sm overscroll-contain"
          >
            <motion.aside
              key="sangat-inbox-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Sangat Social Inbox & Direct Messages"
              initial={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.12 }
                  : { ...FUTURISTIC_SPRING, damping: 34 }
              }
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--brand-pill-border, var(--border-subtle))",
                color: "var(--text-primary)",
              }}
              className="relative flex h-[100dvh] w-full max-w-xl flex-col border-l shadow-2xl pb-[env(safe-area-inset-bottom)] overscroll-contain"
            >
            {/* Top Drawer Header */}
            <div
              style={{ borderColor: "var(--border-subtle)" }}
              className="shrink-0 border-b px-5 py-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--brand-pill-border, var(--border-subtle))",
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl border text-[#C59B27]"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="font-serif text-xl font-bold leading-tight">
                      {dict.inbox.title}
                    </h2>
                    <p
                      style={{ color: "var(--theme-text-muted)" }}
                      className="text-[11px]"
                    >
                      {dict.inbox.subtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Sangat Inbox"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border hover:border-[#C59B27] transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Animated Tab Bar */}
              <div
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="grid grid-cols-3 gap-1 rounded-2xl border p-1"
              >
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        onTabChange(tab.id);
                        if (tab.id !== "messages") {
                          onSelectThread(null, null);
                        }
                      }}
                      className={`relative flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                        active ? "text-[#18181B]" : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sangat-inbox-tab-pill"
                          transition={FUTURISTIC_SPRING}
                          className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                      {typeof tab.count === "number" && tab.count > 0 && (
                        <span
                          className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                            active
                              ? "bg-black/20 text-[#18181B]"
                              : tab.id === "friends"
                                ? "bg-white/10"
                                : "bg-[#C59B27] text-[#18181B]"
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {/* ============================================================
                  TAB 1: MESSAGES (THREAD LIST OR REAL-TIME CHAT VIEW)
              ============================================================ */}
              {activeTab === "messages" && (
                <>
                  {activeThreadId && activePeer ? (
                    <div className="flex-1 min-h-0 flex flex-col">
                      {/* Active Chat Peer Bar */}
                      <div
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="shrink-0 flex items-center justify-between gap-3 border-b px-4 py-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectThread(null, null)}
                            aria-label="Back to conversations"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border hover:border-[#C59B27] transition"
                          >
                            <ArrowLeft className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              openProfileCard({
                                uid: activePeer.uid,
                                displayName: activePeer.display_name,
                                handle: activePeer.handle,
                                roleBadge: activePeer.role_badge,
                                avatarPreset: activePeer.avatar_preset,
                                customAvatarUrl: activePeer.custom_avatar_data_url,
                                accentColor: activePeer.accent_color,
                              })
                            }
                            className="flex items-center gap-2.5 min-w-0 text-left group"
                          >
                            <SikhHeritageAvatar
                              preset={activePeer.avatar_preset}
                              customDataUrl={activePeer.custom_avatar_data_url}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate group-hover:text-[#C59B27] transition-colors">
                                {activePeer.display_name}
                              </p>
                              <p
                                style={{ color: "var(--theme-text-muted)" }}
                                className="text-[11px] font-mono truncate"
                              >
                                @{activePeer.handle}
                              </p>
                            </div>
                          </button>
                        </div>

                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-500">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {dict.inbox.friendsBadge}
                        </span>
                      </div>

                      {/* Messages Feed */}
                      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
                        {!isPeerStillFriend ? (
                          <div className="mx-auto my-10 max-w-xs rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-center space-y-2">
                            <Lock className="mx-auto h-6 w-6 text-[#C59B27]" />
                            <p className="text-sm font-bold">
                              {dict.inbox.lockedTitle}
                            </p>
                            <p
                              style={{ color: "var(--theme-text-muted)" }}
                              className="text-xs leading-relaxed"
                            >
                              {dict.inbox.lockedDesc}
                            </p>
                          </div>
                        ) : messagesLoading ? (
                          <div className="flex items-center justify-center py-12 text-xs gap-2 opacity-75">
                            <Loader2 className="h-4 w-4 animate-spin text-[#C59B27]" />
                            {dict.inbox.loadingConversation}
                          </div>
                        ) : messages.length === 0 ? (
                          <div className="py-12 text-center space-y-2">
                            <p className="font-serif text-lg font-bold">
                              Waheguru Ji Ka Khalsa, Waheguru Ji Ki Fateh
                            </p>
                            <p
                              style={{ color: "var(--theme-text-muted)" }}
                              className="text-xs max-w-xs mx-auto"
                            >
                              {dict.inbox.startConversation} {activePeer.display_name}.{" "}
                              {dict.inbox.messagesSyncRealtime}
                            </p>
                          </div>
                        ) : (
                          messages.map((msg) => {
                            const isMine = msg.sender_uid === user.id;
                            return (
                              <motion.div
                                key={msg.id}
                                initial={
                                  prefersReducedMotion
                                    ? false
                                    : { opacity: 0, y: 6 }
                                }
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.18,
                                  ease: FUTURISTIC_EASE,
                                }}
                                className={`flex flex-col ${
                                  isMine ? "items-end" : "items-start"
                                }`}
                              >
                                <div
                                  style={
                                    isMine
                                      ? {
                                          background:
                                            "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                                          color: "var(--cta-text)",
                                        }
                                      : {
                                          backgroundColor: "var(--bg-tertiary)",
                                          borderColor: "var(--border-subtle)",
                                          color: "var(--text-primary)",
                                        }
                                  }
                                  className={`max-w-[82%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm ${
                                    isMine
                                      ? "rounded-br-md font-medium"
                                      : "rounded-bl-md border"
                                  }`}
                                >
                                  {msg.text}
                                </div>
                                <span
                                  style={{ color: "var(--theme-text-muted)" }}
                                  className="mt-1 px-1 text-[10px]"
                                >
                                  {formatChatTimestamp(msg.created_at)}
                                </span>
                              </motion.div>
                            );
                          })
                        )}
                        <div ref={messagesEndRef} />
                      </div>

                      {chatError && (
                        <div className="mx-4 mb-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                          {chatError}
                        </div>
                      )}

                      {/* Message Composer */}
                      <form
                        onSubmit={(e) => void handleSend(e)}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="shrink-0 flex items-end gap-2 border-t p-3"
                      >
                        <textarea
                          rows={1}
                          maxLength={2000}
                          disabled={!isPeerStillFriend || sendingMsg}
                          value={composerText}
                          onChange={(e) => setComposerText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              void handleSend();
                            }
                          }}
                          placeholder={
                            isPeerStillFriend
                              ? `${dict.inbox.messagePlaceholder} ${activePeer.display_name}…`
                              : dict.inbox.friendshipRequiredPlaceholder
                          }
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="flex-1 resize-none rounded-xl border px-3.5 py-2.5 text-sm focus:border-[#C59B27] focus:outline-none disabled:opacity-50"
                        />
                        <button
                          type="submit"
                          disabled={
                            !isPeerStillFriend ||
                            !composerText.trim() ||
                            sendingMsg
                          }
                          aria-label="Send message"
                          style={{
                            background:
                              "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                            color: "var(--cta-text)",
                          }}
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm hover:brightness-105 disabled:opacity-45 transition"
                        >
                          {sendingMsg ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className="h-4 w-4" />
                          )}
                        </button>
                      </form>
                    </div>
                  ) : (
                    /* Thread List */
                    <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                      {threads.length === 0 ? (
                        <div
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--border-subtle)",
                          }}
                          className="rounded-2xl border p-8 text-center space-y-3"
                        >
                          <MessageCircle className="mx-auto h-8 w-8 text-[#C59B27] opacity-80" />
                          <div className="space-y-1">
                            <p className="font-serif text-lg font-bold">
                              {dict.inbox.noMessagesTitle}
                            </p>
                            <p
                              style={{ color: "var(--theme-text-muted)" }}
                              className="text-xs leading-relaxed"
                            >
                              {dict.inbox.noMessagesDesc}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onTabChange("friends")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C59B27] to-[#D97706] px-4 py-2 text-xs font-bold text-[#18181B]"
                          >
                            <Users className="h-3.5 w-3.5" />
                            {dict.inbox.browseFriendsCta}
                          </button>
                        </div>
                      ) : (
                        threads.map((thread) => {
                          const otherUid =
                            thread.participants.find((id) => id !== user.id) ||
                            "";
                          const peer = thread.participant_profiles[otherUid];
                          const unread = thread.unread_counts[user.id] || 0;
                          return (
                            <button
                              key={thread.id}
                              type="button"
                              onClick={() => {
                                onSelectThread(thread.id, peer || null);
                              }}
                              style={{
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor:
                                  unread > 0
                                    ? "var(--accent-primary)"
                                    : "var(--border-subtle)",
                              }}
                              className="w-full flex items-center gap-3 rounded-2xl border p-3.5 text-left hover:border-[#C59B27] transition"
                            >
                              <SikhHeritageAvatar
                                preset={peer?.avatar_preset || "khanda-crest"}
                                customDataUrl={peer?.custom_avatar_data_url}
                                size="md"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-sm font-bold truncate">
                                    {peer?.display_name || "Sangat Friend"}
                                  </p>
                                  <span
                                    style={{ color: "var(--theme-text-muted)" }}
                                    className="text-[10px] shrink-0"
                                  >
                                    {formatChatTimestamp(thread.last_message_at)}
                                  </span>
                                </div>
                                <div className="mt-0.5 flex items-center justify-between gap-2">
                                  <p
                                    style={{ color: "var(--theme-text-muted)" }}
                                    className={`text-xs truncate ${
                                      unread > 0 ? "font-semibold" : ""
                                    }`}
                                  >
                                    {thread.last_message
                                      ? `${
                                          thread.last_sender_uid === user.id
                                            ? dict.inbox.youPrefix
                                            : ""
                                        }${thread.last_message}`
                                      : dict.inbox.conversationOpened}
                                  </p>
                                  {unread > 0 && (
                                    <span className="shrink-0 rounded-full bg-[#C59B27] px-2 py-0.5 text-[10px] font-extrabold text-[#18181B]">
                                      {unread}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </>
              )}

              {/* ============================================================
                  TAB 2: ACCEPTED FRIENDS & SANGAT MEMBER DISCOVERY
              ============================================================ */}
              {activeTab === "friends" && (
                <div className="flex-1 overflow-y-auto p-4 space-y-5">
                  {/* Accepted Friends Section */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C59B27]">
                        {dict.inbox.connectedFriends} ({friends.length})
                      </h3>
                    </div>

                    {friends.length === 0 ? (
                      <div
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--theme-text-muted)",
                        }}
                        className="rounded-2xl border p-5 text-center text-xs"
                      >
                        {dict.inbox.noFriendsDesc}
                      </div>
                    ) : (
                      friends.map((req) => {
                        const peer =
                          req.from_uid === user.id
                            ? req.to_profile
                            : req.from_profile;
                        return (
                          <div
                            key={req.id}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--border-subtle)",
                            }}
                            className="flex items-center justify-between gap-3 rounded-2xl border p-3"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openProfileCard({
                                  uid: peer.uid,
                                  displayName: peer.display_name,
                                  handle: peer.handle,
                                  roleBadge: peer.role_badge,
                                  avatarPreset: peer.avatar_preset,
                                  customAvatarUrl: peer.custom_avatar_data_url,
                                  accentColor: peer.accent_color,
                                })
                              }
                              className="flex items-center gap-3 min-w-0 text-left group"
                            >
                              <SikhHeritageAvatar
                                preset={peer.avatar_preset}
                                customDataUrl={peer.custom_avatar_data_url}
                                size="md"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-bold truncate group-hover:text-[#C59B27] transition-colors">
                                  {peer.display_name}
                                </p>
                                <p
                                  style={{ color: "var(--theme-text-muted)" }}
                                  className="text-[11px] truncate"
                                >
                                  @{peer.handle} • {peer.role_badge}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={() =>
                                  void runRowAction(req.id, () =>
                                    openDirectMessage(peer)
                                  )
                                }
                                style={{
                                  background:
                                    "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                                  color: "var(--cta-text)",
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold shadow-sm hover:brightness-105 disabled:opacity-60"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                {dict.inbox.messageBtn}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                title="Remove friend"
                                onClick={() =>
                                  void runRowAction(req.id, () =>
                                    unfriend(peer.uid)
                                  )
                                }
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border hover:border-red-500/50 hover:text-red-400 transition"
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </section>

                  {/* Discover & Find Sangat Members */}
                  <section
                    style={{ borderColor: "var(--border-subtle)" }}
                    className="space-y-3 border-t pt-4"
                  >
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C59B27]">
                      {dict.inbox.findMembersHeading}
                    </h3>

                    <div className="relative">
                      <Search
                        style={{ color: "var(--theme-text-muted)" }}
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={dict.inbox.searchPlaceholder}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-xl border py-2.5 pl-10 pr-4 text-xs sm:text-sm focus:border-[#C59B27] focus:outline-none"
                      />
                    </div>

                    {directoryLoading ? (
                      <div className="flex items-center justify-center py-6 text-xs gap-2 opacity-75">
                        <Loader2 className="h-4 w-4 animate-spin text-[#C59B27]" />
                        {dict.inbox.searchingDirectory}
                      </div>
                    ) : directoryResults.length === 0 ? (
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="py-4 text-center text-xs"
                      >
                        {dict.inbox.noProfilesFound}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {directoryResults.map((member) => {
                          if (!member.uid) return null;
                          const rel = getRelationship(member.uid);
                          const snap = summaryToSnapshot({
                            ...member,
                            uid: member.uid,
                          });
                          return (
                            <div
                              key={member.uid}
                              style={{
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor: "var(--border-subtle)",
                              }}
                              className="flex items-center justify-between gap-3 rounded-2xl border p-3"
                            >
                              <button
                                type="button"
                                onClick={() => openProfileCard(member)}
                                className="flex items-center gap-2.5 min-w-0 text-left group"
                              >
                                <SikhHeritageAvatar
                                  preset={member.avatarPreset}
                                  customDataUrl={member.customAvatarUrl}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs sm:text-sm font-bold truncate group-hover:text-[#C59B27]">
                                    {member.displayName}
                                  </p>
                                  <p
                                    style={{ color: "var(--theme-text-muted)" }}
                                    className="text-[11px] truncate"
                                  >
                                    @{member.handle}
                                  </p>
                                </div>
                              </button>

                              <div className="shrink-0">
                                {rel.status === "accepted" ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void runRowAction(member.uid!, () =>
                                        openDirectMessage(snap)
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-500 hover:bg-emerald-500/20"
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    {dict.inbox.messageBtn}
                                  </button>
                                ) : rel.status === "outgoing_pending" ? (
                                  <span
                                    style={{ color: "var(--theme-text-muted)" }}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold"
                                  >
                                    <Clock className="h-3 w-3 text-[#C59B27]" />
                                    {dict.inbox.pending}
                                  </span>
                                ) : rel.status === "incoming_pending" ? (
                                  <button
                                    type="button"
                                    disabled={busyId === member.uid}
                                    onClick={() =>
                                      void runRowAction(member.uid!, () =>
                                        acceptFriendRequest(member.uid!)
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white"
                                  >
                                    <Check className="h-3 w-3" />
                                    {dict.inbox.accept}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyId === member.uid}
                                    onClick={() =>
                                      void runRowAction(member.uid!, () =>
                                        sendFriendRequest(snap)
                                      )
                                    }
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: "var(--brand-pill-border, var(--border-subtle))",
                                    }}
                                    className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold hover:border-[#C59B27]"
                                  >
                                    <UserPlus className="h-3 w-3 text-[#C59B27]" />
                                    {dict.inbox.add}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* ============================================================
                  TAB 3: INCOMING & OUTGOING FRIEND REQUESTS
              ============================================================ */}
              {activeTab === "requests" && (
                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                  {/* Incoming Requests */}
                  <section className="space-y-2.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C59B27]">
                      {dict.inbox.incomingRequests} ({incomingRequests.length})
                    </h3>
                    {incomingRequests.length === 0 ? (
                      <div
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--theme-text-muted)",
                        }}
                        className="rounded-2xl border p-5 text-center text-xs"
                      >
                        {dict.inbox.noIncomingRequests}
                      </div>
                    ) : (
                      incomingRequests.map((req) => {
                        const sender = req.from_profile;
                        return (
                          <div
                            key={req.id}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--brand-pill-border, var(--border-subtle))",
                            }}
                            className="flex items-center justify-between gap-3 rounded-2xl border p-3.5"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openProfileCard({
                                  uid: sender.uid,
                                  displayName: sender.display_name,
                                  handle: sender.handle,
                                  roleBadge: sender.role_badge,
                                  avatarPreset: sender.avatar_preset,
                                  customAvatarUrl: sender.custom_avatar_data_url,
                                  accentColor: sender.accent_color,
                                })
                              }
                              className="flex items-center gap-3 min-w-0 text-left group"
                            >
                              <SikhHeritageAvatar
                                preset={sender.avatar_preset}
                                customDataUrl={sender.custom_avatar_data_url}
                                size="md"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-bold truncate group-hover:text-[#C59B27]">
                                  {sender.display_name}
                                </p>
                                <p
                                  style={{ color: "var(--theme-text-muted)" }}
                                  className="text-[11px] truncate"
                                >
                                  @{sender.handle} •{" "}
                                  {formatChatTimestamp(req.updated_at)}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={() =>
                                  void runRowAction(req.id, () =>
                                    acceptFriendRequest(req.from_uid)
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
                              >
                                <Check className="h-3.5 w-3.5" />
                                {dict.inbox.accept}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === req.id}
                                onClick={() =>
                                  void runRowAction(req.id, () =>
                                    declineFriendRequest(req.from_uid)
                                  )
                                }
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                }}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border hover:border-red-500/50 hover:text-red-400"
                                aria-label="Decline request"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </section>

                  {/* Outgoing Pending Requests */}
                  <section className="space-y-2.5">
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C59B27]">
                      {dict.inbox.sentRequests} ({outgoingRequests.length})
                    </h3>
                    {outgoingRequests.length === 0 ? (
                      <div
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--theme-text-muted)",
                        }}
                        className="rounded-2xl border p-5 text-center text-xs"
                      >
                        {dict.inbox.noOutgoingRequests}
                      </div>
                    ) : (
                      outgoingRequests.map((req) => {
                        const target = req.to_profile;
                        return (
                          <div
                            key={req.id}
                            style={{
                              backgroundColor: "var(--bg-tertiary)",
                              borderColor: "var(--border-subtle)",
                            }}
                            className="flex items-center justify-between gap-3 rounded-2xl border p-3.5"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openProfileCard({
                                  uid: target.uid,
                                  displayName: target.display_name,
                                  handle: target.handle,
                                  roleBadge: target.role_badge,
                                  avatarPreset: target.avatar_preset,
                                  customAvatarUrl: target.custom_avatar_data_url,
                                  accentColor: target.accent_color,
                                })
                              }
                              className="flex items-center gap-3 min-w-0 text-left group"
                            >
                              <SikhHeritageAvatar
                                preset={target.avatar_preset}
                                customDataUrl={target.custom_avatar_data_url}
                                size="md"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-bold truncate group-hover:text-[#C59B27]">
                                  {target.display_name}
                                </p>
                                <p
                                  style={{ color: "var(--theme-text-muted)" }}
                                  className="text-[11px] truncate"
                                >
                                  {dict.inbox.pending} • @{target.handle}
                                </p>
                              </div>
                            </button>

                            <button
                              type="button"
                              disabled={busyId === req.id}
                              onClick={() =>
                                void runRowAction(req.id, () =>
                                  cancelFriendRequest(req.to_uid)
                                )
                              }
                              className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/20 disabled:opacity-60"
                            >
                              <X className="h-3.5 w-3.5" />
                              {dict.inbox.cancel}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </section>
                </div>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
      </AnimatePresence>
    </ModalPortal>
  );
}
