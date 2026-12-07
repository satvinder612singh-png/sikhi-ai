"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calendar,
  CheckCircle2,
  Compass,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Heart,
  History,
  LayoutGrid,
  Lock,
  Music,
  Plus,
  RotateCcw,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import {
  CmsMagneticCard,
  CmsSection,
  CmsText,
} from "@/components/cms/editable-text";
import { useAuth } from "@/components/auth-provider";
import { getFreshAuthHeaders } from "@/lib/admin-command";
import {
  DASHBOARD_WIDGET_META,
  DEFAULT_WIDGET_ORDER,
  createDefaultUserWorkspace,
  type FollowedResearcherItem,
  type GurbaniBookmarkItem,
  type KirtanPlaylistItem,
  type PersonalNoteItem,
  type SavedItemKind,
  type SavedWorkspaceItem,
  type UserWorkspaceRecord,
  type WorkspaceWidgetId,
} from "@/lib/user-workspace";
import type { ResearchCollection } from "@/lib/research-studio";

type WorkspaceTab =
  | "dashboard"
  | "saved"
  | "kirtan"
  | "notes"
  | "collections"
  | "privacy";

interface PublicKirtanTrack {
  id: string;
  title: string;
  ragi: string;
  raagName?: string | null;
  peharLabel?: string | null;
}

interface PublicResearcherHit {
  id: string;
  title: string;
  subtitle?: string;
  href: string;
  author?: string;
}

const FOUNDATIONS_STUDY_TOPICS = [
  { id: "mool_mantar", label: "Mool Mantar & Ik Onkar" },
  { id: "ten_gurus", label: "Chronology of the Ten Gurus" },
  { id: "sggs_compilation", label: "Sri Guru Granth Sahib Ji (Adi Bir & Damdami Bir)" },
  { id: "panj_kakaar", label: "Panj Kakaar & Khalsa Rehat" },
  { id: "ardas_tradition", label: "Ardas & Sikh Historical Remembrance" },
  { id: "matriarchs_seva", label: "Sikh Matriarchs & Early Panthic Leadership" },
];

export function PersonalWorkspaceClient() {
  const { user, authReady } = useAuth();
  return <WorkspaceForAccount key={authReady ? user?.id || "guest" : "loading"} />;
}

