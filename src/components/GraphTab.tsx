import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GitFork, RotateCcw, Sparkles, X } from "lucide-react";
import {
  deleteEntity,
  listEntities,
  listRelations,
  listSheets,
  restoreEntity,
  subscribeWorldEvents,
} from "../api/worlds";
import type { CharacterSheet } from "../../shared/sheets";
import {
  type DeletedEntitySnapshot,
  type EntityRelation,
  type WorldEntity,
  type WorldKind,
} from "../types";
import { EntityDetailDrawer } from "./EntityDetailDrawer";
import { RelationGraph } from "./RelationGraph";

interface GraphTabProps {
  worldId: string;
  worldKind: WorldKind;
  onEntitiesCountChange?: (count: number) => void;
  onNavigateTab?: (tabId: "fichas") => void;
}

export function GraphTab({
  worldId,
  worldKind,
  onEntitiesCountChange,
  onNavigateTab,
}: GraphTabProps) {
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [sheets, setSheets] = useState<CharacterSheet[]>([]);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<WorldEntity | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<DeletedEntitySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadAll = useCallback(
    async (silent = false) => {
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }
        const [entRes, relRes, sheetRes] = await Promise.all([
          listEntities(worldId),
          listRelations(worldId),
          listSheets(worldId),
        ]);
        if (!mountedRef.current) return;
        setEntities(entRes.entities);
        setRelations(relRes.relations);
        setSheets(sheetRes.sheets);
        onEntitiesCountChange?.(entRes.entities.length);
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err instanceof Error ? err.message : "Erro ao carregar o grafo.");
      } finally {
        if (!silent && mountedRef.current) {
          setLoading(false);
        }
      }
    },
    [worldId, onEntitiesCountChange]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  useEffect(() => {
    return subscribeWorldEvents(worldId, (ev) => {
      if (
        ev.scope === "entities" ||
        ev.scope === "relations" ||
        ev.scope === "sheets" ||
        ev.scope === "gm_screen" ||
        ev.scope === "world"
      ) {
        void loadAll(true);
      }
    });
  }, [worldId, loadAll]);

  const selectedEntity = useMemo(
    () => entities.find((e) => e.id === selectedEntityId) ?? null,
    [entities, selectedEntityId]
  );

  const linkedSheet = useMemo(
    () =>
      selectedEntity ? sheets.find((s) => s.entityId === selectedEntity.id) ?? null : null,
    [sheets, selectedEntity]
  );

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
      await loadAll(false);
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
      await loadAll(false);
      setSelectedEntityId(restored.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível restaurar a entidade.");
    }
  }

  const subtitle =
    worldKind === "teatro"
      ? "Mapa de relações entre elenco, grupos, cenários e eventos da peça."
      : worldKind === "livro"
      ? "Rede completa conectando personagens, casas/grupos, locais e eventos da obra."
      : "Rede do universo conectando personagens, casas, locais e eventos. Filtre ou ative o Modo foco em mundos grandes.";

  if (loading && entities.length === 0) {
    return (
      <section className="panel-card" style={{ padding: 36, textAlign: "center" }}>
        Carregando grafo de relações...
      </section>
    );
  }

  return (
    <section className="graph-tab-root">
      {error && <div className="error-banner">{error}</div>}

      <div className="panel-card graph-header-card">
        <div className="radar-hero-top">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <GitFork size={20} className="accent-icon" />
              <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Grafo do universo</h2>
            </div>
            <p className="field-help" style={{ margin: 0 }}>
              {subtitle}
            </p>
          </div>
          {linkedSheet && onNavigateTab && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigateTab("fichas")}
            >
              <Sparkles size={14} /> Abrir ficha: {linkedSheet.name}
            </button>
          )}
        </div>
      </div>

      <div className="factions-main-row">
        <div className="factions-content-col">
          <RelationGraph
            entities={entities}
            relations={relations}
            selectedEntityId={selectedEntityId}
            onSelectEntity={(id) => setSelectedEntityId(id)}
            emptyMessage="Nenhuma entidade encontrada com os filtros atuais. Crie personagens, locais, casas ou eventos para enxergar as ligações."
          />
        </div>

        {selectedEntity && (
          <EntityDetailDrawer
            worldId={worldId}
            entity={selectedEntity}
            allEntities={entities}
            relations={relations}
            onClose={() => setSelectedEntityId(null)}
            onSelectEntity={(id) => setSelectedEntityId(id)}
            onDataChanged={() => loadAll(false)}
            onRequestDelete={(target) => setConfirmDelete(target)}
          />
        )}
      </div>

      {confirmDelete && (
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
      )}

      {undoSnapshot && (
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
      )}
    </section>
  );
}
