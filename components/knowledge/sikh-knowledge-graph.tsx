"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Compass,
  GitBranch,
  LayoutGrid,
  Network,
  Search,
} from "lucide-react";
import { CmsSection, CmsText } from "@/components/cms/editable-text";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { useLocale } from "@/components/locale-provider";
import {
  KNOWLEDGE_EDGES,
  KNOWLEDGE_NODES,
  KNOWLEDGE_NODE_META,
  getConnectedEdges,
  getKnowledgeNodeById,
  getRelatedRecommendations,
  type KnowledgeEdgeStatus,
  type KnowledgeNode,
  type KnowledgeNodeType,
} from "@/lib/sikh-knowledge-graph";

type RelationshipFilter = "all" | KnowledgeEdgeStatus;
type ViewMode = "graph" | "directory";

interface GraphNodePosition {
  node: KnowledgeNode;
  x: number;
  y: number;
}

interface LiveResearchHit {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
}

const NODE_TYPE_ORDER: KnowledgeNodeType[] = [
  "guru",
  "personality",
  "event",
  "gurdwara",
  "location",
  "manuscript",
  "exhibition",
  "vocabulary",
  "publication",
];

function computeNodeLayout(nodes: KnowledgeNode[]): Map<string, GraphNodePosition> {
  const byType = new Map<KnowledgeNodeType, KnowledgeNode[]>();
  for (const t of NODE_TYPE_ORDER) byType.set(t, []);
  for (const node of nodes) {
    byType.get(node.type)?.push(node);
  }

  // Distribute node types across balanced orbital / layered columns in an 880x540 SVG viewBox
  const centerMap: Record<KnowledgeNodeType, { cx: number; cy: number; dx: number; dy: number }> = {
    guru: { cx: 105, cy: 265, dx: 0, dy: 78 },
    personality: { cx: 345, cy: 95, dx: 120, dy: 32 },
    event: { cx: 455, cy: 275, dx: 115, dy: 64 },
    gurdwara: { cx: 690, cy: 135, dx: 105, dy: 55 },
    location: { cx: 265, cy: 465, dx: 0, dy: 50 },
    manuscript: { cx: 665, cy: 325, dx: 115, dy: 62 },
    exhibition: { cx: 790, cy: 445, dx: 0, dy: 68 },
    vocabulary: { cx: 470, cy: 465, dx: 145, dy: 0 },
    publication: { cx: 785, cy: 225, dx: 0, dy: 70 },
  };

  const positions = new Map<string, GraphNodePosition>();

  for (const [type, list] of byType.entries()) {
    const cfg = centerMap[type];
    const count = list.length;
    list.forEach((node, idx) => {
      const offset = idx - (count - 1) / 2;
      const x = Math.max(76, Math.min(814, cfg.cx + offset * cfg.dx + ((idx % 2) * 18 - 9)));
      const y = Math.max(54, Math.min(486, cfg.cy + offset * cfg.dy));
      positions.set(node.id, { node, x, y });
    });
  }

  return positions;
}