function WorkspaceForAccount() {
  const { user, authReady } = useAuth();
  const [workspace, setWorkspace] = useState<UserWorkspaceRecord>(() =>
    createDefaultUserWorkspace("")
  );
  const [collections, setCollections] = useState<ResearchCollection[]>([]);
  const [kirtanTracks, setKirtanTracks] = useState<PublicKirtanTrack[]>([]);
  const [suggestedResearchers, setSuggestedResearchers] = useState<PublicResearcherHit[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("dashboard");
  const [showCustomisePanel, setShowCustomisePanel] = useState(false);

  // Forms: Gurbani bookmark
  const [bmAng, setBmAng] = useState("473");
  const [bmLabel, setBmLabel] = useState("");
  const [bmNote, setBmNote] = useState("");
  const [bmFolder, setBmFolder] = useState("Nitnem & Study");
  const [bmTags, setBmTags] = useState("SGGS, Shabad");

  // Forms: Saved Item
  const [savedKind, setSavedKind] = useState<SavedItemKind>("article");
  const [savedTitle, setSavedTitle] = useState("");
  const [savedHref, setSavedHref] = useState("/explore");
  const [savedFolder, setSavedFolder] = useState("Reading List");
  const [savedTags, setSavedTags] = useState("Research");

  // Forms: Personal Note
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [noteHref, setNoteHref] = useState("");
  const [noteFolder, setNoteFolder] = useState("Personal Study");
  const [noteTags, setNoteTags] = useState("reflection");
  const [noteFilter, setNoteFilter] = useState("");

  // Forms: Kirtan Playlist
  const [playlistTitle, setPlaylistTitle] = useState("");
  const [playlistDesc, setPlaylistDesc] = useState("");
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>("");

  // Forms: Followed researcher quick add
  const [customResearcherName, setCustomResearcherName] = useState("");
  const [customResearcherUid, setCustomResearcherUid] = useState("");

  // Forms: Collection quick create (via /api/research/collections)
  const [colTitle, setColTitle] = useState("");
  const [colDesc, setColDesc] = useState("");
  const [colVis, setColVis] = useState<"private" | "public">("private");

  // Privacy confirmation
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  // Goals note local draft
  const [goalsDraft, setGoalsDraft] = useState("");
  const [lastAngDraft, setLastAngDraft] = useState("");

  const notify = useCallback((msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const headers = await getFreshAuthHeaders();
      const [wsRes, colRes, kirtanRes, searchRes] = await Promise.all([
        fetch("/api/workspace", { headers, cache: "no-store" }),
        fetch("/api/research/collections?scope=mine&limit=50", {
          headers,
          cache: "no-store",
        }),
        fetch("/api/kirtan-list", { cache: "no-store" }).catch(() => null),
        fetch("/api/search", { cache: "no-store" }).catch(() => null),
      ]);

      if (wsRes.ok) {
        const data = await wsRes.json();
        if (data?.workspace) {
          setWorkspace(data.workspace as UserWorkspaceRecord);
          setGoalsDraft(data.workspace.learning_progress?.goals_note || "");
          setLastAngDraft(
            data.workspace.learning_progress?.last_ang_read
              ? String(data.workspace.learning_progress.last_ang_read)
              : ""
          );
        }
      } else {
        const errJson = await wsRes.json().catch(() => ({}));
        setErrorMessage(errJson.error || "Unable to load personal workspace.");
      }

      if (colRes.ok) {
        const colData = await colRes.json();
        setCollections(Array.isArray(colData?.collections) ? colData.collections : []);
      }

      if (kirtanRes && kirtanRes.ok) {
        const kData = await kirtanRes.json();
        const tracks = Array.isArray(kData?.tracks) ? kData.tracks : [];
        setKirtanTracks(tracks.slice(0, 60));
      }

      if (searchRes && searchRes.ok) {
        const sData = await searchRes.json();
        const items = Array.isArray(sData?.items) ? sData.items : [];
        setSuggestedResearchers(
          items
            .filter((item: { category?: string }) => item.category === "researchers")
            .slice(0, 12)
        );
      }
    } catch {
      setErrorMessage("Network error while loading your personal workspace.");
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!authReady) return;
    void loadWorkspaceData();
  }, [authReady, loadWorkspaceData]);

  const patchWorkspace = useCallback(
    async (patch: Partial<Omit<UserWorkspaceRecord, "learning_progress">> & {
      learning_progress?: Partial<UserWorkspaceRecord["learning_progress"]>;
      topic_operation?: { scope: "pathways"; action: "add" | "remove"; topics: string[] };
    }, feedback?: string) => {
      if (!user?.id) return null;
      setSaving(true);
      setErrorMessage(null);
      try {
        const headers = await getFreshAuthHeaders();
        const res = await fetch("/api/workspace", {
          method: "PATCH",
          headers: {
            ...headers,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(patch),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorMessage(data.error || "Could not save workspace changes.");
          return null;
        }
        if (data?.workspace) {
          const next = data.workspace as UserWorkspaceRecord;
          setWorkspace(next);
          if (typeof window !== "undefined") {
            const pauseKey = `learnsikhi_pause_search_${user.id}`;
            window.localStorage.setItem(
              pauseKey,
              next.privacy.record_search_history ? "0" : "1"
            );
          }
          if (feedback) notify(feedback);
          return next;
        }
        return null;
      } catch {
        setErrorMessage("Network error while saving workspace changes.");
        return null;
      } finally {
        setSaving(false);
      }
    },
    [user?.id, notify]
  );

  // Dashboard widget reordering & visibility
  const moveWidget = (widgetId: WorkspaceWidgetId, dir: -1 | 1) => {
    const order = [...workspace.dashboard_layout.widget_order];
    const idx = order.indexOf(widgetId);
    if (idx === -1) return;
    const target = idx + dir;
    if (target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    void patchWorkspace(
      {
        dashboard_layout: {
          ...workspace.dashboard_layout,
          widget_order: order,
        },
      },
      "Updated widget order."
    );
  };

  const toggleWidgetVisibility = (widgetId: WorkspaceWidgetId) => {
    const hidden = new Set(workspace.dashboard_layout.hidden_widgets);
    if (hidden.has(widgetId)) {
      hidden.delete(widgetId);
    } else {
      hidden.add(widgetId);
    }
    void patchWorkspace(
      {
        dashboard_layout: {
          ...workspace.dashboard_layout,
          hidden_widgets: Array.from(hidden),
        },
      },
      "Updated widget visibility."
    );
  };

  const resetDashboardLayout = () => {
    void patchWorkspace(
      {
        dashboard_layout: {
          widget_order: [...DEFAULT_WIDGET_ORDER],
          hidden_widgets: [],
          compact_mode: false,
        },
      },
      "Dashboard layout reset to defaults."
    );
  };

  // Gurbani Bookmarks
  const handleAddBookmark = async (e: React.FormEvent) => {
    e.preventDefault();
    const angNum = Number(bmAng);
    if (!Number.isInteger(angNum) || angNum < 1 || angNum > 1430) {
      setErrorMessage("Please enter a valid Sri Guru Granth Sahib Ji Ang between 1 and 1430.");
      return;
    }
    const newItem: GurbaniBookmarkItem = {
      id: `ang-${angNum}-${Date.now()}`,
      ang: angNum,
      label: bmLabel.trim() || `Sri Guru Granth Sahib Ji — Ang ${angNum}`,
      note: bmNote.trim() || undefined,
      folder: bmFolder.trim() || "General",
      tags: bmTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 6),
      created_at: new Date().toISOString(),
    };
    const res = await patchWorkspace(
      {
        gurbani_bookmarks: [newItem, ...workspace.gurbani_bookmarks],
      },
      `Bookmarked Ang ${angNum}.`
    );
    if (res) {
      setBmLabel("");
      setBmNote("");
    }
  };

  const handleRemoveBookmark = (id: string) => {
    void patchWorkspace(
      {
        gurbani_bookmarks: workspace.gurbani_bookmarks.filter((b) => b.id !== id),
      },
      "Removed Gurbani bookmark."
    );
  };

  // Saved Items (Articles, History, Events, Resources)
  const handleAddSavedItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!savedTitle.trim()) {
      setErrorMessage("Enter a title for the saved item.");
      return;
    }
    const newItem: SavedWorkspaceItem = {
      id: `saved-${Date.now()}`,
      kind: savedKind,
      title: savedTitle.trim(),
      href: savedHref.trim() || "/",
      folder: savedFolder.trim() || "Reading List",
      tags: savedTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 6),
      saved_at: new Date().toISOString(),
    };
    const res = await patchWorkspace(
      {
        saved_items: [newItem, ...workspace.saved_items],
      },
      `Saved "${newItem.title}".`
    );
    if (res) {
      setSavedTitle("");
    }
  };

  const handleRemoveSavedItem = (id: string) => {
    void patchWorkspace(
      {
        saved_items: workspace.saved_items.filter((i) => i.id !== id),
      },
      "Removed saved item."
    );
  };

  // Followed Researchers
  const toggleFollowResearcher = (item: {
    uid: string;
    name: string;
    tagline?: string;
  }) => {
    const exists = workspace.followed_researchers.some((r) => r.uid === item.uid);
    const nextList: FollowedResearcherItem[] = exists
      ? workspace.followed_researchers.filter((r) => r.uid !== item.uid)
      : [
          {
            uid: item.uid,
            name: item.name,
            tagline: item.tagline,
            followed_at: new Date().toISOString(),
          },
          ...workspace.followed_researchers,
        ];
    void patchWorkspace(
      { followed_researchers: nextList },
      exists ? `Unfollowed ${item.name}.` : `Following ${item.name}.`
    );
  };

  const handleCustomFollowResearcher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customResearcherName.trim()) return;
    const uid =
      customResearcherUid.trim() ||
      `researcher-${customResearcherName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    toggleFollowResearcher({
      uid,
      name: customResearcherName.trim(),
    });
    setCustomResearcherName("");
    setCustomResearcherUid("");
  };

  // Kirtan playlists & favourites
  const toggleFavKirtan = (trackId: string) => {
    const exists = workspace.favourite_kirtan_ids.includes(trackId);
    const next = exists
      ? workspace.favourite_kirtan_ids.filter((id) => id !== trackId)
      : [trackId, ...workspace.favourite_kirtan_ids];
    void patchWorkspace(
      { favourite_kirtan_ids: next },
      exists ? "Removed from favourite Kirtan." : "Added to favourite Kirtan."
    );
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistTitle.trim()) return;
    const newPl: KirtanPlaylistItem = {
      id: `pl-${Date.now()}`,
      title: playlistTitle.trim(),
      description: playlistDesc.trim(),
      track_ids: [],
      updated_at: new Date().toISOString(),
    };
    const res = await patchWorkspace(
      { kirtan_playlists: [newPl, ...workspace.kirtan_playlists] },
      `Created playlist "${newPl.title}".`
    );
    if (res) {
      setPlaylistTitle("");
      setPlaylistDesc("");
      setSelectedPlaylistId(newPl.id);
    }
  };

  const toggleTrackInPlaylist = (playlistId: string, trackId: string) => {
    const next = workspace.kirtan_playlists.map((pl) => {
      if (pl.id !== playlistId) return pl;
      const has = pl.track_ids.includes(trackId);
      return {
        ...pl,
        track_ids: has
          ? pl.track_ids.filter((id) => id !== trackId)
          : [...pl.track_ids, trackId],
        updated_at: new Date().toISOString(),
      };
    });
    void patchWorkspace({ kirtan_playlists: next }, "Updated playlist tracks.");
  };

  const handleDeletePlaylist = (playlistId: string) => {
    void patchWorkspace(
      {
        kirtan_playlists: workspace.kirtan_playlists.filter(
          (pl) => pl.id !== playlistId
        ),
      },
      "Deleted playlist."
    );
  };

  // Personal Notes (Private by default)
  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) {
      setErrorMessage("Enter a title or body for your note.");
      return;
    }
    const newNote: PersonalNoteItem = {
      id: `note-${Date.now()}`,
      title: noteTitle.trim() || "Study Note",
      body: noteBody.trim(),
      target_href: noteHref.trim() || undefined,
      folder: noteFolder.trim() || "Personal Study",
      tags: noteTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 6),
      is_private: true,
      updated_at: new Date().toISOString(),
    };
    const res = await patchWorkspace(
      { personal_notes: [newNote, ...workspace.personal_notes] },
      "Saved private personal note."
    );
    if (res) {
      setNoteTitle("");
      setNoteBody("");
      setNoteHref("");
    }
  };

  const handleDeleteNote = (id: string) => {
    void patchWorkspace(
      {
        personal_notes: workspace.personal_notes.filter((n) => n.id !== id),
      },
      "Deleted personal note."
    );
  };

  // Collections bridge (/api/research/collections)
  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!colTitle.trim()) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/research/collections", {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: colTitle.trim(),
          description: colDesc.trim(),
          visibility: colVis,
          folders: ["General"],
          tags: ["personal-workspace"],
          items: [],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(data.error || "Could not create collection.");
        return;
      }
      if (data?.collection) {
        setCollections((prev) => [data.collection as ResearchCollection, ...prev]);
        setColTitle("");
        setColDesc("");
        notify(`Created ${colVis} collection "${data.collection.title}".`);
      }
    } catch {
      setErrorMessage("Network error while creating collection.");
    } finally {
      setSaving(false);
    }
  };

  // Learning Progress handlers
  const toggleStudyTopic = (topicId: string) => {
    void patchWorkspace(
      {
        topic_operation: {
          scope: "pathways",
          action: workspace.learning_progress.completed_topics.includes(topicId) ? "remove" : "add",
          topics: [topicId],
        },
      },
      "Updated learning milestones."
    );
  };

  const handleSaveLearningGoals = (e: React.FormEvent) => {
    e.preventDefault();
    const angNum = Number(lastAngDraft);
    void patchWorkspace(
      {
        learning_progress: {
          goals_note: goalsDraft,
          ...(Number.isInteger(angNum) && angNum >= 1 && angNum <= 1430
            ? { last_ang_read: angNum }
            : {}),
        },
      },
      "Saved study goals and Ang progress."
    );
  };

  // Privacy & Data Export / Clear / Delete
  const handleClearReadingHistory = async () => {
    if (!user?.id) return;
    setSaving(true);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/workspace?scope=history", {
        method: "DELETE",
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.workspace) {
        setWorkspace(data.workspace as UserWorkspaceRecord);
        notify("Cleared server-side reading history.");
      } else {
        setErrorMessage(data.error || "Could not clear reading history.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleClearSearchHistory = () => {
    if (!user?.id || typeof window === "undefined") return;
    window.localStorage.removeItem(`learnsikhi_recent_searches_${user.id}`);
    notify("Cleared browser search history for your account.");
  };

  const handleExportData = () => {
    if (!user?.id || typeof window === "undefined") return;
    let recentSearches: string[] = [];
    try {
      const raw = window.localStorage.getItem(`learnsikhi_recent_searches_${user.id}`);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) recentSearches = parsed.map(String);
    } catch {
      recentSearches = [];
    }
    const payload = {
      exported_at: new Date().toISOString(),
      account_uid: user.id,
      workspace,
      collections,
      recent_searches: recentSearches,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `learnsikhi-personal-workspace-${user.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Exported personal workspace JSON.");
  };

  const handleDeleteWorkspaceAll = async () => {
    if (!user?.id) return;
    setSaving(true);
    try {
      const headers = await getFreshAuthHeaders();
      const res = await fetch("/api/workspace?scope=all", {
        method: "DELETE",
        headers,
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.workspace) {
        setWorkspace(data.workspace as UserWorkspaceRecord);
        setConfirmDeleteAll(false);
        setGoalsDraft("");
        setLastAngDraft("");
        notify("Deleted your personal workspace document cleanly.");
      } else {
        setErrorMessage(data.error || "Could not delete personal workspace.");
      }
    } finally {
      setSaving(false);
    }
  };

  const filteredNotes = useMemo(() => {
    const q = noteFilter.trim().toLowerCase();
    if (!q) return workspace.personal_notes;
    return workspace.personal_notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.folder.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [workspace.personal_notes, noteFilter]);

  const savedEvents = useMemo(
    () => workspace.saved_items.filter((i) => i.kind === "event"),
    [workspace.saved_items]
  );

  const trackMap = useMemo(() => {
    const map = new Map<string, PublicKirtanTrack>();
    for (const tr of kirtanTracks) map.set(tr.id, tr);
    return map;
  }, [kirtanTracks]);

  const hiddenSet = useMemo(
    () => new Set(workspace.dashboard_layout.hidden_widgets),
    [workspace.dashboard_layout.hidden_widgets]
  );

  const visibleWidgets = useMemo(
    () =>
      workspace.dashboard_layout.widget_order.filter(
        (id) => !hiddenSet.has(id)
      ),
    [workspace.dashboard_layout.widget_order, hiddenSet]
  );

  const renderWidget = (widgetId: WorkspaceWidgetId) => {
    const meta = DASHBOARD_WIDGET_META.find((m) => m.id === widgetId);
    if (!meta) return null;
    const isWide = meta.defaultSpan === "wide";
    const spanClass = isWide ? "md:col-span-2" : "";
    const padClass = workspace.dashboard_layout.compact_mode ? "p-3.5" : "p-5";

    return (
      <CmsMagneticCard
        key={widgetId}
        className={`rounded-2xl border transition-colors ${spanClass} ${padClass}`}
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="font-serif text-base font-bold text-[var(--text-primary)]">
              {meta.title}
            </h3>
            <p className="text-xs text-[var(--theme-text-muted)]">{meta.description}</p>
          </div>
          {showCustomisePanel && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label={`Move ${meta.title} up`}
                onClick={() => moveWidget(widgetId, -1)}
                className="rounded-lg border p-1 hover:border-[#C59B27]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Move ${meta.title} down`}
                onClick={() => moveWidget(widgetId, 1)}
                className="rounded-lg border p-1 hover:border-[#C59B27]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={`Hide ${meta.title}`}
                onClick={() => toggleWidgetVisibility(widgetId)}
                className="rounded-lg border p-1 hover:border-[#C59B27]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {widgetId === "continue_reading" && (
          <div className="space-y-2">
            {workspace.reading_history.length === 0 ? (
              <div className="rounded-xl border border-dashed p-3 text-xs text-[var(--theme-text-muted)]" style={{ borderColor: "var(--border-subtle)" }}>
                No recent reading entries yet. Open any Ang in the{" "}
                <Link href="/granths" className="underline text-[#C59B27]">
                  Granth Reader
                </Link>{" "}
                or bookmark items from Search (`Ctrl+K`).
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {workspace.reading_history.slice(0, 4).map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs hover:border-[#C59B27]"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <span className="truncate font-medium">{item.title}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {widgetId === "recently_saved" && (
          <div className="space-y-2">
            {workspace.saved_items.length === 0 ? (
              <button
                type="button"
                onClick={() => setActiveTab("saved")}
                className="w-full rounded-xl border border-dashed p-3 text-left text-xs text-[var(--theme-text-muted)] hover:border-[#C59B27]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Save articles, historical resources, and Q&amp;A threads in the Bookmarks &amp; Saved tab.
              </button>
            ) : (
              workspace.saved_items.slice(0, 4).map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs hover:border-[#C59B27]"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{item.title}</div>
                    <div className="text-[11px] opacity-70">
                      {item.kind} · {item.folder}
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                </Link>
              ))
            )}
          </div>
        )}

        {widgetId === "favourite_kirtan" && (
          <div className="space-y-2">
            <div className="text-xs text-[var(--theme-text-muted)]">
              {workspace.favourite_kirtan_ids.length} favourite track(s) ·{" "}
              {workspace.kirtan_playlists.length} playlist(s)
            </div>
            {workspace.kirtan_playlists.slice(0, 3).map((pl) => (
              <div
                key={pl.id}
                className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-tertiary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="font-semibold truncate">{pl.title}</span>
                <span className="opacity-70">{pl.track_ids.length} tracks</span>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setActiveTab("kirtan")}
              className="text-xs font-semibold text-[#C59B27] hover:underline"
            >
              Manage Kirtan playlists →
            </button>
          </div>
        )}

        {widgetId === "learning_progress" && (() => {
          const foundationIds = new Set(FOUNDATIONS_STUDY_TOPICS.map((t) => t.id));
          const completedFoundationsCount =
            workspace.learning_progress.completed_topics.filter((id) =>
              foundationIds.has(id)
            ).length;
          const gurmukhiPractisedIds =
            workspace.learning_progress.completed_topics.filter((id) =>
              id.startsWith("gurmukhi:")
            );
          return (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Completed Foundations:{" "}
                <strong>
                  {completedFoundationsCount} /{" "}
                  {FOUNDATIONS_STUDY_TOPICS.length}
                </strong>
              </span>
              {workspace.learning_progress.last_ang_read && (
                <Link
                  href={`/granths?ang=${workspace.learning_progress.last_ang_read}`}
                  className="text-[#C59B27] font-semibold hover:underline"
                >
                  Ang {workspace.learning_progress.last_ang_read}
                </Link>
              )}
            </div>
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span>
                Gurmukhi Academy:{" "}
                <strong>{gurmukhiPractisedIds.length} / 41</strong> letters practised
              </span>
              <Link
                href="/gurmukhi"
                className="text-[#C59B27] font-semibold hover:underline"
              >
                Open Academy →
              </Link>
            </div>
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span>
                Saved Gurbani Words:{" "}
                <strong>{workspace.saved_vocabulary?.length || 0}</strong> terms ·{" "}
                {workspace.nitnem_prefs?.last_position
                  ? `${workspace.nitnem_prefs.last_position.bani_title} §${workspace.nitnem_prefs.last_position.section_index}`
                  : "Nitnem ready"}
              </span>
              <div className="flex items-center gap-3">
                <Link
                  href="/dictionary"
                  className="text-[#C59B27] font-semibold hover:underline"
                >
                  Dictionary →
                </Link>
                <Link
                  href="/nitnem"
                  className="text-[#C59B27] font-semibold hover:underline"
                >
                  Nitnem →
                </Link>
              </div>
            </div>
            <div className="grid gap-1.5">
              {FOUNDATIONS_STUDY_TOPICS.slice(0, 4).map((t) => {
                const done =
                  workspace.learning_progress.completed_topics.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleStudyTopic(t.id)}
                    className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[#C59B27]"
                    style={{
                      backgroundColor: done ? "var(--bg-tertiary)" : "transparent",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        done ? "text-emerald-500" : "opacity-35"
                      }`}
                    />
                    <span className={done ? "line-through opacity-75" : ""}>
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          );
        })()}

        {widgetId === "upcoming_events" && (
          <div className="space-y-2">
            {savedEvents.length === 0 ? (
              <p className="text-xs text-[var(--theme-text-muted)]">
                No saved Samagams yet. Save events in{" "}
                <Link href="/news" className="underline text-[#C59B27]">
                  News &amp; Samagams
                </Link>{" "}
                or add an event in Bookmarks.
              </p>
            ) : (
              savedEvents.slice(0, 4).map((ev) => (
                <Link
                  key={ev.id}
                  href={ev.href}
                  className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs hover:border-[#C59B27]"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span className="truncate font-medium">{ev.title}</span>
                  <Calendar className="w-3.5 h-3.5 opacity-60 shrink-0" />
                </Link>
              ))
            )}
          </div>
        )}

        {widgetId === "followed_researchers" && (
          <div className="space-y-2">
            {workspace.followed_researchers.length === 0 ? (
              <p className="text-xs text-[var(--theme-text-muted)]">
                Follow verified scholars and historians in the Bookmarks &amp; Saved tab.
              </p>
            ) : (
              workspace.followed_researchers.slice(0, 4).map((res) => (
                <div
                  key={res.uid}
                  className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span className="font-semibold truncate">{res.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      toggleFollowResearcher({ uid: res.uid, name: res.name })
                    }
                    className="text-[11px] opacity-70 hover:opacity-100"
                  >
                    Unfollow
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {widgetId === "daily_gurbani" && (
          <div className="space-y-2">
            {workspace.gurbani_bookmarks.length === 0 ? (
              <p className="text-xs text-[var(--theme-text-muted)]">
                Bookmark your favourite Sri Guru Granth Sahib Ji Angs (1–1430) for daily Nitnem &amp; Vichar.
              </p>
            ) : (
              workspace.gurbani_bookmarks.slice(0, 4).map((bm) => (
                <Link
                  key={bm.id}
                  href={`/granths?ang=${bm.ang}`}
                  className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs hover:border-[#C59B27]"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#C59B27] mr-1.5">
                      Ang {bm.ang}
                    </span>
                    <span className="truncate">{bm.label}</span>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                </Link>
              ))
            )}
          </div>
        )}

        {widgetId === "personal_notes" && (
          <div className="space-y-2">
            {workspace.personal_notes.length === 0 ? (
              <button
                type="button"
                onClick={() => setActiveTab("notes")}
                className="w-full rounded-xl border border-dashed p-3 text-left text-xs text-[var(--theme-text-muted)] hover:border-[#C59B27]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                Create private personal notes linked to Gurbani Angs, Sikh history, or articles.
              </button>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {workspace.personal_notes.slice(0, 4).map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border p-3 text-xs"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold truncate">{note.title}</span>
                      <Lock className="w-3 h-3 shrink-0 opacity-60" />
                    </div>
                    <p className="line-clamp-2 opacity-80">{note.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CmsMagneticCard>
    );
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        backgroundColor: "var(--bg-primary)",
        color: "var(--text-primary)",
      }}
    >
      <Header solid />

      <main className="flex-1 pt-24 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto space-y-6">
          <CmsSection sectionKey="workspace_hero" label="Personal Workspace Hero" defaultOrder={1}>
            <div
              className="rounded-3xl border p-6 sm:p-8"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider mb-3" style={{ borderColor: "var(--border-subtle)", color: "#C59B27" }}>
                    <Lock className="w-3 h-3" />
                    Private Personal Workspace
                  </div>
                  <h1 className="font-serif text-2xl sm:text-4xl font-bold tracking-tight">
                    <CmsText
                      slotKey="workspace.hero.title"
                      defaultText="Personal Study & Gurbani Workspace"
                      label="Workspace Hero Title"
                      as="span"
                    />
                  </h1>
                  <p className="mt-2 text-sm text-[var(--theme-text-muted)] max-w-2xl">
                    <CmsText
                      slotKey="workspace.hero.subtitle"
                      defaultText="Save Gurbani Ang bookmarks, organise Sikh history readings, curate personal Kirtan playlists, track Foundations learning milestones, and customise your private study dashboard."
                      label="Workspace Hero Subtitle"
                      as="span"
                    />
                  </p>
                </div>

                {user && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowCustomisePanel((v) => !v)}
                      style={{
                        backgroundColor: showCustomisePanel
                          ? "var(--accent-primary)"
                          : "var(--bg-tertiary)",
                        color: showCustomisePanel
                          ? "var(--cta-text)"
                          : "var(--text-primary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Customise Widgets
                    </button>
                    <Link
                      href="/research"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold hover:border-[#C59B27]"
                    >
                      Research Studio <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </CmsSection>

          {!authReady ? (
            <div className="rounded-2xl border p-8 text-center text-sm" style={{ borderColor: "var(--border-subtle)" }}>
              Checking account session…
            </div>
          ) : !user ? (
            <div
              className="rounded-3xl border p-8 text-center space-y-4"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Lock className="w-10 h-10 mx-auto text-[#C59B27]" />
              <h2 className="font-serif text-2xl font-bold">Sign in to access your Personal Workspace</h2>
              <p className="text-sm text-[var(--theme-text-muted)] max-w-md mx-auto">
                Your Gurbani bookmarks, private notes, Kirtan playlists, learning milestones, and dashboard layout are encrypted to your Learn Sikhi account.
              </p>
              <Link
                href="/login"
                style={{
                  backgroundColor: "var(--accent-primary)",
                  color: "var(--cta-text)",
                }}
                className="inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-bold"
              >
                Sign in to Learn Sikhi <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <>
              {(statusMessage || errorMessage) && (
                <div
                  role="status"
                  className="rounded-2xl border px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: errorMessage
                      ? "rgba(220,38,38,0.1)"
                      : "rgba(16,185,129,0.1)",
                    borderColor: errorMessage
                      ? "rgba(220,38,38,0.35)"
                      : "rgba(16,185,129,0.35)",
                  }}
                >
                  <span>{errorMessage || statusMessage}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setStatusMessage(null);
                    }}
                    className="text-xs underline opacity-80"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Navigation Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "dashboard", label: "Dashboard", icon: <LayoutGrid className="w-3.5 h-3.5" /> },
                    {
                      id: "saved",
                      label: `Bookmarks & Saved (${workspace.gurbani_bookmarks.length + workspace.saved_items.length})`,
                      icon: <Bookmark className="w-3.5 h-3.5" />,
                    },
                    {
                      id: "kirtan",
                      label: `Kirtan Playlists (${workspace.kirtan_playlists.length})`,
                      icon: <Music className="w-3.5 h-3.5" />,
                    },
                    {
                      id: "notes",
                      label: `Personal Notes (${workspace.personal_notes.length})`,
                      icon: <StickyNote className="w-3.5 h-3.5" />,
                    },
                    {
                      id: "collections",
                      label: `Collections (${collections.length})`,
                      icon: <FolderOpen className="w-3.5 h-3.5" />,
                    },
                    { id: "privacy", label: "Privacy & Data", icon: <Shield className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      style={
                        active
                          ? {
                              backgroundColor: "var(--text-primary)",
                              color: "var(--bg-primary)",
                              borderColor: "var(--text-primary)",
                            }
                          : {
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-primary)",
                            }
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors"
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {loading ? (
                <div className="rounded-2xl border p-8 text-center text-sm" style={{ borderColor: "var(--border-subtle)" }}>
                  Loading your personal workspace…
                </div>
              ) : (
                <>
                  {/* DASHBOARD TAB */}
                  {activeTab === "dashboard" && (
                    <div className="space-y-6">
                      {showCustomisePanel && (
                        <div
                          className="rounded-2xl border p-5 space-y-4"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h2 className="font-serif text-lg font-bold">
                                Customise Bento Dashboard Widgets
                              </h2>
                              <p className="text-xs text-[var(--theme-text-muted)]">
                                Reorder, hide, show, toggle compact cards, or reset to the default layout.
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void patchWorkspace(
                                    {
                                      dashboard_layout: {
                                        ...workspace.dashboard_layout,
                                        compact_mode:
                                          !workspace.dashboard_layout.compact_mode,
                                      },
                                    },
                                    "Updated card density."
                                  )
                                }
                                className="rounded-xl border px-3 py-1.5 text-xs font-semibold hover:border-[#C59B27]"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                {workspace.dashboard_layout.compact_mode
                                  ? "Standard Cards"
                                  : "Compact Cards"}
                              </button>
                              <button
                                type="button"
                                onClick={resetDashboardLayout}
                                className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold hover:border-[#C59B27]"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reset Layout
                              </button>
                            </div>
                          </div>

                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                            {workspace.dashboard_layout.widget_order.map((wid) => {
                              const meta = DASHBOARD_WIDGET_META.find((m) => m.id === wid);
                              if (!meta) return null;
                              const isHidden = hiddenSet.has(wid);
                              return (
                                <div
                                  key={wid}
                                  className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                                  style={{
                                    backgroundColor: "var(--bg-tertiary)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  <span className="truncate font-medium">{meta.title}</span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => moveWidget(wid, -1)}
                                      aria-label={`Move ${meta.title} up`}
                                      className="p-1 rounded hover:bg-black/10"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => moveWidget(wid, 1)}
                                      aria-label={`Move ${meta.title} down`}
                                      className="p-1 rounded hover:bg-black/10"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleWidgetVisibility(wid)}
                                      aria-label={isHidden ? `Show ${meta.title}` : `Hide ${meta.title}`}
                                      className="p-1 rounded hover:bg-black/10 text-[#C59B27]"
                                    >
                                      {isHidden ? (
                                        <EyeOff className="w-3.5 h-3.5" />
                                      ) : (
                                        <Eye className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="grid gap-4 md:grid-cols-2">
                        {visibleWidgets.length === 0 ? (
                          <div
                            className="md:col-span-2 rounded-2xl border p-6 text-center text-sm"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            All dashboard widgets are hidden.{" "}
                            <button
                              type="button"
                              onClick={resetDashboardLayout}
                              className="underline font-semibold text-[#C59B27]"
                            >
                              Reset Layout
                            </button>
                          </div>
                        ) : (
                          visibleWidgets.map((wid) => renderWidget(wid))
                        )}
                      </div>

                      {/* Study Goals Quick Card */}
                      <form
                        onSubmit={handleSaveLearningGoals}
                        className="rounded-2xl border p-5 space-y-3"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center gap-2 font-serif font-bold text-base">
                          <Compass className="w-4 h-4 text-[#C59B27]" />
                          Study Goals &amp; Current SGGS Ang
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <input
                            type="number"
                            min={1}
                            max={1430}
                            value={lastAngDraft}
                            onChange={(e) => setLastAngDraft(e.target.value)}
                            placeholder="Current Ang (1–1430)"
                            className="rounded-xl border px-3 py-2 text-xs sm:text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={goalsDraft}
                            onChange={(e) => setGoalsDraft(e.target.value)}
                            placeholder="Personal reading intention or Sehaj Paath note…"
                            className="sm:col-span-2 rounded-xl border px-3 py-2 text-xs sm:text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={saving}
                          style={{
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }}
                          className="rounded-xl px-4 py-2 text-xs font-bold"
                        >
                          Save Progress
                        </button>
                      </form>
                    </div>
                  )}

                  {/* BOOKMARKS & SAVED TAB */}
                  {activeTab === "saved" && (
                    <div className="space-y-6">
                      <div className="grid gap-6 lg:grid-cols-2">
                        {/* Add Gurbani Ang Bookmark */}
                        <form
                          onSubmit={handleAddBookmark}
                          className="rounded-2xl border p-5 space-y-3"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <h2 className="font-serif text-lg font-bold flex items-center gap-2">
                            <BookOpen className="w-4 h-4 text-[#C59B27]" />
                            Bookmark Sri Guru Granth Sahib Ji Ang
                          </h2>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <input
                              type="number"
                              min={1}
                              max={1430}
                              value={bmAng}
                              onChange={(e) => setBmAng(e.target.value)}
                              placeholder="Ang (1–1430)"
                              aria-label="Gurbani Ang number"
                              className="rounded-xl border px-3 py-2 text-sm bg-transparent"
                              style={{ borderColor: "var(--border-subtle)" }}
                            />
                            <input
                              type="text"
                              value={bmFolder}
                              onChange={(e) => setBmFolder(e.target.value)}
                              placeholder="Folder (e.g. Asa Di Vaar)"
                              className="rounded-xl border px-3 py-2 text-sm bg-transparent"
                              style={{ borderColor: "var(--border-subtle)" }}
                            />
                          </div>
                          <input
                            type="text"
                            value={bmLabel}
                            onChange={(e) => setBmLabel(e.target.value)}
                            placeholder="Shabad title or heading…"
                            className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={bmNote}
                            onChange={(e) => setBmNote(e.target.value)}
                            placeholder="Optional personal note or Raag cue…"
                            className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={bmTags}
                            onChange={(e) => setBmTags(e.target.value)}
                            placeholder="Tags (comma-separated)"
                            className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <button
                            type="submit"
                            disabled={saving}
                            style={{
                              backgroundColor: "var(--accent-primary)",
                              color: "var(--cta-text)",
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Save Ang Bookmark
                          </button>
                        </form>

                        {/* Add Saved Resource / Article / Event */}
                        <form
                          onSubmit={handleAddSavedItem}
                          className="rounded-2xl border p-5 space-y-3"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <h2 className="font-serif text-lg font-bold flex items-center gap-2">
                            <Bookmark className="w-4 h-4 text-[#C59B27]" />
                            Save Article, Historical Resource or Event
                          </h2>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <select
                              value={savedKind}
                              onChange={(e) => setSavedKind(e.target.value as SavedItemKind)}
                              className="rounded-xl border px-3 py-2 text-sm bg-[var(--bg-surface)]"
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              <option value="article">SikhStacks Article</option>
                              <option value="resource">Historical Source</option>
                              <option value="history">Sikh History Page</option>
                              <option value="granth">Puratan Granth</option>
                              <option value="qna">Q&amp;A Discussion</option>
                              <option value="event">Samagam / Event</option>
                            </select>
                            <input
                              type="text"
                              value={savedFolder}
                              onChange={(e) => setSavedFolder(e.target.value)}
                              placeholder="Folder (e.g. Reading List)"
                              className="rounded-xl border px-3 py-2 text-sm bg-transparent"
                              style={{ borderColor: "var(--border-subtle)" }}
                            />
                          </div>
                          <input
                            type="text"
                            value={savedTitle}
                            onChange={(e) => setSavedTitle(e.target.value)}
                            placeholder="Title…"
                            className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={savedHref}
                            onChange={(e) => setSavedHref(e.target.value)}
                            placeholder="Link path (e.g. /explore or /news)"
                            className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={savedTags}
                            onChange={(e) => setSavedTags(e.target.value)}
                            placeholder="Tags (comma-separated)"
                            className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <button
                            type="submit"
                            disabled={saving}
                            style={{
                              backgroundColor: "var(--accent-primary)",
                              color: "var(--cta-text)",
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Save to Workspace
                          </button>
                        </form>
                      </div>

                      {/* Bookmarks & Saved Items Lists */}
                      <div className="grid gap-6 lg:grid-cols-2">
                        <div
                          className="rounded-2xl border p-5 space-y-3"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <h3 className="font-serif font-bold text-base">
                            Saved Gurbani Angs ({workspace.gurbani_bookmarks.length})
                          </h3>
                          {workspace.gurbani_bookmarks.length === 0 ? (
                            <p className="text-xs text-[var(--theme-text-muted)]">No Ang bookmarks yet.</p>
                          ) : (
                            workspace.gurbani_bookmarks.map((bm) => (
                              <div
                                key={bm.id}
                                className="flex items-start justify-between gap-3 rounded-xl border p-3 text-xs"
                                style={{
                                  backgroundColor: "var(--bg-tertiary)",
                                  borderColor: "var(--border-subtle)",
                                }}
                              >
                                <div className="min-w-0 space-y-1">
                                  <Link
                                    href={`/granths?ang=${bm.ang}`}
                                    className="font-bold text-[#C59B27] hover:underline"
                                  >
                                    Ang {bm.ang} — {bm.label}
                                  </Link>
                                  {bm.note && <p className="opacity-80">{bm.note}</p>}
                                  <div className="text-[11px] opacity-65">
                                    Folder: {bm.folder}{" "}
                                    {bm.tags.length > 0 ? `· ${bm.tags.join(", ")}` : ""}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveBookmark(bm.id)}
                                  aria-label={`Remove Ang ${bm.ang} bookmark`}
                                  className="p-1 text-red-500 hover:opacity-80"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>

                        <div
                          className="rounded-2xl border p-5 space-y-3"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <h3 className="font-serif font-bold text-base">
                            Saved Reading List ({workspace.saved_items.length})
                          </h3>
                          {workspace.saved_items.length === 0 ? (
                            <p className="text-xs text-[var(--theme-text-muted)]">No saved articles or events yet.</p>
                          ) : (
                            workspace.saved_items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-start justify-between gap-3 rounded-xl border p-3 text-xs"
                                style={{
                                  backgroundColor: "var(--bg-tertiary)",
                                  borderColor: "var(--border-subtle)",
                                }}
                              >
                                <div className="min-w-0 space-y-1">
                                  <Link href={item.href} className="font-bold hover:underline">
                                    {item.title}
                                  </Link>
                                  <div className="text-[11px] opacity-70">
                                    {item.kind} · Folder: {item.folder}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSavedItem(item.id)}
                                  aria-label={`Remove ${item.title}`}
                                  className="p-1 text-red-500 hover:opacity-80"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Followed Researchers */}
                      <div
                        className="rounded-2xl border p-5 space-y-4"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <h3 className="font-serif text-lg font-bold flex items-center gap-2">
                          <Users className="w-4 h-4 text-[#C59B27]" />
                          Followed Sikh Researchers &amp; Contributors ({workspace.followed_researchers.length})
                        </h3>
                        {suggestedResearchers.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {suggestedResearchers.map((r) => {
                              const cleanUid = r.id.replace(/^researcher-/, "");
                              const isFollowed = workspace.followed_researchers.some(
                                (fr) => fr.uid === cleanUid
                              );
                              return (
                                <button
                                  key={r.id}
                                  type="button"
                                  onClick={() =>
                                    toggleFollowResearcher({
                                      uid: cleanUid,
                                      name: r.title,
                                      tagline: r.subtitle,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium hover:border-[#C59B27]"
                                  style={{
                                    backgroundColor: isFollowed
                                      ? "rgba(197,155,39,0.16)"
                                      : "var(--bg-tertiary)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  <UserCheck className="w-3.5 h-3.5 text-[#C59B27]" />
                                  <span>{r.title}</span>
                                  <span className="opacity-70">
                                    {isFollowed ? "Following" : "+ Follow"}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <form onSubmit={handleCustomFollowResearcher} className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={customResearcherName}
                            onChange={(e) => setCustomResearcherName(e.target.value)}
                            placeholder="Follow researcher by name…"
                            className="flex-1 min-w-[180px] rounded-xl border px-3 py-2 text-xs bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={customResearcherUid}
                            onChange={(e) => setCustomResearcherUid(e.target.value)}
                            placeholder="Optional UID or handle"
                            className="rounded-xl border px-3 py-2 text-xs bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <button
                            type="submit"
                            className="rounded-xl border px-3.5 py-2 text-xs font-bold hover:border-[#C59B27]"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            Follow
                          </button>
                        </form>
                      </div>
                    </div>
                  )}

                  {/* KIRTAN PLAYLISTS TAB */}
                  {activeTab === "kirtan" && (
                    <div className="space-y-6">
                      <div className="grid gap-6 lg:grid-cols-2">
                        <form
                          onSubmit={handleCreatePlaylist}
                          className="rounded-2xl border p-5 space-y-3"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <h2 className="font-serif text-lg font-bold flex items-center gap-2">
                            <Music className="w-4 h-4 text-[#C59B27]" />
                            Create Personal Kirtan Playlist
                          </h2>
                          <input
                            type="text"
                            value={playlistTitle}
                            onChange={(e) => setPlaylistTitle(e.target.value)}
                            placeholder="Playlist title (e.g. Amrit Vela Asa Di Vaar)"
                            className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={playlistDesc}
                            onChange={(e) => setPlaylistDesc(e.target.value)}
                            placeholder="Description or Raag / Pehar notes…"
                            className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <button
                            type="submit"
                            disabled={saving}
                            style={{
                              backgroundColor: "var(--accent-primary)",
                              color: "var(--cta-text)",
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Create Playlist
                          </button>
                        </form>

                        <div
                          className="rounded-2xl border p-5 space-y-3"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <h3 className="font-serif text-lg font-bold">
                            Your Playlists ({workspace.kirtan_playlists.length})
                          </h3>
                          {workspace.kirtan_playlists.length === 0 ? (
                            <p className="text-xs text-[var(--theme-text-muted)]">
                              No playlists created yet. Create one on the left to add Kirtan recordings.
                            </p>
                          ) : (
                            workspace.kirtan_playlists.map((pl) => {
                              const selected = selectedPlaylistId === pl.id;
                              return (
                                <div
                                  key={pl.id}
                                  className="rounded-xl border p-3 text-xs space-y-1.5"
                                  style={{
                                    backgroundColor: "var(--bg-tertiary)",
                                    borderColor: selected
                                      ? "#C59B27"
                                      : "var(--border-subtle)",
                                  }}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedPlaylistId(pl.id)}
                                      className="font-bold text-left hover:underline"
                                    >
                                      {pl.title} ({pl.track_ids.length} tracks)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePlaylist(pl.id)}
                                      aria-label={`Delete playlist ${pl.title}`}
                                      className="text-red-500 p-1"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  {pl.description && (
                                    <p className="opacity-75">{pl.description}</p>
                                  )}
                                  {pl.track_ids.length > 0 && (
                                    <div className="flex flex-wrap gap-1 pt-1">
                                      {pl.track_ids.map((tid) => (
                                        <span
                                          key={tid}
                                          className="rounded-md border px-2 py-0.5 text-[11px]"
                                          style={{ borderColor: "var(--border-subtle)" }}
                                        >
                                          {trackMap.get(tid)?.title || tid}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Catalogue Picker */}
                      <div
                        className="rounded-2xl border p-5 space-y-3"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-serif text-base font-bold">
                            Public Kirtan Recordings ({kirtanTracks.length})
                          </h3>
                          <Link
                            href="/granths?tab=kirtan"
                            className="text-xs font-semibold text-[#C59B27] hover:underline"
                          >
                            Open Full Kirtan Library →
                          </Link>
                        </div>
                        {kirtanTracks.length === 0 ? (
                          <p className="text-xs text-[var(--theme-text-muted)]">
                            Open Kirtan Library anytime to listen and sync tracks.
                          </p>
                        ) : (
                          <div className="grid gap-2 sm:grid-cols-2">
                            {kirtanTracks.slice(0, 12).map((tr) => {
                              const fav = workspace.favourite_kirtan_ids.includes(tr.id);
                              const activePl = workspace.kirtan_playlists.find(
                                (p) => p.id === selectedPlaylistId
                              );
                              const inPl = activePl?.track_ids.includes(tr.id);
                              return (
                                <div
                                  key={tr.id}
                                  className="flex items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                                  style={{
                                    backgroundColor: "var(--bg-tertiary)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  <div className="min-w-0">
                                    <div className="font-semibold truncate">{tr.title}</div>
                                    <div className="opacity-70 truncate">
                                      {tr.ragi}
                                      {tr.raagName ? ` · Raag ${tr.raagName}` : ""}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => toggleFavKirtan(tr.id)}
                                      aria-label={`Favourite ${tr.title}`}
                                      className="p-1.5 rounded-lg border hover:border-[#C59B27]"
                                      style={{ borderColor: "var(--border-subtle)" }}
                                    >
                                      <Heart
                                        className={`w-3.5 h-3.5 ${
                                          fav ? "fill-amber-500 text-amber-500" : ""
                                        }`}
                                      />
                                    </button>
                                    {activePl && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleTrackInPlaylist(activePl.id, tr.id)
                                        }
                                        className="rounded-lg border px-2 py-1 text-[11px] font-semibold hover:border-[#C59B27]"
                                        style={{ borderColor: "var(--border-subtle)" }}
                                      >
                                        {inPl ? "In Playlist" : "+ Playlist"}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* PERSONAL NOTES TAB */}
                  {activeTab === "notes" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                      <form
                        onSubmit={handleAddNote}
                        className="rounded-2xl border p-5 space-y-3"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <h2 className="font-serif text-lg font-bold flex items-center gap-2">
                            <StickyNote className="w-4 h-4 text-[#C59B27]" />
                            New Private Personal Note
                          </h2>
                          <span className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={{ borderColor: "var(--border-subtle)" }}>
                            <Lock className="w-3 h-3 text-[#C59B27]" />
                            Private by default
                          </span>
                        </div>
                        <input
                          type="text"
                          value={noteTitle}
                          onChange={(e) => setNoteTitle(e.target.value)}
                          placeholder="Note title…"
                          className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <textarea
                          rows={4}
                          value={noteBody}
                          onChange={(e) => setNoteBody(e.target.value)}
                          placeholder="Personal reflection, Gurbani vichar, citation draft, or study summary…"
                          className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <input
                            type="text"
                            value={noteFolder}
                            onChange={(e) => setNoteFolder(e.target.value)}
                            placeholder="Folder"
                            className="rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                          <input
                            type="text"
                            value={noteTags}
                            onChange={(e) => setNoteTags(e.target.value)}
                            placeholder="Tags (comma-separated)"
                            className="rounded-xl border px-3 py-2 text-sm bg-transparent"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                        </div>
                        <input
                          type="text"
                          value={noteHref}
                          onChange={(e) => setNoteHref(e.target.value)}
                          placeholder="Linked page or Ang (e.g. /granths?ang=473)"
                          className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <button
                          type="submit"
                          disabled={saving}
                          style={{
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Save Private Note
                        </button>
                      </form>

                      <div
                        className="rounded-2xl border p-5 space-y-3"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-serif text-lg font-bold">
                            Your Private Notes ({filteredNotes.length})
                          </h3>
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 opacity-55" />
                            <input
                              type="text"
                              value={noteFilter}
                              onChange={(e) => setNoteFilter(e.target.value)}
                              placeholder="Filter notes…"
                              className="rounded-xl border pl-8 pr-3 py-1.5 text-xs bg-transparent"
                              style={{ borderColor: "var(--border-subtle)" }}
                            />
                          </div>
                        </div>
                        {filteredNotes.length === 0 ? (
                          <p className="text-xs text-[var(--theme-text-muted)]">
                            No private notes match this filter yet.
                          </p>
                        ) : (
                          filteredNotes.map((note) => (
                            <div
                              key={note.id}
                              className="rounded-xl border p-3.5 text-xs space-y-1.5"
                              style={{
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="font-bold text-sm flex items-center gap-1.5">
                                  <Lock className="w-3 h-3 text-[#C59B27]" />
                                  {note.title}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteNote(note.id)}
                                  aria-label={`Delete note ${note.title}`}
                                  className="text-red-500 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <p className="whitespace-pre-wrap opacity-90">{note.body}</p>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-70 pt-1">
                                <span>
                                  Folder: {note.folder}
                                  {note.tags.length > 0 ? ` · #${note.tags.join(" #")}` : ""}
                                </span>
                                {note.target_href && (
                                  <Link
                                    href={note.target_href}
                                    className="text-[#C59B27] font-semibold hover:underline"
                                  >
                                    Open Reference →
                                  </Link>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* COLLECTIONS TAB (reuses /api/research/collections) */}
                  {activeTab === "collections" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                      <form
                        onSubmit={handleCreateCollection}
                        className="rounded-2xl border p-5 space-y-3"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <h2 className="font-serif text-lg font-bold flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-[#C59B27]" />
                          Create Study Collection
                        </h2>
                        <p className="text-xs text-[var(--theme-text-muted)]">
                          Organise readings into folders and tags. Collections are shared with the Research Studio backend cleanly without duplication.
                        </p>
                        <input
                          type="text"
                          value={colTitle}
                          onChange={(e) => setColTitle(e.target.value)}
                          placeholder="Collection title…"
                          className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <textarea
                          rows={3}
                          value={colDesc}
                          onChange={(e) => setColDesc(e.target.value)}
                          placeholder="Summary of sources or study theme…"
                          className="w-full rounded-xl border px-3 py-2 text-sm bg-transparent"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <select
                          value={colVis}
                          onChange={(e) =>
                            setColVis(e.target.value as "private" | "public")
                          }
                          className="w-full rounded-xl border px-3 py-2 text-sm bg-[var(--bg-surface)]"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <option value="private">Private (Only You)</option>
                          <option value="public">Public (Shareable Link &amp; Search)</option>
                        </select>
                        <button
                          type="submit"
                          disabled={saving}
                          style={{
                            backgroundColor: "var(--accent-primary)",
                            color: "var(--cta-text)",
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Create Collection
                        </button>
                      </form>

                      <div
                        className="rounded-2xl border p-5 space-y-3"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="font-serif text-lg font-bold">
                            Your Collections ({collections.length})
                          </h3>
                          <Link
                            href="/research"
                            className="text-xs font-semibold text-[#C59B27] hover:underline"
                          >
                            Manage in Research Studio →
                          </Link>
                        </div>
                        {collections.length === 0 ? (
                          <p className="text-xs text-[var(--theme-text-muted)]">No collections yet.</p>
                        ) : (
                          collections.map((c) => (
                            <div
                              key={c.id}
                              className="rounded-xl border p-3.5 text-xs space-y-1"
                              style={{
                                backgroundColor: "var(--bg-tertiary)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-sm">{c.title}</span>
                                <span className="rounded-full border px-2 py-0.5 text-[10px] uppercase" style={{ borderColor: "var(--border-subtle)" }}>
                                  {c.visibility}
                                </span>
                              </div>
                              {c.description && <p className="opacity-80">{c.description}</p>}
                              <div className="flex items-center justify-between pt-1 opacity-75">
                                <span>{c.item_count} items</span>
                                <Link
                                  href={`/research?collection=${encodeURIComponent(c.id)}`}
                                  className="text-[#C59B27] font-semibold hover:underline"
                                >
                                  Open Collection →
                                </Link>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  {/* PRIVACY & DATA TAB */}
                  {activeTab === "privacy" && (
                    <div className="grid gap-6 lg:grid-cols-2">
                      <div
                        className="rounded-2xl border p-5 space-y-4"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <h2 className="font-serif text-lg font-bold flex items-center gap-2">
                          <Shield className="w-4 h-4 text-[#C59B27]" />
                          Privacy &amp; History Tracking Controls
                        </h2>
                        <label className="flex items-center justify-between gap-3 rounded-xl border p-3 text-xs sm:text-sm cursor-pointer" style={{ borderColor: "var(--border-subtle)" }}>
                          <span>Record reading history in personal workspace</span>
                          <input
                            type="checkbox"
                            checked={workspace.privacy.record_reading_history}
                            onChange={(e) =>
                              void patchWorkspace(
                                {
                                  privacy: {
                                    ...workspace.privacy,
                                    record_reading_history: e.target.checked,
                                  },
                                },
                                "Updated reading history preference."
                              )
                            }
                          />
                        </label>
                        <label className="flex items-center justify-between gap-3 rounded-xl border p-3 text-xs sm:text-sm cursor-pointer" style={{ borderColor: "var(--border-subtle)" }}>
                          <span>Save recent search queries locally in browser</span>
                          <input
                            type="checkbox"
                            checked={workspace.privacy.record_search_history}
                            onChange={(e) =>
                              void patchWorkspace(
                                {
                                  privacy: {
                                    ...workspace.privacy,
                                    record_search_history: e.target.checked,
                                  },
                                },
                                "Updated search history preference."
                              )
                            }
                          />
                        </label>
                        <div className="flex flex-wrap gap-2 pt-2">
                          <button
                            type="button"
                            onClick={handleClearReadingHistory}
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold hover:border-[#C59B27]"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            <History className="w-3.5 h-3.5" />
                            Clear Reading History
                          </button>
                          <button
                            type="button"
                            onClick={handleClearSearchHistory}
                            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold hover:border-[#C59B27]"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            <Search className="w-3.5 h-3.5" />
                            Clear Search History
                          </button>
                        </div>
                      </div>

                      <div
                        className="rounded-2xl border p-5 space-y-4"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <h2 className="font-serif text-lg font-bold">
                          Data Export &amp; Workspace Erasure
                        </h2>
                        <p className="text-xs text-[var(--theme-text-muted)]">
                          Download a complete JSON backup of your Gurbani bookmarks, playlists, private notes, learning progress, and collections, or permanently erase your workspace document.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={handleExportData}
                            style={{
                              backgroundColor: "var(--accent-primary)",
                              color: "var(--cta-text)",
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Export Personal Data (JSON)
                          </button>
                          {!confirmDeleteAll ? (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAll(true)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 px-4 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete Workspace Data
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={handleDeleteWorkspaceAll}
                                className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white"
                              >
                                Confirm Permanent Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAll(false)}
                                className="rounded-xl border px-3 py-2 text-xs"
                                style={{ borderColor: "var(--border-subtle)" }}
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
