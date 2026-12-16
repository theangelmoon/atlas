import { useEffect, useMemo, useState } from "react";
import { GitFork, LayoutGrid, Plus, RotateCcw, Shield, Trash2, Users, X } from "lucide-react";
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
  type EntityType,
  type RelationKind,
  type WorldEntity,
} from "../types";
import { CircularCrest } from "./CircularCrest";
import { CreateEntityModal } from "./CreateEntityModal";
import { EntityDetailDrawer } from "./EntityDetailDrawer";
import { RelationGraph } from "./RelationGraph";

interface EntityCollectionTabProps {
  worldId: string;
  entityType: "casa" | "personagem";
  onEntitiesCountChange?: (count: number) => void;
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

export function EntityCollectionTab({
  worldId,
  entityType,
  onEntitiesCountChange,
}: EntityCollectionTabProps) {
  const copy = COLLECTION_COPY[entityType];
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [viewMode, setViewMode] = useState<"cards" | "web">("cards");
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<WorldEntity | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<DeletedEntitySnapshot | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
              <RelationGraph
                entities={entities}
                relations={relations}
                lockedTypes={[entityType]}
                selectedEntityId={selectedEntityId}
                onSelectEntity={(id) => setSelectedEntityId(id)}
                hintText={copy.webHint}
              />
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
