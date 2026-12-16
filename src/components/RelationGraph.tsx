import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Konva from "konva";
import { Circle, Group, Image as KonvaImage, Layer, Line, Rect, Stage, Text } from "react-konva";
import { Crosshair, Eye, LocateFixed, Maximize2, Search, Sparkles, ZoomIn, ZoomOut } from "lucide-react";
import { getContrastInk, useAtlasCanvasTheme } from "../theme";
import {
  ENTITY_TYPE_LABELS,
  RELATION_KIND_INFO,
  extractWikiMentions,
  type EntityRelation,
  type EntityType,
  type RelationKind,
  type WorldEntity,
} from "../types";

export interface RelationGraphProps {
  entities: WorldEntity[];
  relations: EntityRelation[];
  selectedEntityId: string | null;
  onSelectEntity: (entityId: string) => void;
  lockedTypes?: EntityType[];
  defaultVisibleTypes?: EntityType[];
  hintText?: string;
  emptyMessage?: string;
}

interface NodePos {
  x: number;
  y: number;
}

const ALL_GRAPH_TYPES: EntityType[] = ["personagem", "casa", "local", "evento", "item"];

const TYPE_COLORS: Record<EntityType, string> = {
  personagem: "#22a2e0",
  casa: "#e5a93c",
  local: "#2ea86f",
  evento: "#9b72e8",
  item: "#e06c75",
};

const FALLBACK_RELATION_PALETTE = [
  "#2ea86f",
  "#e05363",
  "#e5a93c",
  "#22a2e0",
  "#d958a6",
  "#f07c3e",
  "#9b72e8",
  "#14b8a6",
];

