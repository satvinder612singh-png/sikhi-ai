"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarPlus,
  Check,
  Clock,
  Eye,
  CalendarDays,
  EyeOff,
  Globe2,
  ImagePlus,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client-db";
import { ModalPortal } from "@/components/ui/modal-portal";
import { useAuth } from "@/components/auth-provider";
import { useCurrentUserRole } from "@/lib/admin-command";
import { useVerifiedLiveEdit } from "@/components/inline-cms-editor";
import {
  applyCardOverride,
  applyHideCard,
  applyNudgeCard,
  applyRestoreAllHiddenCards,
  applyRestoreHiddenCard,
  usePageLayout,
} from "@/lib/page-layout-store";
import { ReportContentButton } from "@/components/social/report-content-button";
import {
  ALLOWED_FLYER_TYPES,
  createSamagamFlyerDoc,
  deleteSamagamFlyerDoc,
  downloadSamagamIcs,
  FLYER_CATEGORIES,
  FLYER_COUNTRIES,
  formatEventDateLabel,
  isOfficialAdminEmail,
  MAX_FLYER_BYTES,
  normalizeFlyerTimestamp,
  SUGGESTED_FLYER_TAGS,
  toggleFlyerVerifiedDoc,
  updateSamagamFlyerDoc,
  uploadSamagamReplacementImage,
  type FlyerCategory,
  type SamagamFlyerRecord,
} from "@/lib/samagam-flyers";
import { FUTURISTIC_EASE, FUTURISTIC_SPRING } from "@/lib/motion-presets";

function docToFlyer(
  id: string,
  data: Record<string, unknown>
): SamagamFlyerRecord {
  return {
    id: String(data.id || id),
    title: String(data.title || "Sangat Program"),
    venue: String(data.venue || "Gurdwara Sahib"),
    event_date: String(data.event_date || ""),
    event_time: String(data.event_time || ""),
    country: String(data.country || "Global"),
    city: String(data.city || ""),
    category: String(data.category || "Kirtan Samagam"),
    organizer_name: String(data.organizer_name || "Sangat Organizer"),
    tags: Array.isArray(data.tags)
      ? data.tags.map((t) => String(t || "").trim()).filter(Boolean)
      : [],
    image_url: String(data.image_url || ""),
    storage_path:
      typeof data.storage_path === "string" ? data.storage_path : null,
    created_by_uid: String(data.created_by_uid || ""),
    created_by_name: String(data.created_by_name || "Sangat Member"),
    is_verified_organizer: Boolean(data.is_verified_organizer),
    notes: String(data.notes || ""),
    created_at: normalizeFlyerTimestamp(data.created_at),
    edited_at: data.edited_at ? normalizeFlyerTimestamp(data.edited_at) : null,
    isCuratedSample: false,
  };
}

function SamagamArtFallback({
  title,
  category,
  city,
}: {
  title: string;
  category: string;
  city: string;
}) {
  return (
    <div className="relative h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#141E2B] via-[#1C2430] to-[#2B2012] pt-12 pb-12 px-5 text-center overflow-hidden select-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35 bg-[radial-gradient(circle_at_30%_25%,rgba(197,155,39,0.28),transparent_58%)]"
      />
      <span
        lang="pa"
        className="relative font-gurmukhi text-3xl text-[#F3C465] drop-shadow-sm mb-1.5"
      >
        ੴ
      </span>
      <p className="relative text-[10px] font-bold uppercase tracking-[0.2em] text-[#F3C465] mb-1">
        {category} {city ? `• ${city}` : ""}
      </p>
      <p className="relative font-serif text-sm sm:text-base font-bold text-[#FAF6EE] line-clamp-2 max-w-[92%]">
        {title}
      </p>
    </div>
  );
}

interface SamagamFlyerCardProps {
  flyer: SamagamFlyerRecord;
  prefersReducedMotion: boolean;
  onOpen: (flyer: SamagamFlyerRecord) => void;
  editActive?: boolean;
  isHidden?: boolean;
  index?: number;
  totalCount?: number;
  onNudge?: (flyerId: string, delta: -1 | 1) => void;
  onInlineEdit?: (flyer: SamagamFlyerRecord) => void;
  onToggleHide?: (flyer: SamagamFlyerRecord) => void;
  onQuickDelete?: (flyer: SamagamFlyerRecord) => void;
}

