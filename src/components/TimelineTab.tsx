import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  createEntity,
  deleteEntity,
  listEntities,
  listRelations,
  listSessions,
  restoreEntity,
  subscribeWorldEvents,
  updateEntity,
} from "../api/worlds";
import type { SessionLog } from "../../shared/sessions";
import {
  EVENT_ORIGIN_LABELS,
  VISIBILITY_LABELS,
  readEventMetadata,
  type CreateEntityInput,
  type DeletedEntitySnapshot,
  type EntityRelation,
  type WorldEntity,
  type WorldKind,
} from "../types";
import { CreateEntityModal } from "./CreateEntityModal";
import { EntityDetailDrawer } from "./EntityDetailDrawer";

interface TimelineTabProps {
  worldId: string;
  worldKind: WorldKind;
  onEntitiesCountChange?: (count: number) => void;
}

const ERA_FILTER_PRESETS = ["Todas as eras", "Passado distante", "Passado recente", "Presente", "Futuro"] as const;

export function TimelineTab({
  worldId,
  worldKind,
  onEntitiesCountChange,
}: TimelineTabProps) {
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [sessions, setSessions] = useState<SessionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [eraFilter, setEraFilter] = useState<string>("Todas as eras");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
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
      const [entsRes, relsRes, sessRes] = await Promise.all([
        listEntities(worldId),
        listRelations(worldId),
        listSessions(worldId),
      ]);
      setEntities(entsRes.entities);
      setRelations(relsRes.relations);
      setSessions(sessRes.sessions);
      onEntitiesCountChange?.(entsRes.entities.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar linha do tempo.");
    } finally {
      setLoading(false);
    }
  }, [worldId, onEntitiesCountChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    return subscribeWorldEvents(worldId, (ev) => {
      if (
        ev.scope === "entities" ||
        ev.scope === "relations" ||
        ev.scope === "sessions" ||
        ev.scope === "gm_screen" ||
        ev.scope === "world"
      ) {
        void loadAll();
      }
    });
  }, [worldId, loadAll]);

  const entityMap = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const e of entities) map.set(e.id, e);
    return map;
  }, [entities]);

  const sessionMap = useMemo(() => {
    const map = new Map<string, SessionLog>();
    for (const s of sessions) map.set(s.id, s);
    return map;
  }, [sessions]);

  const allEventsSorted = useMemo(() => {
    const evs = entities.filter((e) => e.type === "evento");
    return [...evs].sort((a, b) => {
      const ordA = Number.parseFloat(a.data.ordem ?? "");
      const ordB = Number.parseFloat(b.data.ordem ?? "");
      const hasA = Number.isFinite(ordA);
      const hasB = Number.isFinite(ordB);
      if (hasA && hasB && ordA !== ordB) return ordA - ordB;
      if (hasA && !hasB) return -1;
      if (!hasA && hasB) return 1;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }, [entities]);

  const visibleEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEventsSorted.filter((ev) => {
      const meta = readEventMetadata(ev);
      if (eraFilter !== "Todas as eras") {
        if (meta.era.toLowerCase() !== eraFilter.toLowerCase()) return false;
      }
      if (!q) return true;
      const sessTitle = meta.sessionId ? sessionMap.get(meta.sessionId)?.title ?? "" : "";
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        meta.text.toLowerCase().includes(q) ||
        meta.worldDate.toLowerCase().includes(q) ||
        meta.consequence.toLowerCase().includes(q) ||
        sessTitle.toLowerCase().includes(q)
      );
    });
  }, [allEventsSorted, eraFilter, searchQuery, sessionMap]);

  const selectedEntity = selectedEventId ? entityMap.get(selectedEventId) ?? null : null;

  async function handleCreateEvent(input: CreateEntityInput) {
    const nextOrder = String(allEventsSorted.length + 1);
    const created = await createEntity(worldId, {
      ...input,
      type: "evento",
      data: {
        era: "Presente",
        ordem: nextOrder,
        ...(input.data ?? {}),
      },
    });
    setShowCreateModal(false);
    await loadAll();
    setSelectedEventId(created.id);
  }

  async function handleMoveEventOrder(eventId: string, direction: -1 | 1) {
    const idx = allEventsSorted.findIndex((e) => e.id === eventId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= allEventsSorted.length) return;

    const reordered = [...allEventsSorted];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    // Save sequential order numbers onto entities
    await Promise.all(
      reordered.map((ev, index) =>
        updateEntity(worldId, ev.id, {
          data: {
            ...ev.data,
            ordem: String(index + 1),
          },
        })
      )
    );
    await loadAll();
  }

  async function handleChangeEra(ev: WorldEntity, nextEra: string) {
    await updateEntity(worldId, ev.id, {
      data: {
        ...ev.data,
        era: nextEra,
      },
    });
    await loadAll();
  }

  return (
    <section className="timeline-root">
      {error && <div className="error-banner">{error}</div>}

      <div className="panel-card timeline-header-card">
        <div className="radar-hero-top">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <Clock size={20} className="accent-icon" />
              <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Linha do tempo</h2>
            </div>
            <p className="field-help">
              {worldKind === "teatro"
                ? "Cronologia dos eventos antes e durante a peça, ligada aos personagens e cenários."
                : "Cronologia do passado e dos acontecimentos atuais; reorganize a ordem com um clique."}
            </p>
          </div>

          <div className="items-topbar-actions">
            <label className="radar-search-wrap">
              <Search size={14} />
              <input
                className="text-input"
                placeholder="Buscar evento ou época..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="primary-button"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus size={15} /> Novo evento
            </button>
          </div>
        </div>

        <div className="radar-category-chips" style={{ marginTop: 10 }}>
          {ERA_FILTER_PRESETS.map((era) => (
            <button
              key={era}
              type="button"
              className={`gm-tag-pill ${eraFilter === era ? "is-active" : ""}`}
              onClick={() => setEraFilter(era)}
            >
              {era}
            </button>
          ))}
        </div>
      </div>

      {loading && allEventsSorted.length === 0 ? (
        <div className="panel-card">
          <p className="field-help">Carregando linha do tempo...</p>
        </div>
      ) : visibleEvents.length === 0 ? (
        <div className="panel-card radar-empty-card">
          <Sparkles size={28} className="accent-icon" />
          <h3>Nenhum evento nesta linha do tempo ainda</h3>
          <p className="field-help">
            Registre guerras antigas, pactos, descobertas ou cenas marcantes com data e
            consequências.
          </p>
          <button
            type="button"
            className="primary-button"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={15} /> Criar primeiro evento
          </button>
        </div>
      ) : (
        <div className="timeline-track">
          {visibleEvents.map((ev) => {
            const fullIdx = allEventsSorted.findIndex((x) => x.id === ev.id);
            const rels = relations.filter(
              (r) => r.fromEntityId === ev.id || r.toEntityId === ev.id
            );
            const meta = readEventMetadata(ev);
            const currentEra = meta.era;
            const linkedSession = meta.sessionId ? sessionMap.get(meta.sessionId) : undefined;

            return (
              <div key={ev.id} className="timeline-node-row">
                <div className="timeline-axis-col">
                  <span className="timeline-dot" />
                </div>

                <article
                  className={`panel-card timeline-event-card ${
                    selectedEventId === ev.id ? "is-selected" : ""
                  }`}
                >
                  <div className="timeline-card-head">
                    <div className="timeline-when-wrap">
                      <span className="entity-type-badge">
                        {meta.worldDate || `Marco #${fullIdx + 1}`}
                      </span>
                      {meta.timeLabel && (
                        <span className="entity-type-badge">{meta.timeLabel}</span>
                      )}
                      <select
                        className="select-input timeline-era-select"
                        value={currentEra}
                        onChange={(e) => void handleChangeEra(ev, e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label="Era do evento"
                      >
                        {ERA_FILTER_PRESETS.filter((p) => p !== "Todas as eras").map((eraOpt) => (
                          <option key={eraOpt} value={eraOpt}>
                            {eraOpt}
                          </option>
                        ))}
                      </select>
                      <span className="entity-type-badge" title="Origem do registro">
                        {EVENT_ORIGIN_LABELS[meta.origin]}
                      </span>
                      {linkedSession && (
                        <span className="entity-type-badge" title="Sessão vinculada">
                          {linkedSession.title}
                        </span>
                      )}
                      {ev.visibility !== "privado" && (
                        <span className="entity-type-badge">
                          {VISIBILITY_LABELS[ev.visibility]}
                        </span>
                      )}
                    </div>

                    <div className="timeline-order-btns">
                      <button
                        type="button"
                        className="icon-button"
                        disabled={fullIdx === 0}
                        onClick={() => void handleMoveEventOrder(ev.id, -1)}
                        title="Mover para mais cedo na cronologia"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="icon-button"
                        disabled={fullIdx === allEventsSorted.length - 1}
                        onClick={() => void handleMoveEventOrder(ev.id, 1)}
                        title="Mover para mais tarde na cronologia"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        className="ghost-button gm-mini-btn"
                        onClick={() => setSelectedEventId(ev.id)}
                      >
                        Abrir detalhes
                      </button>
                    </div>
                  </div>

                  <h3
                    className="timeline-event-title"
                    onClick={() => setSelectedEventId(ev.id)}
                  >
                    {ev.name}
                  </h3>

                  {ev.summary && <p className="timeline-event-summary">{ev.summary}</p>}
                  {meta.text && meta.text !== ev.summary && (
                    <p className="timeline-event-summary">{meta.text}</p>
                  )}

                  {meta.consequence && (
                    <div className="item-meta-line">
                      <span>Consequência:</span> {meta.consequence}
                    </div>
                  )}

                  {rels.length > 0 && (
                    <div className="item-relations-row">
                      {rels.map((rel) => {
                        const otherId =
                          rel.fromEntityId === ev.id ? rel.toEntityId : rel.fromEntityId;
                        const other = entityMap.get(otherId);
                        if (!other) return null;
                        return (
                          <button
                            key={rel.id}
                            type="button"
                            className="gm-mention-chip"
                            onClick={() => setSelectedEventId(other.id)}
                          >
                            {other.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </article>
              </div>
            );
          })}
        </div>
      )}

      {selectedEntity && (
        <div className="gm-side-drawer-overlay" onClick={() => setSelectedEventId(null)}>
          <div className="gm-side-drawer-shell" onClick={(e) => e.stopPropagation()}>
            <EntityDetailDrawer
              worldId={worldId}
              entity={selectedEntity}
              allEntities={entities}
              relations={relations}
              onClose={() => setSelectedEventId(null)}
              onSelectEntity={(id) => setSelectedEventId(id)}
              onDataChanged={loadAll}
              onRequestDelete={(entity) => setConfirmDelete(entity)}
            />
          </div>
        </div>
      )}

      {showCreateModal && (
        <CreateEntityModal
          defaultType="evento"
          title="Novo evento na linha do tempo"
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateEvent}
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
                  setSelectedEventId(null);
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