function resolveRelationColor(relationType: string): string {
  const known = RELATION_KIND_INFO[relationType as RelationKind];
  if (known) return known.color;
  let hash = 0;
  for (let i = 0; i < relationType.length; i++) {
    hash = (hash * 31 + relationType.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_RELATION_PALETTE[hash % FALLBACK_RELATION_PALETTE.length];
}

function GraphNodeImage({
  url,
  radius,
  scale = 1,
  offsetX = 0,
  offsetY = 0,
}: {
  url: string;
  radius: number;
  scale?: number;
  offsetX?: number;
  offsetY?: number;
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let cancelled = false;
    const el = new Image();
    el.onload = () => {
      if (!cancelled) setImg(el);
    };
    el.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!img) return null;
  const diameter = radius * 2;
  const baseScale = diameter / Math.max(img.width || 1, img.height || 1);
  const drawW = (img.width || 1) * baseScale * scale;
  const drawH = (img.height || 1) * baseScale * scale;

  return (
    <Group
      listening={false}
      clipFunc={(ctx) => {
        ctx.arc(0, 0, radius, 0, Math.PI * 2, false);
      }}
    >
      <KonvaImage
        image={img}
        x={offsetX * radius - drawW / 2}
        y={offsetY * radius - drawH / 2}
        width={drawW}
        height={drawH}
      />
    </Group>
  );
}

/**
 * Computes deterministic non-overlapping cluster coordinates so graphs with 200+ entities
 * stay spread out and readable without a continuous physics loop.
 */
function computeClusterLayout(
  nodes: WorldEntity[],
  width: number,
  height: number
): Record<string, NodePos> {
  const result: Record<string, NodePos> = {};
  if (nodes.length === 0) return result;

  const cx = width / 2;
  const cy = height / 2;

  const byType = new Map<EntityType, WorldEntity[]>();
  for (const node of nodes) {
    const bucket = byType.get(node.type) ?? [];
    bucket.push(node);
    byType.set(node.type, bucket);
  }

  const activeTypes = Array.from(byType.keys());
  if (activeTypes.length === 1) {
    const list = byType.get(activeTypes[0]) ?? [];
    if (list.length === 1) {
      result[list[0].id] = { x: cx, y: cy };
      return result;
    }
    if (list.length <= 14) {
      const radius = Math.max(120, Math.min(cx, cy) - 90);
      list.forEach((node, idx) => {
        const angle = (idx / list.length) * Math.PI * 2 - Math.PI / 2;
        result[node.id] = {
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius,
        };
      });
      return result;
    }
    // Golden-angle spiral keeps 200+ single-type nodes cleanly spaced
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    list.forEach((node, idx) => {
      const r = 64 * Math.sqrt(idx + 1);
      const angle = idx * goldenAngle;
      result[node.id] = {
        x: cx + Math.cos(angle) * r,
        y: cy + Math.sin(angle) * r,
      };
    });
    return result;
  }

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const clusterOrbit = Math.max(260, Math.sqrt(nodes.length) * 44);

  activeTypes.forEach((type, typeIdx) => {
    const clusterAngle = (typeIdx / activeTypes.length) * Math.PI * 2 - Math.PI / 2;
    const centerX = cx + Math.cos(clusterAngle) * clusterOrbit;
    const centerY = cy + Math.sin(clusterAngle) * clusterOrbit;
    const groupNodes = byType.get(type) ?? [];

    groupNodes.forEach((node, idx) => {
      if (groupNodes.length === 1) {
        result[node.id] = { x: centerX, y: centerY };
        return;
      }
      const r = 58 * Math.sqrt(idx + 0.6);
      const a = idx * goldenAngle;
      result[node.id] = {
        x: centerX + Math.cos(a) * r,
        y: centerY + Math.sin(a) * r,
      };
    });
  });

  return result;
}

export function RelationGraph({
  entities,
  relations,
  selectedEntityId,
  onSelectEntity,
  lockedTypes,
  defaultVisibleTypes = ["personagem", "casa", "local", "evento"],
  hintText,
  emptyMessage,
}: RelationGraphProps) {
  const canvasTheme = useAtlasCanvasTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const dragRafRef = useRef<number | null>(null);

  const [canvasSize, setCanvasSize] = useState({ width: 840, height: 540 });
  const [stageScale, setStageScale] = useState(1);
  const [stagePos, setStagePos] = useState<NodePos>({ x: 0, y: 0 });

  // Filters
  const [enabledTypes, setEnabledTypes] = useState<EntityType[]>(() =>
    lockedTypes ? [...lockedTypes] : [...defaultVisibleTypes]
  );
  const [regionId, setRegionId] = useState<string>("todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [focusMode, setFocusMode] = useState(false);
  const [focusHops, setFocusHops] = useState<1 | 2>(1);
  const [focusRootId, setFocusRootId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Manual drag overrides per entity
  const [manualPositions, setManualPositions] = useState<Record<string, NodePos>>({});

  useEffect(() => {
    if (lockedTypes) {
      setEnabledTypes([...lockedTypes]);
    }
  }, [lockedTypes]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({
          width: Math.round(rect.width),
          height: Math.max(460, Math.round(rect.height)),
        });
      }
    };
    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
      }
    };
  }, []);

  const entityMap = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const e of entities) map.set(e.id, e);
    return map;
  }, [entities]);

  const entityByLowerName = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const e of entities) map.set(e.name.trim().toLowerCase(), e);
    return map;
  }, [entities]);

  const localEntities = useMemo(
    () =>
      entities
        .filter((e) => e.type === "local")
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [entities]
  );

  // Adjacency map over all relations for focus mode & region filter
  const adjacency = useMemo(() => {
    const map = new Map<string, Set<string>>();
    const addEdge = (a: string, b: string) => {
      if (a === b) return;
      let setA = map.get(a);
      if (!setA) {
        setA = new Set();
        map.set(a, setA);
      }
      setA.add(b);
    };
    for (const rel of relations) {
      addEdge(rel.fromEntityId, rel.toEntityId);
      addEdge(rel.toEntityId, rel.fromEntityId);
    }
    return map;
  }, [relations]);

  // Entities matching type, region, search, and focus neighborhood
  const visibleNodes = useMemo(() => {
    const activeSet = new Set<EntityType>(lockedTypes ?? enabledTypes);
    let candidates = entities.filter((e) => activeSet.has(e.type));

    if (regionId !== "todas") {
      const regionEnt = entityMap.get(regionId);
      const regionLower = regionEnt?.name.trim().toLowerCase() ?? "";
      const directlyLinked = adjacency.get(regionId) ?? new Set<string>();
      candidates = candidates.filter((ent) => {
        if (ent.id === regionId || directlyLinked.has(ent.id)) return true;
        if (regionLower) {
          const textBlob = `${ent.summary}\n${Object.values(ent.data ?? {}).join("\n")}`;
          if (
            extractWikiMentions(textBlob).some(
              (m) => m.trim().toLowerCase() === regionLower
            )
          ) {
            return true;
          }
          const regiaoField = (ent.data.regiao ?? ent.data.local ?? "").trim().toLowerCase();
          if (regiaoField && regiaoField.includes(regionLower)) return true;
        }
        return false;
      });
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const directHits = new Set(
        candidates
          .filter(
            (e) =>
              e.name.toLowerCase().includes(q) ||
              e.summary.toLowerCase().includes(q)
          )
          .map((e) => e.id)
      );
      candidates = candidates.filter((e) => directHits.has(e.id));
    }

    const effectiveFocusId = focusMode ? (focusRootId ?? selectedEntityId) : null;
    if (effectiveFocusId && entityMap.has(effectiveFocusId)) {
      const neighborhood = new Set<string>([effectiveFocusId]);
      let frontier = [effectiveFocusId];
      for (let hop = 0; hop < focusHops; hop++) {
        const nextFrontier: string[] = [];
        for (const nodeId of frontier) {
          for (const neighborId of adjacency.get(nodeId) ?? []) {
            if (!neighborhood.has(neighborId)) {
              neighborhood.add(neighborId);
              nextFrontier.push(neighborId);
            }
          }
        }
        frontier = nextFrontier;
      }
      // Keep focus root even if its type pill was unchecked so context never vanishes
      const byId = new Set(candidates.map((c) => c.id));
      const focusedList: WorldEntity[] = [];
      for (const id of neighborhood) {
        const ent = entityMap.get(id);
        if (!ent) continue;
        if (id === effectiveFocusId || byId.has(id)) {
          focusedList.push(ent);
        }
      }
      candidates = focusedList;
    }

    return candidates;
  }, [
    entities,
    lockedTypes,
    enabledTypes,
    regionId,
    entityMap,
    adjacency,
    searchQuery,
    focusMode,
    focusHops,
    focusRootId,
    selectedEntityId,
  ]);

  const visibleNodeIdSet = useMemo(
    () => new Set(visibleNodes.map((n) => n.id)),
    [visibleNodes]
  );

  const visibleEdges = useMemo(() => {
    return relations.filter(
      (r) => visibleNodeIdSet.has(r.fromEntityId) && visibleNodeIdSet.has(r.toEntityId)
    );
  }, [relations, visibleNodeIdSet]);

  // Agrupa ligações entre o mesmo par de entidades para desenhá-las paralelas sem sobreposição
  const positionedEdges = useMemo(() => {
    const buckets = new Map<string, EntityRelation[]>();
    for (const rel of visibleEdges) {
      const a = rel.fromEntityId < rel.toEntityId ? rel.fromEntityId : rel.toEntityId;
      const b = rel.fromEntityId < rel.toEntityId ? rel.toEntityId : rel.fromEntityId;
      const key = `${a}::${b}`;
      const list = buckets.get(key) ?? [];
      list.push(rel);
      buckets.set(key, list);
    }
    const items: Array<{ rel: EntityRelation; pairKey: string; index: number; count: number }> = [];
    for (const [pairKey, list] of buckets.entries()) {
      const sorted = [...list].sort(
        (x, y) => x.createdAt.localeCompare(y.createdAt) || x.id.localeCompare(y.id)
      );
      sorted.forEach((rel, index) => {
        items.push({ rel, pairKey, index, count: sorted.length });
      });
    }
    return items;
  }, [visibleEdges]);

  const basePositions = useMemo(
    () => computeClusterLayout(visibleNodes, canvasSize.width, canvasSize.height),
    [visibleNodes, canvasSize.width, canvasSize.height]
  );

  const resolvedPositions = useMemo(() => {
    const combined: Record<string, NodePos> = {};
    for (const node of visibleNodes) {
      combined[node.id] = manualPositions[node.id] ??
        basePositions[node.id] ?? { x: canvasSize.width / 2, y: canvasSize.height / 2 };
    }
    return combined;
  }, [visibleNodes, manualPositions, basePositions, canvasSize.width, canvasSize.height]);

  const fitViewToNodes = useCallback(() => {
    if (visibleNodes.length === 0) {
      setStageScale(1);
      setStagePos({ x: 0, y: 0 });
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const node of visibleNodes) {
      const p = resolvedPositions[node.id];
      if (!p) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    if (!Number.isFinite(minX)) return;

    const pad = 90;
    const spanW = Math.max(220, maxX - minX + pad * 2);
    const spanH = Math.max(200, maxY - minY + pad * 2);
    const nextScale = Math.max(
      0.18,
      Math.min(1.25, Math.min(canvasSize.width / spanW, canvasSize.height / spanH))
    );
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    setStageScale(nextScale);
    setStagePos({
      x: canvasSize.width / 2 - midX * nextScale,
      y: canvasSize.height / 2 - midY * nextScale,
    });
  }, [visibleNodes, resolvedPositions, canvasSize.width, canvasSize.height]);

  // Auto-fit when filter/focus changes drastically
  useEffect(() => {
    fitViewToNodes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusMode, focusRootId, regionId, visibleNodes.length === 0]);

  function focusCameraOnNode(entityId: string) {
    const pos = resolvedPositions[entityId];
    if (!pos) return;
    const nextScale = Math.max(stageScale, 0.95);
    setStageScale(nextScale);
    setStagePos({
      x: canvasSize.width / 2 - pos.x * nextScale,
      y: canvasSize.height / 2 - pos.y * nextScale,
    });
  }

  function handleToggleType(type: EntityType) {
    if (lockedTypes) return;
    setEnabledTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  }

  function handleToggleFocusMode() {
    if (focusMode) {
      setFocusMode(false);
      setFocusRootId(null);
      return;
    }
    const targetId = selectedEntityId ?? visibleNodes[0]?.id ?? null;
    if (!targetId) return;
    setFocusRootId(targetId);
    onSelectEntity(targetId);
    setFocusMode(true);
  }

  function handleWheel(e: Konva.KonvaEventObject<WheelEvent>) {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;

    const scaleBy = 1.1;
    const nextScale = Math.max(
      0.15,
      Math.min(2.6, e.evt.deltaY < 0 ? stageScale * scaleBy : stageScale / scaleBy)
    );
    const mousePointTo = {
      x: (pointer.x - stagePos.x) / stageScale,
      y: (pointer.y - stagePos.y) / stageScale,
    };
    setStageScale(nextScale);
    setStagePos({
      x: pointer.x - mousePointTo.x * nextScale,
      y: pointer.y - mousePointTo.y * nextScale,
    });
  }

  const isDense = visibleNodes.length > 90 || visibleEdges.length > 130;
  const showEdgeLabels = !isDense && stageScale >= 0.72;
  const showAllNodeLabels = stageScale >= 0.42 || visibleNodes.length <= 60;
  const showNodeImages = stageScale >= 0.38 || visibleNodes.length <= 80;
  const effectiveFocusRoot = focusMode ? (focusRootId ?? selectedEntityId) : null;

  // Quick count per type across the whole world
  const countsByType = useMemo(() => {
    const counts: Record<EntityType, number> = {
      personagem: 0,
      casa: 0,
      local: 0,
      evento: 0,
      item: 0,
    };
    for (const e of entities) counts[e.type] = (counts[e.type] ?? 0) + 1;
    return counts;
  }, [entities]);

  const highlightedId = hoveredId ?? selectedEntityId;
  const highlightedNeighbors = highlightedId ? adjacency.get(highlightedId) : null;

  // Check if search matches any hidden node via [[Nome]] hint
  const searchedEntity = searchQuery.trim()
    ? entityByLowerName.get(searchQuery.trim().toLowerCase()) ??
      visibleNodes.find((n) =>
        n.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
      ) ??
      null
    : null;

  return (
    <div className="factions-web-wrapper relation-graph-wrapper">
      {/* Toolbar: filtros de tipo, região, busca, modo foco e câmera */}
      <div className="graph-toolbar">
        {!lockedTypes && (
          <div className="graph-filter-pills" role="group" aria-label="Tipos no grafo">
            {ALL_GRAPH_TYPES.map((type) => {
              const active = enabledTypes.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  className={`gm-tag-pill ${active ? "is-active" : ""}`}
                  onClick={() => handleToggleType(type)}
                >
                  <i
                    className="relation-dot"
                    style={{ backgroundColor: TYPE_COLORS[type] }}
                  />
                  {ENTITY_TYPE_LABELS[type]} ({countsByType[type]})
                </button>
              );
            })}
          </div>
        )}

        <div className="graph-controls-row">
          {!lockedTypes && localEntities.length > 0 && (
            <label className="diary-filter-item">
              <span>Região / Local:</span>
              <select
                className="select-input"
                value={regionId}
                onChange={(e) => setRegionId(e.target.value)}
              >
                <option value="todas">Todo o universo</option>
                {localEntities.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="radar-search-wrap" style={{ minWidth: 190, flex: "1 1 200px" }}>
            <Search size={14} />
            <input
              className="text-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && searchedEntity) {
                  e.preventDefault();
                  onSelectEntity(searchedEntity.id);
                  focusCameraOnNode(searchedEntity.id);
                }
              }}
              placeholder="Filtrar ou localizar nó..."
            />
          </label>

          <div className="graph-action-buttons">
            <button
              type="button"
              className={focusMode ? "primary-button gm-mini-btn" : "ghost-button gm-mini-btn"}
              onClick={handleToggleFocusMode}
              disabled={!focusMode && !selectedEntityId && visibleNodes.length === 0}
              title="Mostra só a entidade selecionada e sua vizinhança direta"
            >
              <Crosshair size={14} /> {focusMode ? "Sair do foco" : "Modo foco"}
            </button>

            {focusMode && (
              <>
                <button
                  type="button"
                  className="ghost-button gm-mini-btn"
                  onClick={() => setFocusHops((h) => (h === 1 ? 2 : 1))}
                  title="Alternar profundidade da vizinhança"
                >
                  {focusHops === 1 ? "1 salto" : "2 saltos"}
                </button>
                {selectedEntityId && selectedEntityId !== focusRootId && (
                  <button
                    type="button"
                    className="ghost-button gm-mini-btn"
                    onClick={() => setFocusRootId(selectedEntityId)}
                  >
                    <LocateFixed size={14} /> Focar neste
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              className="icon-button"
              onClick={() => setStageScale((s) => Math.min(2.6, s * 1.2))}
              title="Aproximar zoom"
              aria-label="Aproximar zoom"
            >
              <ZoomIn size={15} />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => setStageScale((s) => Math.max(0.15, s / 1.2))}
              title="Afastar zoom"
              aria-label="Afastar zoom"
            >
              <ZoomOut size={15} />
            </button>
            <button
              type="button"
              className="ghost-button gm-mini-btn"
              onClick={fitViewToNodes}
              title="Enquadrar todos os nós visíveis na tela"
            >
              <Maximize2 size={13} /> Ajustar
            </button>
          </div>
        </div>
      </div>

      {/* Legenda compacta */}
      <div className="web-legend-bar">
        {Object.entries(RELATION_KIND_INFO).map(([kind, info]) => (
          <span key={kind}>
            <i className="relation-dot" style={{ backgroundColor: info.color }} /> {info.label}
          </span>
        ))}
        <span style={{ color: "var(--text-muted)", marginLeft: "auto" }}>
          {visibleNodes.length} nós · {visibleEdges.length} relações
          {hintText ? ` · ${hintText}` : " · Arraste nós/fundo · Roda para zoom · Clique para abrir"}
        </span>
      </div>

      {/* Canvas Konva */}
      <div ref={containerRef} className="factions-web-canvas relation-graph-canvas">
        {visibleNodes.length === 0 ? (
          <div className="empty-box" style={{ margin: 24 }}>
            <Sparkles size={24} style={{ opacity: 0.65, marginBottom: 6 }} />
            <p className="field-help" style={{ margin: 0 }}>
              {emptyMessage ??
                "Nenhuma entidade visível com estes filtros. Ajuste os tipos, a região ou a busca."}
            </p>
          </div>
        ) : (
          <Stage
            ref={stageRef}
            width={canvasSize.width}
            height={canvasSize.height}
            x={stagePos.x}
            y={stagePos.y}
            scaleX={stageScale}
            scaleY={stageScale}
            draggable
            onWheel={handleWheel}
            onDragEnd={(e) => {
              if (e.target === stageRef.current) {
                setStagePos({ x: e.target.x(), y: e.target.y() });
              }
            }}
          >
            <Layer>
              {/* Arestas */}
              {positionedEdges.map(({ rel, index, count }) => {
                const from = resolvedPositions[rel.fromEntityId];
                const to = resolvedPositions[rel.toEntityId];
                if (!from || !to) return null;

                // Vetor canônico (A -> B) garante que ligações paralelas fiquem sempre lado a lado
                const canonicalA =
                  rel.fromEntityId < rel.toEntityId ? from : to;
                const canonicalB =
                  rel.fromEntityId < rel.toEntityId ? to : from;
                const cvx = canonicalB.x - canonicalA.x;
                const cvy = canonicalB.y - canonicalA.y;
                const cLen = Math.hypot(cvx, cvy) || 1;
                const nx = -cvy / cLen;
                const ny = cvx / cLen;
                const spacing = count <= 1 ? 0 : Math.min(18, 38 / Math.max(1, count - 1));
                const offset = (index - (count - 1) / 2) * spacing;

                const sx = from.x + nx * offset;
                const sy = from.y + ny * offset;
                const ex = to.x + nx * offset;
                const ey = to.y + ny * offset;
                const midX = (sx + ex) / 2;
                const midY = (sy + ey) / 2;

                // Ângulo da conexão normalizado para [-90°, 90°] (texto nunca fica de ponta-cabeça)
                let angleDeg = (Math.atan2(ey - sy, ex - sx) * 180) / Math.PI;
                if (angleDeg > 90) angleDeg -= 180;
                else if (angleDeg < -90) angleDeg += 180;

                const info = RELATION_KIND_INFO[rel.relationType as RelationKind];
                const color = resolveRelationColor(rel.relationType);
                const labelText = info?.label ?? rel.relationType;
                const pillW = Math.min(130, Math.max(46, labelText.length * 6.4 + 12));
                const isConnectedToHighlight =
                  highlightedId &&
                  (rel.fromEntityId === highlightedId || rel.toEntityId === highlightedId);
                const dimmed = Boolean(highlightedId && !isConnectedToHighlight);

                return (
                  <Group key={rel.id} listening={false}>
                    <Line
                      points={[sx, sy, ex, ey]}
                      stroke={color}
                      strokeWidth={isConnectedToHighlight ? 2.6 : 1.7}
                      dash={info?.category === "rivalidade" ? [7, 4] : undefined}
                      opacity={dimmed ? 0.16 : isConnectedToHighlight ? 0.96 : 0.78}
                      perfectDrawEnabled={false}
                    />
                    {(showEdgeLabels || isConnectedToHighlight) && !dimmed && (
                      <Group x={midX} y={midY} rotation={angleDeg} listening={false}>
                        <Rect
                          x={-pillW / 2}
                          y={-7.5}
                          width={pillW}
                          height={15}
                          cornerRadius={4}
                          fill={canvasTheme.surfaceBg}
                          opacity={0.92}
                          perfectDrawEnabled={false}
                        />
                        <Text
                          x={-pillW / 2}
                          y={-7.5}
                          width={pillW}
                          height={15}
                          align="center"
                          verticalAlign="middle"
                          text={labelText}
                          fontSize={10}
                          fill={canvasTheme.isLight ? canvasTheme.textPrimary : color}
                          fontStyle="bold"
                          perfectDrawEnabled={false}
                        />
                      </Group>
                    )}
                  </Group>
                );
              })}

              {/* Nós */}
              {visibleNodes.map((node) => {
                const pos = resolvedPositions[node.id];
                if (!pos) return null;
                const accent = node.data.cor || TYPE_COLORS[node.type] || "#22a2e0";
                const isSelected = selectedEntityId === node.id || effectiveFocusRoot === node.id;
                const isNeighbor = Boolean(highlightedNeighbors?.has(node.id));
                const dimmed = Boolean(
                  highlightedId && highlightedId !== node.id && !isNeighbor
                );
                const radius = lockedTypes ? 26 : 22;
                const showLabel =
                  showAllNodeLabels ||
                  isSelected ||
                  hoveredId === node.id ||
                  isNeighbor;

                return (
                  <Group
                    key={node.id}
                    x={pos.x}
                    y={pos.y}
                    opacity={dimmed ? 0.28 : 1}
                    draggable
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() =>
                      setHoveredId((curr) => (curr === node.id ? null : curr))
                    }
                    onDragStart={(ev) => {
                      ev.cancelBubble = true;
                    }}
                    onDragMove={(ev) => {
                      ev.cancelBubble = true;
                      const nx = ev.target.x();
                      const ny = ev.target.y();
                      if (dragRafRef.current !== null) return;
                      dragRafRef.current = window.requestAnimationFrame(() => {
                        dragRafRef.current = null;
                        setManualPositions((prev) => ({
                          ...prev,
                          [node.id]: { x: nx, y: ny },
                        }));
                      });
                    }}
                    onDragEnd={(ev) => {
                      ev.cancelBubble = true;
                      const nx = ev.target.x();
                      const ny = ev.target.y();
                      setManualPositions((prev) => ({
                        ...prev,
                        [node.id]: { x: nx, y: ny },
                      }));
                    }}
                    onClick={(ev) => {
                      ev.cancelBubble = true;
                      onSelectEntity(node.id);
                    }}
                    onTap={(ev) => {
                      ev.cancelBubble = true;
                      onSelectEntity(node.id);
                    }}
                  >
                    {isSelected && (
                      <Circle
                        radius={radius + 6}
                        fill="rgba(34, 162, 224, 0.22)"
                        stroke="#22a2e0"
                        strokeWidth={2}
                        listening={false}
                        perfectDrawEnabled={false}
                      />
                    )}

                    <Circle
                      radius={radius}
                      fill={accent}
                      stroke={canvasTheme.nodeBorder}
                      strokeWidth={2}
                      perfectDrawEnabled={false}
                    />

                    {node.imageUrl && showNodeImages ? (
                      <GraphNodeImage
                        url={node.imageUrl}
                        radius={radius - 1.5}
                        scale={Number(node.data.imagem_escala || 1) || 1}
                        offsetX={Number(node.data.imagem_x || 0) || 0}
                        offsetY={Number(node.data.imagem_y || 0) || 0}
                      />
                    ) : (
                      <Text
                        text={node.name.slice(0, 2).toUpperCase()}
                        fontSize={lockedTypes ? 14 : 12}
                        fontStyle="bold"
                        fill={getContrastInk(accent)}
                        width={radius * 2}
                        height={radius * 2}
                        offsetX={radius}
                        offsetY={radius}
                        align="center"
                        verticalAlign="middle"
                        listening={false}
                        perfectDrawEnabled={false}
                      />
                    )}

                    {showLabel && (
                      <Text
                        x={-72}
                        y={radius + 5}
                        width={144}
                        align="center"
                        text={node.name}
                        fontSize={12}
                        fontStyle={isSelected ? "bold" : "normal"}
                        fill={canvasTheme.textPrimary}
                        listening={false}
                        perfectDrawEnabled={false}
                      />
                    )}
                  </Group>
                );
              })}
            </Layer>
          </Stage>
        )}
      </div>

      {isDense && !focusMode && (
        <div className="graph-dense-tip">
          <Eye size={13} />
          <span>
            Muitos nós na tela ({visibleNodes.length}). Dica: selecione uma entidade e clique em{" "}
            <strong>Modo foco</strong> ou filtre por tipo/região para enxergar só a vizinhança.
          </span>
        </div>
      )}
    </div>
  );
}