export function SikhKnowledgeGraph() {
  const { locale } = useLocale();
  const isPunjabi = locale === "pa";

  const [selectedType, setSelectedType] = useState<"all" | KnowledgeNodeType>("all");
  const [relFilter, setRelFilter] = useState<RelationshipFilter>("all");
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("graph");
  const [selectedNodeId, setSelectedNodeId] = useState<string>("guru-nanak");
  const [livePublications, setLivePublications] = useState<LiveResearchHit[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const nodeParam = new URLSearchParams(window.location.search).get("node");
    if (nodeParam && getKnowledgeNodeById(nodeParam)) {
      setSelectedNodeId(nodeParam);
    }
  }, []);

  const visibleNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return KNOWLEDGE_NODES.filter((node) => {
      if (selectedType !== "all" && node.type !== selectedType) return false;
      if (relFilter !== "all") {
        const hasMatchingEdge = getConnectedEdges(node.id).some(
          (e) => e.status === relFilter
        );
        if (!hasMatchingEdge) return false;
      }
      if (!q) return true;
      const hay = `${node.labelEn} ${node.labelPa} ${node.summary} ${node.primaryCitation} ${node.tags.join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [selectedType, relFilter, query]);

  const activeNode = useMemo(() => {
    const exact = getKnowledgeNodeById(selectedNodeId);
    if (exact && visibleNodes.some((n) => n.id === exact.id)) return exact;
    return visibleNodes[0] ?? KNOWLEDGE_NODES[0];
  }, [selectedNodeId, visibleNodes]);

  const layoutMap = useMemo(() => computeNodeLayout(KNOWLEDGE_NODES), []);
  const visibleNodeIdSet = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(() => {
    return KNOWLEDGE_EDGES.filter((edge) => {
      if (relFilter !== "all" && edge.status !== relFilter) return false;
      return visibleNodeIdSet.has(edge.sourceId) && visibleNodeIdSet.has(edge.targetId);
    });
  }, [relFilter, visibleNodeIdSet]);

  const activeNodeEdges = useMemo(() => {
    if (!activeNode) return [];
    return getConnectedEdges(activeNode.id).filter(
      (edge) => relFilter === "all" || edge.status === relFilter
    );
  }, [activeNode, relFilter]);

  const relatedRecommendations = useMemo(() => {
    if (!activeNode) return [];
    return getRelatedRecommendations(activeNode.id, 6);
  }, [activeNode]);

  // Read-only lookup into public Research Studio search results matching active node
  useEffect(() => {
    if (!activeNode) return;
    const controller = new AbortController();
    const searchTerm = activeNode.tags[0] || activeNode.labelEn.split(" ").slice(0, 3).join(" ");
    setLiveLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(searchTerm)}&category=research`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : { results: [] }))
      .then((data: { results?: LiveResearchHit[] }) => {
        if (!controller.signal.aborted) {
          setLivePublications(Array.isArray(data?.results) ? data.results.slice(0, 4) : []);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLivePublications([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLiveLoading(false);
      });

    return () => controller.abort();
  }, [activeNode]);

  const totalDisputedCount = useMemo(
    () => KNOWLEDGE_EDGES.filter((e) => e.status === "disputed").length,
    []
  );

  return (
    <div
      style={{
        backgroundColor: "var(--theme-bg)",
        color: "var(--theme-text)",
      }}
      className="min-h-screen flex flex-col"
    >
      <Header />
      <main id="main-content" className="flex-1">
        <CmsSection sectionKey="knowledge_graph_page" label="Knowledge Graph Workspace" className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* Header */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B27]/40 bg-[#C59B27]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#C59B27]">
            <Network className="h-3.5 w-3.5" />
            {isPunjabi ? "ਸਿੱਖ ਗਿਆਨ ਜਾਲ (ਗ੍ਰਾਫ਼)" : "Referenced Sikh Knowledge Graph"}
          </span>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
              className="rounded-full border px-3 py-1 font-semibold"
            >
              {KNOWLEDGE_NODES.length} Entities · {KNOWLEDGE_EDGES.length} Cited Links ({totalDisputedCount} Disputed Noted)
            </span>
          </div>
        </div>

        <CmsText
          slotKey="knowledge_graph_heading"
          label="Knowledge Graph Heading"
          as="h1"
          defaultText="Explore Connected Sikh Heritage, Gurbani & Scholarship"
          defaultTextPa="ਜੁੜਿਆ ਸਿੱਖ ਵਿਰਸਾ, ਗੁਰਬਾਣੀ ਅਤੇ ਅਕਾਦਮਿਕ ਖੋਜ"
          className="font-serif text-2xl sm:text-3xl font-bold tracking-tight"
        />
        <CmsText
          slotKey="knowledge_graph_subtitle"
          label="Knowledge Graph Subtitle"
          as="p"
          defaultText="Navigate documented relationships connecting Guru Sahibaan, historical personalities, events, Gurdwaras, manuscripts, Gurbani vocabulary, exhibitions, and publications. Established historical consensus is explicitly separated from disputed scholarly interpretations."
          defaultTextPa="ਗੁਰੂ ਸਾਹਿਬਾਨ, ਇਤਿਹਾਸਕ ਸ਼ਖ਼ਸੀਅਤਾਂ, ਘਟਨਾਵਾਂ, ਗੁਰਦੁਆਰੇ, ਬੀੜਾਂ, ਗੁਰਬਾਣੀ ਸ਼ਬਦਾਵਲੀ ਅਤੇ ਖੋਜ ਪ੍ਰਕਾਸ਼ਨਾਂ ਦੇ ਪ੍ਰਮਾਣਿਤ ਸੰਬੰਧ ਖੋਜੋ।"
          className="text-sm sm:text-base max-w-4xl opacity-85"
        />
      </header>

      {/* Controls Bar */}
      <section
        aria-label="Knowledge graph filters"
        style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
        className="rounded-2xl border p-4 space-y-3"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isPunjabi
                  ? "ਨਾਮ, ਅਸਥਾਨ, ਬੀੜ ਜਾਂ ਹਵਾਲਾ ਖੋਜੋ..."
                  : "Filter nodes by name, manuscript, citation, or Gurmukhi..."
              }
              aria-label="Filter knowledge graph nodes"
              style={{
                backgroundColor: "var(--bg-tertiary)",
                borderColor: "var(--border-subtle)",
              }}
              className="w-full min-h-[42px] rounded-xl border pl-9 pr-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: isPunjabi ? "ਸਾਰੇ ਸੰਬੰਧ" : "All Relationships" },
                { id: "verified", label: isPunjabi ? "ਪ੍ਰਮਾਣਿਤ" : "Verified Only" },
                { id: "disputed", label: isPunjabi ? "ਵਿਚਾਰ-ਅਧੀਨ / ਮਤਭੇਦ" : "Disputed Interpretations" },
              ] as const
            ).map((opt) => {
              const active = relFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRelFilter(opt.id)}
                  aria-pressed={active}
                  style={{
                    backgroundColor: active ? "var(--accent-primary)" : "var(--bg-tertiary)",
                    color: active ? "var(--cta-text)" : "inherit",
                    borderColor: active ? "transparent" : "var(--border-subtle)",
                  }}
                  className="min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
                >
                  {opt.label}
                </button>
              );
            })}

            <div className="inline-flex rounded-xl border p-0.5" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}>
              <button
                type="button"
                onClick={() => setViewMode("graph")}
                aria-pressed={viewMode === "graph"}
                style={{
                  backgroundColor: viewMode === "graph" ? "var(--bg-surface)" : "transparent",
                }}
                className="min-h-[34px] inline-flex items-center gap-1 rounded-lg px-2.5 text-xs font-semibold"
              >
                <GitBranch className="h-3.5 w-3.5" />
                Graph
              </button>
              <button
                type="button"
                onClick={() => setViewMode("directory")}
                aria-pressed={viewMode === "directory"}
                style={{
                  backgroundColor: viewMode === "directory" ? "var(--bg-surface)" : "transparent",
                }}
                className="min-h-[34px] inline-flex items-center gap-1 rounded-lg px-2.5 text-xs font-semibold"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Directory
              </button>
            </div>
          </div>
        </div>

        {/* Entity Type Pills */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by entity category">
          <button
            type="button"
            onClick={() => setSelectedType("all")}
            aria-pressed={selectedType === "all"}
            style={{
              backgroundColor: selectedType === "all" ? "var(--accent-primary)" : "var(--bg-tertiary)",
              color: selectedType === "all" ? "var(--cta-text)" : "inherit",
              borderColor: "var(--border-subtle)",
            }}
            className="min-h-[34px] rounded-full border px-3 text-xs font-bold"
          >
            {isPunjabi ? "ਸਾਰੇ ਵਰਗ" : "All"} ({KNOWLEDGE_NODES.length})
          </button>
          {NODE_TYPE_ORDER.map((type) => {
            const meta = KNOWLEDGE_NODE_META[type];
            const count = KNOWLEDGE_NODES.filter((n) => n.type === type).length;
            const active = selectedType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                aria-pressed={active}
                style={{
                  backgroundColor: active ? "var(--accent-primary)" : "var(--bg-tertiary)",
                  color: active ? "var(--cta-text)" : "inherit",
                  borderColor: "var(--border-subtle)",
                }}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-full border px-3 text-xs font-semibold"
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: meta.colorHex }}
                />
                <span>{isPunjabi ? meta.labelPa : meta.labelEn}</span>
                <span className="opacity-70">({count})</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Split Workspace: Interactive Graph / Directory + Active Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Graph Canvas or Accessible Directory */}
        <div
          style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
          className="lg:col-span-7 rounded-2xl border p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-[#C59B27]">
              {viewMode === "graph"
                ? isPunjabi
                  ? "ਸੰਬੰਧਿਤ ਨਕਸ਼ਾ (SVG ਗ੍ਰਾਫ਼)"
                  : "Interactive Relationship Map"
                : isPunjabi
                  ? "ਸੂਚੀਬੱਧ ਗਿਆਨ ਸੰਗ੍ਰਹਿ"
                  : "Accessible Node Directory"}
            </span>
            <div className="flex flex-wrap items-center gap-3 opacity-85">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block w-5 h-0.5 bg-current" /> Verified Link
              </span>
              <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                <span className="inline-block w-5 border-t-2 border-dashed border-amber-500" /> Disputed Interpretation
              </span>
            </div>
          </div>

          {visibleNodes.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
              <p className="text-sm font-semibold">
                No verified nodes match your current filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedType("all");
                  setRelFilter("all");
                  setQuery("");
                }}
                className="text-xs font-bold text-[#C59B27] hover:underline"
              >
                Reset Graph Filters
              </button>
            </div>
          ) : viewMode === "graph" ? (
            <div className="w-full overflow-x-auto rounded-xl border" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}>
              <svg
                viewBox="0 0 880 540"
                role="img"
                aria-label="Interactive Sikh Knowledge Graph showing cited nodes and relationships"
                className="w-full min-w-[600px] h-auto select-none"
              >
                {/* Edges */}
                {visibleEdges.map((edge) => {
                  const src = layoutMap.get(edge.sourceId);
                  const tgt = layoutMap.get(edge.targetId);
                  if (!src || !tgt) return null;
                  const isConnected =
                    activeNode &&
                    (edge.sourceId === activeNode.id || edge.targetId === activeNode.id);
                  const isDisputed = edge.status === "disputed";
                  return (
                    <line
                      key={edge.id}
                      x1={src.x}
                      y1={src.y}
                      x2={tgt.x}
                      y2={tgt.y}
                      stroke={
                        isDisputed
                          ? "#F59E0B"
                          : isConnected
                            ? "#C59B27"
                            : "currentColor"
                      }
                      strokeWidth={isConnected ? 2.6 : 1.15}
                      strokeOpacity={isConnected ? 0.95 : 0.25}
                      strokeDasharray={isDisputed ? "6 4" : undefined}
                    />
                  );
                })}

                {/* Nodes */}
                {visibleNodes.map((node) => {
                  const pos = layoutMap.get(node.id);
                  if (!pos) return null;
                  const meta = KNOWLEDGE_NODE_META[node.type];
                  const isSelected = activeNode?.id === node.id;
                  const isNeighbour = activeNodeEdges.some(
                    (e) => e.sourceId === node.id || e.targetId === node.id
                  );
                  const shortLabel =
                    node.labelEn.length > 22
                      ? `${node.labelEn.slice(0, 20)}…`
                      : node.labelEn;

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.labelEn} (${meta.labelEn})`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedNodeId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedNodeId(node.id);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      {isSelected && (
                        <circle
                          r={24}
                          fill="none"
                          stroke="#C59B27"
                          strokeWidth={2.5}
                          strokeOpacity={0.9}
                        />
                      )}
                      <circle
                        r={isSelected ? 17 : isNeighbour ? 14 : 11}
                        fill={meta.colorHex}
                        fillOpacity={isSelected || isNeighbour ? 0.95 : 0.78}
                        stroke="#ffffff"
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <rect
                        x={-68}
                        y={16}
                        width={136}
                        height={19}
                        rx={6}
                        fill="var(--bg-surface)"
                        fillOpacity={0.92}
                        stroke={isSelected ? "#C59B27" : "var(--border-subtle)"}
                        strokeWidth={isSelected ? 1.4 : 0.8}
                      />
                      <text
                        y={29}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={isSelected ? 700 : 600}
                        fill="currentColor"
                      >
                        {shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleNodes.map((node) => {
                const meta = KNOWLEDGE_NODE_META[node.type];
                const isSelected = activeNode?.id === node.id;
                const connCount = getConnectedEdges(node.id).length;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelectedNodeId(node.id)}
                    aria-pressed={isSelected}
                    style={{
                      backgroundColor: isSelected ? "var(--bg-tertiary)" : "var(--bg-surface)",
                      borderColor: isSelected ? "#C59B27" : "var(--border-subtle)",
                    }}
                    className="text-left rounded-xl border p-3 space-y-1 transition hover:border-[#C59B27] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B27]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: meta.colorHex }}
                        />
                        {isPunjabi ? meta.labelPa : meta.labelEn}
                      </span>
                      <span className="opacity-70">{connCount} links</span>
                    </div>
                    <div className="font-serif text-sm font-bold">{node.labelEn}</div>
                    <div lang="pa" className="font-gurmukhi text-xs opacity-85">
                      {node.labelPa}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Selected Entity Dossier & Referenced Connections */}
        {activeNode && (
          <aside
            aria-label="Selected entity details"
            style={{ backgroundColor: "var(--bg-surface)", borderColor: "var(--border-subtle)" }}
            className="lg:col-span-5 rounded-2xl border p-4 sm:p-5 space-y-4"
          >
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold text-white"
                  style={{ backgroundColor: KNOWLEDGE_NODE_META[activeNode.type].colorHex }}
                >
                  {isPunjabi
                    ? KNOWLEDGE_NODE_META[activeNode.type].labelPa
                    : KNOWLEDGE_NODE_META[activeNode.type].labelEn}
                </span>
                {activeNode.eraOrDate && (
                  <span className="text-xs font-semibold opacity-75">
                    {activeNode.eraOrDate}
                  </span>
                )}
              </div>

              <h2 className="font-serif text-xl font-bold leading-snug">
                {activeNode.labelEn}
              </h2>
              <p lang="pa" className="font-gurmukhi text-base font-semibold text-[#C59B27]">
                {activeNode.labelPa}
              </p>
              <p className="text-sm leading-relaxed opacity-90">{activeNode.summary}</p>
              <p
                style={{ backgroundColor: "var(--bg-tertiary)", borderColor: "var(--border-subtle)" }}
                className="rounded-xl border px-3 py-2 text-xs leading-relaxed"
              >
                <strong className="text-[#C59B27]">Primary Reference:</strong>{" "}
                {activeNode.primaryCitation}
              </p>

              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href={activeNode.href}
                  style={{
                    backgroundColor: "var(--accent-primary)",
                    color: "var(--cta-text)",
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold hover:brightness-105"
                >
                  <span>Open in {activeNode.sectionLabel}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                {activeNode.id === "ex-kartarpur-folio" && (
                  <Link
                    href="/digitisation?folio=ex-kartarpur-folio"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-tertiary)" }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold hover:border-[#C59B27]"
                  >
                    <span>Open in Digitisation Studio</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </div>

            {/* Referenced Connections */}
            <div className="border-t pt-3 space-y-2.5" style={{ borderColor: "var(--border-subtle)" }}>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#C59B27] flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5" />
                Cited Relationships ({activeNodeEdges.length})
              </h3>

              {activeNodeEdges.length === 0 ? (
                <p className="text-xs opacity-75">
                  No edges match the selected verification filter for this entity.
                </p>
              ) : (
                <ul className="space-y-2">
                  {activeNodeEdges.map((edge) => {
                    const isOutgoing = edge.sourceId === activeNode.id;
                    const peer = getKnowledgeNodeById(
                      isOutgoing ? edge.targetId : edge.sourceId
                    );
                    if (!peer) return null;
                    const isDisputed = edge.status === "disputed";
                    return (
                      <li
                        key={edge.id}
                        style={{
                          backgroundColor: "var(--bg-tertiary)",
                          borderColor: isDisputed ? "rgba(245,158,11,0.5)" : "var(--border-subtle)",
                        }}
                        className="rounded-xl border p-3 space-y-1.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(peer.id)}
                            className="font-bold text-left hover:text-[#C59B27] underline-offset-2 hover:underline"
                          >
                            {isOutgoing ? `→ ${edge.predicate}: ` : `← ${edge.predicate}: `}
                            {peer.labelEn}
                          </button>
                          {isDisputed ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-500">
                              <AlertTriangle className="h-3 w-3" />
                              Disputed Interpretation
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                              <CheckCircle2 className="h-3 w-3" />
                              Verified Consensus
                            </span>
                          )}
                        </div>
                        <p className="opacity-80">Source: {edge.citation}</p>
                        {edge.disputeNote && (
                          <p className="rounded-lg bg-amber-500/10 p-2 text-[11px] leading-relaxed text-amber-600 dark:text-amber-300">
                            {edge.disputeNote}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Related Recommendations across Website Sections */}
            {relatedRecommendations.length > 0 && (
              <div className="border-t pt-3 space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#C59B27] flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" />
                  Related Across Learn Sikhi
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {relatedRecommendations.map(({ node, hopLabel }) => (
                    <Link
                      key={node.id}
                      href={node.href}
                      style={{
                        backgroundColor: "var(--bg-tertiary)",
                        borderColor: "var(--border-subtle)",
                      }}
                      className="rounded-xl border p-2.5 flex items-start justify-between gap-2 hover:border-[#C59B27] transition"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                          {node.sectionLabel}
                        </div>
                        <div className="text-xs font-semibold truncate">{node.labelEn}</div>
                        <div className="text-[10px] opacity-75 truncate">{hopLabel}</div>
                      </div>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#C59B27] shrink-0 mt-0.5" />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Live Research Studio Publications */}
            <div className="border-t pt-3 space-y-1.5" style={{ borderColor: "var(--border-subtle)" }}>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#C59B27]">
                Matching Academic Publications
              </h3>
              {liveLoading ? (
                <p className="text-xs opacity-70">Checking published Research Studio archives…</p>
              ) : livePublications.length === 0 ? (
                <p className="text-xs opacity-75">
                  Explore or publish peer-reviewed scholarship on this topic in the{" "}
                  <Link href="/research" className="font-bold text-[#C59B27] hover:underline">
                    Research Studio
                  </Link>
                  .
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {livePublications.map((pub) => (
                    <li key={pub.id}>
                      <Link
                        href={pub.href}
                        className="text-xs font-semibold text-[#C59B27] hover:underline inline-flex items-center gap-1"
                      >
                        <span>{pub.title}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        )}
      </div>
    </CmsSection>
      </main>
      <Footer />
    </div>
  );
}

export default SikhKnowledgeGraph;
