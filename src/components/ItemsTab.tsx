import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Gem, Plus, RotateCcw, Search, Sparkles, X } from "lucide-react";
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

interface ItemsTabProps {
  worldId: string;
  onEntitiesCountChange?: (count: number) => void;
  title?: string;
  subtitle?: string;
  searchPlaceholder?: string;
  createButtonLabel?: string;
  emptyTitle?: string;
  emptySubtitle?: string;
  emptyButtonLabel?: string;
}

export function ItemsTab({
  worldId,
  onEntitiesCountChange,
  title = "Itens, artefatos e relíquias",
  subtitle = "Objetos importantes ligados aos personagens, casas e locais do mesmo banco do mundo.",
  searchPlaceholder = "Buscar item ou portador...",
  createButtonLabel = "Novo item",
  emptyTitle = "Nenhum item registrado ainda",
  emptySubtitle = "Crie espadas antigas, cartas comprometedoras, chaves ou relíquias com imagem e vínculo com personagens.",
  emptyButtonLabel = "Criar primeiro item",
}: ItemsTabProps) {
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<WorldEntity | null>(null);
  const [undoToast, setUndoToast] = useState<{ label: string; run: () => Promise<void> } | null>(
    null
  );
  const undoTimerRef = useRef<number | null>(null);

  const showUndo = useCallback((label: string, run: () => Promise<void>) => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast({ label, run });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 8000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [entsRes, relsRes] = await Promise.all([
        listEntities(worldId),
        listRelations(worldId),
      ]);
      setEntities(entsRes.entities);
      setRelations(relsRes.relations);
      onEntitiesCountChange?.(entsRes.entities.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar itens.");
    } finally {
      setLoading(false);
    }
  }, [worldId, onEntitiesCountChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const entityMap = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const e of entities) map.set(e.id, e);
    return map;
  }, [entities]);

  const items = useMemo(() => {
    const allItems = entities.filter((e) => e.type === "item");
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        (item.data.aparencia ?? "").toLowerCase().includes(q) ||
        (item.data.origem ?? "").toLowerCase().includes(q)
    );
  }, [entities, searchQuery]);

  const selectedEntity = selectedItemId ? entityMap.get(selectedItemId) ?? null : null;

  async function handleCreateItem(input: CreateEntityInput) {
    const created = await createEntity(worldId, { ...input, type: "item" });
    setShowCreateModal(false);
    await loadAll();
    setSelectedItemId(created.id);
  }

  return (
    <section className="items-root">
      {error && <div className="error-banner">{error}</div>}

      <div className="panel-card items-topbar">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <Gem size={20} className="accent-icon" />
            <h2 style={{ margin: 0, fontSize: "1.35rem" }}>{title}</h2>
          </div>
          <p className="field-help">{subtitle}</p>
        </div>

        <div className="items-topbar-actions">
          <label className="radar-search-wrap">
            <Search size={14} />
            <input
              className="text-input"
              placeholder={searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="primary-button"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={15} /> {createButtonLabel}
          </button>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="panel-card">
          <p className="field-help">Carregando itens...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="panel-card radar-empty-card">
          <Sparkles size={28} className="accent-icon" />
          <h3>{emptyTitle}</h3>
          <p className="field-help">{emptySubtitle}</p>
          <button
            type="button"
            className="primary-button"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={15} /> {emptyButtonLabel}
          </button>
        </div>
      ) : (
        <div className="items-grid">
          {items.map((item) => {
            const rels = relations.filter(
              (r) => r.fromEntityId === item.id || r.toEntityId === item.id
            );
            const scale = Number.parseFloat(item.data.imagem_escala ?? "1") || 1;
            const offsetX = Number.parseFloat(item.data.imagem_x ?? "0") || 0;
            const offsetY = Number.parseFloat(item.data.imagem_y ?? "0") || 0;
            const color = item.data.cor || "#22a2e0";

            return (
              <article
                key={item.id}
                className={`panel-card item-card ${
                  selectedItemId === item.id ? "is-selected" : ""
                }`}
                onClick={() => setSelectedItemId(item.id)}
              >
                <div className="item-card-head">
                  <CircularCrest
                    imageSrc={item.imageUrl}
                    fallbackText={item.name.slice(0, 2).toUpperCase()}
                    backgroundColor={color}
                    size={54}
                    scale={scale}
                    offsetX={offsetX}
                    offsetY={offsetY}
                  />
                  <div className="item-card-titles">
                    <strong>{item.name}</strong>
                    {item.summary && <p>{item.summary}</p>}
                  </div>
                </div>

                {item.data.aparencia && (
                  <div className="item-meta-line">
                    <span>Aparência:</span> {item.data.aparencia}
                  </div>
                )}
                {item.data.origem && (
                  <div className="item-meta-line">
                    <span>Origem / Quem procura:</span> {item.data.origem}
                  </div>
                )}

                {rels.length > 0 && (
                  <div className="item-relations-row">
                    {rels.slice(0, 3).map((rel) => {
                      const otherId =
                        rel.fromEntityId === item.id ? rel.toEntityId : rel.fromEntityId;
                      const other = entityMap.get(otherId);
                      if (!other) return null;
                      const label =
                        RELATION_KIND_INFO[rel.relationType as RelationKind]?.label ??
                        rel.relationType;
                      return (
                        <span key={rel.id} className="entity-type-badge">
                          {label}: {other.name}
                        </span>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {selectedEntity && (
        <div className="gm-side-drawer-overlay" onClick={() => setSelectedItemId(null)}>
          <div className="gm-side-drawer-shell" onClick={(e) => e.stopPropagation()}>
            <EntityDetailDrawer
              worldId={worldId}
              entity={selectedEntity}
              allEntities={entities}
              relations={relations}
              onClose={() => setSelectedItemId(null)}
              onSelectEntity={(id) => setSelectedItemId(id)}
              onDataChanged={loadAll}
              onRequestDelete={(entity) => setConfirmDelete(entity)}
            />
          </div>
        </div>
      )}

      {showCreateModal && (
        <CreateEntityModal
          defaultType="item"
          title="Novo item ou relíquia"
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateItem}
        />
      )}

      {confirmDelete && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDelete(null)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 8px", fontSize: "1.15rem" }}>
              Excluir "{confirmDelete.name}"?
            </h2>
            <p className="field-help" style={{ marginBottom: 16 }}>
              Você poderá desfazer esta exclusão logo em seguida.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setConfirmDelete(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={async () => {
                  const target = confirmDelete;
                  setConfirmDelete(null);
                  const res = await deleteEntity(worldId, target.id);
                  setSelectedItemId(null);
                  await loadAll();
                  if (res.snapshot) {
                    const snap: DeletedEntitySnapshot = res.snapshot;
                    showUndo(`"${target.name}" excluído.`, async () => {
                      await restoreEntity(worldId, snap);
                      await loadAll();
                    });
                  }
                }}
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {undoToast && (
        <div className="undo-toast" role="status">
          <span>{undoToast.label}</span>
          <button
            type="button"
            className="primary-button gm-mini-btn"
            onClick={async () => {
              const fn = undoToast.run;
              setUndoToast(null);
              await fn();
            }}
          >
            <RotateCcw size={14} /> Desfazer
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => setUndoToast(null)}
            aria-label="Fechar"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </section>
  );
}
