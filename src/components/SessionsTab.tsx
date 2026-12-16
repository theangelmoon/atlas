import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  Clock,
  FilePlus2,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import {
  applySessionProposals,
  createEntity,
  createQuickCapture,
  createSession,
  deleteEntity,
  deleteQuickCapture,
  deleteSession,
  listEntities,
  listQuickCaptures,
  listRelations,
  listSessions,
  restoreEntity,
  restoreSession,
  runAiAssist,
  updateQuickCapture,
  updateSession,
} from "../api/worlds";
import {
  QUICK_CAPTURE_CATEGORY_LABELS,
  extractSessionProposals,
  type ConfirmedSessionProposalInput,
  type QuickCaptureCategory,
  type QuickCaptureNote,
  type SessionExtractionProposal,
  type SessionLog,
} from "../../shared/sessions";
import {
  ENTITY_TYPE_LABELS,
  EVENT_ORIGIN_LABELS,
  VISIBILITY_LABELS,
  extractWikiMentions,
  readEventMetadata,
  type DeletedEntitySnapshot,
  type EntityRelation,
  type EntityType,
  type WorldEntity,
  type WorldKind,
} from "../types";
import { EntityDetailDrawer } from "./EntityDetailDrawer";

interface SessionsTabProps {
  worldId: string;
  worldKind: WorldKind;
  captureRefreshToken?: number;
  onEntitiesCountChange?: (count: number) => void;
}

const CAPTURE_CATEGORIES: QuickCaptureCategory[] = [
  "ideia",
  "npc",
  "local",
  "promessa",
  "cena",
  "nota",
];

interface EditableProposal extends SessionExtractionProposal {
  selected: boolean;
  entityType: EntityType;
}