const SamagamFlyerCard = React.memo(function SamagamFlyerCard({
  flyer,
  prefersReducedMotion,
  onOpen,
  editActive = false,
  isHidden = false,
  index = 0,
  totalCount = 1,
  onNudge,
  onInlineEdit,
  onToggleHide,
  onQuickDelete,
}: SamagamFlyerCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [flyer.id, flyer.image_url]);
  return (
    <motion.article
      initial={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: 10, scale: 0.99 }
      }
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={
        prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, scale: 0.98 }
      }
      transition={{ duration: 0.22, ease: FUTURISTIC_EASE }}
      onClick={() => onOpen(flyer)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(flyer);
        }
      }}
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: editActive ? "#C59B27" : "var(--card-border)",
      }}
      className={`theme-card theme-card-hover min-w-0 max-w-full group cursor-pointer rounded-2xl border overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold ${
        isHidden ? "opacity-55 ring-2 ring-amber-400/75" : ""
      }`}
    >
      {editActive && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex flex-wrap items-center justify-between gap-1 border-b border-amber-400/40 bg-[#090D16]/95 px-2.5 py-1.5 text-[11px] text-slate-100"
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onNudge?.(flyer.id, -1)}
              title="Move Flyer Left / Up"
              aria-label="Move flyer earlier"
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/15 bg-white/5 hover:border-amber-400 disabled:opacity-30"
            >
              <ArrowLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={index >= totalCount - 1}
              onClick={() => onNudge?.(flyer.id, 1)}
              title="Move Flyer Right / Down"
              aria-label="Move flyer later"
              className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/15 bg-white/5 hover:border-amber-400 disabled:opacity-30"
            >
              <ArrowRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onInlineEdit?.(flyer)}
              title="Edit flyer details & poster image"
              className="inline-flex h-6 items-center gap-1 rounded border border-amber-400/50 bg-amber-400 px-2 font-extrabold text-[#14120F] hover:brightness-105"
            >
              <Pencil className="h-3 w-3" />
              Edit
            </button>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleHide?.(flyer)}
              title={isHidden ? "Unhide flyer" : "Hide flyer"}
              aria-label={isHidden ? "Unhide flyer" : "Hide flyer"}
              className="inline-flex h-6 items-center gap-1 rounded border border-white/15 bg-white/5 px-1.5 font-semibold text-slate-200 hover:border-amber-400"
            >
              {isHidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => onQuickDelete?.(flyer)}
              title={flyer.isCuratedSample ? "Hide sample flyer" : "Delete flyer"}
              aria-label={flyer.isCuratedSample ? "Hide sample flyer" : "Delete flyer"}
              className="inline-flex h-6 items-center justify-center rounded border border-red-400/45 bg-red-500/15 px-1.5 text-red-300 hover:bg-red-500/30"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}
      {/* Flyer Image Preview */}
      <div
        style={{ backgroundColor: "var(--bg-tertiary)" }}
        className="relative aspect-[4/3] w-full overflow-hidden"
      >
        {!flyer.image_url || imgFailed ? (
          <SamagamArtFallback
            title={flyer.title}
            category={flyer.category}
            city={flyer.city}
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={flyer.image_url}
            alt={flyer.title}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/35" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="dark-surface rounded-full border border-amber-300/45 bg-black/70 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider">
            <span className="text-amber-200">{flyer.category}</span>
          </span>
          <span className="rounded-full border border-white/25 bg-black/70 px-2.5 py-1 text-[10px] font-bold text-white">
            {flyer.country}
          </span>
        </div>

        {/* Bottom Verified & Zoom Prompt */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
          {flyer.is_verified_organizer ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-950/90 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
              <BadgeCheck className="h-3.5 w-3.5 text-emerald-400" />
              Verified Organizer
            </span>
          ) : (
            <span className="rounded-full border border-white/20 bg-black/70 px-2.5 py-1 text-[10px] font-semibold text-zinc-200">
              Sangat Event
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-1 text-[10px] font-semibold text-amber-200 opacity-0 group-hover:opacity-100 transition-opacity">
            <ZoomIn className="h-3 w-3" />
            Inspect
          </span>
        </div>
      </div>

      {/* Flyer Metadata Body */}
      <div className="p-4 sm:p-5 flex-1 min-w-0 flex flex-col justify-between gap-3">
        <div className="space-y-2 min-w-0">
          <h3 className="font-serif text-lg sm:text-xl font-bold leading-snug group-hover:text-gold transition-colors line-clamp-2 break-words [overflow-wrap:anywhere]">
            {flyer.title}
          </h3>

          <div
            style={{ color: "var(--theme-text-muted)" }}
            className="space-y-1 text-xs"
          >
            <p className="flex items-start gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-gold" />
              <span className="line-clamp-1">
                {flyer.venue} · {flyer.city}
              </span>
            </p>
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0 text-gold" />
              <span className="truncate">
                {formatEventDateLabel(flyer.event_date)} • {flyer.event_time}
              </span>
            </p>
          </div>
        </div>

        {/* Tags & Organizer Footer */}
        <div
          style={{ borderColor: "var(--border-subtle)" }}
          className="pt-3 border-t space-y-2"
        >
          {flyer.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {flyer.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span
              style={{ color: "var(--theme-text-muted)" }}
              className="truncate font-medium"
            >
              By {flyer.organizer_name}
              {flyer.edited_at ? " · Edited" : ""}
            </span>
            <span className="font-bold text-gold shrink-0">
              Open Flyer →
            </span>
          </div>
        </div>
      </div>
    </motion.article>
  );
});

export function SamagamFlyerBoard() {
  const { user } = useAuth();
  const { isAdmin: isRoleAdmin, isPageEditor, canManageFlyers } =
    useCurrentUserRole();
  const editActive = useVerifiedLiveEdit();
  const { layout: newsLayout, mutateLayout: mutateNewsLayout } =
    usePageLayout("news");
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();
  const isAdmin = isOfficialAdminEmail(user?.email) || isRoleAdmin;
  const isAdminOrEditor = Boolean(isAdmin || isPageEditor);

  const [dbFlyers, setDbFlyers] = useState<SamagamFlyerRecord[]>([]);
  const [flyersLoaded, setFlyersLoaded] = useState(false);
  const [flyersError, setFlyersError] = useState(false);
  const [flyersReloadKey, setFlyersReloadKey] = useState(0);
  const [organizerRequestOpen, setOrganizerRequestOpen] = useState(false);

  // Filter state
  const [selectedCountry, setSelectedCountry] = useState<string>("All");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Lightbox state
  const [lightboxFlyer, setLightboxFlyer] = useState<SamagamFlyerRecord | null>(
    null
  );
  const [zoomLevel, setZoomLevel] = useState<1 | 1.75 | 2.5>(1);
  const [shareCopied, setShareCopied] = useState(false);
  const [lightboxBusy, setLightboxBusy] = useState(false);
  const [lightboxImgFailed, setLightboxImgFailed] = useState(false);

  useEffect(() => {
    setLightboxImgFailed(false);
  }, [lightboxFlyer?.id, lightboxFlyer?.image_url]);

  // Lightbox inline edit state
  const [editingFlyer, setEditingFlyer] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editVenue, setEditVenue] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [editCountry, setEditCountry] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editCategory, setEditCategory] =
    useState<FlyerCategory>("Kirtan Samagam");
  const [editOrganizer, setEditOrganizer] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editImageUrl, setEditImageUrl] = useState("");
  const [editVerified, setEditVerified] = useState(false);
  const [uploadingReplacementPoster, setUploadingReplacementPoster] =
    useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [showSignInHint, setShowSignInHint] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [venue, setVenue] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventTime, setEventTime] = useState("");
  const [countryChoice, setCountryChoice] = useState<string>("UK");
  const [customCountry, setCustomCountry] = useState("");
  const [city, setCity] = useState("");
  const [category, setCategory] = useState<FlyerCategory>("Kirtan Samagam");
  const [organizerName, setOrganizerName] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lightboxScrollRef = useRef<HTMLDivElement | null>(null);
  const uploadScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingInlineEditRef = useRef(false);

  useEffect(() => {
    if (lightboxFlyer && lightboxScrollRef.current) {
      lightboxScrollRef.current.scrollTop = 0;
    }
  }, [lightboxFlyer?.id]);

  useEffect(() => {
    if (uploadOpen && uploadScrollRef.current) {
      uploadScrollRef.current.scrollTop = 0;
    }
  }, [uploadOpen]);

  // Real-time Firestore listener on `samagam_flyers`
  useEffect(() => {
    setFlyersError(false);
    const db = getFirebaseDb();
    if (!db) {
      setFlyersError(true);
      setFlyersLoaded(true);
      return;
    }

    const q = query(
      collection(db, "samagam_flyers"),
      orderBy("created_at", "desc"),
      limit(60)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const items: SamagamFlyerRecord[] = [];
        snap.forEach((docSnap) => {
          items.push(
            docToFlyer(docSnap.id, docSnap.data() as Record<string, unknown>)
          );
        });
        setDbFlyers(items);
        setFlyersError(false);
        setFlyersLoaded(true);
      },
      () => {
        setFlyersError(true);
        setFlyersLoaded(true);
      }
    );

    return () => unsub();
  }, [flyersReloadKey]);

  // Live Firestore flyers + live Edit Mode overrides/order. Only real, posted
  // flyers are shown: the pre-launch sample flyers are kept for editorial
  // review in lib/editorial-review and never displayed as real events.
  const { allFlyers, hiddenFlyersCount } = useMemo(() => {
    const combined = dbFlyers;

    let hiddenCount = 0;
    const withOverrides = combined
      .map((f) => {
        const ov = newsLayout.cardOverrides[f.id];
        if (ov?.hidden) hiddenCount += 1;
        if (!ov) return f;
        const meta = ov.meta || {};
        const parsedTags = meta.tags
          ? meta.tags
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean)
          : f.tags;
        return {
          ...f,
          title: ov.title || f.title,
          notes: ov.body !== undefined ? ov.body : f.notes,
          venue: meta.venue || f.venue,
          event_date: meta.event_date || f.event_date,
          event_time: meta.event_time || f.event_time,
          country: meta.country || f.country,
          city: meta.city || f.city,
          category: meta.category || f.category,
          organizer_name: meta.organizer_name || f.organizer_name,
          image_url: meta.image_url || f.image_url,
          tags: parsedTags,
          is_verified_organizer:
            meta.is_verified_organizer === "true"
              ? true
              : meta.is_verified_organizer === "false"
                ? false
                : f.is_verified_organizer,
        };
      })
      .filter((f) => editActive || !newsLayout.cardOverrides[f.id]?.hidden);

    const orderIndex = new Map<string, number>();
    newsLayout.cardOrder.forEach((id, idx) => {
      orderIndex.set(id, idx);
    });

    const ordered = [...withOverrides].sort((a, b) => {
      const ia = orderIndex.get(a.id);
      const ib = orderIndex.get(b.id);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return 0;
    });

    return { allFlyers: ordered, hiddenFlyersCount: hiddenCount };
  }, [dbFlyers, newsLayout.cardOverrides, newsLayout.cardOrder, editActive]);

  // Open deep-linked flyer `?flyer=ID`
  useEffect(() => {
    const targetId = searchParams?.get("flyer");
    if (!targetId || allFlyers.length === 0) return;
    const found = allFlyers.find((f) => f.id === targetId);
    if (found) {
      setLightboxFlyer(found);
      setZoomLevel(1);
    }
  }, [searchParams, allFlyers]);

  // Escape closes modals
  useEffect(() => {
    if (!lightboxFlyer && !uploadOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxFlyer(null);
        setEditingFlyer(false);
        setUploadOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxFlyer, uploadOpen]);

  useEffect(() => {
    if (pendingInlineEditRef.current) {
      pendingInlineEditRef.current = false;
      return;
    }
    setEditingFlyer(false);
    setEditError(null);
  }, [lightboxFlyer?.id]);

  // Dynamic countries & counts
  const { countryPills, popularTags } = useMemo(() => {
    const counts: Record<string, number> = {};
    const tagCounts: Record<string, number> = {};
    for (const f of allFlyers) {
      const c = (f.country || "").trim();
      if (c) counts[c] = (counts[c] || 0) + 1;
      for (const t of f.tags) {
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      }
    }

    const baseCountries: string[] = [...FLYER_COUNTRIES];
    for (const c of Object.keys(counts)) {
      if (!baseCountries.some((b) => b.toLowerCase() === c.toLowerCase())) {
        baseCountries.push(c);
      }
    }

    const pills = [
      { name: "All", count: allFlyers.length },
      ...baseCountries.map((name) => ({
        name,
        count: counts[name] || 0,
      })),
    ];

    const topTags = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([tag]) => tag);

    return { countryPills: pills, popularTags: topTags };
  }, [allFlyers]);

  const filteredFlyers = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return allFlyers.filter((f) => {
      if (
        selectedCountry !== "All" &&
        f.country.trim().toLowerCase() !== selectedCountry.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedCategory !== "All" &&
        f.category.trim().toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedTag &&
        !f.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())
      ) {
        return false;
      }
      if (!needle) return true;
      const hay = [
        f.title,
        f.venue,
        f.city,
        f.country,
        f.category,
        f.organizer_name,
        f.notes,
        ...f.tags,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [allFlyers, selectedCountry, selectedCategory, selectedTag, searchQuery]);

  const handleOpenUpload = () => {
    if (!user) {
      setShowSignInHint((prev) => !prev);
      return;
    }
    if (!canManageFlyers) {
      setOrganizerRequestOpen((prev) => !prev);
      return;
    }
    setShowSignInHint(false);
    setOrganizerRequestOpen(false);
    setFormError(null);
    setUploadOpen(true);
  };

  const handlePickFile = (picked: File | null | undefined) => {
    if (!picked) return;
    setFormError(null);
    if (!ALLOWED_FLYER_TYPES.has(picked.type)) {
      setFormError("Please upload a JPG, PNG, or WebP flyer image.");
      return;
    }
    if (picked.size > MAX_FLYER_BYTES) {
      setFormError("Flyer image must be 5 MB or smaller.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
  };

  const handleAppendQuickTag = (tag: string) => {
    const current = tagsInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (current.some((t) => t.toLowerCase() === tag.toLowerCase())) {
      setTagsInput(
        current
          .filter((t) => t.toLowerCase() !== tag.toLowerCase())
          .join(", ")
      );
    } else {
      setTagsInput([...current, tag].join(", "));
    }
  };

  const resetUploadForm = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setTitle("");
    setVenue("");
    setEventDate("");
    setEventTime("");
    setCountryChoice("UK");
    setCustomCountry("");
    setCity("");
    setCategory("Kirtan Samagam");
    setOrganizerName("");
    setTagsInput("");
    setNotes("");
    setFormError(null);
  };

  const handleSubmitFlyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;

    const finalCountry =
      countryChoice === "__custom__" ? customCountry.trim() : countryChoice;
    if (!file) {
      setFormError("Please attach the event flyer or pamphlet image (max 5MB).");
      return;
    }
    if (!title.trim() || !venue.trim() || !eventDate.trim() || !finalCountry) {
      setFormError(
        "Program Title, Gurdwara / Venue, Date, and Country are required."
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const tags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      await createSamagamFlyerDoc({
        uid: user.id,
        creatorName:
          organizerName.trim() ||
          user.email?.split("@")[0] ||
          "Sangat Member",
        isVerifiedOrganizer: canManageFlyers,
        file,
        title,
        venue,
        eventDate,
        eventTime: eventTime.trim() || "Evening Program",
        country: finalCountry,
        city: city.trim() || finalCountry,
        category,
        organizerName:
          organizerName.trim() ||
          user.email?.split("@")[0] ||
          "Local Sangat",
        tags,
        notes,
      });

      resetUploadForm();
      setUploadOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Could not upload flyer."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleShareFlyer = async (flyer: SamagamFlyerRecord) => {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/news?flyer=${encodeURIComponent(flyer.id)}`
        : `/news?flyer=${encodeURIComponent(flyer.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: flyer.title,
          text: `${flyer.title} — ${flyer.venue}, ${flyer.city}, ${flyer.country}`,
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2500);
    } catch {
      // Ignore user cancel
    }
  };

  const handleDeleteFlyer = async (flyer: SamagamFlyerRecord) => {
    if (flyer.isCuratedSample) return;
    if (
      !window.confirm(`Remove "${flyer.title}" from the Samagam Flyer Board?`)
    ) {
      return;
    }
    setLightboxBusy(true);
    try {
      await deleteSamagamFlyerDoc(flyer);
      setLightboxFlyer(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not delete flyer.");
    } finally {
      setLightboxBusy(false);
    }
  };

  const canEditFlyer = useCallback(
    (flyer: SamagamFlyerRecord) => {
      if (isAdminOrEditor) return true;
      if (!flyer.isCuratedSample && canManageFlyers && user?.id) {
        return flyer.created_by_uid === user.id;
      }
      return false;
    },
    [isAdminOrEditor, canManageFlyers, user?.id]
  );

  const handleToggleVerified = async (flyer: SamagamFlyerRecord) => {
    if (!isAdminOrEditor || flyer.isCuratedSample) return;
    setLightboxBusy(true);
    try {
      const next = !flyer.is_verified_organizer;
      await toggleFlyerVerifiedDoc(flyer.id, next);
      setLightboxFlyer({ ...flyer, is_verified_organizer: next });
    } catch {
      // Ignore error
    } finally {
      setLightboxBusy(false);
    }
  };

  const handleNudgeFlyer = useCallback(
    (flyerId: string, delta: -1 | 1) => {
      const visibleIds = allFlyers.map((f) => f.id);
      void mutateNewsLayout((curr) =>
        applyNudgeCard(curr, visibleIds, flyerId, delta)
      );
    },
    [allFlyers, mutateNewsLayout]
  );

  const handleToggleHideFlyer = useCallback(
    (flyer: SamagamFlyerRecord) => {
      const currentlyHidden = Boolean(newsLayout.cardOverrides[flyer.id]?.hidden);
      void mutateNewsLayout((curr) =>
        currentlyHidden
          ? applyRestoreHiddenCard(curr, flyer.id)
          : applyHideCard(curr, flyer.id, true)
      );
    },
    [newsLayout.cardOverrides, mutateNewsLayout]
  );

  const handleQuickDeleteFlyer = useCallback(
    (flyer: SamagamFlyerRecord) => {
      if (flyer.isCuratedSample) {
        void mutateNewsLayout((curr) => applyHideCard(curr, flyer.id, true));
        return;
      }
      void handleDeleteFlyer(flyer);
    },
    [mutateNewsLayout]
  );

  const startEditingFlyer = (flyer: SamagamFlyerRecord) => {
    if (!canEditFlyer(flyer)) {
      return;
    }
    setEditTitle(flyer.title);
    setEditVenue(flyer.venue);
    setEditDate(flyer.event_date);
    setEditTime(flyer.event_time);
    setEditCountry(flyer.country);
    setEditCity(flyer.city);
    const matchedCat = FLYER_CATEGORIES.includes(
      flyer.category as FlyerCategory
    )
      ? (flyer.category as FlyerCategory)
      : "Kirtan Samagam";
    setEditCategory(matchedCat);
    setEditOrganizer(flyer.organizer_name);
    setEditTags(flyer.tags.join(", "));
    setEditNotes(flyer.notes || "");
    setEditImageUrl(flyer.image_url || "");
    setEditVerified(Boolean(flyer.is_verified_organizer));
    setEditError(null);
    setEditingFlyer(true);
  };

  const handleReplacePosterUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setUploadingReplacementPoster(true);
    setEditError(null);
    try {
      const url = await uploadSamagamReplacementImage(picked);
      setEditImageUrl(url);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Could not upload poster image."
      );
    } finally {
      setUploadingReplacementPoster(false);
    }
  };

  const handleSaveFlyerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lightboxFlyer || !canEditFlyer(lightboxFlyer)) {
      return;
    }
    if (
      !editTitle.trim() ||
      !editVenue.trim() ||
      !editDate.trim() ||
      !editCountry.trim()
    ) {
      setEditError(
        "Program Title, Gurdwara / Venue, Date, and Country are required."
      );
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    try {
      const parsedTags = editTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12);

      const nextImageUrl =
        editImageUrl.trim() || lightboxFlyer.image_url;

      const patch = {
        title: editTitle.trim(),
        venue: editVenue.trim(),
        event_date: editDate.trim(),
        event_time: editTime.trim() || "Evening Program",
        country: editCountry.trim(),
        city: editCity.trim() || editCountry.trim(),
        category: editCategory,
        organizer_name:
          editOrganizer.trim() || lightboxFlyer.organizer_name || "Sangat Organizer",
        tags: parsedTags,
        notes: editNotes.trim(),
        image_url: nextImageUrl,
        ...(isAdminOrEditor ? { is_verified_organizer: editVerified } : {}),
      };

      if (lightboxFlyer.isCuratedSample) {
        await mutateNewsLayout((curr) =>
          applyCardOverride(curr, lightboxFlyer.id, {
            title: patch.title,
            body: patch.notes,
            meta: {
              venue: patch.venue,
              event_date: patch.event_date,
              event_time: patch.event_time,
              country: patch.country,
              city: patch.city,
              category: patch.category,
              organizer_name: patch.organizer_name,
              tags: parsedTags.join(", "),
              image_url: nextImageUrl,
              is_verified_organizer: String(editVerified),
            },
          })
        );
      } else {
        await updateSamagamFlyerDoc(lightboxFlyer.id, patch);
      }

      setLightboxFlyer({
        ...lightboxFlyer,
        ...patch,
        edited_at: new Date().toISOString(),
      });
      setEditingFlyer(false);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : "Could not save flyer changes."
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenFlyer = useCallback((flyer: SamagamFlyerRecord) => {
    setLightboxFlyer(flyer);
    setZoomLevel(1);
  }, []);

  const cycleZoom = () => {
    setZoomLevel((prev) =>
      prev === 1 ? 1.75 : prev === 1.75 ? 2.5 : 1
    );
  };

  return (
    <section
      aria-label="Global Samagam and Programs Flyer Board"
      style={{
        backgroundColor: "var(--card-bg)",
        borderColor: "var(--card-border)",
      }}
      className="rounded-3xl border p-4 sm:p-8 shadow-sm space-y-6 min-w-0 max-w-full"
    >
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/40 bg-gold/12 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-gold">
              <Globe2 className="h-3.5 w-3.5" />
              Global Samagam &amp; Programs Board
            </span>
            <span
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--theme-text-muted)",
              }}
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
            >
              {allFlyers.length} programs worldwide
            </span>
          </div>
          <h2 className="font-serif text-2xl sm:text-4xl font-bold tracking-tight">
            Worldwide Kirtan Samagams, Camps &amp; Seva Flyers
          </h2>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs sm:text-sm max-w-2xl leading-relaxed"
          >
            Filter programs instantly by country or keyword, inspect high-res
            flyers with zoom, share direct links, or save dates straight to your
            calendar.
          </p>
        </div>

        <div className="shrink-0 flex flex-col items-start md:items-end gap-2 max-w-full">
          {canManageFlyers ? (
            <button
              type="button"
              onClick={handleOpenUpload}
              style={{
                background:
                  "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                color: "var(--cta-text)",
              }}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold shadow-md hover:brightness-105 transition"
            >
              <Plus className="h-4 w-4" />
              Post Samagam Flyer
            </button>
          ) : user ? (
            <button
              type="button"
              onClick={handleOpenUpload}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--card-border)",
                color: "var(--theme-text-primary)",
              }}
              className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-bold hover:border-gold transition"
            >
              <ShieldCheck className="h-4 w-4 text-gold" />
              Apply / Request Organizer Access
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenUpload}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--card-border)",
                color: "var(--theme-text-primary)",
              }}
              className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs sm:text-sm font-bold hover:border-gold transition"
            >
              <ShieldCheck className="h-4 w-4 text-gold" />
              Organizer Sign In to Post
            </button>
          )}
          {organizerRequestOpen && user && !canManageFlyers && (
            <div
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--card-border)",
              }}
              className="max-w-xs rounded-2xl border p-3.5 text-xs space-y-2 shadow-lg"
            >
              <p className="font-bold text-gold">
                Trusted Flyer Contributors Only
              </p>
              <p
                style={{ color: "var(--theme-text-muted)" }}
                className="leading-relaxed"
              >
                To keep Samagam listings authentic, flyer uploads are enabled
                for <strong>Verified Organizers</strong>,{" "}
                <strong>Page Editors</strong>, and <strong>Sevadars</strong>.
                Introduce your Gurdwara or jatha in Sangat Lounge to request
                access.
              </p>
              <Link
                href="/sangat?tab=lounge&channel=diaspora-talk"
                className="inline-flex items-center gap-1 font-bold text-gold hover:underline"
              >
                Request Access in Sangat Lounge →
              </Link>
            </div>
          )}
          {showSignInHint && !user && (
            <div
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs"
            >
              <span>Organizers sign in to upload flyers:</span>
              <Link
                href="/login?next=%2Fnews"
                className="font-bold text-gold hover:underline"
              >
                Sign In →
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Smart Country Pills + Search + Category & Tag Filters */}
      <div
        style={{
          backgroundColor: "var(--bg-tertiary)",
          borderColor: "var(--border-subtle)",
        }}
        className="rounded-2xl border p-4 space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Country Pills (single-row swipe strip on mobile) */}
          <div
            role="tablist"
            aria-label="Filter flyers by country"
            className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full sm:flex-wrap items-center gap-1.5 min-w-0"
          >
            {countryPills.map((c) => {
              const active = selectedCountry === c.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    React.startTransition(() => setSelectedCountry(c.name))
                  }
                  style={
                    active
                      ? undefined
                      : {
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }
                  }
                  className={`relative shrink-0 min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 sm:px-3 sm:py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "border-transparent text-[#18181B]"
                      : "hover:border-gold"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="flyer-country-pill"
                      transition={FUTURISTIC_SPRING}
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-gold to-saffron shadow-sm"
                    />
                  )}
                  <span className="relative z-10">
                    {c.name}
                  </span>
                  <span
                    className={`relative z-10 rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                      active ? "bg-black/15" : "bg-black/10 dark:bg-white/10"
                    }`}
                  >
                    {c.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative w-full lg:w-72 shrink-0">
            <Search
              style={{ color: "var(--theme-text-muted)" }}
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search city, Gurdwara, jatha, tag…"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="w-full rounded-xl border py-2 pl-9 pr-3 text-xs sm:text-sm focus:border-gold focus:outline-none"
            />
          </div>
        </div>

        {/* Category Filter Row (single-row swipe strip on mobile) */}
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full sm:flex-wrap items-center gap-1.5 pt-1 min-w-0">
          {["All", ...FLYER_CATEGORIES].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() =>
                  React.startTransition(() => setSelectedCategory(cat))
                }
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
                        color: "var(--theme-text-muted)",
                      }
                }
                className="shrink-0 min-h-[44px] sm:min-h-0 rounded-lg border px-3 py-1.5 sm:px-2.5 sm:py-1 text-[11px] font-semibold transition hover:text-[var(--text-primary)]"
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Keyword / Tag Chips */}
        {popularTags.length > 0 && (
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full sm:flex-wrap items-center gap-1.5 pt-2 border-t border-black/10 dark:border-white/10 min-w-0">
            <span
              style={{ color: "var(--theme-text-muted)" }}
              className="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider mr-1"
            >
              <Tag className="h-3 w-3 text-gold" />
              Tags:
            </span>
            {popularTags.map((tag) => {
              const active =
                selectedTag?.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    React.startTransition(() =>
                      setSelectedTag(active ? null : tag)
                    )
                  }
                  className={`shrink-0 rounded-full border px-2.5 py-1 sm:py-0.5 text-[11px] font-medium transition ${
                    active
                      ? "border-gold bg-gold/20 text-gold font-bold"
                      : "border-transparent bg-black/5 dark:bg-white/5 hover:border-gold/50"
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
            {(selectedCountry !== "All" ||
              selectedCategory !== "All" ||
              selectedTag ||
              searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCountry("All");
                  setSelectedCategory("All");
                  setSelectedTag(null);
                  setSearchQuery("");
                }}
                className="ml-auto text-[11px] font-bold text-gold hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>

      {editActive && (
        <div className="rounded-2xl border border-amber-400/50 bg-[#090D16]/90 px-4 py-2.5 text-xs text-slate-100 flex flex-wrap items-center justify-between gap-2 shadow-md">
          <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
            <Pencil className="h-3.5 w-3.5" />
            Samagam Flyer Live Editor Active (Reorder, Edit, Hide/Delete &amp; Poster Updates)
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {hiddenFlyersCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  void mutateNewsLayout((curr) =>
                    applyRestoreAllHiddenCards(curr)
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
              >
                <RotateCcw className="h-3 w-3" />
                Restore {hiddenFlyersCount} Hidden
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenUpload}
              style={{ color: "var(--on-gold)" }}
              className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-gold to-saffron px-3 py-1 text-[11px] font-semibold shadow-sm hover:brightness-105"
            >
              <Plus className="h-3.5 w-3.5" />
              + Add Flyer
            </button>
          </div>
        </div>
      )}

      {/* Flyer Cards Grid */}
      {!flyersLoaded ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="h-96 rounded-2xl border animate-pulse"
            />
          ))}
        </div>
      ) : allFlyers.length === 0 && flyersError ? (
        <div
          role="alert"
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-8 sm:p-10 text-center space-y-3"
        >
          <p className="font-serif text-xl font-bold">
            Samagam listings could not load
          </p>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs sm:text-sm max-w-md mx-auto"
          >
            This is usually a brief connection problem. Check your connection
            and try again.
          </p>
          <button
            type="button"
            onClick={() => {
              setFlyersLoaded(false);
              setFlyersReloadKey((k) => k + 1);
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-gold/50 px-4 py-2 text-xs font-bold text-gold hover:bg-gold/10"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        </div>
      ) : allFlyers.length === 0 ? (
        <div
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-8 sm:p-10 text-center space-y-4"
        >
          <span
            aria-hidden="true"
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-gold/40 text-gold"
          >
            <CalendarDays className="h-5 w-5" />
          </span>
          <p className="font-serif text-xl font-bold">
            No upcoming Samagams are listed yet
          </p>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs sm:text-sm max-w-md mx-auto"
          >
            When a Gurdwara or organiser shares a programme, its flyer, date
            and venue will appear here. Organisers can share a flyer for
            review.
          </p>
          <button
            type="button"
            onClick={handleOpenUpload}
            style={{ color: "var(--on-gold)" }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-gold to-saffron px-4 py-2 text-xs font-semibold shadow-sm hover:brightness-105"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Share a programme
          </button>
        </div>
      ) : filteredFlyers.length === 0 ? (
        <div
          style={{
            backgroundColor: "var(--bg-tertiary)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-2xl border p-10 text-center space-y-3"
        >
          <p className="font-serif text-xl font-bold">
            No Samagam flyers match your current filters
          </p>
          <p
            style={{ color: "var(--theme-text-muted)" }}
            className="text-xs sm:text-sm max-w-md mx-auto"
          >
            Try clearing your country or keyword filter, or post an upcoming
            Gurdwara program in this region.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCountry("All");
              setSelectedCategory("All");
              setSelectedTag(null);
              setSearchQuery("");
            }}
            className="rounded-xl border border-gold/50 px-4 py-2 text-xs font-bold text-gold hover:bg-gold/10"
          >
            Show All Worldwide Flyers
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 min-w-0 max-w-full">
          <AnimatePresence>
            {filteredFlyers.map((flyer, idx) => (
              <SamagamFlyerCard
                key={flyer.id}
                flyer={flyer}
                prefersReducedMotion={Boolean(prefersReducedMotion)}
                onOpen={handleOpenFlyer}
                editActive={editActive}
                isHidden={Boolean(newsLayout.cardOverrides[flyer.id]?.hidden)}
                index={idx}
                totalCount={filteredFlyers.length}
                onNudge={handleNudgeFlyer}
                onInlineEdit={(target) => {
                  pendingInlineEditRef.current = true;
                  setLightboxFlyer(target);
                  setZoomLevel(1);
                  startEditingFlyer(target);
                }}
                onToggleHide={handleToggleHideFlyer}
                onQuickDelete={handleQuickDeleteFlyer}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* ====================================================================
          HIGH-CONTRAST FLYER LIGHTBOX MODAL WITH ZOOM, SHARE & .ICS EXPORT
      ==================================================================== */}
      <ModalPortal lockScroll={Boolean(lightboxFlyer)}>
        <AnimatePresence>
          {lightboxFlyer && (
            <motion.div
              ref={lightboxScrollRef}
              key="flyer-lightbox-backdrop"
              role="dialog"
              aria-modal="true"
              aria-label={lightboxFlyer.title}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0.1 : 0.2 }}
              onClick={(e) => {
                if (e.target === e.currentTarget) setLightboxFlyer(null);
              }}
              className="fixed inset-0 z-[100] h-[100dvh] w-full overflow-y-auto overscroll-contain flex items-stretch md:items-center justify-center bg-black/80 p-0 md:p-6 backdrop-blur-sm"
            >
              <motion.div
                key={`flyer-lightbox-card-${lightboxFlyer.id}`}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 16, scale: 0.96 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 12, scale: 0.97 }
                }
                transition={FUTURISTIC_SPRING}
                style={{
                  backgroundColor: "var(--card-bg)",
                  borderColor: "var(--card-border)",
                  color: "var(--text-primary)",
                }}
                className="w-full min-h-[100dvh] md:min-h-0 md:max-w-5xl md:max-h-[90vh] overflow-y-auto md:overflow-hidden rounded-none md:rounded-3xl border-0 md:border shadow-2xl grid grid-cols-1 lg:grid-cols-12 pb-[env(safe-area-inset-bottom)]"
              >
              {/* Left: Zoomable Flyer Image Viewport */}
              <div
                style={{ backgroundColor: "var(--bg-tertiary)" }}
                className="lg:col-span-7 relative flex flex-col min-h-[280px] max-h-[52vh] lg:max-h-[90vh]"
              >
                <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
                  <span className="pointer-events-auto rounded-full border border-white/20 bg-black/75 px-3 py-1 text-[11px] font-bold text-amber-200">
                    Zoom: {zoomLevel}×
                  </span>
                  <button
                    type="button"
                    onClick={cycleZoom}
                    className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/75 px-3 py-1 text-xs font-bold text-white hover:border-amber-400"
                  >
                    {zoomLevel > 1 ? (
                      <>
                        <ZoomOut className="h-3.5 w-3.5" />
                        Cycle Zoom
                      </>
                    ) : (
                      <>
                        <ZoomIn className="h-3.5 w-3.5" />
                        Zoom Flyer
                      </>
                    )}
                  </button>
                </div>

                <div
                  onClick={cycleZoom}
                  className="flex-1 overflow-auto flex items-center justify-center p-4 cursor-zoom-in"
                >
                  {!lightboxFlyer.image_url || lightboxImgFailed ? (
                    <div className="w-full h-full min-h-[260px] rounded-xl overflow-hidden">
                      <SamagamArtFallback
                        title={lightboxFlyer.title}
                        category={lightboxFlyer.category}
                        city={lightboxFlyer.city}
                      />
                    </div>
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={lightboxFlyer.image_url}
                      alt={lightboxFlyer.title}
                      loading="lazy"
                      decoding="async"
                      onError={() => setLightboxImgFailed(true)}
                      style={{
                        transform: `scale(${zoomLevel})`,
                        transformOrigin: "center center",
                      }}
                      className="max-h-full w-auto max-w-full rounded-xl object-contain transition-transform duration-300 ease-out select-none"
                    />
                  )}
                </div>
              </div>

              {/* Right: Full Event Details & Actions */}
              <div className="lg:col-span-5 flex flex-col lg:max-h-[90vh] overflow-y-auto p-4 sm:p-6 space-y-5 border-t lg:border-t-0 lg:border-l border-white/10 min-w-0">
                <div
                  style={{ backgroundColor: "var(--card-bg)" }}
                  className="sticky top-0 z-20 px-4 py-2 sm:static sm:px-0 sm:py-0 flex items-start justify-between gap-3 border-b sm:border-b-0 border-white/10"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-gold/40 bg-gold/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-gold">
                        {lightboxFlyer.category}
                      </span>
                      {lightboxFlyer.is_verified_organizer && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-500">
                          <BadgeCheck className="h-3 w-3" />
                          Verified Official Organizer
                        </span>
                      )}
                      {lightboxFlyer.edited_at && (
                        <span
                          title={new Date(lightboxFlyer.edited_at).toLocaleString()}
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--theme-text-muted)",
                          }}
                          className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                        >
                          Edited
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-2xl font-bold leading-snug">
                      {lightboxFlyer.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => setLightboxFlyer(null)}
                    aria-label="Close flyer lightbox"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="inline-flex h-11 w-11 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl border hover:border-gold"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {editingFlyer ? (
                  <form
                    onSubmit={(e) => void handleSaveFlyerEdit(e)}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-2xl border p-4 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gold">
                        Edit Samagam Flyer Details
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingFlyer(false)}
                        className="text-[11px] font-semibold hover:underline"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="space-y-1">
                      <label
                        style={{ color: "var(--theme-text-muted)" }}
                        className="block text-[11px] font-semibold"
                      >
                        Program Title
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          style={{ color: "var(--theme-text-muted)" }}
                          className="block text-[11px] font-semibold"
                        >
                          Gurdwara / Venue
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={160}
                          value={editVenue}
                          onChange={(e) => setEditVenue(e.target.value)}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          style={{ color: "var(--theme-text-muted)" }}
                          className="block text-[11px] font-semibold"
                        >
                          Category
                        </label>
                        <select
                          value={editCategory}
                          onChange={(e) =>
                            setEditCategory(e.target.value as FlyerCategory)
                          }
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                        >
                          {FLYER_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          style={{ color: "var(--theme-text-muted)" }}
                          className="block text-[11px] font-semibold"
                        >
                          Date
                        </label>
                        <input
                          type="date"
                          required
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          style={{ color: "var(--theme-text-muted)" }}
                          className="block text-[11px] font-semibold"
                        >
                          Time
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                          placeholder="e.g., 6:00 PM – 9:00 PM"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          style={{ color: "var(--theme-text-muted)" }}
                          className="block text-[11px] font-semibold"
                        >
                          Country
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={editCountry}
                          onChange={(e) => setEditCountry(e.target.value)}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          style={{ color: "var(--theme-text-muted)" }}
                          className="block text-[11px] font-semibold"
                        >
                          City
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={editCity}
                          onChange={(e) => setEditCity(e.target.value)}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label
                          style={{ color: "var(--theme-text-muted)" }}
                          className="block text-[11px] font-semibold"
                        >
                          Organizer Name
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={editOrganizer}
                          onChange={(e) => setEditOrganizer(e.target.value)}
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          style={{ color: "var(--theme-text-muted)" }}
                          className="block text-[11px] font-semibold"
                        >
                          Tags (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={editTags}
                          onChange={(e) => setEditTags(e.target.value)}
                          placeholder="Akhand Kirtan, Langar"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        style={{ color: "var(--theme-text-muted)" }}
                        className="block text-[11px] font-semibold"
                      >
                        Poster Image URL (or upload new poster)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="url"
                          value={editImageUrl}
                          onChange={(e) => setEditImageUrl(e.target.value)}
                          placeholder="https://..."
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                          className="flex-1 min-w-[180px] rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                        />
                        <label className="cursor-pointer inline-flex items-center gap-1 rounded-xl border border-gold/50 px-3 py-2 text-[11px] font-bold text-gold hover:bg-gold/10">
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {uploadingReplacementPoster
                              ? "Uploading…"
                              : "Upload"}
                          </span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={uploadingReplacementPoster}
                            onChange={(e) => void handleReplacePosterUpload(e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {isAdminOrEditor && (
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editVerified}
                          onChange={(e) => setEditVerified(e.target.checked)}
                          className="h-4 w-4 rounded accent-gold"
                        />
                        <span>Show Verified Organizer badge on card</span>
                      </label>
                    )}

                    <div className="space-y-1">
                      <label
                        style={{ color: "var(--theme-text-muted)" }}
                        className="block text-[11px] font-semibold"
                      >
                        Notes / Program Details
                      </label>
                      <textarea
                        rows={3}
                        maxLength={800}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                        className="w-full rounded-xl border px-3 py-2 text-xs focus:border-gold focus:outline-none"
                      />
                    </div>

                    {editError && (
                      <p className="text-xs font-semibold text-red-400">
                        {editError}
                      </p>
                    )}

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => setEditingFlyer(false)}
                        style={{ borderColor: "var(--border-subtle)" }}
                        className="rounded-xl border px-3.5 py-2 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        style={{
                          background:
                            "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                          color: "var(--cta-text)",
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        {savingEdit ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Saving…
                          </>
                        ) : (
                          "Save Flyer Changes"
                        )}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                <div
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-2xl border p-4 space-y-2.5 text-xs sm:text-sm"
                >
                  <p className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 shrink-0 mt-0.5 text-gold" />
                    <span>
                      <strong>{lightboxFlyer.venue}</strong>
                      <br />
                      <span style={{ color: "var(--theme-text-muted)" }}>
                        {lightboxFlyer.city}, {lightboxFlyer.country}
                      </span>
                    </span>
                  </p>
                  <p className="flex items-start gap-2">
                    <Clock className="h-4 w-4 shrink-0 mt-0.5 text-gold" />
                    <span>
                      <strong>{formatEventDateLabel(lightboxFlyer.event_date)}</strong>
                      <br />
                      <span style={{ color: "var(--theme-text-muted)" }}>
                        {lightboxFlyer.event_time}
                      </span>
                    </span>
                  </p>
                  <p className="flex items-start gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-gold" />
                    <span>
                      Organized by <strong>{lightboxFlyer.organizer_name}</strong>
                    </span>
                  </p>
                </div>

                {lightboxFlyer.notes && (
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-xs sm:text-sm leading-relaxed"
                  >
                    {lightboxFlyer.notes}
                  </p>
                )}

                {lightboxFlyer.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {lightboxFlyer.tags.map((tag) => (
                      <span
                        key={tag}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Actions: Calendar (.ics) & Share Link */}
                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadSamagamIcs(lightboxFlyer)}
                    style={{
                      background:
                        "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                      color: "var(--cta-text)",
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm hover:brightness-105"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    Add to Calendar (.ics)
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareFlyer(lightboxFlyer)}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-bold hover:border-gold"
                  >
                    {shareCopied ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-500" />
                        Copied Link
                      </>
                    ) : (
                      <>
                        <Share2 className="h-4 w-4 text-gold" />
                        Share Link
                      </>
                    )}
                  </button>

                  <ReportContentButton
                    targetType="samagam_flyer"
                    targetId={lightboxFlyer.id}
                    targetTitle={lightboxFlyer.title}
                    contentExcerpt={`${lightboxFlyer.venue}, ${lightboxFlyer.city}, ${lightboxFlyer.country} — ${lightboxFlyer.notes || lightboxFlyer.organizer_name}`}
                    targetAuthorUid={lightboxFlyer.created_by_uid}
                    targetAuthorName={lightboxFlyer.organizer_name}
                  />
                </div>
                  </>
                )}

                {/* Owner / Editor / Admin Controls */}
                {canEditFlyer(lightboxFlyer) && (
                    <div
                      style={{ borderColor: "var(--border-subtle)" }}
                      className="pt-3 border-t flex flex-wrap items-center justify-between gap-2"
                    >
                      {!editingFlyer && (
                        <button
                          type="button"
                          disabled={lightboxBusy}
                          onClick={() => startEditingFlyer(lightboxFlyer)}
                          style={{
                            backgroundColor: "var(--bg-tertiary)",
                            borderColor: "var(--brand-pill-border, var(--border-subtle))",
                            color: "var(--accent-text, var(--accent-primary))",
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold hover:border-gold disabled:opacity-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Flyer
                        </button>
                      )}
                      {isAdminOrEditor && !lightboxFlyer.isCuratedSample && (
                        <button
                          type="button"
                          disabled={lightboxBusy}
                          onClick={() => void handleToggleVerified(lightboxFlyer)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-500 hover:bg-emerald-500/20 disabled:opacity-50"
                        >
                          <BadgeCheck className="h-3.5 w-3.5" />
                          {lightboxFlyer.is_verified_organizer
                            ? "Revoke Verified Badge"
                            : "Mark Official Verified"}
                        </button>
                      )}
                      {!lightboxFlyer.isCuratedSample && (
                        <button
                          type="button"
                          disabled={lightboxBusy}
                          onClick={() => void handleDeleteFlyer(lightboxFlyer)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/20 disabled:opacity-50 ml-auto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Flyer
                        </button>
                      )}
                    </div>
                  )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </ModalPortal>

      {/* ====================================================================
          UPLOAD SAMAGAM FLYER MODAL
      ==================================================================== */}
      <ModalPortal lockScroll={Boolean(uploadOpen && user && canManageFlyers)}>
      <AnimatePresence>
        {uploadOpen && user && canManageFlyers && (
          <motion.div
            ref={uploadScrollRef}
            key="flyer-upload-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Post a Global Samagam Flyer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.2 }}
            onClick={(e) => {
              if (e.target === e.currentTarget && !submitting) {
                setUploadOpen(false);
              }
            }}
            className="fixed inset-0 z-[100] h-[100dvh] w-full flex items-stretch md:items-center justify-center bg-black/75 p-0 md:p-5 backdrop-blur-sm overflow-y-auto overscroll-contain"
          >
            <motion.form
              key="flyer-upload-form"
              onSubmit={(e) => void handleSubmitFlyer(e)}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 16, scale: 0.97 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 10, scale: 0.98 }
              }
              transition={FUTURISTIC_SPRING}
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--brand-pill-border, var(--border-subtle))",
                color: "var(--text-primary)",
              }}
              className="w-full min-h-[100dvh] md:min-h-0 md:max-w-2xl md:max-h-[90vh] overflow-y-auto overscroll-contain rounded-none md:rounded-3xl border-0 md:border p-4 sm:p-7 shadow-2xl space-y-5 md:my-auto pb-[calc(env(safe-area-inset-bottom)+1.5rem)]"
            >
              <div
                style={{ backgroundColor: "var(--bg-surface)" }}
                className="sticky top-0 z-20 px-4 py-2 sm:static sm:px-0 sm:py-0 flex items-start justify-between gap-3 border-b sm:border-b-0 border-white/10"
              >
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold">
                    Global Samagam Board • Firebase Storage Upload
                  </span>
                  <h3 className="font-serif text-2xl font-bold mt-0.5">
                    Post a Samagam or Program Flyer
                  </h3>
                  {isAdmin && (
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-500">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      Admin posting automatically carries the Verified Official
                      Organizer badge.
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setUploadOpen(false)}
                  aria-label="Close flyer upload modal"
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="inline-flex h-11 w-11 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-xl border hover:border-gold"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Image Upload Dropzone */}
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handlePickFile(e.target.files?.[0])}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: previewUrl
                      ? "var(--accent-primary)"
                      : "var(--border-subtle)",
                  }}
                  className="w-full rounded-2xl border-2 border-dashed p-4 text-center hover:border-gold transition"
                >
                  {previewUrl ? (
                    <div className="flex flex-col sm:flex-row items-center gap-4 text-left">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={previewUrl}
                        alt="Flyer preview"
                        loading="lazy"
                        decoding="async"
                        className="h-28 w-24 rounded-xl object-cover border border-gold/50 shrink-0"
                      />
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-gold">
                          Flyer Selected: {file?.name}
                        </p>
                        <p
                          style={{ color: "var(--theme-text-muted)" }}
                          className="text-[11px]"
                        >
                          Click to replace image (JPG, PNG, or WebP • max 5MB)
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="py-4 space-y-1.5">
                      <ImagePlus className="mx-auto h-7 w-7 text-gold" />
                      <p className="text-xs font-bold">
                        Click to upload event flyer / poster
                      </p>
                      <p
                        style={{ color: "var(--theme-text-muted)" }}
                        className="text-[11px]"
                      >
                        JPG, PNG, or WebP up to 5 MB
                      </p>
                    </div>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold">
                    Program Title *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Annual Winter Youth Kirtan Samagam"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold">
                    Gurdwara / Venue *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="e.g., Sri Guru Singh Sabha Gurdwara, Southall"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold">Date *</label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold">Time *</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    placeholder="e.g., 6:00 PM – 9:30 PM"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold">Country *</label>
                  <select
                    value={countryChoice}
                    onChange={(e) => setCountryChoice(e.target.value)}
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                  >
                    {FLYER_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__custom__">Other (Specify Country)…</option>
                  </select>
                </div>

                {countryChoice === "__custom__" ? (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">
                      Custom Country *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={customCountry}
                      onChange={(e) => setCustomCountry(e.target.value)}
                      placeholder="e.g., Malaysia, Kenya, NZ"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                    />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">City *</label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g., London, Brampton, Amritsar"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                    />
                  </div>
                )}

                {countryChoice === "__custom__" && (
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-semibold">City *</label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g., Kuala Lumpur, Nairobi, Auckland"
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold">Category *</label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as FlyerCategory)
                    }
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                  >
                    {FLYER_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold">
                    Official Organizer Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={organizerName}
                    onChange={(e) => setOrganizerName(e.target.value)}
                    placeholder="e.g., Gurdwara Management / Youth Jatha"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-2">
                  <label className="text-xs font-semibold">
                    Keywords / Tags (comma separated)
                  </label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="Akhand Kirtan, Tanti Saaj, Amrit Sanchar, Langar"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGESTED_FLYER_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleAppendQuickTag(tag)}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium hover:border-gold"
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold">
                    Program Details / Notes (optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={800}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Key speakers, Ragi Jathas, livestream notes, or transport info…"
                    style={{
                      backgroundColor: "var(--bg-tertiary)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm focus:border-gold focus:outline-none"
                  />
                </div>
              </div>

              {formError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-400">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setUploadOpen(false)}
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-xl border px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    background:
                      "linear-gradient(135deg, var(--cta-from), var(--cta-to))",
                    color: "var(--cta-text)",
                  }}
                  className="inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold shadow-md hover:brightness-105 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Publishing Flyer…
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      Publish Samagam Flyer
                    </>
                  )}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
      </ModalPortal>
    </section>
  );
}

export default SamagamFlyerBoard;
