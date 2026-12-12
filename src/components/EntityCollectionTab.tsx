import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, Group, Image as KonvaImage, Layer, Line, Stage, Text } from "react-konva";
import { GitFork, LayoutGrid, Plus, RotateCcw, Shield, Trash2, Users, X } from "lucide-react";
import {
  createEntity,
  deleteEntity,
  listEntities,
  listRelations,
  restoreEntity,
} from "../api/worlds";
import { getContrastInk, useAtlasCanvasTheme } from "../theme";
import {
  RELATION_KIND_INFO,
  type CreateEntityInput,
  type DeletedEntitySnapshot,
  type EntityRelation,
  type EntityType,
  type RelationKind,
  type WorldEntity,
} from "../types";
import { CircularCrest } from "./CircularCrest";
import { CreateEntityModal } from "./CreateEntityModal";
import { EntityDetailDrawer } from "./EntityDetailDrawer";

interface EntityCollectionTabProps {
  worldId: string;
  entityType: "casa" | "personagem";
  onEntitiesCountChange?: (count: number) => void;
}

interface NodePos {
  x: number;
  y: number;
}

const COLLECTION_COPY: Record<
  "casa" | "personagem",
  {
    loadingText: string;
    errorText: string;
    webLabel: string;
    createButtonLabel: string;
    createModalTitle: string;
    emptyTitle: string;
    emptyDescription: string;
    emptyButtonLabel: string;
    emptySummaryHint: string;
    webHint: string;
  }
> = {
  casa: {
    loadingText: "Carregando casas e facções...",
    errorText: "Erro ao carregar casas e facções.",
    webLabel: "Teia de alianças e rivalidades",
    createButtonLabel: "Nova casa / facção",
    createModalTitle: "Nova casa ou facção",
    emptyTitle: "Nenhuma casa ou facção ainda",
    emptyDescription:
      "Crie as casas nobres, guildas, ordens ou grupos do seu mundo em cartas visuais rápidas — só precisa do nome e de uma ideia inicial. Depois você pode ligá-las em alianças e rivalidades.",
    emptyButtonLabel: "Criar primeira casa / facção",
    emptySummaryHint: "Clique para responder perguntas rápidas e criar relações.",
    webHint: "Arraste as casas para organizar · Clique para editar e ligar",
  },
  personagem: {
    loadingText: "Carregando personagens...",
    errorText: "Erro ao carregar personagens.",
    webLabel: "Teia de relações",
    createButtonLabel: "Novo personagem",
    createModalTitle: "Novo personagem",
    emptyTitle: "Nenhum personagem ainda",
    emptyDescription:
      "Crie NPCs, protagonistas, antagonistas ou o elenco da sua história em cartas visuais rápidas — com retrato circular, objetivos, segredos e vínculos com casas e lugares.",
    emptyButtonLabel: "Criar primeiro personagem",
    emptySummaryHint: "Clique para preencher aparência, objetivos, segredos e relações.",
    webHint: "Arraste os personagens para organizar · Clique para editar e ligar",
  },
};

