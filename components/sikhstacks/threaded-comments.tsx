"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowBigUp, MessageSquare, CornerDownRight, Pencil, Send } from "lucide-react";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { useAuth } from "@/components/auth-provider";
import { useSangatSocial } from "@/components/social/sangat-social-provider";
import { SikhHeritageAvatar } from "@/components/sangat/sikh-heritage-avatar";
import { ReportContentButton } from "@/components/social/report-content-button";
import { checkContentWithAiModeration } from "@/lib/admin-command";
import {
  resolveUserAvatarMap,
  type ResolvedAvatarInfo,
} from "@/lib/sangat-social";
import type { PostCommentRecord } from "@/app/api/post-comments/route";

interface ThreadedCommentsProps {
  postId: string;
  onCountChange?: (count: number) => void;
}

interface CommentNode extends PostCommentRecord {
  replies: CommentNode[];
}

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

function buildCommentTree(flat: PostCommentRecord[]): CommentNode[] {
  const map = new Map<string, CommentNode>();
  for (const item of flat) {
    map.set(item.id, { ...item, replies: [] });
  }
  const roots: CommentNode[] = [];
  for (const node of map.values()) {
    if (node.parent_comment_id && map.has(node.parent_comment_id)) {
      map.get(node.parent_comment_id)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

const VOTED_STORAGE_KEY = "learnsikhi_comment_votes_v1";

export function ThreadedComments({
  postId,
  onCountChange,
}: ThreadedCommentsProps) {
  const { user } = useAuth();
  const { openProfileCard } = useSangatSocial();
  const [comments, setComments] = useState<PostCommentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const hasMoreRef = useRef(false);
  hasMoreRef.current = nextCursor !== null;
  const [newBody, setNewBody] = useState("");
  const [guestName, setGuestName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [votedIds, setVotedIds] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [avatarMap, setAvatarMap] = useState<Record<string, ResolvedAvatarInfo>>({});

  const defaultAuthorName = useMemo(() => {
    if (user?.email) return user.email.split("@")[0];
    return guestName.trim() || "Sangat Member";
  }, [user, guestName]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VOTED_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") setVotedIds(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);

    void fetch(`/api/post-comments?postId=${encodeURIComponent(postId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.ok || !Array.isArray(data.comments)) return;
        setComments(data.comments);
        setNextCursor(typeof data.nextCursor === "string" ? data.nextCursor : null);
        // Only report a total when every comment is loaded; a partial page
        // would understate the count.
        if (!data.nextCursor) onCountChangeRef.current?.(data.comments.length);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [postId]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/post-comments?postId=${encodeURIComponent(postId)}&cursor=${encodeURIComponent(nextCursor)}`,
        { cache: "no-store" }
      );
      const data = res.ok ? await res.json() : null;
      if (!data?.ok || !Array.isArray(data.comments)) return;
      const more = data.comments as PostCommentRecord[];
      setComments((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        const added = more.filter((c) => !seen.has(c.id));
        const merged = [...prev, ...added];
        // A page can be entirely hidden comments (no new items) yet still have
        // more behind it, so advance on the cursor itself; stop only when it
        // stops moving.
        const next =
          typeof data.nextCursor === "string" && data.nextCursor !== nextCursor
            ? data.nextCursor
            : null;
        setNextCursor(next);
        if (!next) onCountChangeRef.current?.(merged.length);
        return merged;
      });
    } catch {
      // keep the button so the reader can retry
    } finally {
      setLoadingMore(false);
    }
  };

  const handlePostComment = async (parentId: string | null) => {
    const text = (parentId ? replyBody : newBody).trim();
    if (text.length < 2) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      try {
        const idToken = await getFirebaseAuth()?.currentUser?.getIdToken();
        if (idToken) headers.Authorization = `Bearer ${idToken}`;
      } catch {
        // Fallback to HTTP-only session cookie
      }

      const res = await fetch("/api/post-comments", {
        method: "POST",
        headers,
        body: JSON.stringify({
          postId,
          parentCommentId: parentId,
          authorId: user?.id || null,
          authorName: defaultAuthorName,
          body: text,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.comment) {
        throw new Error(data?.error || "Could not post comment.");
      }
      setComments((prev) => {
        const next = [...prev, data.comment];
        if (!hasMoreRef.current) onCountChange?.(next.length);
        return next;
      });

      // Non-blocking debate-friendly AI moderation check for comments
      void checkContentWithAiModeration({
        title: `Comment on post ${postId}`,
        text,
        targetType: "comment",
        targetId: data.comment.id,
        authorUid: user?.id || null,
        authorName: defaultAuthorName,
        autoQueue: true,
      });

      if (parentId) {
        setReplyBody("");
        setReplyingTo(null);
      } else {
        setNewBody("");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not post comment.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleUpvote = async (commentId: string) => {
    const alreadyVoted = Boolean(votedIds[commentId]);
    const delta = alreadyVoted ? -1 : 1;

    setComments((prev) =>
      prev.map((c) =>
        c.id === commentId
          ? { ...c, upvotes: Math.max(0, (c.upvotes || 0) + delta) }
          : c
      )
    );
    const nextVoted = { ...votedIds, [commentId]: !alreadyVoted };
    setVotedIds(nextVoted);
    try {
      window.localStorage.setItem(VOTED_STORAGE_KEY, JSON.stringify(nextVoted));
    } catch {
      // ignore storage errors
    }

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      try {
        const idToken = await getFirebaseAuth()?.currentUser?.getIdToken();
        if (idToken) headers.Authorization = `Bearer ${idToken}`;
      } catch {
        // Fallback to cookie
      }
      await fetch("/api/post-comments", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ commentId, postId, delta }),
      });
    } catch {
      // optimistic UI already applied
    }
  };

  const handleSaveEdit = async (commentId: string) => {
    const trimmed = editBody.trim();
    if (trimmed.length < 2) return;

    setSavingEdit(true);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      try {
        const idToken = await getFirebaseAuth()?.currentUser?.getIdToken();
        if (idToken) headers.Authorization = `Bearer ${idToken}`;
      } catch {
        // Fallback to session cookie
      }

      const res = await fetch("/api/post-comments", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ commentId, postId, body: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.comment) {
        throw new Error(data?.error || "Could not update comment.");
      }

      const updated = data.comment as PostCommentRecord;
      setComments((prev) =>
        prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c))
      );
      setEditingId(null);
      setEditBody("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not update comment."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const tree = useMemo(() => buildCommentTree(comments), [comments]);

  useEffect(() => {
    const uids = comments.map((c) => c.author_id).filter(Boolean);
    if (uids.length === 0) return;
    let active = true;
    void resolveUserAvatarMap(uids, Boolean(user?.id)).then((map) => {
      if (active && Object.keys(map).length > 0) {
        setAvatarMap((prev) => ({ ...prev, ...map }));
      }
    });
    return () => {
      active = false;
    };
  }, [comments, user?.id]);

  const renderNode = (node: CommentNode, depth = 0) => {
    const isVoted = Boolean(votedIds[node.id]);
    const isReplying = replyingTo === node.id;
    const avatarInfo = node.author_id ? avatarMap[node.author_id] : undefined;

    return (
      <div
        key={node.id}
        style={
          depth > 0
            ? { borderColor: "var(--border-subtle)" }
            : undefined
        }
        className={
          depth > 0
            ? "ml-4 sm:ml-6 pl-4 sm:pl-5 border-l transition-colors duration-150 space-y-3"
            : "space-y-3"
        }
      >
        <div
          style={{
            backgroundColor: depth === 0 ? "var(--bg-surface)" : "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-xl border p-3.5 sm:p-4 space-y-2.5 transition-colors duration-150 min-w-0 max-w-full"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() =>
                  openProfileCard({
                    uid: node.author_id || null,
                    displayName: node.author_name,
                    avatarPreset: avatarInfo?.avatarPreset || "khanda-crest",
                    customAvatarUrl: avatarInfo?.avatarUrl || null,
                  })
                }
                className="flex items-center gap-2 min-w-0 text-left group"
              >
                <SikhHeritageAvatar
                  preset={avatarInfo?.avatarPreset || "khanda-crest"}
                  customDataUrl={avatarInfo?.avatarUrl || null}
                  size="sm"
                  className="!w-6 !h-6 !rounded-full !border"
                />
                <span className="font-semibold truncate group-hover:text-gold group-hover:underline transition-colors">
                  {node.author_name}
                </span>
              </button>
              <span
                style={{ color: "var(--theme-text-muted)" }}
                className="text-[11px] shrink-0"
              >
                · {formatRelativeTime(node.created_at)}
              </span>
              {node.edited_at && (
                <span
                  title={new Date(node.edited_at).toLocaleString()}
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-[10px] font-medium shrink-0"
                >
                  · Edited
                </span>
              )}
            </div>
          </div>

          {editingId === node.id ? (
            <div className="space-y-2.5 pt-1">
              <textarea
                rows={3}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-lg border px-3 py-2 text-sm leading-[1.65] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => {
                    setEditingId(null);
                    setEditBody("");
                  }}
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingEdit || editBody.trim().length < 2}
                  onClick={() => void handleSaveEdit(node.id)}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {savingEdit ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-sm sm:text-[15px] leading-[1.65] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {node.body}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 pt-1">
            <button
              type="button"
              onClick={() => void handleToggleUpvote(node.id)}
              style={
                isVoted
                  ? {
                      borderColor: "var(--accent-primary)",
                      color: "var(--accent-text)",
                      backgroundColor: "var(--bg-tertiary)",
                    }
                  : {
                      borderColor: "var(--border-subtle)",
                      color: "var(--theme-text-muted)",
                    }
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors duration-150 hover:border-[var(--accent-primary)]"
            >
              <ArrowBigUp className="w-3.5 h-3.5" />
              Helpful · {node.upvotes || 0}
            </button>

            {depth < 4 && (
              <button
                type="button"
                onClick={() => {
                  setReplyingTo(isReplying ? null : node.id);
                  setReplyBody("");
                }}
                style={{ color: "var(--theme-text-muted)" }}
                className="inline-flex items-center gap-1 text-xs font-medium hover:text-[var(--text-primary)] transition-colors duration-150"
              >
                <CornerDownRight className="w-3.5 h-3.5" />
                {isReplying ? "Cancel" : "Reply"}
              </button>
            )}

            {user?.id && node.author_id && user.id === node.author_id && (
              <button
                type="button"
                onClick={() => {
                  if (editingId === node.id) {
                    setEditingId(null);
                    setEditBody("");
                  } else {
                    setEditingId(node.id);
                    setEditBody(node.body);
                  }
                }}
                style={{ color: "var(--accent-text, var(--accent-primary))" }}
                className="inline-flex items-center gap-1 text-xs font-medium hover:underline transition-colors duration-150"
              >
                <Pencil className="w-3 h-3" />
                {editingId === node.id ? "Cancel Edit" : "Edit"}
              </button>
            )}

            <ReportContentButton
              targetType="comment"
              targetId={node.id}
              targetTitle={`Comment by ${node.author_name}`}
              contentExcerpt={node.body}
              targetAuthorUid={node.author_id}
              targetAuthorName={node.author_name}
              compact
            />
          </div>

          {isReplying && (
            <div className="pt-2 space-y-2.5">
              <textarea
                rows={2}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={`Reply to ${node.author_name}…`}
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  style={{ borderColor: "var(--border-subtle)" }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting || replyBody.trim().length < 2}
                  onClick={() => void handlePostComment(node.id)}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  Reply
                </button>
              </div>
            </div>
          )}
        </div>

        {node.replies.length > 0 && (
          <div className="space-y-3 pt-1">
            {node.replies.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      data-cms-locked="members"
      aria-label="Discussion and threaded comments"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
      className="rounded-2xl border p-6 sm:p-8 space-y-6"
    >
      <div
        className="flex items-center justify-between gap-3 border-b pb-4"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2">
          <MessageSquare
            className="w-4 h-4"
            style={{ color: "var(--accent-text)" }}
          />
          <h3 className="font-serif text-lg sm:text-xl font-bold">
            Discussion &amp; Vichaar
          </h3>
        </div>
        <span
          style={{ color: "var(--theme-text-muted)" }}
          className="text-xs font-medium"
        >
          {comments.length} {comments.length === 1 ? "comment" : "comments"}
        </span>
      </div>

      {/* Top-level Comment Composer */}
      <div className="space-y-3">
        {!user && (
          <input
            type="text"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            placeholder="Your name (optional, defaults to Sangat Member)"
            style={{
              backgroundColor: "var(--bg-tertiary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            className="w-full sm:max-w-xs rounded-lg border px-3 py-2 text-sm focus:outline-none"
          />
        )}

        <textarea
          rows={3}
          value={newBody}
          onChange={(e) => setNewBody(e.target.value)}
          placeholder="Add a reflection, source citation, or question…"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          className="w-full rounded-xl border px-3.5 py-3 text-sm sm:text-base focus:outline-none"
        />

        {errorMsg && (
          <p className="text-xs font-medium text-red-500">{errorMsg}</p>
        )}

        <div className="flex items-center justify-between gap-3">
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs"
          >
            Commenting as <strong className="font-medium">{defaultAuthorName}</strong>
          </p>
          <button
            type="button"
            disabled={submitting || newBody.trim().length < 2}
            onClick={() => void handlePostComment(null)}
            style={{
              backgroundColor: "var(--accent-primary)",
              color: "var(--cta-text)",
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold disabled:opacity-50 transition-opacity duration-150"
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? "Posting…" : "Post Comment"}
          </button>
        </div>
      </div>

      {/* Threaded Comments List */}
      <div className="space-y-4 pt-2">
        {loading ? (
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-sm py-3"
          >
            Loading discussion…
          </p>
        ) : tree.length === 0 ? (
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-sm py-3"
          >
            No comments yet. Start the discussion above.
          </p>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
        {!loading && nextCursor && (
          <button
            type="button"
            onClick={() => void handleLoadMore()}
            disabled={loadingMore}
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--theme-text)",
            }}
            className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            {loadingMore ? "Loading…" : "Load more comments"}
          </button>
        )}
      </div>
    </section>
  );
}
