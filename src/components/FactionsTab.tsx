import { useEffect, useMemo, useRef, useState } from "react";
import { Circle, Group, Image as KonvaImage, Layer, Line, Stage, Text } from "react-konva";
import { GitFork, LayoutGrid, Plus, RotateCcw, Shield, Trash2, X } from "lucide-react";
import {
  createEntity,
  deleteEntity,
  listEntities,
  listRelations,
  restoreEntity,
} from "../api/worlds";
import {
  RELATION_KIND_INFO,
  type CreateEntityInput,
  type DeletedEntitySnapshot,
  type EntityRelation,
  type RelationKind,
  type WorldEntity,
} from "../types";
import { CircularCrest } from "./CircularCrest";
import { CreateEntityModal } from "./CreateEntityModal";
import { EntityDetailDrawer } from "./EntityDetailDrawer";

interface FactionsTabProps {
  worldId: string;
  onEntitiesCountChange?: (count: number) => void;
}

interface NodePos {
  x: number;
  y: number;
}

function FactionNodeImage({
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

export function FactionsTab({ worldId, onEntitiesCountChange }: FactionsTabProps) {
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [viewMode, setViewMode] = useState<"cards" | "web">("cards");
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<WorldEntity | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<DeletedEntitySnapshot | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Web canvas state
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

    void reloadData()
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Erro ao carregar casas e facções.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [worldId]);

  const factions = useMemo(() => entities.filter((e) => e.type === "casa"), [entities]);
  const selectedEntity = useMemo(
    () => entities.find((e) => e.id === selectedEntityId) ?? null,
    [entities, selectedEntityId]
  );

  // Measure web container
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
  }, [viewMode, factions.length, Boolean(selectedEntity)]);

  // Arrange any new faction nodes in a balanced circle
  useEffect(() => {
    if (factions.length === 0) return;
    setNodePositions((prev) => {
      const next = { ...prev };
      let changed = false;
      const cx = webSize.width / 2;
      const cy = webSize.height / 2;
      const radius = Math.max(110, Math.min(cx, cy) - 86);

      factions.forEach((faction, idx) => {
        if (!next[faction.id]) {
          const angle = (idx / Math.max(1, factions.length)) * Math.PI * 2 - Math.PI / 2;
          next[faction.id] = {
            x: cx + Math.cos(angle) * (factions.length === 1 ? 0 : radius),
            y: cy + Math.sin(angle) * (factions.length === 1 ? 0 : radius),
          };
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [factions, webSize.width, webSize.height]);

  async function handleCreateFaction(input: CreateEntityInput) {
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
  const factionIds = useMemo(() => new Set(factions.map((f) => f.id)), [factions]);
  const factionRelations = useMemo(
    () =>
      relations.filter(
        (rel) => factionIds.has(rel.fromEntityId) && factionIds.has(rel.toEntityId)
      ),
    [relations, factionIds]
  );

  if (loading) {
    return (
      <div className="panel-card" style={{ textAlign: "center", padding: 48 }}>
        Carregando casas e facções...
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
              <LayoutGrid size={15} /> Cartas ({factions.length})
            </button>
            <button
              type="button"
              className={`btn ${viewMode === "web" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setViewMode("web")}
            >
              <GitFork size={15} /> Teia de alianças e rivalidades
            </button>
          </div>
        </div>

        <div className="map-toolbar-right">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIsCreateOpen(true)}
          >
            <Plus size={16} /> Nova casa / facção
          </button>
        </div>
      </div>

      {factions.length === 0 ? (
        <section className="empty-state">
          <div className="empty-state-icon">
            <Shield size={30} />
          </div>
          <h2>Nenhuma casa ou facção ainda</h2>
          <p>
            Crie as casas nobres, guildas, ordens ou grupos do seu mundo em cartas visuais rápidas —
            só precisa do nome e de uma ideia inicial. Depois você pode ligá-las em alianças e
            rivalidades.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setIsCreateOpen(true)}
          >
            <Plus size={18} /> Criar primeira casa / facção
          </button>
        </section>
      ) : (
        <div className="factions-main-row">
          <div className="factions-content-col">
            {viewMode === "cards" ? (
              <div className="factions-grid">
                {factions.map((faction) => {
                  const accent = faction.data.cor || "#22a2e0";
                  const lema = faction.data.lema;
                  const rels = relations.filter(
                    (r) => r.fromEntityId === faction.id || r.toEntityId === faction.id
                  );
                  const isSelected = selectedEntity?.id === faction.id;

                  return (
                    <article
                      key={faction.id}
                      className={`faction-card ${isSelected ? "is-selected" : ""}`}
                      onClick={() => setSelectedEntityId(faction.id)}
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
                            imageSrc={faction.imageUrl}
                            fallbackText={faction.name}
                            backgroundColor={accent}
                            size={54}
                            scale={Number(faction.data.imagem_escala || 1) || 1}
                            offsetX={Number(faction.data.imagem_x || 0) || 0}
                            offsetY={Number(faction.data.imagem_y || 0) || 0}
                          />
                          <button
                            type="button"
                            className="world-card-delete-btn"
                            title={`Apagar ${faction.name}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setConfirmDelete(faction);
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        <h3 className="faction-card-title">{faction.name}</h3>
                      </div>

                      <div className="faction-card-body">
                        {lema ? <p className="faction-motto">“{lema}”</p> : null}

                        <p className={`faction-summary ${faction.summary ? "" : "is-empty"}`}>
                          {faction.summary || "Clique para responder perguntas rápidas e criar relações."}
                        </p>

                        {rels.length > 0 ? (
                          <div className="faction-rel-chips">
                            {rels.slice(0, 4).map((rel) => {
                              const isOut = rel.fromEntityId === faction.id;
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
                    Arraste as casas para organizar · Clique para editar e ligar
                  </span>
                </div>

                <div ref={webBoxRef} className="factions-web-canvas">
                  <Stage width={webSize.width} height={webSize.height}>
                    <Layer>
                      {factionRelations.map((rel) => {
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
                              opacity={0.85}
                            />
                            <Text
                              x={midX - 60}
                              y={midY - 8}
                              width={120}
                              align="center"
                              text={info?.label ?? rel.relationType}
                              fontSize={11}
                              fill={color}
                              fontStyle="bold"
                              listening={false}
                            />
                          </Group>
                        );
                      })}

                      {factions.map((faction) => {
                        const pos = nodePositions[faction.id] ?? {
                          x: webSize.width / 2,
                          y: webSize.height / 2,
                        };
                        const accent = faction.data.cor || "#22a2e0";
                        const isSelected = selectedEntity?.id === faction.id;

                        return (
                          <Group
                            key={faction.id}
                            x={pos.x}
                            y={pos.y}
                            draggable
                            onDragMove={(event) => {
                              const nx = event.target.x();
                              const ny = event.target.y();
                              setNodePositions((prev) => ({
                                ...prev,
                                [faction.id]: { x: nx, y: ny },
                              }));
                            }}
                            onClick={() => setSelectedEntityId(faction.id)}
                            onTap={() => setSelectedEntityId(faction.id)}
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
                              stroke="#e5e7ea"
                              strokeWidth={2.5}
                              shadowColor="rgba(0,0,0,0.5)"
                              shadowBlur={10}
                              shadowOffsetY={2}
                            />

                            {faction.imageUrl ? (
                              <FactionNodeImage
                                url={faction.imageUrl}
                                radius={26.5}
                                scale={Number(faction.data.imagem_escala || 1) || 1}
                                offsetX={Number(faction.data.imagem_x || 0) || 0}
                                offsetY={Number(faction.data.imagem_y || 0) || 0}
                              />
                            ) : (
                              <Text
                                text={faction.name.slice(0, 2).toUpperCase()}
                                fontSize={15}
                                fontStyle="bold"
                                fill="#e5e7ea"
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
                              text={faction.name}
                              fontSize={13}
                              fontStyle="bold"
                              fill="#e5e7ea"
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
          defaultType="casa"
          title="Nova casa ou facção"
          onClose={() => setIsCreateOpen(false)}
          onCreate={handleCreateFaction}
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