function CollectionNodeImage({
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

export function EntityCollectionTab({
  worldId,
  entityType,
  onEntitiesCountChange,
}: EntityCollectionTabProps) {
  const copy = COLLECTION_COPY[entityType];
  const canvasTheme = useAtlasCanvasTheme();
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [viewMode, setViewMode] = useState<"cards" | "web">("cards");
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<WorldEntity | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<DeletedEntitySnapshot | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const webBoxRef = useRef<HTMLDivElement | null>(null);
  const [webSize, setWebSize] = useState({ width: 760, height: 480 });
  const [nodePositions, setNodePositions] = useState<Record<string, NodePos>>({});

  async function reloadData() {
    const [entData, relData] = await Promise.all([listEntities(worldId), listRelations(worldId)]);
    setEntities(entData.entities);
    setRelations(relData.relations);
    onEntitiesCountChange?.(entData.entities.length);
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedEntityId(null);
    setViewMode("cards");

    void reloadData()
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : copy.errorText);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [worldId, entityType]);

  const items = useMemo(
    () => entities.filter((e) => e.type === (entityType as EntityType)),
    [entities, entityType]
  );
  const selectedEntity = useMemo(
    () => entities.find((e) => e.id === selectedEntityId) ?? null,
    [entities, selectedEntityId]
  );

  useEffect(() => {
    if (viewMode !== "web") return;
    const el = webBoxRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setWebSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [viewMode, items.length, Boolean(selectedEntity)]);

  useEffect(() => {
    if (items.length === 0) return;
    setNodePositions((prev) => {
      const next = { ...prev };
      let changed = false;
      const cx = webSize.width / 2;
      const cy = webSize.height / 2;
      const radius = Math.max(110, Math.min(cx, cy) - 86);

      items.forEach((item, idx) => {
        if (!next[item.id]) {
          const angle = (idx / Math.max(1, items.length)) * Math.PI * 2 - Math.PI / 2;
          next[item.id] = {
            x: cx + Math.cos(angle) * (items.length === 1 ? 0 : radius),
            y: cy + Math.sin(angle) * (items.length === 1 ? 0 : radius),
          };
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [items, webSize.width, webSize.height]);

  async function handleCreateItem(input: CreateEntityInput) {
    const created = await createEntity(worldId, input);
    setIsCreateOpen(false);
    await reloadData();
    setSelectedEntityId(created.id);
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    setError(null);
    try {
      const res = await deleteEntity(worldId, target.id);
      if (selectedEntityId === target.id) {
        setSelectedEntityId(null);
      }
      setUndoSnapshot(res.snapshot);
      await reloadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao apagar entidade.");
    }
  }

  async function handleUndoDelete() {
    if (!undoSnapshot) return;
    const snap = undoSnapshot;
    setUndoSnapshot(null);
    try {
      const restored = await restoreEntity(worldId, snap);
      await reloadData();
      setSelectedEntityId(restored.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível restaurar.");
    }
  }

  const entityById = useMemo(() => new Map(entities.map((e) => [e.id, e])), [entities]);
  const itemIds = useMemo(() => new Set(items.map((item) => item.id)), [items]);
  const itemRelations = useMemo(
    () =>
      relations.filter(
        (rel) => itemIds.has(rel.fromEntityId) && itemIds.has(rel.toEntityId)
      ),
    [relations, itemIds]
  );

  if (loading) {
    return (
      <div className="panel-card" style={{ textAlign: "center", padding: 48 }}>
        {copy.loadingText}
      </div>
    );
  }

  return (
    <div className="factions-workspace">
      {error ? <div className="error-banner">{error}</div> : null}

      <div className="map-toolbar">
        <div className="map-toolbar-left">
          <div className="view-switch">
            <button
              type="button"
              className={`btn ${viewMode === "cards" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setViewMode("cards")}
            >
              <LayoutGrid size={15} /> Cartas ({items.length})
            </button>
            <button
              type="button"
              className={`btn ${viewMode === "web" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setViewMode("web")}
            >
              <GitFork size={15} /> {copy.webLabel}
            </button>
          </div>
        </div>

        <div className="map-toolbar-right">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIsCreateOpen(true)}
          >
            <Plus size={16} /> {copy.createButtonLabel}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <section className="empty-state">
          <div className="empty-state-icon">
            {entityType === "casa" ? <Shield size={30} /> : <Users size={30} />}
          </div>
          <h2>{copy.emptyTitle}</h2>
          <p>{copy.emptyDescription}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIsCreateOpen(true)}
          >
            <Plus size={18} /> {copy.emptyButtonLabel}
          </button>
        </section>
      ) : (
        <div className="factions-main-row">
          <div className="factions-content-col">
            {viewMode === "cards" ? (
              <div className="factions-grid">
                {items.map((item) => {
                  const accent = item.data.cor || "#22a2e0";
                  const quote =
                    entityType === "casa"
                      ? item.data.lema
                      : item.data.objetivo || item.data.aparencia;
                  const rels = relations.filter(
                    (r) => r.fromEntityId === item.id || r.toEntityId === item.id
                  );
                  const isSelected = selectedEntity?.id === item.id;

                  return (
                    <article
                      key={item.id}
                      className={`faction-card ${isSelected ? "is-selected" : ""}`}
                      onClick={() => setSelectedEntityId(item.id)}
                    >
                      <div
                        className="faction-card-banner"
                        style={{
                          background: `linear-gradient(135deg, ${accent}44 0%, rgba(17,22,29,0.85) 100%)`,
                          borderBottom: `2px solid ${accent}`,
                        }}
                      >
                        <div className="faction-card-top">
                          <CircularCrest
                            imageSrc={item.imageUrl}
                            fallbackText={item.name}
                            backgroundColor={accent}
                            size={54}
                            scale={Number(item.data.imagem_escala || 1) || 1}
                            offsetX={Number(item.data.imagem_x || 0) || 0}
                            offsetY={Number(item.data.imagem_y || 0) || 0}
                          />
                          <button
                            type="button"
                            className="world-card-delete-btn"
                            title={`Apagar ${item.name}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setConfirmDelete(item);
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        <h3 className="faction-card-title">{item.name}</h3>
                      </div>

                      <div className="faction-card-body">
                        {quote ? (
                          <p className="faction-motto">
                            {entityType === "casa" ? `“${quote}”` : quote}
                          </p>
                        ) : null}

                        <p className={`faction-summary ${item.summary ? "" : "is-empty"}`}>
                          {item.summary || copy.emptySummaryHint}
                        </p>

                        {rels.length > 0 ? (
                          <div className="faction-rel-chips">
                            {rels.slice(0, 4).map((rel) => {
                              const isOut = rel.fromEntityId === item.id;
                              const other = entityById.get(isOut ? rel.toEntityId : rel.fromEntityId);
                              const info = RELATION_KIND_INFO[rel.relationType as RelationKind];
                              const color = info?.color ?? "#9b72e8";
                              return (
                                <span
                                  key={rel.id}
                                  className="faction-rel-pill"
                                  style={{ borderColor: color }}
                                >
                                  <span
                                    className="relation-dot"
                                    style={{ backgroundColor: color }}
                                  />
                                  {info?.label ?? rel.relationType}:{" "}
                                  <strong>{other?.name ?? "?"}</strong>
                                </span>
                              );
                            })}
                            {rels.length > 4 ? (
                              <span className="faction-rel-more">+{rels.length - 4}</span>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="factions-web-wrapper">
                <div className="web-legend-bar">
                  <span>
                    <i className="relation-dot" style={{ backgroundColor: "#2ea86f" }} /> Aliança / Governo
                  </span>
                  <span>
                    <i className="relation-dot" style={{ backgroundColor: "#e05363" }} /> Rivalidade / Desconfiança
                  </span>
                  <span>
                    <i className="relation-dot" style={{ backgroundColor: "#9b72e8" }} /> Vínculo / Menção
                  </span>
                  <span style={{ color: "var(--text-muted)", marginLeft: "auto" }}>
                    {copy.webHint}
                  </span>
                </div>

                <div ref={webBoxRef} className="factions-web-canvas">
                  <Stage width={webSize.width} height={webSize.height}>
                    <Layer>
                      {itemRelations.map((rel) => {
                        const from = nodePositions[rel.fromEntityId];
                        const to = nodePositions[rel.toEntityId];
                        if (!from || !to) return null;
                        const info = RELATION_KIND_INFO[rel.relationType as RelationKind];
                        const color = info?.color ?? "#9b72e8";
                        const midX = (from.x + to.x) / 2;
                        const midY = (from.y + to.y) / 2;

                        return (
                          <Group key={rel.id}>
                            <Line
                              points={[from.x, from.y, to.x, to.y]}
                              stroke={color}
                              strokeWidth={2.5}
                              dash={info?.category === "rivalidade" ? [8, 5] : undefined}
                              opacity={0.88}
                            />
                            <Text
                              x={midX - 70}
                              y={midY - 8}
                              width={140}
                              align="center"
                              text={info?.label ?? rel.relationType}
                              fontSize={11}
                              fill={canvasTheme.isLight ? canvasTheme.textPrimary : color}
                              stroke={canvasTheme.surfaceBg}
                              strokeWidth={3}
                              fillAfterStrokeEnabled={true}
                              fontStyle="bold"
                              listening={false}
                            />
                          </Group>
                        );
                      })}

                      {items.map((item) => {
                        const pos = nodePositions[item.id] ?? {
                          x: webSize.width / 2,
                          y: webSize.height / 2,
                        };
                        const accent = item.data.cor || "#22a2e0";
                        const isSelected = selectedEntity?.id === item.id;

                        return (
                          <Group
                            key={item.id}
                            x={pos.x}
                            y={pos.y}
                            draggable
                            onDragMove={(event) => {
                              const nx = event.target.x();
                              const ny = event.target.y();
                              setNodePositions((prev) => ({
                                ...prev,
                                [item.id]: { x: nx, y: ny },
                              }));
                            }}
                            onClick={() => setSelectedEntityId(item.id)}
                            onTap={() => setSelectedEntityId(item.id)}
                          >
                            {isSelected ? (
                              <Circle
                                radius={36}
                                fill="rgba(34, 162, 224, 0.2)"
                                stroke="#22a2e0"
                                strokeWidth={2}
                              />
                            ) : null}

                            <Circle
                              radius={28}
                              fill={accent}
                              stroke={canvasTheme.nodeBorder}
                              strokeWidth={2.5}
                              shadowColor="rgba(0,0,0,0.4)"
                              shadowBlur={10}
                              shadowOffsetY={2}
                            />

                            {item.imageUrl ? (
                              <CollectionNodeImage
                                url={item.imageUrl}
                                radius={26.5}
                                scale={Number(item.data.imagem_escala || 1) || 1}
                                offsetX={Number(item.data.imagem_x || 0) || 0}
                                offsetY={Number(item.data.imagem_y || 0) || 0}
                              />
                            ) : (
                              <Text
                                text={item.name.slice(0, 2).toUpperCase()}
                                fontSize={15}
                                fontStyle="bold"
                                fill={getContrastInk(accent)}
                                width={56}
                                height={56}
                                offsetX={28}
                                offsetY={28}
                                align="center"
                                verticalAlign="middle"
                                listening={false}
                              />
                            )}

                            <Text
                              x={-75}
                              y={34}
                              width={150}
                              align="center"
                              text={item.name}
                              fontSize={13}
                              fontStyle="bold"
                              fill={canvasTheme.textPrimary}
                            />
                          </Group>
                        );
                      })}
                    </Layer>
                  </Stage>
                </div>
              </div>
            )}
          </div>

          {selectedEntity ? (
            <EntityDetailDrawer
              worldId={worldId}
              entity={selectedEntity}
              allEntities={entities}
              relations={relations}
              onClose={() => setSelectedEntityId(null)}
              onSelectEntity={(id) => setSelectedEntityId(id)}
              onDataChanged={reloadData}
              onRequestDelete={setConfirmDelete}
            />
          ) : null}
        </div>
      )}

      {isCreateOpen ? (
        <CreateEntityModal
          defaultType={entityType}
          title={copy.createModalTitle}
          onClose={() => setIsCreateOpen(false)}
          onCreate={handleCreateItem}
        />
      ) : null}

      {confirmDelete ? (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-header">
              <h2>Apagar "{confirmDelete.name}"?</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(null)}>
                <X size={18} />
              </button>
            </div>
            <p style={{ color: "var(--text-secondary)", lineHeight: 1.6 }}>
              Esta entidade será removida do projeto (e desvinculada de eventuais pinos do mapa). Você
              poderá desfazer logo em seguida.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>
                Cancelar
              </button>
              <button type="button" className="btn btn-danger" onClick={handleConfirmDelete}>
                Apagar entidade
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {undoSnapshot ? (
        <div className="toast-bar" role="status">
          <span>
            <strong>{undoSnapshot.entity.name}</strong> foi removida.
          </span>
          <button type="button" className="btn btn-secondary" onClick={handleUndoDelete}>
            <RotateCcw size={15} /> Desfazer
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setUndoSnapshot(null)}>
            Fechar
          </button>
        </div>
      ) : null}
    </div>
  );
}
