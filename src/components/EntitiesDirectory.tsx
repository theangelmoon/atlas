import { useEffect, useMemo, useState } from "react";
import { Plus, RotateCcw, Search, Sparkles, Trash2, X } from "lucide-react";
import {
  createEntity,
  deleteEntity,
  listEntities,
  listRelations,
  restoreEntity,
} from "../api/worlds";
import {
  ENTITY_TYPE_LABELS,
  type CreateEntityInput,
  type DeletedEntitySnapshot,
  type EntityRelation,
  type EntityType,
  type WorldEntity,
} from "../types";
import { CreateEntityModal } from "./CreateEntityModal";
import { EntityDetailDrawer } from "./EntityDetailDrawer";

interface EntitiesDirectoryProps {
  worldId: string;
  onEntitiesCountChange?: (count: number) => void;
}

export function EntitiesDirectory({ worldId, onEntitiesCountChange }: EntitiesDirectoryProps) {
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [filterType, setFilterType] = useState<"todas" | EntityType>("todas");
  const [search, setSearch] = useState("");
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
    setSelectedEntityId(null);

    void reloadData()
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Erro ao carregar entidades.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [worldId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entities.filter((ent) => {
      if (filterType !== "todas" && ent.type !== filterType) return false;
      if (!q) return true;
      return (
        ent.name.toLowerCase().includes(q) ||
        ent.summary.toLowerCase().includes(q)
      );
    });
  }, [entities, filterType, search]);

  const selectedEntity = useMemo(
    () => entities.find((e) => e.id === selectedEntityId) ?? null,
    [entities, selectedEntityId]
  );

  async function handleCreateEntity(input: CreateEntityInput) {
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

  return (
    <section className="panel-card" style={{ marginTop: 22 }}>
      <div className="entities-dir-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Sparkles size={20} className="accent-icon" />
            <h3 style={{ margin: 0 }}>Entidades deste mundo ({entities.length})</h3>
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", margin: "6px 0 0" }}>
            Aqui ficam todos os locais, casas, personagens, itens e eventos do projeto. Editar ou
            apagar aqui reflete no Mapa, em Casas e facções e em todas as abas.
          </p>
        </div>

        <button type="button" className="btn btn-primary" onClick={() => setIsCreateOpen(true)}>
          <Plus size={16} /> Nova entidade
        </button>
      </div>

      {error ? <div className="error-banner" style={{ marginTop: 14 }}>{error}</div> : null}

      <div className="entities-toolbar">
        <div className="entities-search-box">
          <Search size={15} className="entities-search-icon" />
          <input
            type="text"
            className="field-input entities-search-input"
            placeholder="Buscar entidade por nome..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <div className="entities-filter-pills">
          <button
            type="button"
            className={`dice-preset-chip ${filterType === "todas" ? "is-filter-active" : ""}`}
            onClick={() => setFilterType("todas")}
          >
            Todas ({entities.length})
          </button>
          {(Object.keys(ENTITY_TYPE_LABELS) as EntityType[]).map((key) => {
            const count = entities.filter((e) => e.type === key).length;
            return (
              <button
                key={key}
                type="button"
                className={`dice-preset-chip ${filterType === key ? "is-filter-active" : ""}`}
                onClick={() => setFilterType(key)}
              >
                {ENTITY_TYPE_LABELS[key]} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <p style={{ color: "var(--text-muted)", marginTop: 18 }}>Carregando entidades...</p>
      ) : filtered.length === 0 ? (
        <p style={{ color: "var(--text-muted)", marginTop: 18 }}>
          {entities.length === 0
            ? "Nenhuma entidade criada ainda. Crie uma acima ou marque um lugar no Mapa."
            : "Nenhuma entidade encontrada com esse filtro."}
        </p>
      ) : (
        <div className="factions-main-row" style={{ marginTop: 16 }}>
          <div className="factions-content-col">
            <div className="entities-cards-grid">
              {filtered.map((ent) => {
                const accent = ent.data.cor || "#22a2e0";
                const relCount = relations.filter(
                  (r) => r.fromEntityId === ent.id || r.toEntityId === ent.id
                ).length;
                const isSelected = selectedEntity?.id === ent.id;

                return (
                  <article
                    key={ent.id}
                    className={`entity-mini-card ${isSelected ? "is-selected" : ""}`}
                    style={{ borderTop: `3px solid ${accent}` }}
                    onClick={() => setSelectedEntityId(ent.id)}
                  >
                    <div className="entity-mini-top">
                      <span className="entity-mini-type">{ENTITY_TYPE_LABELS[ent.type]}</span>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: "3px 6px" }}
                        title={`Apagar ${ent.name}`}
                        aria-label={`Apagar ${ent.name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setConfirmDelete(ent);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <h4>{ent.name}</h4>
                    <p className={ent.summary ? "" : "is-empty"}>
                      {ent.summary || "Sem resumo ainda"}
                    </p>
                    <span className="entity-mini-meta">
                      {relCount} {relCount === 1 ? "relação" : "relações"}
                    </span>
                  </article>
                );
              })}
            </div>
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
          defaultType={filterType === "todas" ? "local" : filterType}
          title="Nova entidade do mundo"
          onClose={() => setIsCreateOpen(false)}
          onCreate={handleCreateEntity}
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
    </section>
  );
}