export function SessionsTab({
  worldId,
  worldKind,
  captureRefreshToken = 0,
  onEntitiesCountChange,
}: SessionsTabProps) {
  const isRpg = worldKind === "rpg";
  const singularLabel = isRpg ? "sessão" : "caderno de notas";
  const pluralLabel = isRpg ? "Sessões" : "Notas";

  const [sessions, setSessions] = useState<SessionLog[]>([]);
  const [captures, setCaptures] = useState<QuickCaptureNote[]>([]);
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"sessions" | "diary">("sessions");
  const [newEventTitle, setNewEventTitle] = useState("");
  const [newEventWorldDate, setNewEventWorldDate] = useState("");
  const [newEventText, setNewEventText] = useState("");
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [sessionSearch, setSessionSearch] = useState("");
  const [captureCategoryFilter, setCaptureCategoryFilter] = useState<
    "todas" | QuickCaptureCategory
  >("todas");

  // Quick capture inline form
  const [newCaptureText, setNewCaptureText] = useState("");
  const [newCaptureCategory, setNewCaptureCategory] = useState<QuickCaptureCategory>("ideia");

  // Active session drafts
  const [titleDraft, setTitleDraft] = useState("");
  const [numberDraft, setNumberDraft] = useState("");
  const [dateDraft, setDateDraft] = useState("");
  const [summaryDraft, setSummaryDraft] = useState("");
  const [hooksDraft, setHooksDraft] = useState("");
  const [contentDraft, setContentDraft] = useState("");
  const saveTimerRef = useRef<number | null>(null);

  // Create session modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createNumber, setCreateNumber] = useState("");

  // Extract proposals modal ("Colar notas e atualizar mundo com confirmação")
  const [showExtractModal, setShowExtractModal] = useState(false);
  const [extractSourceText, setExtractSourceText] = useState("");
  const [proposals, setProposals] = useState<EditableProposal[]>([]);
  const [extractingWithAi, setExtractingWithAi] = useState(false);
  const [applyingProposals, setApplyingProposals] = useState(false);

  // Entity drawer + confirmation + undo
  const [openEntityId, setOpenEntityId] = useState<string | null>(null);
  const [confirmDeleteSession, setConfirmDeleteSession] = useState<SessionLog | null>(null);
  const [confirmDeleteEntity, setConfirmDeleteEntity] = useState<WorldEntity | null>(null);
  const [undoToast, setUndoToast] = useState<{
    label: string;
    run: () => Promise<void>;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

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

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [sessRes, capRes, entRes, relRes] = await Promise.all([
        listSessions(worldId),
        listQuickCaptures(worldId),
        listEntities(worldId),
        listRelations(worldId),
      ]);
      setSessions(sessRes.sessions);
      setCaptures(capRes.captures);
      setEntities(entRes.entities);
      setRelations(relRes.relations);
      onEntitiesCountChange?.(entRes.entities.length);

      setSelectedSessionId((curr) => {
        if (curr && sessRes.sessions.some((s) => s.id === curr)) return curr;
        return sessRes.sessions[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar sessões e capturas.");
    } finally {
      setLoading(false);
    }
  }, [worldId, onEntitiesCountChange]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, captureRefreshToken]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) ?? null,
    [sessions, selectedSessionId]
  );

  // Sync editor drafts when selected session switches
  useEffect(() => {
    if (!activeSession) return;
    setTitleDraft(activeSession.title);
    setNumberDraft(
      activeSession.sessionNumber !== null ? String(activeSession.sessionNumber) : ""
    );
    setDateDraft(activeSession.playedDate);
    setSummaryDraft(activeSession.summary);
    setHooksDraft(activeSession.hooksText);
    setContentDraft(activeSession.content);
  }, [activeSession?.id]);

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

  const allCampaignEvents = useMemo(() => {
    return entities
      .filter((e) => e.type === "evento")
      .sort((a, b) => {
        const metaA = readEventMetadata(a);
        const metaB = readEventMetadata(b);
        if (metaA.sortOrder !== null && metaB.sortOrder !== null && metaA.sortOrder !== metaB.sortOrder) {
          return metaA.sortOrder - metaB.sortOrder;
        }
        return a.createdAt.localeCompare(b.createdAt);
      });
  }, [entities]);

  const activeSessionEvents = useMemo(() => {
    if (!activeSession) return [];
    return allCampaignEvents.filter((ev) => readEventMetadata(ev).sessionId === activeSession.id);
  }, [allCampaignEvents, activeSession]);

  const openEntity = openEntityId ? entityMap.get(openEntityId) ?? null : null;

  const visibleSessions = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q) ||
        s.content.toLowerCase().includes(q)
    );
  }, [sessions, sessionSearch]);

  const visibleCaptures = useMemo(() => {
    if (captureCategoryFilter === "todas") return captures;
    return captures.filter((c) => c.category === captureCategoryFilter);
  }, [captures, captureCategoryFilter]);

  const detectedMentions = useMemo(() => {
    const names = extractWikiMentions(`${contentDraft}\n${hooksDraft}`);
    const byLower = new Map(entities.map((e) => [e.name.trim().toLowerCase(), e]));
    return names.map((name) => ({
      name,
      entity: byLower.get(name.trim().toLowerCase()) ?? null,
    }));
  }, [contentDraft, hooksDraft, entities]);

  const scheduleSessionSave = useCallback(
    (
      sessionId: string,
      patch: {
        title?: string;
        sessionNumber?: number | null;
        playedDate?: string;
        summary?: string;
        hooksText?: string;
        content?: string;
      }
    ) => {
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, ...patch } : s))
      );
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          const updated = await updateSession(worldId, sessionId, patch);
          setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        } catch (err) {
          setError(err instanceof Error ? err.message : "Erro ao salvar alterações.");
        }
      }, 450);
    },
    [worldId]
  );

  async function handleCreateSession(event: FormEvent) {
    event.preventDefault();
    const cleanTitle = createTitle.trim();
    if (!cleanTitle) return;
    const parsedNum = Number.parseInt(createNumber, 10);

    try {
      const created = await createSession(worldId, {
        title: cleanTitle,
        sessionNumber: Number.isFinite(parsedNum) ? parsedNum : null,
        playedDate: new Date().toISOString().slice(0, 10),
      });
      setSessions((prev) => [created, ...prev]);
      setSelectedSessionId(created.id);
      setCreateTitle("");
      setCreateNumber("");
      setShowCreateModal(false);
      flashNotice(`${isRpg ? "Sessão" : "Caderno"} "${created.title}" criado.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar sessão.");
    }
  }

  async function handleCreateInlineCapture(event: FormEvent) {
    event.preventDefault();
    const clean = newCaptureText.trim();
    if (!clean) return;
    try {
      const created = await createQuickCapture(worldId, {
        text: clean,
        category: newCaptureCategory,
        sessionId: selectedSessionId,
      });
      setCaptures((prev) => [created, ...prev]);
      setNewCaptureText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar captura.");
    }
  }

  async function handleTogglePinCapture(cap: QuickCaptureNote) {
    const updated = await updateQuickCapture(worldId, cap.id, { pinned: !cap.pinned });
    setCaptures((prev) =>
      prev
        .map((c) => (c.id === updated.id ? updated : c))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned))
    );
  }

  async function handleDeleteCapture(cap: QuickCaptureNote) {
    await deleteQuickCapture(worldId, cap.id);
    setCaptures((prev) => prev.filter((c) => c.id !== cap.id));
    showUndo("Captura apagada.", async () => {
      const restored = await createQuickCapture(worldId, {
        text: cap.text,
        category: cap.category,
        pinned: cap.pinned,
        sessionId: cap.sessionId,
        linkedEntityId: cap.linkedEntityId,
      });
      setCaptures((prev) => [restored, ...prev]);
    });
  }

  async function handleSendCaptureToActiveSession(cap: QuickCaptureNote) {
    if (!activeSession) return;
    const line = `[${QUICK_CAPTURE_CATEGORY_LABELS[cap.category]}] ${cap.text}`;
    const nextContent = [contentDraft.trim(), line].filter(Boolean).join("\n");
    setContentDraft(nextContent);
    scheduleSessionSave(activeSession.id, { content: nextContent });
    flashNotice(`Enviado para "${activeSession.title}".`);
  }

  async function handleConvertCaptureToEntity(cap: QuickCaptureNote) {
    const defaultType: EntityType =
      cap.category === "local"
        ? "local"
        : cap.category === "npc"
          ? "personagem"
          : cap.category === "promessa"
            ? "evento"
            : "local";
    const candidateName =
      cap.text.split(/[\n—–:-]/)[0].trim().slice(0, 70) || cap.text.slice(0, 70);
    try {
      const entity = await createEntity(worldId, {
        type: defaultType,
        name: candidateName,
        summary: cap.text,
      });
      const updatedCap = await updateQuickCapture(worldId, cap.id, {
        linkedEntityId: entity.id,
      });
      setEntities((prev) => [...prev, entity]);
      setCaptures((prev) => prev.map((c) => (c.id === updatedCap.id ? updatedCap : c)));
      onEntitiesCountChange?.(entities.length + 1);
      setOpenEntityId(entity.id);
      flashNotice(`Entidade "${entity.name}" criada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao transformar captura em entidade.");
    }
  }

  async function handleQuickCreateSessionEvent(event: FormEvent) {
    event.preventDefault();
    const title = newEventTitle.trim();
    if (!title) return;
    try {
      setCreatingEvent(true);
      const created = await createEntity(worldId, {
        type: "evento",
        name: title,
        summary: newEventText.trim().slice(0, 180),
        visibility: "privado",
        data: {
          origem: "manual",
          sessao_id: activeSession?.id ?? "",
          quando: newEventWorldDate.trim(),
          texto: newEventText.trim(),
          era: "Presente",
          ordem: String(allCampaignEvents.length + 1),
        },
      });
      setNewEventTitle("");
      setNewEventWorldDate("");
      setNewEventText("");
      await loadAll();
      setOpenEntityId(created.id);
      flashNotice(`Evento "${created.name}" registrado no Diário e na Linha do tempo.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao registrar acontecimento.");
    } finally {
      setCreatingEvent(false);
    }
  }

  function openExtractorModal(initialText: string) {
    setExtractSourceText(initialText);
    const extracted = extractSessionProposals(initialText, entities);
    setProposals(
      extracted.map((p) => ({
        ...p,
        selected: true,
        entityType: p.suggestedType,
      }))
    );
    setShowExtractModal(true);
  }

  function handleReanalyzeExtractText(text: string) {
    setExtractSourceText(text);
    const extracted = extractSessionProposals(text, entities);
    setProposals(
      extracted.map((p) => ({
        ...p,
        selected: true,
        entityType: p.suggestedType,
      }))
    );
  }

  async function handleExtractWithAi() {
    if (!extractSourceText.trim()) return;
    try {
      setExtractingWithAi(true);
      setError(null);
      const res = await runAiAssist(worldId, {
        action: "session_extract",
        prompt: "Extrair NPCs, locais e promessas",
        contextExcerpt: extractSourceText,
      });
      if (res.extractedProposals && res.extractedProposals.length > 0) {
        setProposals(
          res.extractedProposals.map((p) => ({
            ...p,
            selected: true,
            entityType: p.suggestedType,
          }))
        );
        flashNotice(`IA detectou ${res.extractedProposals.length} item(ns) para sua revisão.`);
      } else {
        flashNotice("A IA não identificou novos itens além do texto.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao extrair com IA.");
    } finally {
      setExtractingWithAi(false);
    }
  }

  async function handleConfirmApplyProposals() {
    const selected = proposals.filter((p) => p.selected);
    if (selected.length === 0) {
      setShowExtractModal(false);
      return;
    }

    const payload: ConfirmedSessionProposalInput[] = selected.map((p) => ({
      name: p.name,
      entityType: p.entityType,
      action: p.action,
      excerpt: p.excerpt,
      existingEntityId: p.existingEntityId,
    }));

    try {
      setApplyingProposals(true);
      const res = await applySessionProposals(worldId, activeSession?.id ?? null, payload);
      setShowExtractModal(false);
      await loadAll();
      const parts: string[] = [];
      if (res.createdEntities.length > 0) parts.push(`${res.createdEntities.length} criada(s)`);
      if (res.updatedEntities.length > 0) parts.push(`${res.updatedEntities.length} atualizada(s)`);
      if (res.addedPromises.length > 0) parts.push(`${res.addedPromises.length} promessa(s)`);
      flashNotice(
        parts.length > 0
          ? `Mundo atualizado: ${parts.join(", ")}.`
          : "Nenhuma alteração aplicada."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao aplicar propostas.");
    } finally {
      setApplyingProposals(false);
    }
  }

  async function handleCreateEntityFromMention(name: string) {
    try {
      const created = await createEntity(worldId, {
        type: "personagem",
        name,
        summary: activeSession ? `Citado em ${activeSession.title}.` : "Criado a partir das notas.",
      });
      await loadAll();
      setOpenEntityId(created.id);
      flashNotice(`Entidade "${created.name}" criada.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar entidade.");
    }
  }

  if (loading && sessions.length === 0 && captures.length === 0) {
    return (
      <section className="panel-card">
        <p className="field-help">Carregando {pluralLabel.toLowerCase()} e capturas rápidas...</p>
      </section>
    );
  }

  const nextSuggestedNumber =
    sessions.reduce((max, s) => Math.max(max, s.sessionNumber ?? 0), 0) + 1;

  return (
    <section className="sessions-root">
      {error && <div className="error-banner">{error}</div>}
      {notice && (
        <div className="gm-status-notice">
          <Sparkles size={14} /> {notice}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <button
          type="button"
          className={`gm-tag-pill ${viewMode === "sessions" ? "is-active" : ""}`}
          onClick={() => setViewMode("sessions")}
        >
          <BookOpen size={13} /> {pluralLabel} e Capturas
        </button>
        <button
          type="button"
          className={`gm-tag-pill ${viewMode === "diary" ? "is-active" : ""}`}
          onClick={() => setViewMode("diary")}
        >
          <Clock size={13} /> Diário de campanha ({allCampaignEvents.length})
        </button>
      </div>

      {viewMode === "diary" ? (
        <div className="panel-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <h3 style={{ margin: "0 0 4px" }}>Diário de campanha (mesmos eventos da Linha do tempo)</h3>
            <p className="field-help" style={{ margin: 0 }}>
              Todos os acontecimentos registrados à mão, pelo Escudo do Mestre ou extraídos de notas
              aparecem aqui e na Linha do tempo sem duplicar dados.
            </p>
          </div>

          {allCampaignEvents.length === 0 ? (
            <p className="field-help">
              Nenhum acontecimento registrado ainda. Crie um evento na aba Linha do tempo, dentro de
              uma sessão ou direto no Escudo do Mestre.
            </p>
          ) : (
            <div className="timeline-track">
              {allCampaignEvents.map((ev) => {
                const meta = readEventMetadata(ev);
                const sess = meta.sessionId ? sessionMap.get(meta.sessionId) : undefined;
                const rels = relations.filter(
                  (r) => r.fromEntityId === ev.id || r.toEntityId === ev.id
                );
                return (
                  <article
                    key={ev.id}
                    className="panel-card timeline-event-card"
                    style={{ marginBottom: 10 }}
                  >
                    <div className="timeline-card-head">
                      <div className="timeline-when-wrap">
                        {meta.worldDate && (
                          <span className="entity-type-badge">{meta.worldDate}</span>
                        )}
                        <span className="entity-type-badge">
                          {EVENT_ORIGIN_LABELS[meta.origin]}
                        </span>
                        {sess && <span className="entity-type-badge">{sess.title}</span>}
                        {ev.visibility !== "privado" && (
                          <span className="entity-type-badge">
                            {VISIBILITY_LABELS[ev.visibility]}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="ghost-button gm-mini-btn"
                        onClick={() => setOpenEntityId(ev.id)}
                      >
                        Editar evento
                      </button>
                    </div>
                    <h3
                      className="timeline-event-title"
                      onClick={() => setOpenEntityId(ev.id)}
                    >
                      {ev.name}
                    </h3>
                    {(meta.text || ev.summary) && (
                      <p className="timeline-event-summary">{meta.text || ev.summary}</p>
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
                              onClick={() => setOpenEntityId(other.id)}
                            >
                              {other.name}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
      <div className="sessions-layout">
        {/* Coluna esquerda: Captura rápida + Lista de sessões */}
        <aside className="sessions-sidebar">
          {/* Caixa de captura rápida */}
          <div className="panel-card sessions-capture-box">
            <div className="sessions-box-head">
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Zap size={16} className="accent-icon" />
                <h3 style={{ margin: 0, fontSize: "1rem" }}>Captura rápida</h3>
              </div>
              <small className="field-help">Alt+Q em qualquer tela</small>
            </div>

            <form onSubmit={handleCreateInlineCapture} className="sessions-capture-form">
              <div className="sessions-capture-cats">
                {CAPTURE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`gm-tag-pill ${newCaptureCategory === cat ? "is-active" : ""}`}
                    onClick={() => setNewCaptureCategory(cat)}
                  >
                    {QUICK_CAPTURE_CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  className="text-input"
                  value={newCaptureText}
                  onChange={(e) => setNewCaptureText(e.target.value)}
                  placeholder="Ideia, NPC improvisado, nome de taverna, promessa..."
                />
                <button type="submit" className="primary-button gm-mini-btn">
                  <Plus size={14} />
                </button>
              </div>
            </form>

            <div className="sessions-capture-filter">
              <select
                className="select-input"
                value={captureCategoryFilter}
                onChange={(e) =>
                  setCaptureCategoryFilter(e.target.value as "todas" | QuickCaptureCategory)
                }
              >
                <option value="todas">Todas as capturas ({captures.length})</option>
                {CAPTURE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {QUICK_CAPTURE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sessions-captures-list">
              {visibleCaptures.length === 0 ? (
                <p className="field-help">Nenhuma anotação rápida salva ainda.</p>
              ) : (
                visibleCaptures.map((cap) => {
                  const linked = cap.linkedEntityId ? entityMap.get(cap.linkedEntityId) : null;
                  return (
                    <div
                      key={cap.id}
                      className={`sessions-capture-item ${cap.pinned ? "is-pinned" : ""}`}
                    >
                      <div className="sessions-capture-top">
                        <span className="entity-type-badge">
                          {QUICK_CAPTURE_CATEGORY_LABELS[cap.category]}
                        </span>
                        <div className="sessions-capture-icons">
                          <button
                            type="button"
                            className="icon-button"
                            onClick={() => void handleTogglePinCapture(cap)}
                            title={cap.pinned ? "Desafixar" : "Fixar no topo"}
                          >
                            <Pin size={12} />
                          </button>
                          <button
                            type="button"
                            className="icon-button"
                            onClick={() => void handleDeleteCapture(cap)}
                            title="Apagar captura"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>

                      <p className="sessions-capture-text">{cap.text}</p>

                      <div className="sessions-capture-actions">
                        {activeSession && (
                          <button
                            type="button"
                            className="ghost-button gm-mini-btn"
                            onClick={() => void handleSendCaptureToActiveSession(cap)}
                            title={`Anexar em ${activeSession.title}`}
                          >
                            <ArrowRight size={12} /> Enviar à nota
                          </button>
                        )}
                        {linked ? (
                          <button
                            type="button"
                            className="gm-saved-entity-pill"
                            onClick={() => setOpenEntityId(linked.id)}
                          >
                            Ver {linked.name}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="ghost-button gm-mini-btn"
                            onClick={() => void handleConvertCaptureToEntity(cap)}
                          >
                            + Virar entidade
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Lista de sessões / cadernos */}
          <div className="panel-card sessions-list-box">
            <div className="sessions-box-head">
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <BookOpen size={16} className="accent-icon" />
                <h3 style={{ margin: 0, fontSize: "1rem" }}>{pluralLabel}</h3>
              </div>
              <button
                type="button"
                className="primary-button gm-mini-btn"
                onClick={() => {
                  setCreateNumber(isRpg ? String(nextSuggestedNumber) : "");
                  setCreateTitle(
                    isRpg
                      ? `Sessão ${nextSuggestedNumber}`
                      : `Caderno ${sessions.length + 1}`
                  );
                  setShowCreateModal(true);
                }}
              >
                <Plus size={14} /> Nova
              </button>
            </div>

            <label className="radar-search-wrap" style={{ width: "100%" }}>
              <Search size={14} />
              <input
                className="text-input"
                placeholder={`Buscar ${singularLabel}...`}
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
              />
            </label>

            <div className="sessions-nav-list">
              {visibleSessions.length === 0 ? (
                <p className="field-help">
                  Clique em <strong>+ Nova</strong> para criar {isRpg ? "sua primeira sessão" : "suas notas"}.
                </p>
              ) : (
                visibleSessions.map((sess) => {
                  const active = sess.id === selectedSessionId;
                  return (
                    <button
                      key={sess.id}
                      type="button"
                      className={`sessions-nav-item ${active ? "is-active" : ""}`}
                      onClick={() => setSelectedSessionId(sess.id)}
                    >
                      <div className="sessions-nav-top">
                        <strong>{sess.title}</strong>
                        {sess.sessionNumber !== null && (
                          <span className="entity-type-badge">#{sess.sessionNumber}</span>
                        )}
                      </div>
                      {sess.playedDate && (
                        <small>
                          <Calendar size={11} /> {sess.playedDate}
                        </small>
                      )}
                      {sess.summary && <p>{sess.summary}</p>}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* Coluna direita: Editor da sessão selecionada + extração */}
        <main className="sessions-editor-area">
          {!activeSession ? (
            <div className="panel-card sessions-empty-main">
              <FilePlus2 size={28} className="accent-icon" />
              <h3>
                {isRpg
                  ? "Nenhuma sessão selecionada"
                  : "Nenhum caderno de notas aberto"}
              </h3>
              <p className="field-help">
                Crie uma sessão para registrar o que aconteceu na mesa, anotar promessas feitas aos
                jogadores e extrair NPCs ou locais direto para o mundo.
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => {
                    setCreateNumber(isRpg ? String(nextSuggestedNumber) : "");
                    setCreateTitle(
                      isRpg
                        ? `Sessão ${nextSuggestedNumber}`
                        : `Notas ${sessions.length + 1}`
                    );
                    setShowCreateModal(true);
                  }}
                >
                  <Plus size={15} /> Criar {singularLabel}
                </button>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => openExtractorModal("")}
                >
                  <Wand2 size={15} /> Colar notas bagunçadas e extrair
                </button>
              </div>
            </div>
          ) : (
            <div className="panel-card sessions-editor-card">
              <div className="sessions-editor-head">
                <div className="sessions-meta-row">
                  <input
                    className="text-input sessions-title-input"
                    value={titleDraft}
                    onChange={(e) => {
                      setTitleDraft(e.target.value);
                      scheduleSessionSave(activeSession.id, { title: e.target.value });
                    }}
                    placeholder="Título da sessão..."
                  />
                  {isRpg && (
                    <label className="gm-mini-labeled" style={{ width: 80 }}>
                      <span>Nº</span>
                      <input
                        type="number"
                        className="text-input"
                        value={numberDraft}
                        onChange={(e) => {
                          setNumberDraft(e.target.value);
                          const n = Number.parseInt(e.target.value, 10);
                          scheduleSessionSave(activeSession.id, {
                            sessionNumber: Number.isFinite(n) ? n : null,
                          });
                        }}
                      />
                    </label>
                  )}
                  <label className="gm-mini-labeled" style={{ width: 145 }}>
                    <span>Data</span>
                    <input
                      type="date"
                      className="text-input"
                      value={dateDraft}
                      onChange={(e) => {
                        setDateDraft(e.target.value);
                        scheduleSessionSave(activeSession.id, { playedDate: e.target.value });
                      }}
                    />
                  </label>
                </div>

                <div className="sessions-head-actions">
                  <button
                    type="button"
                    className="primary-button gm-mini-btn"
                    onClick={() => openExtractorModal(`${contentDraft}\n${hooksDraft}`.trim())}
                    title="Detectar NPCs, locais, menções [[Nome]] e promessas (pede confirmação antes de salvar)"
                  >
                    <Wand2 size={14} /> Extrair para o mundo
                  </button>
                  <button
                    type="button"
                    className="ghost-button gm-mini-btn"
                    onClick={() => setConfirmDeleteSession(activeSession)}
                    title="Apagar sessão"
                  >
                    <Trash2 size={14} /> Excluir
                  </button>
                </div>
              </div>

              <label className="field-group">
                <span className="field-label">Resumo rápido (1 frase)</span>
                <input
                  className="text-input"
                  value={summaryDraft}
                  onChange={(e) => {
                    setSummaryDraft(e.target.value);
                    scheduleSessionSave(activeSession.id, { summary: e.target.value });
                  }}
                  placeholder="Ex.: O grupo negociou com a Casa Valdren e descobriu a entrada do esgoto."
                />
              </label>

              <label className="field-group">
                <span className="field-label">
                  Promessas e ganchos abertos (o que ficou pendente para a próxima)
                </span>
                <textarea
                  className="textarea-input"
                  rows={2}
                  value={hooksDraft}
                  onChange={(e) => {
                    setHooksDraft(e.target.value);
                    scheduleSessionSave(activeSession.id, { hooksText: e.target.value });
                  }}
                  placeholder="Ex.: Prometeram devolver o medalhão ao capitão em 3 dias..."
                />
              </label>

              <label className="field-group">
                <div className="gm-section-inline-head">
                  <span className="field-label" style={{ marginBottom: 0 }}>
                    Notas da {singularLabel} (salvamento automático · aceita [[Nome]])
                  </span>
                  <small className="field-help">
                    Dica: use linhas como <code>NPC: Nome</code>, <code>Local: Lugar</code> ou{" "}
                    <code>Promessa: ...</code>
                  </small>
                </div>
                <textarea
                  className="textarea-input sessions-main-textarea"
                  rows={12}
                  value={contentDraft}
                  onChange={(e) => {
                    setContentDraft(e.target.value);
                    scheduleSessionSave(activeSession.id, { content: e.target.value });
                  }}
                  placeholder="Cole notas bagunçadas da mesa ou escreva livremente o que aconteceu..."
                />
              </label>

              {detectedMentions.length > 0 && (
                <div className="gm-note-mentions">
                  <span>Links [[Nome]]:</span>
                  {detectedMentions.map((m) =>
                    m.entity ? (
                      <button
                        key={m.name}
                        type="button"
                        className="gm-mention-chip"
                        onClick={() => setOpenEntityId(m.entity!.id)}
                      >
                        {m.entity.name} ({ENTITY_TYPE_LABELS[m.entity.type]})
                      </button>
                    ) : (
                      <button
                        key={m.name}
                        type="button"
                        className="gm-mention-chip is-missing"
                        onClick={() => void handleCreateEntityFromMention(m.name)}
                      >
                        + Criar "{m.name}"
                      </button>
                    )
                  )}
                </div>
              )}

              {/* Acontecimentos vinculados a esta sessão (mesmos eventos da Linha do tempo) */}
              <div
                style={{
                  marginTop: 14,
                  paddingTop: 14,
                  borderTop: "1px solid var(--border-subtle)",
                }}
              >
                <div className="gm-section-inline-head" style={{ marginBottom: 8 }}>
                  <span className="field-label" style={{ marginBottom: 0 }}>
                    <Clock size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
                    Acontecimentos desta sessão ({activeSessionEvents.length})
                  </span>
                  <small className="field-help">Compartilhados com o Diário e a Linha do tempo</small>
                </div>

                {activeSessionEvents.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
                    {activeSessionEvents.map((ev) => {
                      const meta = readEventMetadata(ev);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          className="sessions-capture-item"
                          style={{ textAlign: "left", cursor: "pointer" }}
                          onClick={() => setOpenEntityId(ev.id)}
                        >
                          <div className="sessions-capture-top">
                            <strong>{ev.name}</strong>
                            <span className="entity-type-badge">
                              {EVENT_ORIGIN_LABELS[meta.origin]}
                            </span>
                          </div>
                          {(meta.worldDate || meta.text || ev.summary) && (
                            <p className="field-help" style={{ margin: "4px 0 0" }}>
                              {meta.worldDate ? `${meta.worldDate} · ` : ""}
                              {meta.text || ev.summary}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <form
                  onSubmit={handleQuickCreateSessionEvent}
                  style={{ display: "flex", gap: 6, flexWrap: "wrap" }}
                >
                  <input
                    className="text-input"
                    style={{ flex: "1.4 1 180px" }}
                    value={newEventTitle}
                    onChange={(e) => setNewEventTitle(e.target.value)}
                    placeholder="Registrar acontecimento desta sessão..."
                  />
                  <input
                    className="text-input"
                    style={{ flex: "0.9 1 130px" }}
                    value={newEventWorldDate}
                    onChange={(e) => setNewEventWorldDate(e.target.value)}
                    placeholder="Data no mundo (opcional)"
                  />
                  <input
                    className="text-input"
                    style={{ flex: "1.4 1 180px" }}
                    value={newEventText}
                    onChange={(e) => setNewEventText(e.target.value)}
                    placeholder="Texto curto ou [[Nome]]..."
                  />
                  <button
                    type="submit"
                    className="primary-button gm-mini-btn"
                    disabled={creatingEvent || !newEventTitle.trim()}
                  >
                    <Plus size={14} /> {creatingEvent ? "Salvando..." : "Registrar evento"}
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
      )}

      {/* Modal Criar Sessão */}
      {showCreateModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowCreateModal(false)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header-sticky">
              <h2 style={{ margin: 0, fontSize: "1.15rem" }}>
                {isRpg ? "Nova sessão" : "Novo caderno de notas"}
              </h2>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowCreateModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleCreateSession}>
              <label className="field-group">
                <span className="field-label">Título</span>
                <input
                  className="text-input"
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  autoFocus
                />
              </label>
              {isRpg && (
                <label className="field-group" style={{ marginTop: 10 }}>
                  <span className="field-label">Número da sessão (opcional)</span>
                  <input
                    type="number"
                    className="text-input"
                    value={createNumber}
                    onChange={(e) => setCreateNumber(e.target.value)}
                  />
                </label>
              )}
              <div className="modal-actions" style={{ marginTop: 16 }}>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="primary-button">
                  Criar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Extrair NPCs, locais e promessas (com confirmação explícita!) */}
      {showExtractModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowExtractModal(false)}
        >
          <div
            className="modal-panel is-fixed-shell modal-wide"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-sticky">
              <div>
                <h2 style={{ margin: 0, fontSize: "1.18rem" }}>
                  Extrair NPCs, locais e promessas das notas
                </h2>
                <p className="field-help" style={{ marginTop: 4 }}>
                  Revise e marque exatamente o que deseja criar ou atualizar no mundo — nada muda sem
                  sua confirmação.
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setShowExtractModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body-scroll">
              <label className="field-group">
                <span className="field-label">Notas para analisar (edite ou cole aqui)</span>
                <textarea
                  className="textarea-input"
                  rows={5}
                  value={extractSourceText}
                  onChange={(e) => handleReanalyzeExtractText(e.target.value)}
                  placeholder={`Ex.:\nNPC: Elara — taverneira desconfiada em [[Porto Cinza]]\nLocal: Beco da Neblina — atalho secreto\nPromessa: Trazer provas contra o conselheiro até sexta`}
                />
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
                <button
                  type="button"
                  className="ghost-button gm-mini-btn"
                  disabled={extractingWithAi || !extractSourceText.trim()}
                  onClick={() => void handleExtractWithAi()}
                >
                  <Sparkles size={14} />{" "}
                  {extractingWithAi ? "Analisando com IA..." : "Analisar texto livre com IA"}
                </button>
              </div>

              <div style={{ marginTop: 14 }}>
                <span className="field-label">
                  Propostas detectadas ({proposals.filter((p) => p.selected).length} selecionada(s))
                </span>

                {proposals.length === 0 ? (
                  <p className="field-help" style={{ marginTop: 6 }}>
                    Nenhum item detectado ainda. Use marcadores como <code>[[Nome]]</code>,{" "}
                    <code>NPC: ...</code>, <code>Local: ...</code> ou <code>Promessa: ...</code>.
                  </p>
                ) : (
                  <div className="sessions-proposals-list">
                    {proposals.map((prop) => (
                      <div key={prop.id} className="sessions-proposal-row">
                        <label className="sessions-proposal-check">
                          <input
                            type="checkbox"
                            checked={prop.selected}
                            onChange={(e) =>
                              setProposals((prev) =>
                                prev.map((item) =>
                                  item.id === prop.id
                                    ? { ...item, selected: e.target.checked }
                                    : item
                                )
                              )
                            }
                          />
                        </label>

                        <div className="sessions-proposal-main">
                          <div className="sessions-proposal-top">
                            <input
                              className="text-input"
                              value={prop.name}
                              onChange={(e) =>
                                setProposals((prev) =>
                                  prev.map((item) =>
                                    item.id === prop.id ? { ...item, name: e.target.value } : item
                                  )
                                )
                              }
                            />
                            {prop.action !== "add_promise" && (
                              <select
                                className="select-input"
                                style={{ width: 150 }}
                                value={prop.entityType}
                                onChange={(e) =>
                                  setProposals((prev) =>
                                    prev.map((item) =>
                                      item.id === prop.id
                                        ? { ...item, entityType: e.target.value as EntityType }
                                        : item
                                    )
                                  )
                                }
                              >
                                {Object.entries(ENTITY_TYPE_LABELS).map(([val, label]) => (
                                  <option key={val} value={val}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            )}
                            <span className="entity-type-badge">
                              {prop.action === "add_promise"
                                ? "Promessa"
                                : prop.action === "update_entity"
                                  ? "Atualizar existente"
                                  : "Criar entidade"}
                            </span>
                          </div>
                          <small className="field-help">
                            {prop.reason} — "{prop.excerpt}"
                          </small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="modal-actions modal-actions-sticky">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setShowExtractModal(false)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={applyingProposals || proposals.every((p) => !p.selected)}
                onClick={() => void handleConfirmApplyProposals()}
              >
                <Check size={14} />{" "}
                {applyingProposals ? "Aplicando..." : "Confirmar selecionados"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drawer lateral de entidade */}
      {openEntity && (
        <div className="gm-side-drawer-overlay" onClick={() => setOpenEntityId(null)}>
          <div className="gm-side-drawer-shell" onClick={(e) => e.stopPropagation()}>
            <EntityDetailDrawer
              worldId={worldId}
              entity={openEntity}
              allEntities={entities}
              relations={relations}
              onClose={() => setOpenEntityId(null)}
              onSelectEntity={(id) => setOpenEntityId(id)}
              onDataChanged={loadAll}
              onRequestDelete={(entity) => setConfirmDeleteEntity(entity)}
            />
          </div>
        </div>
      )}

      {/* Confirmação de exclusão de sessão */}
      {confirmDeleteSession && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeleteSession(null)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 8px", fontSize: "1.15rem" }}>
              Excluir "{confirmDeleteSession.title}"?
            </h2>
            <p className="field-help" style={{ marginBottom: 16 }}>
              Você poderá desfazer esta exclusão logo em seguida.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setConfirmDeleteSession(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={async () => {
                  const target = confirmDeleteSession;
                  setConfirmDeleteSession(null);
                  const res = await deleteSession(worldId, target.id);
                  await loadAll();
                  if (res.snapshot) {
                    const snap = res.snapshot;
                    showUndo(`"${target.title}" removida.`, async () => {
                      const restored = await restoreSession(worldId, snap);
                      await loadAll();
                      setSelectedSessionId(restored.id);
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

      {/* Confirmação de exclusão de entidade */}
      {confirmDeleteEntity && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmDeleteEntity(null)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: "0 0 8px", fontSize: "1.15rem" }}>
              Excluir "{confirmDeleteEntity.name}"?
            </h2>
            <p className="field-help" style={{ marginBottom: 16 }}>
              Você poderá desfazer esta exclusão logo em seguida.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setConfirmDeleteEntity(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={async () => {
                  const target = confirmDeleteEntity;
                  setConfirmDeleteEntity(null);
                  const res = await deleteEntity(worldId, target.id);
                  setOpenEntityId(null);
                  await loadAll();
                  if (res.snapshot) {
                    const snap: DeletedEntitySnapshot = res.snapshot;
                    showUndo(`"${target.name}" excluída.`, async () => {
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
