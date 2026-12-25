"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { COMMONS_ART, ChitrakariCardHeader } from "@/components/chitrakari-card-header";
import {
  EditableHeritageImage,
  useAdminEditMode,
  useCmsSiteState,
  resolveCmsFontFamily,
  resolveCmsHeadingClass,
  resolveCmsBodyClass,
  resolveCmsGurmukhiClass,
  resolveCmsGridClass,
  resolveCmsCardLayoutClass,
  getPageTransitionClass,
} from "@/components/editable-heritage-image";
import {
  InlineTopicEditor,
  InlineOrderControls,
  InlineSectionBanner,
  SlidePresentationCanvas,
  GodModeText,
  GodModeBox,
  HiddenItemBadgeBar,
  applyCmsVisibilityOrder,
  useGodModeTextValue,
  useVerifiedLiveEdit,
  type InlineTopicEditData,
} from "@/components/inline-cms-editor";
import { ModalPortal } from "@/components/ui/modal-portal";
import { EditableCardGrid } from "@/components/admin/editable-card-wrapper";
import { SikhiIcon } from "@/components/sikhi-icons";
import { AddEntry } from "@/components/cms/add-entry";
import { CmsMagneticCard, CmsSection, CmsText } from "@/components/cms/editable-text";
import { entry, useCollection } from "@/components/cms/use-collection";
import { MATRIARCH_PROFILES, type MatriarchCategory, type MatriarchProfile } from "@/lib/matriarchs";

function ConditionalSlideCanvas({
  enabled,
  children,
  ...props
}: React.ComponentProps<typeof SlidePresentationCanvas> & { enabled: boolean }) {
  if (!enabled) return <>{children}</>;
  return <SlidePresentationCanvas {...props}>{children}</SlidePresentationCanvas>;
}

const CATEGORIES: ("All" | MatriarchCategory)[] = [
  "All",
  "Spiritual Pioneers",
  "Battlefield Commanders",
  "Scholars & Diplomats",
  "Martyrs of 1700s & 1984",
];

