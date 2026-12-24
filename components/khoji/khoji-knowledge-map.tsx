"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  List,
  MapPin,
  Maximize2,
  Network,
  Search,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  computeDeterministicGraphLayout,
  selectVisibleLabels,
  type PositionedGraphNode,
} from "@/lib/knowledge/graph-layout";
import {
  EDITORIAL_APPROVAL_META,
  ENTITY_KIND_META,
  EVIDENCE_CLASSIFICATION_META,
  PARALLEL_RELATION_LABELS,
  VERIFICATION_STATUS_META,
  type CanonicalEntity,
  type ClaimUpdatePatch,
  type EntityKind,
  type EvidenceClassification,
  type HistoricalClaim,
  type KnowledgeRelation,
  type VerificationStatus,
} from "@/lib/knowledge/schema";

export type FocusDepth = "all" | "1" | "2";

interface KhojiKnowledgeMapProps {
  entities: CanonicalEntity[];
  relations: KnowledgeRelation[];
  claims: HistoricalClaim[];
  selectedEntityId: string | null;
  onSelectEntity: (id: string | null) => void;
  focusDepth: FocusDepth;
  onChangeFocusDepth: (depth: FocusDepth) => void;
  onOpenInAtlas?: (entityId: string, year?: number) => void;
  onOpenInParallel?: (entityId: string, year?: number) => void;
  onUpdateClaim: (claimId: string, patch: ClaimUpdatePatch) => Promise<void>;
  claimBusyId: string | null;
  claimFeedback: string | null;
}

