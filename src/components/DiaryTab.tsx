import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  BookOpen,
  Calendar,
  Clock,
  Filter,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  createEntity,
  createRelation,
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
  ENTITY_TYPE_LABELS,
  EVENT_ORIGIN_LABELS,
  VISIBILITY_LABELS,
  VISIBILITY_OPTIONS,
  extractWikiMentions,
  readEventMetadata,
  type EntityRelation,
  type VisibilityLevel,
  type WorldEntity,
  type WorldKind,
} from "../types";
import { EntityDetailDrawer } from "./EntityDetailDrawer";

interface DiaryTabProps {
  worldId: string;
  worldKind: WorldKind;
  onEntitiesCountChange?: (count: number) => void;
}

interface DiaryGroup {
  key: string;
  session: SessionLog | null;
  title: string;
  subtitle: string;
  events: WorldEntity[];
}

function getCurrentTimeLabel(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function DiaryTab({ worldId, worldKind, onEntitiesCountChange }: DiaryTabProps) {
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [sessions, setSessions] = useState<SessionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [sessionFilter, setSessionFilter] = useState<string>("todas");
  const [entityFilter, setEntityFilter] = useState<string>("todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortDirection, setSortDirection] = useState<"chronological" | "newest_sessions">(
    "newest_sessions"
  );

  // Quick manual event composer
  const [showComposer, setShowComposer] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSessionId, setNewSessionId] = useState("");
  const [newWorldDate, setNewWorldDate] = useState("");
  const [newTimeLabel, setNewTimeLabel] = useState(() => getCurrentTimeLabel());
  const [newText, setNewText] = useState("");
  const [newVisibility, setNewVisibility] = useState<VisibilityLevel>("privado");
  const [creating, setCreating] = useState(false);

  // Drawer + Undo
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<WorldEntity | null>(null);
  const [undoToast, setUndoToast] = useState<{ label: string; run: () => Promise<void> } | null>(
    null
  );
  const undoTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (undoTimerRef.current) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const showUndo = useCallback((label: string, run: () => Promise<void>) => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast({ label, run });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 8000);
  }, []);

  const loadAll = useCallback(
    async (silent = false) => {
      try {
        if (!silent) {
          setLoading(true);
          setError(null);
        }
        const [entsRes, relsRes, sessRes] = await Promise.all([
          listEntities(worldId),
          listRelations(worldId),
          listSessions(worldId),
        ]);
        if (!mountedRef.current) return;
        setEntities(entsRes.entities);
        setRelations(relsRes.relations);
        setSessions(sessRes.sessions);
        onEntitiesCountChange?.(entsRes.entities.length);
      } catch (err) {
        if (!mountedRef.current) return;
        setError(err instanceof Error ? err.message : "Erro ao carregar o Diário.");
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
        ev.scope === "sessions" ||
        ev.scope === "gm_screen" ||
        ev.scope === "world"
      ) {
        void loadAll(true);
      }
    });
  }, [worldId, loadAll]);

  const entityMap = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const e of entities) map.set(e.id, e);
    return map;
  }, [entities]);

  const entityByLowerName = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const e of entities) {
      map.set(e.name.trim().toLowerCase(), e);
    }
    return map;
  }, [entities]);

  const sessionMap = useMemo(() => {
    const map = new Map<string, SessionLog>();
    for (const s of sessions) map.set(s.id, s);
    return map;
  }, [sessions]);

  const orderedSessions = useMemo(() => {
    return [...sessions].sort((a, b) => {
      const na = a.sessionNumber ?? Number.MAX_SAFE_INTEGER;
      const nb = b.sessionNumber ?? Number.MAX_SAFE_INTEGER;
      if (na !== nb) return na - nb;
      const da = a.playedDate || a.createdAt;
      const db = b.playedDate || b.createdAt;
      return da.localeCompare(db);
    });
  }, [sessions]);

  const allEvents = useMemo(() => {
    const evs = entities.filter((e) => e.type === "evento");
    return [...evs].sort((a, b) => {
      const ordA = Number.parseFloat(a.data.ordem ?? "");
      const ordB = Number.parseFloat(b.data.ordem ?? "");
      const hasA = Number.isFinite(ordA);
      const hasB = Number.isFinite(ordB);
      if (hasA && hasB && ordA !== ordB) return ordA - ordB;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }, [entities]);

  // Entities involved in an event (formal relations + [[Nome]] wiki mentions)
  const involvedEntitiesByEventId = useMemo(() => {
    const map = new Map<string, WorldEntity[]>();
    for (const ev of allEvents) {
      const meta = readEventMetadata(ev);
      const involvedMap = new Map<string, WorldEntity>();

      for (const rel of relations) {
        if (rel.fromEntityId !== ev.id && rel.toEntityId !== ev.id) continue;
        const otherId = rel.fromEntityId === ev.id ? rel.toEntityId : rel.fromEntityId;
        const other = entityMap.get(otherId);
        if (other && other.id !== ev.id) {
          involvedMap.set(other.id, other);
        }
      }

      const mentions = extractWikiMentions(`${ev.name}\n${ev.summary}\n${meta.text}`);
      for (const name of mentions) {
        const match = entityByLowerName.get(name.trim().toLowerCase());
        if (match && match.id !== ev.id) {
          involvedMap.set(match.id, match);
        }
      }

      map.set(ev.id, Array.from(involvedMap.values()));
    }
    return map;
  }, [allEvents, relations, entityMap, entityByLowerName]);

  // Filter options: entities referenced in at least one event, plus non-event entities
  const filterableEntities = useMemo(() => {
    const referencedIds = new Set<string>();
    for (const list of involvedEntitiesByEventId.values()) {
      for (const ent of list) referencedIds.add(ent.id);
    }
    return entities
      .filter((e) => e.type !== "evento")
      .sort((a, b) => {
        const aRef = referencedIds.has(a.id) ? 0 : 1;
        const bRef = referencedIds.has(b.id) ? 0 : 1;
        if (aRef !== bRef) return aRef - bRef;
        return a.name.localeCompare(b.name, "pt-BR");
      });
  }, [entities, involvedEntitiesByEventId]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEvents.filter((ev) => {
      const meta = readEventMetadata(ev);
      if (sessionFilter === "sem_sessao") {
        if (meta.sessionId && sessionMap.has(meta.sessionId)) return false;
      } else if (sessionFilter !== "todas") {
        if (meta.sessionId !== sessionFilter) return false;
      }

      if (entityFilter !== "todas") {
        const involved = involvedEntitiesByEventId.get(ev.id) ?? [];
        if (!involved.some((e) => e.id === entityFilter)) return false;
      }

      if (!q) return true;
      const sessTitle = meta.sessionId ? sessionMap.get(meta.sessionId)?.title ?? "" : "";
      const involvedNames = (involvedEntitiesByEventId.get(ev.id) ?? [])
        .map((e) => e.name)
        .join(" ");
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        meta.text.toLowerCase().includes(q) ||
        meta.worldDate.toLowerCase().includes(q) ||
        meta.timeLabel.toLowerCase().includes(q) ||
        sessTitle.toLowerCase().includes(q) ||
        involvedNames.toLowerCase().includes(q)
      );
    });
  }, [allEvents, sessionFilter, entityFilter, searchQuery, sessionMap, involvedEntitiesByEventId]);

  const groupedBySession = useMemo<DiaryGroup[]>(() => {
    const buckets = new Map<string, WorldEntity[]>();
    for (const ev of filteredEvents) {
      const meta = readEventMetadata(ev);
      const validSess = meta.sessionId && sessionMap.has(meta.sessionId) ? meta.sessionId : "sem_sessao";
      const list = buckets.get(validSess) ?? [];
      list.push(ev);
      buckets.set(validSess, list);
    }

    const sessionList =
      sortDirection === "newest_sessions" ? [...orderedSessions].reverse() : orderedSessions;

    const groups: DiaryGroup[] = [];
    for (const sess of sessionList) {
      const evs = buckets.get(sess.id);
      if (!evs || evs.length === 0) continue;
      const prefix = sess.sessionNumber !== null ? `Sessão ${sess.sessionNumber} · ` : "";
      groups.push({
        key: sess.id,
        session: sess,
        title: `${prefix}${sess.title}`,
        subtitle: sess.playedDate ? `Data jogada: ${sess.playedDate}` : "Sem data jogada",
        events: evs,
      });
    }

    const unlinked = buckets.get("sem_sessao");
    if (unlinked && unlinked.length > 0) {
      groups.push({
        key: "sem_sessao",
        session: null,
        title: "Sem sessão vinculada",
        subtitle: "Acontecimentos livres ou anteriores às sessões",
        events: unlinked,
      });
    }

    return groups;
  }, [filteredEvents, orderedSessions, sessionMap, sortDirection]);

  const selectedEntity = selectedEntityId ? entityMap.get(selectedEntityId) ?? null : null;

  function renderRichTextWithMentions(rawText: string): ReactNode {
    const regex = /\[\[([^[\]]+)\]\]/g;
    const parts: ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let tokenIndex = 0;

    while ((match = regex.exec(rawText)) !== null) {
      if (match.index > lastIndex) {
        parts.push(rawText.slice(lastIndex, match.index));
      }
      const mentionName = match[1].trim();
      const target = entityByLowerName.get(mentionName.toLowerCase());
      if (target) {
        parts.push(
          <button
            key={`mention-${tokenIndex++}-${target.id}`}
            type="button"
            className="gm-mention-chip is-inline"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedEntityId(target.id);
            }}
            title={`Abrir ${target.name} (${ENTITY_TYPE_LABELS[target.type]})`}
          >
            [[{target.name}]]
          </button>
        );
      } else {
        parts.push(
          <span key={`mention-missing-${tokenIndex++}`} className="diary-missing-mention">
            [[{mentionName}]]
          </span>
        );
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < rawText.length) {
      parts.push(rawText.slice(lastIndex));
    }

    return parts;
  }

  async function handleCreateDiaryEvent(event: FormEvent) {
    event.preventDefault();
    const cleanTitle = newTitle.trim();
    if (!cleanTitle) return;

    try {
      setCreating(true);
      const nextOrder = String(allEvents.length + 1);
      const created = await createEntity(worldId, {
        type: "evento",
        name: cleanTitle,
        summary: newText.trim().slice(0, 180),
        visibility: newVisibility,
        data: {
          origem: "manual",
          sessao_id: newSessionId,
          quando: newWorldDate.trim(),
          hora: newTimeLabel.trim(),
          texto: newText.trim(),
          era: "Presente",
          ordem: nextOrder,
        },
      });

      const mentionedNames = extractWikiMentions(`${cleanTitle}\n${newText}`);
      const linkedIds = new Set<string>();
      for (const name of mentionedNames) {
        const target = entityByLowerName.get(name.trim().toLowerCase());
        if (target && target.id !== created.id && !linkedIds.has(target.id)) {
          linkedIds.add(target.id);
          await createRelation(worldId, {
            fromEntityId: created.id,
            toEntityId: target.id,
            relationType: "ligada_a",
            notes: `Menção [[${target.name}]] no Diário`,
          });
        }
      }

      setNewTitle("");
      setNewWorldDate("");
      setNewTimeLabel(getCurrentTimeLabel());
      setNewText("");
      setShowComposer(false);
      await loadAll(false);
      flashNotice(`Acontecimento "${cleanTitle}" salvo no Diário e na Linha do tempo.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar acontecimento.");
    } finally {
      setCreating(false);
    }
  }

  async function handleChangeVisibility(ev: WorldEntity, visibility: VisibilityLevel) {
    try {
      const updated = await updateEntity(worldId, ev.id, { visibility });
      setEntities((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao atualizar visibilidade do evento.");
    }
  }

  return (
    <section className="timeline-root diary-root">
      {error && <div className="error-banner">{error}</div>}
      {notice && (
        <div className="gm-status-notice">
          <Sparkles size={14} /> {notice}
        </div>
      )}

      <div className="panel-card timeline-header-card">
        <div className="radar-hero-top">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <BookOpen size={20} className="accent-icon" />
              <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Diário de campanha</h2>
            </div>
            <p className="field-help" style={{ margin: 0 }}>
              {worldKind === "rpg"
                ? "Cronologia por sessão usando os mesmos eventos da Linha do tempo e do Escudo do Mestre. Use [[Nome]] para ligar lugares, personagens e itens."
                : "Cronologia de acontecimentos por bloco/capítulo usando os mesmos eventos da Linha do tempo."}
            </p>
          </div>

          <div className="items-topbar-actions">
            <button
              type="button"
              className={showComposer ? "btn btn-secondary" : "btn btn-primary"}
              onClick={() => {
                if (!showComposer && !newSessionId && orderedSessions.length > 0) {
                  setNewSessionId(orderedSessions[orderedSessions.length - 1].id);
                }
                if (!showComposer) {
                  setNewTimeLabel(getCurrentTimeLabel());
                }
                setShowComposer((v) => !v);
              }}
            >
              <Plus size={16} /> {showComposer ? "Fechar formulário" : "Novo acontecimento"}
            </button>
          </div>
        </div>

        {/* Barra de filtros: sessão, entidade, busca e ordenação */}
        <div className="diary-filters-row">
          <label className="diary-filter-item">
            <span>
              <Calendar size={13} /> Sessão:
            </span>
            <select
              className="select-input"
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
            >
              <option value="todas">Todas as sessões</option>
              {orderedSessions.map((sess) => (
                <option key={sess.id} value={sess.id}>
                  {sess.sessionNumber !== null ? `#${sess.sessionNumber} — ` : ""}
                  {sess.title}
                </option>
              ))}
              <option value="sem_sessao">Sem sessão vinculada</option>
            </select>
          </label>

          <label className="diary-filter-item">
            <span>
              <Filter size={13} /> Entidade:
            </span>
            <select
              className="select-input"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
            >
              <option value="todas">Todas as entidades</option>
              {filterableEntities.map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.name} ({ENTITY_TYPE_LABELS[ent.type]})
                </option>
              ))}
            </select>
          </label>

          <label className="radar-search-wrap" style={{ flex: 1, minWidth: 200 }}>
            <Search size={14} />
            <input
              className="text-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar no diário, data ou [[entidade]]..."
            />
          </label>

          <button
            type="button"
            className="ghost-button gm-mini-btn"
            onClick={() =>
              setSortDirection((prev) =>
                prev === "newest_sessions" ? "chronological" : "newest_sessions"
              )
            }
            title="Alternar ordem das sessões"
          >
            <Clock size={14} />{" "}
            {sortDirection === "newest_sessions" ? "Mais recentes primeiro" : "Ordem cronológica"}
          </button>
        </div>

        {/* Formulário inline discreto de criação */}
        {showComposer && (
          <form onSubmit={handleCreateDiaryEvent} className="diary-composer-box">
            <div className="diary-composer-grid">
              <input
                className="text-input"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Título do acontecimento (ex.: Acordo na Taverna do Corvo)"
                required
              />
              <select
                className="select-input"
                value={newSessionId}
                onChange={(e) => setNewSessionId(e.target.value)}
              >
                <option value="">Sem sessão vinculada</option>
                {orderedSessions.map((sess) => (
                  <option key={sess.id} value={sess.id}>
                    {sess.sessionNumber !== null ? `Sessão ${sess.sessionNumber} — ` : ""}
                    {sess.title}
                  </option>
                ))}
              </select>
              <input
                className="text-input"
                value={newWorldDate}
                onChange={(e) => setNewWorldDate(e.target.value)}
                placeholder="Data no mundo (ex.: 14 de Lua Vermelha)"
              />
              <input
                className="text-input"
                value={newTimeLabel}
                onChange={(e) => setNewTimeLabel(e.target.value)}
                placeholder="Hora (ex.: 20:30)"
              />
            </div>

            <textarea
              className="textarea-input"
              rows={3}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder="O que aconteceu? Cite entidades com [[Nome]] (ex.: O grupo falou com [[Aldric]] na [[Taverna do Corvo]])."
            />

            <div className="diary-composer-footer">
              <label className="diary-visibility-picker">
                <span>Visibilidade:</span>
                <select
                  className="select-input"
                  value={newVisibility}
                  onChange={(e) => setNewVisibility(e.target.value as VisibilityLevel)}
                >
                  {VISIBILITY_OPTIONS.map((vis) => (
                    <option key={vis} value={vis}>
                      {VISIBILITY_LABELS[vis]}
                    </option>
                  ))}
                </select>
              </label>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowComposer(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={creating || !newTitle.trim()}>
                  {creating ? "Salvando..." : "Registrar no Diário"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {loading && allEvents.length === 0 ? (
        <div className="panel-card">
          <p className="field-help">Carregando acontecimentos do Diário...</p>
        </div>
      ) : groupedBySession.length === 0 ? (
        <div className="panel-card empty-box" style={{ padding: 36 }}>
          <BookOpen size={28} style={{ opacity: 0.65, marginBottom: 8 }} />
          <h3 style={{ margin: "0 0 6px" }}>
            {allEvents.length === 0
              ? "Nenhum acontecimento registrado ainda"
              : "Nenhum acontecimento bate com estes filtros"}
          </h3>
          <p className="field-help" style={{ maxWidth: 520, margin: "0 auto 14px" }}>
            {allEvents.length === 0
              ? "Os acontecimentos criados aqui, na Linha do tempo, ou registrados automaticamente pelo Escudo do Mestre aparecem reunidos por sessão neste Diário."
              : "Limpe o filtro de sessão, entidade ou busca para ver o histórico completo."}
          </p>
          {(sessionFilter !== "todas" || entityFilter !== "todas" || searchQuery) && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setSessionFilter("todas");
                setEntityFilter("todas");
                setSearchQuery("");
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="diary-groups-list">
          {groupedBySession.map((group) => (
            <section key={group.key} className="panel-card diary-session-group">
              <header className="diary-session-header">
                <div>
                  <h3 style={{ margin: 0 }}>{group.title}</h3>
                  <span className="field-help">{group.subtitle}</span>
                </div>
                <span className="entity-type-badge">
                  {group.events.length} {group.events.length === 1 ? "evento" : "eventos"}
                </span>
              </header>

              <div className="timeline-track diary-events-track">
                {group.events.map((ev) => {
                  const meta = readEventMetadata(ev);
                  const involved = involvedEntitiesByEventId.get(ev.id) ?? [];
                  const displayBody = meta.text || ev.summary;

                  return (
                    <article key={ev.id} className="timeline-event-card diary-event-card">
                      <div className="timeline-card-head">
                        <div className="timeline-when-wrap">
                          {meta.timeLabel && (
                            <span className="entity-type-badge">
                              <Clock size={11} /> {meta.timeLabel}
                            </span>
                          )}
                          {meta.worldDate && (
                            <span className="entity-type-badge">{meta.worldDate}</span>
                          )}
                          <span className="entity-type-badge">
                            {EVENT_ORIGIN_LABELS[meta.origin]}
                          </span>
                        </div>

                        <div className="timeline-card-actions">
                          <select
                            className="select-input diary-vis-select"
                            value={ev.visibility}
                            onChange={(e) =>
                              void handleChangeVisibility(ev, e.target.value as VisibilityLevel)
                            }
                            aria-label={`Visibilidade de ${ev.name}`}
                            title="Quem poderá ver este acontecimento na enciclopédia ou mesas online"
                          >
                            {VISIBILITY_OPTIONS.map((vis) => (
                              <option key={vis} value={vis}>
                                {VISIBILITY_LABELS[vis]}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            className="ghost-button gm-mini-btn"
                            onClick={() => setSelectedEntityId(ev.id)}
                          >
                            Editar
                          </button>

                          <button
                            type="button"
                            className="icon-button"
                            title="Apagar acontecimento"
                            aria-label={`Apagar ${ev.name}`}
                            onClick={() => setConfirmDelete(ev)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <h4
                        className="timeline-event-title"
                        style={{ margin: "6px 0 4px" }}
                        onClick={() => setSelectedEntityId(ev.id)}
                      >
                        {ev.name}
                      </h4>

                      {displayBody && (
                        <p className="timeline-event-summary diary-event-body">
                          {renderRichTextWithMentions(displayBody)}
                        </p>
                      )}

                      {meta.consequence && (
                        <p className="timeline-event-consequence">
                          <strong>Desdobramento:</strong> {renderRichTextWithMentions(meta.consequence)}
                        </p>
                      )}

                      {involved.length > 0 && (
                        <div className="item-relations-row" style={{ marginTop: 8 }}>
                          <span className="field-help" style={{ fontSize: "0.78rem" }}>
                            Envolvidos:
                          </span>
                          {involved.map((ent) => (
                            <button
                              key={ent.id}
                              type="button"
                              className="gm-mention-chip"
                              onClick={() => setSelectedEntityId(ent.id)}
                              title={`${ENTITY_TYPE_LABELS[ent.type]} — clique para abrir`}
                            >
                              {ent.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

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

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="modal-card" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ margin: 0 }}>Apagar acontecimento</h3>
              <button
                type="button"
                className="icon-button"
                onClick={() => setConfirmDelete(null)}
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>
            <p className="field-help">
              Tem certeza de que deseja apagar <strong>{confirmDelete.name}</strong>? Ele também sairá
              da Linha do tempo. Você poderá desfazer logo em seguida.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const target = confirmDelete;
                  setConfirmDelete(null);
                  const deleted = await deleteEntity(worldId, target.id);
                  if (selectedEntityId === target.id) {
                    setSelectedEntityId(null);
                  }
                  await loadAll(false);
                  showUndo(`Evento "${target.name}" removido.`, async () => {
                    await restoreEntity(worldId, deleted.snapshot);
                    await loadAll(false);
                  });
                }}
              >
                Confirmar exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {undoToast && (
        <div className="toast-bar" role="status">
          <span>{undoToast.label}</span>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={async () => {
              const run = undoToast.run;
              setUndoToast(null);
              await run();
            }}
          >
            <RotateCcw size={14} /> Desfazer
          </button>
        </div>
      )}
    </section>
  );
}