export default function MatriarchsPage() {
  const cms = useCmsSiteState();
  const [liveEditMode] = useAdminEditMode();
  const isVerifiedLiveEdit = useVerifiedLiveEdit();
  const [selectedCategory, setSelectedCategory] =
    useState<"All" | MatriarchCategory>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeProfile, setActiveProfile] = useState<MatriarchProfile | null>(
    null
  );

  const profiles = useCollection("women", MATRIARCH_PROFILES);
  const filteredProfiles = useMemo(() => {
    const customEntries: MatriarchProfile[] = (
      cms.customTopics?.matriarchs || []
    ).map((ct, idx) => ({
      id: ct.id,
      numeral: String(MATRIARCH_PROFILES.length + idx + 1),
      name: ct.title,
      gurmukhiName: ct.gurmukhi || "ੴ",
      era: ct.subtitle || "Historical Archive",
      region: ct.badge || "Punjab",
      category: "Spiritual Pioneers",
      roleTitle: ct.badge || ct.subtitle || "Featured Profile",
      shortSummary: ct.description,
      fullBiography: ct.description,
      historiographicalNote: ct.source || "",
      primaryCitation: ct.source || "Admin Archive",
      keyQuoteOrEmblem: ct.gurmukhi || ct.title,
      image: cms.frames?.[ct.imageKey || ct.id]?.src || "",
    }));

    const combined = [...customEntries, ...profiles].map((p) => {
      const ov = cms.topicEdits?.[p.id];
      if (!ov) return p;
      return {
        ...p,
        name: ov.title || p.name,
        gurmukhiName: ov.gurmukhi || p.gurmukhiName,
        roleTitle: ov.subtitle || p.roleTitle,
        shortSummary: ov.description || p.shortSummary,
        fullBiography: ov.description || p.fullBiography,
        primaryCitation: ov.source || p.primaryCitation,
      };
    });

    const filtered = combined.filter((p) => {
      const catMatch =
        selectedCategory === "All" || p.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return catMatch;
      return (
        catMatch &&
        (p.name.toLowerCase().includes(q) ||
          p.roleTitle.toLowerCase().includes(q) ||
          p.shortSummary.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q) ||
          p.gurmukhiName.includes(q))
      );
    });

    return applyCmsVisibilityOrder(
      filtered,
      (p) => p.id,
      "matriarchs",
      cms,
      isVerifiedLiveEdit
    );
  }, [selectedCategory, searchQuery, cms, isVerifiedLiveEdit, profiles]);

  useEffect(() => {
    if (!activeProfile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveProfile(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeProfile]);

  const layoutCfg = cms.layoutConfig || {};
  const searchPlaceholder = useGodModeTextValue(
    "matriarchs-search-placeholder",
    "Search by name, battle, or era..."
  );
  const pageFont = resolveCmsFontFamily(layoutCfg.fontFamily);
  const headingSizeCls = resolveCmsHeadingClass(layoutCfg.headingScale);
  const bodySizeCls = resolveCmsBodyClass(layoutCfg.bodyScale);
  const gurmukhiSizeCls = resolveCmsGurmukhiClass(layoutCfg.gurmukhiScale);

  return (
    <div
      style={{
        backgroundColor: "transparent",
        color: "var(--text-primary)",
        fontFamily: pageFont,
      }}
      className={`min-h-screen flex flex-col ${getPageTransitionClass(layoutCfg.pageTransition)}`}
    >
      <Header solid />

      <main aria-label="Sikh Matriarchs and Warriors Archive" className="flex-1 flex flex-col max-w-7xl w-full min-w-0 max-w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8 sm:space-y-10 pb-28">
        <InlineSectionBanner
          sectionId="matriarchs-archive"
          pageKey="matriarchs"
          defaultTitle="The Spirit of Kaur"
        />

        <CmsSection sectionKey="matriarchs.hero" label="Matriarchs Hero Banner" defaultOrder={0}>
        {/* Hero Banner */}
        {(() => {
          const matSec = (
            cms as unknown as {
              sectionLayoutMap?: Record<
                string,
                {
                  titleAlign?: "left" | "center" | "right";
                  widthMode?: "full" | "contained" | "compact";
                  customTitle?: string;
                  customSubtitle?: string;
                  hidden?: boolean;
                }
              >;
            }
          ).sectionLayoutMap?.["matriarchs-archive"];
          if (matSec?.hidden) return null;
          const heroOv = cms.topicEdits?.["matriarchs-hero-header"] as
            | InlineTopicEditData
            | undefined;
          const heroHeadingCls = heroOv?.fontScale
            ? resolveCmsHeadingClass(heroOv.fontScale)
            : "";
          const heroBodyCls = heroOv?.fontScale
            ? resolveCmsBodyClass(heroOv.fontScale)
            : "text-sm sm:text-base";
          const alignCls =
            matSec?.titleAlign === "center"
              ? "text-center mx-auto"
              : matSec?.titleAlign === "right"
                ? "text-right ml-auto"
                : "text-left";
          const widthCls =
            matSec?.widthMode === "compact"
              ? "max-w-3xl mx-auto"
              : matSec?.widthMode === "contained"
                ? "max-w-5xl mx-auto"
                : "w-full";
          return (
        <GodModeBox id="matriarchs-hero-box" pageKey="matriarchs" label="Hero Section">
        <section
          style={{
            fontFamily: heroOv?.fontFamily
              ? resolveCmsFontFamily(heroOv.fontFamily)
              : undefined,
          }}
          className={`theme-card rounded-2xl border p-5 sm:p-8 md:p-10 min-w-0 max-w-full ${widthCls}`}
        >
          <div className="flex justify-end mb-2">
            <InlineTopicEditor
              itemId="matriarchs-hero-header"
              label="Edit Hero Banner"
              defaults={{
                title:
                  matSec?.customTitle ||
                  "The Spirit of Kaur",
                gurmukhi: "ਸੋ ਕਿਉ ਮੰਦਾ ਆਖੀਐ ਜਿਤੁ ਜੰਮਹਿ ਰਾਜਾਨ",
                badge: "WITH GRATITUDE",
                subtitle:
                  matSec?.customSubtitle ||
                  "A space for gratitude, recognition and respect for the women of the Sikh tradition. Guru Nanak Dev Ji speaks of their dignity on Ang 473. Here we remember, with thanks, women whose courage, wisdom and service shaped the Panth.",
              }}
            />
          </div>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-8 min-w-0">
            <div className={`space-y-3 max-w-3xl min-w-0 ${alignCls}`}>
              <div className="flex flex-wrap items-center gap-2.5">
                <CmsText
                  slotKey="matriarchs.hero.eyebrow"
                  label="Matriarchs Hero Eyebrow"
                  as="span"
                  defaultText={heroOv?.badge || "WITH GRATITUDE"}
                  className="text-[11px] font-bold uppercase tracking-[0.22em] text-gold px-3 py-1 rounded-full border border-gold/40 bg-[#121C15]"
                />
                <CmsText
                  slotKey="canonical.matriarchs.hero.gurmukhi"
                  label="Matriarchs Hero Ang 473 Pankti"
                  as="span"
                  lang="pa"
                  lockedCanonical
                  defaultText={heroOv?.gurmukhi || "ਸੋ ਕਿਉ ਮੰਦਾ ਆਖੀਐ ਜਿਤੁ ਜੰਮਹਿ ਰਾਜਾਨ"}
                  className="font-gurmukhi text-sm text-saffron"
                />
              </div>
              <CmsText
                slotKey="matriarchs.hero.title"
                label="Matriarchs Hero Title"
                as="h1"
                defaultText={
                  heroOv?.title ||
                  matSec?.customTitle ||
                  "The Spirit of Kaur"
                }
                style={{
                  color: heroOv?.textColor || "var(--text-primary)",
                }}
                className={`text-2xl sm:text-4xl lg:text-5xl ${heroHeadingCls} font-serif font-bold tracking-tight`}
              />
              <CmsText
                slotKey="matriarchs.hero.subtitle"
                label="Matriarchs Hero Subtitle"
                as="p"
                defaultText={
                  heroOv?.subtitle ||
                  heroOv?.description ||
                  matSec?.customSubtitle ||
                  "A space for gratitude, recognition and respect for the women of the Sikh tradition. Guru Nanak Dev Ji speaks of their dignity on Ang 473. Here we remember, with thanks, women whose courage, wisdom and service shaped the Panth."
                }
                style={{ color: "var(--theme-text-muted)" }}
                className={`${heroBodyCls} leading-relaxed`}
              />
            </div>

            <GodModeBox id="matriarchs-quote-box" pageKey="matriarchs" label="Ang 473 Quote Box" className="w-full lg:w-auto lg:max-w-xs shrink-0 min-w-0">
            <div
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="p-5 rounded-2xl border text-center w-full lg:max-w-xs space-y-1.5 min-w-0"
            >
              <CmsText
                slotKey="canonical.matriarchs.quote.gurmukhi"
                label="Ang 473 Quote (Gurmukhi)"
                as="p"
                lang="pa"
                lockedCanonical
                defaultText="ਸੋ ਕਿਉ ਮੰਦਾ ਆਖੀਐ ਜਿਤੁ ਜੰਮਹਿ ਰਾਜਾਨ ॥"
                className="font-gurmukhi text-xl font-semibold text-gold"
              />
              <CmsText
                slotKey="canonical.matriarchs.quote.translation"
                label="Ang 473 Quote (Translation)"
                as="p"
                lockedCanonical
                defaultText="“Why call her inferior, from whom sovereigns are born?”"
                className="text-xs text-[#4A554E] italic"
              />
              <CmsText
                slotKey="canonical.matriarchs.quote.citation"
                label="Ang 473 Citation"
                as="span"
                lockedCanonical
                defaultText="— Sri Guru Granth Sahib Ji, Ang 473"
                className="text-[11px] font-bold text-saffron block"
              />
            </div>
            </GodModeBox>
          </div>
        </section>
        </GodModeBox>
          );
        })()}
        </CmsSection>

        <CmsSection sectionKey="matriarchs.filters" label="Matriarchs Category Filter & Search" defaultOrder={1}>
        {/* Category Filter Pills & Search Bar */}
        <GodModeBox id="matriarchs-filter-search-bar" pageKey="matriarchs" label="Filter & Search Bar">
        <section className="theme-card p-4 sm:p-6 rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0 max-w-full">
          <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-2 max-w-full min-w-0">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                style={selectedCategory === cat ? { color: "var(--on-gold)" } : undefined}
                className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-xl text-xs transition ${
                  selectedCategory === cat
                    ? "bg-gradient-to-r from-gold to-saffron text-on-gold font-semibold shadow-sm"
                    : "bg-[var(--bg-tertiary)] border border-[var(--card-border)] text-[var(--theme-text-muted)] font-bold hover:border-[var(--accent-primary)] hover:text-[var(--theme-text-primary)]"
                }`}
              >
                <GodModeText
                  id={`matriarchs-cat-${cat.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                  pageKey="matriarchs"
                  tag="span"
                  defaultText={cat}
                />
              </button>
            ))}
          </div>

          <GodModeBox id="matriarchs-search-input-box" pageKey="matriarchs" label="Search Box" className="w-full lg:w-80">
            <GodModeText
              id="matriarchs-search-placeholder"
              pageKey="matriarchs"
              tag="span"
              defaultText="Search by name, battle, or era..."
              style={{ color: "var(--theme-text-muted)" }}
              className="block text-[10px] font-bold uppercase tracking-wider mb-1"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Search Matriarchs and Warriors"
              className="w-full rounded-xl border border-gold/45 bg-[#121C15] px-4 py-2.5 text-xs sm:text-sm focus:outline-none focus:border-gold"
            />
          </GodModeBox>
        </section>
        </GodModeBox>
        </CmsSection>

        <CmsSection sectionKey="matriarchs.grid" label="Matriarchs Biography Archive Grid" defaultOrder={2}>
        {/* 13 Matriarchs & Warriors Grid */}
        <div className="mb-4 empty:hidden"><AddEntry collection="women" /></div>
        <EditableCardGrid
          pageSlug="matriarchs"
          items={filteredProfiles}
          getId={(p) => p.id}
          getDefaults={(p) => ({
            title: p.name,
            subtitle: p.roleTitle,
            body: p.shortSummary,
          })}
          defaultGridClassName="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch"
          renderItem={(profile, layoutOv) => {
            const matriarchIds = filteredProfiles.map((p) => p.id);
            const ov = cms.topicEdits?.[profile.id] as InlineTopicEditData | undefined;
            const cardHeadingCls = ov?.fontScale
              ? resolveCmsHeadingClass(ov.fontScale)
              : headingSizeCls;
            const cardBodyCls = ov?.fontScale
              ? resolveCmsBodyClass(ov.fontScale)
              : bodySizeCls;
            const effectiveName = layoutOv.title || profile.name;
            const effectiveRole = layoutOv.subtitle || profile.roleTitle;
            const effectiveSummary = layoutOv.body || profile.shortSummary;

            return (
              <CmsMagneticCard
                as="article"
                key={profile.id}
                {...entry("women", profile.id)}
                style={{
                  fontFamily: ov?.fontFamily
                    ? resolveCmsFontFamily(ov.fontFamily)
                    : undefined,
                }}
                className={`theme-card theme-card-hover h-full min-w-0 max-w-full rounded-2xl border p-5 sm:p-6 transition-colors duration-150 flex flex-col justify-between gap-5 scroll-mt-28 ${
                  liveEditMode ? "overflow-visible" : ""
                } ${
                  (cms.archivedIds || []).includes(profile.id)
                    ? "opacity-55 ring-2 ring-amber-400/70"
                    : ""
                }`}
              >
              <div className="space-y-3">
                <HiddenItemBadgeBar itemId={profile.id} />
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <InlineOrderControls
                    pageKey="matriarchs"
                    itemId={profile.id}
                    allIds={matriarchIds}
                  />
                  <InlineTopicEditor
                    itemId={profile.id}
                    defaults={{
                      title: effectiveName,
                      gurmukhi: profile.gurmukhiName,
                      subtitle: effectiveRole,
                      badge: profile.category,
                      description: effectiveSummary,
                    }}
                  />
                </div>
                <EditableHeritageImage
                  imageKey={`matriarch-${profile.id}`}
                  legacyKeys={[profile.id, `chitrakari-${profile.id}`]}
                  defaultSrc={
                    profile.image ||
                    (COMMONS_ART[profile.id]?.file
                      ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(COMMONS_ART[profile.id].file)}?width=600`
                      : "")
                  }
                  alt={effectiveName}
                  defaultOrientation="natural"
                  defaultFit="contain-museum"
                  fallbackNode={
                    <div
                      className="h-44 w-full rounded-xl flex flex-col items-center justify-center gap-1.5 text-center px-4"
                      style={{
                        background:
                          "radial-gradient(circle at 50% 35%, rgba(197,155,39,0.22), #0B1020 75%)",
                        border: "2px double rgba(197,155,39,0.45)",
                      }}
                    >
                      <span className="font-serif text-lg font-bold text-[#F3C465]">
                        {profile.gurmukhiName}
                      </span>
                      <span className="text-[11px] text-[#FAF7F0]/70">
                        {effectiveName}
                      </span>
                    </div>
                  }
                />

                <div className="flex items-center justify-between gap-2">
                  <ConditionalSlideCanvas
                    enabled={isVerifiedLiveEdit}
                    id={`matriarch-icon-${profile.id}`}
                    pageKey="matriarchs"
                    label="Emblem & Numeral"
                    elementType="Icon"
                    isMicroElement={true}
                    className="inline-block w-fit"
                  >
                    <div className="flex items-center gap-2">
                      <SikhiIcon
                        name={
                          profile.category === "Battlefield Commanders"
                            ? "dhaal"
                            : "lotus-dome"
                        }
                        size={26}
                      />
                      <span
                        lang="pa"
                        className="h-8 w-8 rounded-lg bg-[#121C15] border border-gold/40 font-gurmukhi text-sm font-bold text-gold flex items-center justify-center"
                      >
                        {profile.numeral}
                      </span>
                    </div>
                  </ConditionalSlideCanvas>
                  <ConditionalSlideCanvas
                    enabled={isVerifiedLiveEdit}
                    id={`matriarch-badge-${profile.id}`}
                    pageKey="matriarchs"
                    label="Category Badge"
                    elementType="Badge"
                    isMicroElement={true}
                    className="inline-block w-fit"
                  >
                    <span
                      style={{ color: layoutCfg.accentColor || undefined }}
                      className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold px-2.5 py-1 rounded-full bg-[#121C15] border border-gold/30 inline-block"
                    >
                      {ov?.badge || profile.category}
                    </span>
                  </ConditionalSlideCanvas>
                </div>

                <div className="space-y-0.5">
                  <ConditionalSlideCanvas
                    enabled={isVerifiedLiveEdit}
                    id={`matriarch-pa-${profile.id}`}
                    pageKey="matriarchs"
                    label="Gurmukhi Name"
                    elementType="Text"
                    isMicroElement={true}
                  >
                    <p
                      lang="pa"
                      style={{ color: layoutCfg.accentColor || undefined }}
                      className={`font-gurmukhi ${gurmukhiSizeCls} font-medium text-saffron`}
                    >
                      {profile.gurmukhiName}
                    </p>
                  </ConditionalSlideCanvas>
                  <ConditionalSlideCanvas
                    enabled={isVerifiedLiveEdit}
                    id={`matriarch-title-${profile.id}`}
                    pageKey="matriarchs"
                    label="Title"
                    elementType="Text"
                    isMicroElement={true}
                  >
                    <h2
                      style={{
                        color: ov?.textColor || "var(--text-primary)",
                      }}
                      className={`${cardHeadingCls} font-serif font-bold mt-0.5`}
                    >
                      {effectiveName}
                    </h2>
                  </ConditionalSlideCanvas>
                  <p
                    style={{ color: "var(--accent-text)" }}
                    className="text-xs font-semibold mt-0.5"
                  >
                    {effectiveRole}
                  </p>
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className="text-[11px] font-medium mt-1"
                  >
                    {profile.era} • {profile.region}
                  </p>
                </div>

                <ConditionalSlideCanvas
                  enabled={isVerifiedLiveEdit}
                  id={`matriarch-desc-${profile.id}`}
                  pageKey="matriarchs"
                  label="Summary"
                  elementType="Text"
                  isMicroElement={true}
                >
                  <p
                    style={{ color: "var(--theme-text-muted)" }}
                    className={`${cardBodyCls} leading-relaxed`}
                  >
                    {effectiveSummary}
                  </p>
                </ConditionalSlideCanvas>

                <div
                  style={{
                    backgroundColor: "var(--bg-tertiary)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--accent-text)",
                  }}
                  className="p-3 rounded-xl border text-xs font-medium"
                >
                  {profile.keyQuoteOrEmblem}
                </div>
              </div>

              <div
                style={{ borderColor: "var(--border-subtle)" }}
                className="pt-3 border-t flex items-center justify-between gap-3"
              >
                <span
                  style={{ color: "var(--theme-text-muted)" }}
                  className="text-[11px] font-medium truncate"
                >
                  {profile.primaryCitation}
                </span>
                <ConditionalSlideCanvas
                  enabled={isVerifiedLiveEdit}
                  id={`matriarch-cta-${profile.id}`}
                  pageKey="matriarchs"
                  label="Bio Button"
                  elementType="Badge"
                  isMicroElement={true}
                  className="inline-block w-fit shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => setActiveProfile(profile)}
                    className="shrink-0 px-4 py-2 rounded-xl bg-gradient-to-r from-gold to-saffron text-on-gold text-xs font-semibold uppercase tracking-wider shadow-sm hover:brightness-105 transition"
                  >
                    Read Biography →
                  </button>
                </ConditionalSlideCanvas>
              </div>
            </CmsMagneticCard>
            );
          }}
        />
        </CmsSection>

        {/* Expandable Biography & Primary Citation Modal */}
        {activeProfile && (
          <ModalPortal>
            <div
              role="dialog"
              aria-modal="true"
              aria-label={activeProfile.name}
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setActiveProfile(null);
                }
              }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5 overflow-hidden"
            >
              <div
                style={{
                  borderColor: "var(--modal-border)",
                  color: "var(--theme-text-primary)",
                }}
                className="glass-modal w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl border overflow-hidden"
              >
                {/* Shrink-0 Top Header */}
                <div
                  style={{ borderColor: "var(--card-border)" }}
                  className="shrink-0 px-5 py-4 border-b flex justify-between items-start gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--accent-text)] px-2.5 py-0.5 rounded bg-[var(--bg-tertiary)] border border-[var(--card-border)]">
                        {activeProfile.category}
                      </span>
                      <span className="text-xs text-[var(--theme-text-muted)]">
                        {activeProfile.era} • {activeProfile.region}
                      </span>
                    </div>
                    <p
                      lang="pa"
                      className="font-gurmukhi text-lg font-semibold text-[var(--accent-text)]"
                    >
                      {activeProfile.gurmukhiName}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-serif font-bold text-[var(--theme-text-primary)] leading-snug">
                      {activeProfile.name}
                    </h2>
                    <p className="text-xs sm:text-sm font-semibold text-[var(--accent-text)] mt-0.5">
                      {activeProfile.roleTitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveProfile(null)}
                    aria-label="Close biography modal"
                    className="shrink-0 px-3.5 py-2 rounded-xl border border-[var(--card-border)] bg-[var(--bg-tertiary)] text-[var(--theme-text-primary)] text-xs font-bold hover:border-[var(--accent-primary)] transition"
                  >
                    ✕ Close
                  </button>
                </div>

                {/* Independently Scrollable Body */}
                <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
                  <EditableHeritageImage
                    imageKey={`matriarch-${activeProfile.id}`}
                    legacyKeys={[activeProfile.id, `chitrakari-${activeProfile.id}`]}
                    defaultSrc={
                      activeProfile.image ||
                      (COMMONS_ART[activeProfile.id]?.file
                        ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(COMMONS_ART[activeProfile.id].file)}?width=1000`
                        : "")
                    }
                    alt={activeProfile.name}
                    defaultOrientation="natural"
                    defaultFit="contain-museum"
                    fallbackNode={
                      <div
                        className="h-48 w-full rounded-xl flex flex-col items-center justify-center gap-1.5 text-center px-4"
                        style={{
                          background:
                            "radial-gradient(circle at 50% 35%, rgba(197,155,39,0.22), #0B1020 75%)",
                          border: "2px double rgba(197,155,39,0.45)",
                        }}
                      >
                        <span className="font-serif text-xl font-bold text-gold-light">
                          {activeProfile.gurmukhiName}
                        </span>
                        <span className="text-xs text-[#FAF7F0]/75">
                          {activeProfile.name}
                        </span>
                      </div>
                    }
                  />

                  <div className="space-y-4">
                    <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--card-border)] text-[var(--theme-text-primary)] space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-text)]">
                        ੧ · Historical Biography &amp; Sovereign Contributions
                      </h3>
                      <p className="text-sm sm:text-base leading-relaxed text-[var(--theme-text-primary)]">
                        {activeProfile.fullBiography}
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card-bg)] border border-[var(--card-border)] text-[var(--theme-text-primary)] space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-text)]">
                        ੨ · Confronting Historiographical Silence
                      </h3>
                      <p className="text-sm leading-relaxed text-[var(--theme-text-primary)]">
                        {activeProfile.historiographicalNote}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-[var(--card-bg)] border border-[var(--card-border)] text-[var(--theme-text-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <span className="font-bold uppercase tracking-wider text-[var(--accent-text)]">
                        Primary Historical &amp; Scriptural Citation:
                      </span>
                      <span className="font-semibold text-[var(--theme-text-primary)]">
                        {activeProfile.primaryCitation}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Shrink-0 Bottom Footer */}
                <div
                  style={{ borderColor: "var(--card-border)" }}
                  className="shrink-0 px-5 py-3.5 border-t flex flex-wrap items-center justify-between gap-3"
                >
                  <Link
                    href="/ask"
                    className="text-xs font-bold text-[var(--accent-text)] hover:underline"
                  >
                    Research {activeProfile.name} in Scriptural Inquiry →
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveProfile(null)}
                    style={{ color: "var(--on-gold)" }}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold to-saffron text-on-gold text-xs font-semibold uppercase tracking-wider shadow-sm hover:brightness-105 transition"
                  >
                    Done Reading
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}
      </main>

      <GodModeBox id="matriarchs-footer-box" pageKey="matriarchs" label="Page Footer">
        <div className="max-w-7xl mx-auto px-4 pt-4 text-center">
          <GodModeText
            id="matriarchs-footer-caption"
            pageKey="matriarchs"
            tag="p"
            defaultText="Sovereign Equality Archive • Sri Guru Granth Sahib Ji, Ang 473"
            className="text-xs font-semibold opacity-70"
          />
        </div>
        <Footer />
      </GodModeBox>
    </div>
  );
}