interface HoveredEdgeTooltip {
  x: number;
  y: number;
  sourceLabel: string;
  targetLabel: string;
  relationLabel: string;
  parallelClassLabel?: string;
  evidenceShort: string;
  isCoincidence: boolean;
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function KhojiKnowledgeMap({
  entities,
  relations,
  claims,
  selectedEntityId,
  onSelectEntity,
  focusDepth,
  onChangeFocusDepth,
  onOpenInAtlas,
  onOpenInParallel,
  onUpdateClaim,
  claimBusyId,
  claimFeedback,
}: KhojiKnowledgeMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [kindFilter, setKindFilter] = useState<"all" | EntityKind>("all");
  const [evidenceFilter, setEvidenceFilter] = useState<
    "all" | EvidenceClassification
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<HoveredEdgeTooltip | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 800, h: 580 });
  const [isDark, setIsDark] = useState(false);

  const [editingClaimId, setEditingClaimId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState("");
  const [draftStatus, setDraftStatus] = useState<VerificationStatus>("in_review");

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, panX: 0, panY: 0 });

  // Mobile 2-finger pinch-zoom state (ported from Version A)
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; initialDist: number; initialZoom: number }>({
    active: false,
    initialDist: 0,
    initialZoom: 1,
  });

  useEffect(() => {
    const checkDark = () =>
      setIsDark(document.documentElement.classList.contains("dark"));
    checkDark();
    const obs = new MutationObserver(checkDark);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setCanvasSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode]);

  const populatedKinds = useMemo(() => {
    const counts = new Map<EntityKind, number>();
    for (const e of entities) {
      counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [entities]);

  // Progressive disclosure neighbourhood set when focusDepth is "1" or "2"
  const hopNeighborhoodIds = useMemo(() => {
    if (focusDepth === "all" || !selectedEntityId) return null;
    const depthMax = focusDepth === "1" ? 1 : 2;
    const visited = new Set<string>([selectedEntityId]);
    let frontier = new Set<string>([selectedEntityId]);
    for (let step = 0; step < depthMax; step += 1) {
      const next = new Set<string>();
      for (const r of relations) {
        if (frontier.has(r.sourceId) && !visited.has(r.targetId)) {
          visited.add(r.targetId);
          next.add(r.targetId);
        }
        if (frontier.has(r.targetId) && !visited.has(r.sourceId)) {
          visited.add(r.sourceId);
          next.add(r.sourceId);
        }
      }
      frontier = next;
      if (frontier.size === 0) break;
    }
    return visited;
  }, [focusDepth, selectedEntityId, relations]);

  const filteredEntities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entities.filter((e) => {
      if (hopNeighborhoodIds && !hopNeighborhoodIds.has(e.id)) return false;
      if (kindFilter !== "all" && e.kind !== kindFilter) return false;
      if (evidenceFilter !== "all" && e.evidenceClassification !== evidenceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        e.label.toLowerCase().includes(q) ||
        (e.labelPa ?? "").includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [entities, hopNeighborhoodIds, kindFilter, evidenceFilter, searchQuery]);

  const visibleIdSet = useMemo(
    () => new Set(filteredEntities.map((e) => e.id)),
    [filteredEntities]
  );

  const filteredRelations = useMemo(
    () =>
      relations.filter(
        (r) => visibleIdSet.has(r.sourceId) && visibleIdSet.has(r.targetId)
      ),
    [relations, visibleIdSet]
  );

  const layoutNodes = useMemo(
    () => computeDeterministicGraphLayout(filteredEntities, filteredRelations),
    [filteredEntities, filteredRelations]
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, PositionedGraphNode>();
    for (const n of layoutNodes) map.set(n.entity.id, n);
    return map;
  }, [layoutNodes]);

  const focusId = hoveredId ?? selectedEntityId;
  const neighborIds = useMemo(() => {
    const set = new Set<string>();
    if (!focusId) return set;
    for (const r of filteredRelations) {
      if (r.sourceId === focusId) set.add(r.targetId);
      if (r.targetId === focusId) set.add(r.sourceId);
    }
    return set;
  }, [focusId, filteredRelations]);

  const toScreen = useCallback(
    (wx: number, wy: number) => ({
      sx: wx * zoom + canvasSize.w * 0.5 + pan.x,
      sy: wy * zoom + canvasSize.h * 0.5 + pan.y,
    }),
    [zoom, pan, canvasSize]
  );

  const fitToView = useCallback(() => {
    if (layoutNodes.length === 0) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of layoutNodes) {
      if (n.x < minX) minX = n.x;
      if (n.x > maxX) maxX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.y > maxY) maxY = n.y;
    }
    const spanX = Math.max(120, maxX - minX + 90);
    const spanY = Math.max(120, maxY - minY + 90);
    const nextZoom = Math.max(
      0.42,
      Math.min(1.65, Math.min(canvasSize.w / spanX, canvasSize.h / spanY) * 0.92)
    );
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    setZoom(Math.round(nextZoom * 100) / 100);
    setPan({ x: -cx * nextZoom, y: -cy * nextZoom });
  }, [layoutNodes, canvasSize]);

  const focusNodeZoom = useCallback(
    (nodeId: string, targetZoom = 1.65) => {
      onSelectEntity(nodeId);
      const target = nodeById.get(nodeId);
      if (!target) return;
      setZoom(targetZoom);
      setPan({ x: -target.x * targetZoom, y: -target.y * targetZoom });
    },
    [nodeById, onSelectEntity]
  );

  const initialFitDoneRef = useRef(false);
  useEffect(() => {
    if (initialFitDoneRef.current || layoutNodes.length === 0) return;
    if (canvasSize.w < 100) return;
    initialFitDoneRef.current = true;
    fitToView();
  }, [layoutNodes.length, canvasSize.w, fitToView]);

  // Refit smoothly when focus depth changes
  const prevDepthRef = useRef<FocusDepth>(focusDepth);
  useEffect(() => {
    if (prevDepthRef.current !== focusDepth) {
      prevDepthRef.current = focusDepth;
      fitToView();
    }
  }, [focusDepth, fitToView]);

  // Draw the serene Manglacharan / Obsidian-inspired gold constellation canvas
  useEffect(() => {
    if (viewMode !== "map") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvasSize.w * dpr;
    canvas.height = canvasSize.h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvasSize.w, canvasSize.h);

    const edgeColorBase = isDark
      ? "rgba(226, 232, 240, 0.14)"
      : "rgba(28, 36, 75, 0.13)";
    const edgeColorDim = isDark
      ? "rgba(226, 232, 240, 0.04)"
      : "rgba(28, 36, 75, 0.04)";
    const edgeColorActive = isDark
      ? "rgba(242, 201, 76, 0.86)"
      : "rgba(181, 132, 14, 0.78)";
    const edgeColorDisputed = isDark
      ? "rgba(251, 191, 36, 0.56)"
      : "rgba(180, 83, 9, 0.48)";

    // 1. Thin understated connecting lines
    for (const r of filteredRelations) {
      const a = nodeById.get(r.sourceId);
      const b = nodeById.get(r.targetId);
      if (!a || !b) continue;
      const p1 = toScreen(a.x, a.y);
      const p2 = toScreen(b.x, b.y);
      const isHighlighted =
        focusId && (r.sourceId === focusId || r.targetId === focusId);

      const isDashed =
        r.relation === "contemporary-with" ||
        r.parallelClass === "C" ||
        r.parallelClass === "D" ||
        r.parallelClass === "E" ||
        r.parallelClass === "F";

      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      if (isHighlighted) {
        ctx.strokeStyle =
          r.evidenceClassification === "disputed"
            ? edgeColorDisputed
            : edgeColorActive;
        ctx.lineWidth = 1.05;
      } else if (focusId) {
        ctx.strokeStyle = edgeColorDim;
        ctx.lineWidth = 0.45;
      } else {
        ctx.strokeStyle =
          r.evidenceClassification === "disputed"
            ? edgeColorDisputed
            : edgeColorBase;
        ctx.lineWidth = 0.58;
      }
      ctx.setLineDash(isDashed ? [2.5, 3] : []);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 2. Tiny gold-anchored constellation dots (1.8–6.0 px cap — zero glow bloat)
    for (const node of layoutNodes) {
      const { sx, sy } = toScreen(node.x, node.y);
      if (sx < -20 || sx > canvasSize.w + 20 || sy < -20 || sy > canvasSize.h + 20) {
        continue;
      }
      const id = node.entity.id;
      const meta = ENTITY_KIND_META[node.entity.kind];
      const baseColor = isDark ? meta.colorDark : meta.colorLight;
      const isSelected = id === selectedEntityId;
      const isHovered = id === hoveredId;
      const isNeighbor = neighborIds.has(id);
      const dimmed = Boolean(focusId && !isSelected && !isHovered && !isNeighbor);

      const drawRadius = Math.min(6.0, node.radius * (0.85 + Math.min(0.28, zoom * 0.1)));

      ctx.save();
      ctx.globalAlpha = dimmed ? 0.22 : 1;
      ctx.beginPath();
      ctx.arc(sx, sy, drawRadius, 0, Math.PI * 2);
      ctx.fillStyle = baseColor;
      ctx.fill();

      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(sx, sy, drawRadius + 3.2, 0, Math.PI * 2);
        ctx.strokeStyle = isDark ? "#f2c94c" : "#141a3f";
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Progressive zoom-based labels with collision avoidance
    const labels = selectVisibleLabels({
      nodes: layoutNodes,
      zoom,
      selectedId: selectedEntityId,
      hoveredId,
      neighborIds,
      toScreen,
      viewportWidth: canvasSize.w,
      viewportHeight: canvasSize.h,
    });

    ctx.textBaseline = "middle";
    for (const lbl of labels) {
      const isFocus = lbl.nodeId === selectedEntityId || lbl.nodeId === hoveredId;
      ctx.font = isFocus
        ? "600 11.5px system-ui, -apple-system, sans-serif"
        : "500 10.5px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = isFocus
        ? isDark
          ? "#fdf8e7"
          : "#141a3f"
        : isDark
        ? "rgba(226, 232, 240, 0.78)"
        : "rgba(28, 36, 75, 0.76)";
      ctx.fillText(lbl.text, lbl.x, lbl.y + 7);
    }
  }, [
    viewMode,
    canvasSize,
    isDark,
    layoutNodes,
    filteredRelations,
    nodeById,
    focusId,
    selectedEntityId,
    hoveredId,
    neighborIds,
    toScreen,
    zoom,
  ]);

  const hitTestNode = useCallback(
    (clientX: number, clientY: number): PositionedGraphNode | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      let best: PositionedGraphNode | null = null;
      let bestDist = 14;
      for (const node of layoutNodes) {
        const { sx, sy } = toScreen(node.x, node.y);
        const dist = Math.hypot(mx - sx, my - sy);
        if (dist < bestDist) {
          bestDist = dist;
          best = node;
        }
      }
      return best;
    },
    [layoutNodes, toScreen]
  );

  const hitTestEdge = useCallback(
    (clientX: number, clientY: number): HoveredEdgeTooltip | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      let bestDist = 6;
      let bestRel: KnowledgeRelation | null = null;
      for (const r of filteredRelations) {
        const a = nodeById.get(r.sourceId);
        const b = nodeById.get(r.targetId);
        if (!a || !b) continue;
        const p1 = toScreen(a.x, a.y);
        const p2 = toScreen(b.x, b.y);
        const d = pointToSegmentDist(mx, my, p1.sx, p1.sy, p2.sx, p2.sy);
        if (d < bestDist) {
          bestDist = d;
          bestRel = r;
        }
      }
      if (!bestRel) return null;
      const src = nodeById.get(bestRel.sourceId)?.entity;
      const tgt = nodeById.get(bestRel.targetId)?.entity;
      if (!src || !tgt) return null;
      return {
        x: Math.min(canvasSize.w - 220, Math.max(12, mx + 12)),
        y: Math.min(canvasSize.h - 90, Math.max(12, my - 12)),
        sourceLabel: src.label,
        targetLabel: tgt.label,
        relationLabel: bestRel.label,
        parallelClassLabel: bestRel.parallelClass
          ? `Class ${bestRel.parallelClass}: ${PARALLEL_RELATION_LABELS[bestRel.parallelClass]}`
          : undefined,
        evidenceShort: EVIDENCE_CLASSIFICATION_META[bestRel.evidenceClassification].shortLabel,
        isCoincidence: !bestRel.impliesInfluence && (bestRel.relation === "contemporary-with" || bestRel.parallelClass === "D" || bestRel.parallelClass === "E"),
      };
    },
    [filteredRelations, nodeById, toScreen, canvasSize]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = { active: true, initialDist: Math.max(1, dist), initialZoom: zoom };
      dragRef.current.active = false;
      return;
    }

    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pinchRef.current.active && activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom = Math.max(
        0.4,
        Math.min(4.0, Math.round((pinchRef.current.initialZoom * (dist / pinchRef.current.initialDist)) * 100) / 100)
      );
      setZoom(nextZoom);
      setHoveredEdge(null);
      return;
    }

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 3) dragRef.current.moved = true;
      setPan({ x: dragRef.current.panX + dx, y: dragRef.current.panY + dy });
      setHoveredEdge(null);
      return;
    }

    const hit = hitTestNode(e.clientX, e.clientY);
    if (hit) {
      setHoveredId(hit.entity.id);
      setHoveredEdge(null);
    } else {
      setHoveredId(null);
      setHoveredEdge(hitTestEdge(e.clientX, e.clientY));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current.active = false;
    }
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!wasDrag && activePointersRef.current.size === 0) {
      const hit = hitTestNode(e.clientX, e.clientY);
      onSelectEntity(hit ? hit.entity.id : null);
    }
  };

  useEffect(() => {
    if (viewMode !== "map") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 0.88;
      setZoom((z) =>
        Math.max(0.4, Math.min(4.0, Math.round(z * factor * 100) / 100))
      );
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [viewMode]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (layoutNodes.length === 0) return;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const idx = layoutNodes.findIndex((n) => n.entity.id === selectedEntityId);
      const next = layoutNodes[(idx + 1) % layoutNodes.length];
      onSelectEntity(next.entity.id);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const idx = layoutNodes.findIndex((n) => n.entity.id === selectedEntityId);
      const prev =
        layoutNodes[(idx - 1 + layoutNodes.length) % layoutNodes.length];
      onSelectEntity(prev.entity.id);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      setZoom((z) => Math.min(4.0, Math.round((z + 0.25) * 100) / 100));
    } else if (e.key === "-") {
      e.preventDefault();
      setZoom((z) => Math.max(0.4, Math.round((z - 0.25) * 100) / 100));
    } else if (e.key === "0") {
      e.preventDefault();
      fitToView();
    } else if (e.key === "Escape") {
      onSelectEntity(null);
      onChangeFocusDepth("all");
    }
  };

  const selectedEntity = useMemo(
    () => entities.find((e) => e.id === selectedEntityId) ?? null,
    [entities, selectedEntityId]
  );

  const selectedRelations = useMemo(() => {
    if (!selectedEntityId) return [];
    return relations
      .filter(
        (r) => r.sourceId === selectedEntityId || r.targetId === selectedEntityId
      )
      .map((r) => {
        const peerId = r.sourceId === selectedEntityId ? r.targetId : r.sourceId;
        const peer = entities.find((e) => e.id === peerId);
        return peer ? { rel: r, peer } : null;
      })
      .filter((x): x is { rel: KnowledgeRelation; peer: CanonicalEntity } => Boolean(x));
  }, [selectedEntityId, relations, entities]);

  const selectedClaims = useMemo(() => {
    if (!selectedEntity) return [];
    return claims.filter(
      (c) =>
        c.entityIds.includes(selectedEntity.id) ||
        c.personalityIds.includes(selectedEntity.id) ||
        c.locationIds.includes(selectedEntity.id) ||
        (c.sourceDocumentSlug &&
          selectedEntity.documentSlugs.includes(c.sourceDocumentSlug))
    );
  }, [selectedEntity, claims]);

  return (
    <div className="space-y-3.5">
      {/* Compact Controls & Progressive Disclosure Strip */}
      <div
        style={{
          backgroundColor: "var(--dp-surface)",
          borderColor: "var(--dp-border)",
        }}
        className="space-y-2.5 rounded-3xl border p-3.5 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-1 flex-wrap items-center gap-2 min-w-[200px]">
            <label className="relative flex-1 min-w-[170px] max-w-xs">
              <span className="sr-only">Search entities in Knowledge Map</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-55"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search entities, Gurmukhi, docs…"
                style={{
                  backgroundColor: "var(--dp-bg)",
                  borderColor: "var(--dp-border)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring w-full rounded-full border py-1.5 pl-9 pr-3 text-xs sm:text-sm"
              />
            </label>

            <select
              aria-label="Filter by entity type"
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as "all" | EntityKind)}
              style={{
                backgroundColor: "var(--dp-bg)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring rounded-full border px-3 py-1.5 text-xs font-semibold"
            >
              <option value="all">All types ({entities.length})</option>
              {populatedKinds.map(([kind, count]) => (
                <option key={kind} value={kind}>
                  {ENTITY_KIND_META[kind].shortLabel} ({count})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by evidence classification"
              value={evidenceFilter}
              onChange={(e) =>
                setEvidenceFilter(e.target.value as "all" | EvidenceClassification)
              }
              style={{
                backgroundColor: "var(--dp-bg)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring rounded-full border px-3 py-1.5 text-xs font-semibold"
            >
              <option value="all">All evidence levels</option>
              {(Object.keys(EVIDENCE_CLASSIFICATION_META) as EvidenceClassification[]).map(
                (ev) => (
                  <option key={ev} value={ev}>
                    {EVIDENCE_CLASSIFICATION_META[ev].shortLabel}
                  </option>
                )
              )}
            </select>
          </div>

          <div
            style={{
              backgroundColor: "var(--dp-surface-subtle)",
              borderColor: "var(--dp-border)",
            }}
            className="inline-flex rounded-full border p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode("map")}
              aria-pressed={viewMode === "map"}
              style={{
                backgroundColor:
                  viewMode === "map" ? "var(--dp-surface)" : "transparent",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Map</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              style={{
                backgroundColor:
                  viewMode === "list" ? "var(--dp-surface)" : "transparent",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>List</span>
            </button>
          </div>
        </div>

        {/* Constellation Quick-Focus + Progressive Disclosure Depth */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span style={{ color: "var(--dp-ink-muted)" }} className="font-semibold mr-1">
              Focus cluster:
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeFocusDepth("all");
                onSelectEntity(null);
                fitToView();
              }}
              style={{
                backgroundColor: "var(--dp-surface-subtle)",
                color: "var(--dp-ink)",
              }}
              className="discover-focus-ring rounded-full px-2.5 py-1 font-semibold hover:opacity-85"
            >
              Overview
            </button>
            {entities.some((e) => e.id === "guru-nanak") && (
              <button
                type="button"
                onClick={() => focusNodeZoom("guru-nanak", 1.3)}
                style={{
                  backgroundColor: "var(--dp-marigold-bg)",
                  color: "var(--kp-badge-draft-fg)",
                }}
                className="discover-focus-ring rounded-full px-2.5 py-1 font-semibold hover:opacity-90"
              >
                Guru Nanak Dev Ji
              </button>
            )}
            {entities.some((e) => e.id === "udasi-sumer-kailash") && (
              <button
                type="button"
                onClick={() => focusNodeZoom("udasi-sumer-kailash", 1.6)}
                style={{
                  backgroundColor: "var(--dp-surface-subtle)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring rounded-full px-2.5 py-1 font-semibold hover:opacity-85"
              >
                Udasi · Sumer / Kailash
              </button>
            )}
            {entities.some((e) => e.id === "period-1469-1539-world") && (
              <button
                type="button"
                onClick={() => focusNodeZoom("period-1469-1539-world", 1.15)}
                style={{
                  backgroundColor: "var(--dp-surface-subtle)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring rounded-full px-2.5 py-1 font-semibold hover:opacity-85"
              >
                Parallel World History (1469–1539)
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Connected topic expansion depth"
            style={{
              backgroundColor: "var(--dp-bg)",
              borderColor: "var(--dp-border)",
            }}
            className="inline-flex items-center gap-0.5 rounded-full border p-0.5"
          >
            {(
              [
                { id: "all", label: "All clusters" },
                { id: "1", label: "1-hop focus" },
                { id: "2", label: "Expand 2-hop" },
              ] as { id: FocusDepth; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={opt.id !== "all" && !selectedEntityId}
                aria-pressed={focusDepth === opt.id}
                onClick={() => onChangeFocusDepth(opt.id)}
                style={{
                  backgroundColor:
                    focusDepth === opt.id ? "var(--dp-pill-active-bg)" : "transparent",
                  color:
                    focusDepth === opt.id ? "var(--dp-pill-active-fg)" : "var(--dp-ink)",
                }}
                className="discover-focus-ring rounded-full px-2.5 py-0.5 font-semibold disabled:opacity-40"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Map + Inspector Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        {viewMode === "map" ? (
          <div
            ref={containerRef}
            style={{ borderColor: "var(--dp-border)" }}
            className="kp-graph-surface relative h-[480px] sm:h-[600px] w-full overflow-hidden rounded-3xl border"
          >
            <canvas
              ref={canvasRef}
              tabIndex={0}
              onKeyDown={handleKeyDown}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={() => {
                dragRef.current.active = false;
                activePointersRef.current.clear();
                pinchRef.current.active = false;
                setHoveredId(null);
                setHoveredEdge(null);
              }}
              className="discover-focus-ring block h-full w-full cursor-grab active:cursor-grabbing touch-none"
              aria-label={`Interactive Knowledge Map with ${filteredEntities.length} nodes and ${filteredRelations.length} typed relationships. Use arrow keys to step through nodes, plus and minus to zoom, 0 to fit, Escape to reset.`}
            />

            <div
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink-muted)",
              }}
              className="pointer-events-none absolute left-3 top-3 rounded-full border px-3 py-1 text-[11px] font-medium backdrop-blur-sm"
            >
              {filteredEntities.length} nodes · {filteredRelations.length} links ·{" "}
              {Math.round(zoom * 100)}% zoom
            </div>

            {hoveredEdge && (
              <div
                role="tooltip"
                style={{
                  left: hoveredEdge.x,
                  top: hoveredEdge.y,
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                  color: "var(--dp-ink)",
                }}
                className="pointer-events-none absolute z-20 max-w-[230px] rounded-xl border p-2.5 text-[11px] shadow-md space-y-0.5"
              >
                <p className="font-bold leading-snug">
                  {hoveredEdge.sourceLabel} → {hoveredEdge.targetLabel}
                </p>
                <p style={{ color: "var(--dp-ink-muted)" }}>
                  {hoveredEdge.parallelClassLabel || hoveredEdge.relationLabel}
                </p>
                <p style={{ color: "var(--dp-ink-muted)" }} className="text-[10px]">
                  {hoveredEdge.evidenceShort}
                  {hoveredEdge.isCoincidence ? " · no implied influence" : ""}
                </p>
              </div>
            )}

            <div
              style={{
                backgroundColor: "var(--dp-surface)",
                borderColor: "var(--dp-border)",
                color: "var(--dp-ink-muted)",
              }}
              className="pointer-events-none hidden sm:flex absolute bottom-3 left-3 items-center gap-3 rounded-full border px-3 py-1 text-[10px]"
            >
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-4 border-t border-current opacity-70" />
                Direct / documented (A–B)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-4 border-t border-dashed border-current opacity-70" />
                Same-period / thematic (C–F, no implied influence)
              </span>
            </div>

            <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.4, Math.round((z - 0.25) * 100) / 100))}
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-sm"
              >
                <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(4.0, Math.round((z + 0.25) * 100) / 100))}
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-sm"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Fit graph to view"
                onClick={fitToView}
                style={{
                  backgroundColor: "var(--dp-surface)",
                  borderColor: "var(--dp-border)",
                  color: "var(--dp-ink)",
                }}
                className="discover-focus-ring inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold shadow-sm"
              >
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
                <span>Fit</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            style={{
              backgroundColor: "var(--dp-surface)",
              borderColor: "var(--dp-border)",
            }}
            className="max-h-[600px] overflow-y-auto rounded-3xl border p-4"
          >
            <ul className="divide-y" style={{ borderColor: "var(--dp-border)" }}>
              {filteredEntities.map((e) => {
                const isSelected = e.id === selectedEntityId;
                return (
                  <li key={e.id} className="py-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectEntity(e.id)}
                      style={{
                        backgroundColor: isSelected
                          ? "var(--dp-surface-subtle)"
                          : "transparent",
                      }}
                      className="discover-focus-ring flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{e.label}</p>
                        <p
                          style={{ color: "var(--dp-ink-muted)" }}
                          className="text-xs truncate"
                        >
                          {ENTITY_KIND_META[e.kind].label} ·{" "}
                          {EVIDENCE_CLASSIFICATION_META[e.evidenceClassification].shortLabel}
                        </p>
                      </div>
                      <span
                        style={{
                          backgroundColor: isDark
                            ? ENTITY_KIND_META[e.kind].colorDark
                            : ENTITY_KIND_META[e.kind].colorLight,
                        }}
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Right-Hand Entity & Claims Inspector */}
        <aside
          aria-label="Entity and historical claims inspector"
          style={{
            backgroundColor: "var(--dp-surface)",
            borderColor: "var(--dp-border)",
          }}
          className="flex max-h-[600px] flex-col overflow-y-auto rounded-3xl border p-4 sm:p-5 space-y-4"
        >
          {selectedEntity ? (
            <>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    style={{
                      backgroundColor: "var(--dp-surface-subtle)",
                      color: "var(--dp-ink)",
                      borderColor: "var(--dp-border)",
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: isDark
                          ? ENTITY_KIND_META[selectedEntity.kind].colorDark
                          : ENTITY_KIND_META[selectedEntity.kind].colorLight,
                      }}
                      aria-hidden="true"
                    />
                    {ENTITY_KIND_META[selectedEntity.kind].label}
                  </span>
                  <span
                    style={{
                      backgroundColor:
                        selectedEntity.editorialApproval === "approved"
                          ? "var(--kp-badge-ok-bg)"
                          : selectedEntity.editorialApproval === "held"
                          ? "var(--kp-badge-held-bg)"
                          : "var(--kp-badge-draft-bg)",
                      color:
                        selectedEntity.editorialApproval === "approved"
                          ? "var(--kp-badge-ok-fg)"
                          : selectedEntity.editorialApproval === "held"
                          ? "var(--kp-badge-held-fg)"
                          : "var(--kp-badge-draft-fg)",
                    }}
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                  >
                    {EDITORIAL_APPROVAL_META[selectedEntity.editorialApproval].shortLabel}
                  </span>
                </div>

                <h2 className="font-serif text-2xl font-bold leading-snug">
                  {selectedEntity.label}
                </h2>
                {selectedEntity.labelPa && (
                  <p className="kp-gurmukhi text-sm font-medium opacity-85" lang="pa">
                    {selectedEntity.labelPa}
                  </p>
                )}
                {selectedEntity.eraOrDate && (
                  <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs font-semibold">
                    {selectedEntity.eraOrDate}
                  </p>
                )}
                <p style={{ color: "var(--dp-ink-muted)" }} className="text-sm leading-relaxed">
                  {selectedEntity.summary}
                </p>

                {selectedEntity.href && (
                  <Link
                    href={selectedEntity.href}
                    style={{ color: "var(--dp-link)" }}
                    className="discover-focus-ring inline-flex items-center gap-1 rounded text-xs font-bold hover:underline underline-offset-4"
                  >
                    <span>
                      {selectedEntity.href.startsWith("/khoji-preview/research/")
                        ? "Read full research dossier"
                        : `Open ${selectedEntity.sectionLabel || "related page"}`}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}

                {(onOpenInAtlas || onOpenInParallel) && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {onOpenInAtlas && selectedEntity.coordinates && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInAtlas(
                            selectedEntity.id,
                            selectedEntity.startYear ?? undefined
                          )
                        }
                        style={{
                          backgroundColor: "var(--dp-bg)",
                          borderColor: "var(--dp-border)",
                          color: "var(--dp-ink)",
                        }}
                        className="discover-focus-ring inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold hover:opacity-85"
                      >
                        <MapPin className="h-3 w-3" aria-hidden="true" />
                        <span>World Atlas</span>
                      </button>
                    )}
                    {onOpenInParallel && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInParallel(
                            selectedEntity.id,
                            selectedEntity.startYear ?? undefined
                          )
                        }
                        style={{
                          backgroundColor: "var(--dp-bg)",
                          borderColor: "var(--dp-border)",
                          color: "var(--dp-ink)",
                        }}
                        className="discover-focus-ring inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold hover:opacity-85"
                      >
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>Parallel History</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div
                style={{ borderColor: "var(--dp-border)" }}
                className="space-y-2 border-t pt-3.5"
              >
                <h3 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Connected relationships ({selectedRelations.length})
                </h3>
                {selectedRelations.length === 0 ? (
                  <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs">
                    No typed links recorded in current filter.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedRelations.slice(0, 14).map(({ rel, peer }) => (
                      <li key={rel.id}>
                        <button
                          type="button"
                          onClick={() => onSelectEntity(peer.id)}
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: "var(--dp-border)",
                          }}
                          className="discover-focus-ring flex w-full flex-col gap-0.5 rounded-xl border px-3 py-2 text-left text-xs hover:opacity-90"
                        >
                          <span className="font-semibold">{peer.label}</span>
                          <span style={{ color: "var(--dp-ink-muted)" }}>
                            {rel.parallelClass
                              ? `Class ${rel.parallelClass} · `
                              : ""}
                            {rel.label} ·{" "}
                            {EVIDENCE_CLASSIFICATION_META[rel.evidenceClassification].shortLabel}
                            {rel.relation === "contemporary-with" ? " · coincidence only" : ""}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div
                style={{ borderColor: "var(--dp-border)" }}
                className="space-y-2.5 border-t pt-3.5"
              >
                <h3 className="text-xs font-bold uppercase tracking-wider opacity-75">
                  Linked historical claims ({selectedClaims.length})
                </h3>
                {claimFeedback && (
                  <p role="status" style={{ color: "var(--dp-link)" }} className="text-[11px] font-semibold">
                    {claimFeedback}
                  </p>
                )}
                {selectedClaims.length === 0 ? (
                  <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs">
                    No formal HistoricalClaim rows attached to this entity yet.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {selectedClaims.slice(0, 6).map((claim) => {
                      const isEditing = editingClaimId === claim.id;
                      return (
                        <li
                          key={claim.id}
                          style={{
                            backgroundColor: "var(--dp-bg)",
                            borderColor: "var(--dp-border)",
                          }}
                          className="rounded-xl border p-3 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              style={{ backgroundColor: "var(--dp-surface-subtle)" }}
                              className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                            >
                              {EVIDENCE_CLASSIFICATION_META[claim.evidenceClassification].shortLabel}
                            </span>
                            <span
                              style={{
                                color:
                                  claim.verificationStatus === "verified"
                                    ? "var(--kp-badge-ok-fg)"
                                    : claim.verificationStatus === "flagged_erratum" ||
                                      claim.verificationStatus === "held"
                                    ? "var(--kp-badge-held-fg)"
                                    : "var(--kp-badge-draft-fg)",
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold"
                            >
                              {claim.verificationStatus === "verified" ? (
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                              )}
                              {VERIFICATION_STATUS_META[claim.verificationStatus].shortLabel}
                            </span>
                          </div>
                          <p className="leading-snug">{claim.assertion}</p>
                          {claim.reviewerNotes && (
                            <p style={{ color: "var(--dp-ink-muted)" }} className="text-[11px] italic">
                              Note: {claim.reviewerNotes}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingClaimId(null);
                              } else {
                                setEditingClaimId(claim.id);
                                setDraftNote(claim.reviewerNotes ?? "");
                                setDraftStatus(claim.verificationStatus);
                              }
                            }}
                            style={{ color: "var(--dp-link)" }}
                            className="discover-focus-ring rounded text-[11px] font-semibold hover:underline"
                          >
                            {isEditing ? "Cancel review" : "Review / update claim"}
                          </button>

                          {isEditing && (
                            <div className="space-y-2 pt-2 border-t border-black/10">
                              <select
                                aria-label="Claim verification status"
                                value={draftStatus}
                                onChange={(e) =>
                                  setDraftStatus(e.target.value as VerificationStatus)
                                }
                                style={{
                                  backgroundColor: "var(--dp-surface)",
                                  borderColor: "var(--dp-border)",
                                  color: "var(--dp-ink)",
                                }}
                                className="w-full rounded-lg border px-2 py-1 text-[11px]"
                              >
                                {(Object.keys(VERIFICATION_STATUS_META) as VerificationStatus[]).map(
                                  (st) => (
                                    <option key={st} value={st}>
                                      {VERIFICATION_STATUS_META[st].label}
                                    </option>
                                  )
                                )}
                              </select>
                              <textarea
                                rows={2}
                                value={draftNote}
                                onChange={(e) => setDraftNote(e.target.value)}
                                placeholder="Reviewer note (propagates across all views)…"
                                style={{
                                  backgroundColor: "var(--dp-surface)",
                                  borderColor: "var(--dp-border)",
                                  color: "var(--dp-ink)",
                                }}
                                className="w-full rounded-lg border px-2 py-1 text-[11px]"
                              />
                              <button
                                type="button"
                                disabled={claimBusyId === claim.id}
                                onClick={async () => {
                                  await onUpdateClaim(claim.id, {
                                    verificationStatus: draftStatus,
                                    reviewerNotes: draftNote,
                                  });
                                  setEditingClaimId(null);
                                }}
                                style={{
                                  backgroundColor: "var(--kp-cta-bg)",
                                  color: "var(--kp-cta-fg)",
                                }}
                                className="discover-focus-ring rounded-full px-3 py-1 text-[11px] font-semibold disabled:opacity-50"
                              >
                                {claimBusyId === claim.id ? "Saving…" : "Save preview update"}
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <div className="my-auto space-y-2 text-center py-10">
              <Network className="mx-auto h-7 w-7 opacity-40" aria-hidden="true" />
              <p className="font-serif text-xl font-bold">Select a node</p>
              <p style={{ color: "var(--dp-ink-muted)" }} className="text-xs leading-relaxed">
                Click any dot on the constellation (or use arrow keys / focus
                pills) to inspect typed relationships, evidence classifications,
                linked claims, and full research dossiers.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
