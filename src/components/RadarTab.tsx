import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Compass,
  Edit3,
  EyeOff,
  FileText,
  Lightbulb,
  Radar as RadarIcon,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  deleteEntity,
  dismissRadarAlert,
  getRadarReport,
  listEntities,
  listRelations,
  listSheets,
  restoreEntity,
  restoreRadarAlert,
  runAiAssist,
  updateEntity,
} from "../api/worlds";
import {
  RADAR_CATEGORY_LABELS,
  RADAR_SEVERITY_LABELS,
  type RadarAlert,
  type RadarAnalysisResult,
  type RadarCategory,
} from "../../shared/radar";
import type { CharacterSheet } from "../../shared/sheets";
import type {
  DeletedEntitySnapshot,
  EntityRelation,
  WorldEntity,
  WorldKind,
  WorldTabId,
} from "../types";
import { EntityDetailDrawer } from "./EntityDetailDrawer";
import { SheetEditor } from "./SheetEditor";

interface RadarTabProps {
  worldId: string;
  worldKind: WorldKind;
  onEntitiesCountChange?: (count: number) => void;
  onNavigateTab?: (tabId: WorldTabId) => void;
}

const CATEGORY_ORDER: RadarCategory[] = [
  "locais",
  "casas",
  "personagens",
  "relacoes",
  "fichas",
  "mapa",
];

export function RadarTab({
  worldId,
  worldKind,
  onEntitiesCountChange,
  onNavigateTab,
}: RadarTabProps) {
  const [report, setReport] = useState<RadarAnalysisResult | null>(null);
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [sheets, setSheets] = useState<CharacterSheet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<"todas" | RadarCategory>("todas");
  const [searchQuery, setSearchQuery] = useState("");
  const [showDismissed, setShowDismissed] = useState(false);

  // Inline quick-fix edit & AI suggestion state
  const [editingFixKey, setEditingFixKey] = useState<string | null>(null);
  const [editingFixText, setEditingFixText] = useState("");
  const [aiNoteByAlert, setAiNoteByAlert] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Drawers inside Radar
  const [openEntityId, setOpenEntityId] = useState<string | null>(null);
  const [openSheetId, setOpenSheetId] = useState<string | null>(null);

  // Confirm delete entity + Undo toast
  const [confirmDeleteEntity, setConfirmDeleteEntity] = useState<WorldEntity | null>(null);
  const [undoAction, setUndoAction] = useState<{
    label: string;
    run: () => Promise<void>;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const showUndo = useCallback((label: string, run: () => Promise<void>) => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoAction({ label, run });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoAction(null);
      undoTimerRef.current = null;
    }, 8000);
  }, []);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const loadRadar = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [radarRes, entsRes, relsRes, sheetsRes] = await Promise.all([
        getRadarReport(worldId),
        listEntities(worldId),
        listRelations(worldId),
        listSheets(worldId),
      ]);
      setReport(radarRes);
      setEntities(entsRes.entities);
      setRelations(relsRes.relations);
      setSheets(sheetsRes.sheets);
      onEntitiesCountChange?.(entsRes.entities.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar o Radar.");
    } finally {
      setLoading(false);
    }
  }, [worldId, onEntitiesCountChange]);

  useEffect(() => {
    void loadRadar();
  }, [loadRadar]);

  const entityMap = useMemo(() => {
    const map = new Map<string, WorldEntity>();
    for (const e of entities) map.set(e.id, e);
    return map;
  }, [entities]);

  const sheetMap = useMemo(() => {
    const map = new Map<string, CharacterSheet>();
    for (const s of sheets) map.set(s.id, s);
    return map;
  }, [sheets]);

  const openEntity = openEntityId ? entityMap.get(openEntityId) ?? null : null;
  const openSheet = openSheetId ? sheetMap.get(openSheetId) ?? null : null;

  const sourceList = useMemo(() => {
    if (!report) return [];
    return showDismissed ? report.dismissedAlerts : report.alerts;
  }, [report, showDismissed]);

  const categoryCounts = useMemo(() => {
    const counts: Record<RadarCategory, number> = {
      locais: 0,
      casas: 0,
      personagens: 0,
      fichas: 0,
      mapa: 0,
      relacoes: 0,
    };
    for (const alert of sourceList) {
      counts[alert.category] = (counts[alert.category] ?? 0) + 1;
    }
    return counts;
  }, [sourceList]);

  const visibleAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceList.filter((alert) => {
      if (selectedCategory !== "todas" && alert.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        alert.title.toLowerCase().includes(q) ||
        alert.description.toLowerCase().includes(q) ||
        (alert.targetName ?? "").toLowerCase().includes(q)
      );
    });
  }, [sourceList, selectedCategory, searchQuery]);

  async function handleApplyQuickFix(alert: RadarAlert, valueToApply: string) {
    if (!alert.quickFix) return;
    const fix = alert.quickFix;
    const clean = valueToApply.trim();
    if (!clean) return;

    const entity = entityMap.get(fix.entityId);
    if (!entity) return;

    try {
      setBusyKey(alert.key);
      if (fix.target === "summary") {
        await updateEntity(worldId, entity.id, { summary: clean });
      } else if (fix.dataKey) {
        await updateEntity(worldId, entity.id, {
          data: {
            ...entity.data,
            [fix.dataKey]: clean,
          },
        });
      }
      setEditingFixKey(null);
      await loadRadar();
      flashNotice(`Preenchido em "${entity.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao aplicar sugestão.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDismissAlert(alert: RadarAlert) {
    try {
      setBusyKey(alert.key);
      const next = await dismissRadarAlert(worldId, alert.key);
      setReport(next);
      showUndo(`Alerta descartado.`, async () => {
        const restored = await restoreRadarAlert(worldId, alert.key);
        setReport(restored);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao descartar alerta.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRestoreAlert(alert: RadarAlert) {
    try {
      setBusyKey(alert.key);
      const next = await restoreRadarAlert(worldId, alert.key);
      setReport(next);
      flashNotice("Alerta restaurado.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao restaurar alerta.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAskAiForAlert(alert: RadarAlert) {
    try {
      setBusyKey(alert.key);
      setError(null);
      const res = await runAiAssist(worldId, {
        action: "radar_suggestion",
        prompt: alert.title,
        contextExcerpt: alert.description,
        targetName: alert.targetName,
      });
      if (alert.quickFix) {
        setEditingFixKey(alert.key);
        setEditingFixText(res.suggestionText);
      } else {
        setAiNoteByAlert((prev) => ({ ...prev, [alert.key]: res.suggestionText }));
      }
      flashNotice(`Sugestão gerada (${res.model}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao pedir sugestão à IA.");
    } finally {
      setBusyKey(null);
    }
  }

  if (loading && !report) {
    return (
      <section className="panel-card">
        <p className="field-help">Analisando conexões e lacunas do mundo...</p>
      </section>
    );
  }

  if (!report) {
    return (
      <section className="panel-card">
        <p className="error-banner">{error ?? "Radar indisponível."}</p>
      </section>
    );
  }

  const { summary } = report;

  return (
    <section className="radar-root">
      {error && <div className="error-banner">{error}</div>}
      {notice && (
        <div className="gm-status-notice">
          <Sparkles size={14} /> {notice}
        </div>
      )}

      {/* Cabeçalho e placar de profundidade */}
      <div className="panel-card radar-hero">
        <div className="radar-hero-top">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <RadarIcon size={20} className="accent-icon" />
              <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Radar de profundidade</h2>
            </div>
            <p className="field-help">
              {worldKind === "teatro"
                ? "Aponta personagens sem vínculos, motivações vazias e lacunas na peça antes dos ensaios."
                : worldKind === "livro"
                  ? "Aponta lugares rasos, personagens isolados e pontas soltas da história para você aprofundar no seu ritmo."
                  : "Aponta o que está vazio ou raso no mundo (climas, rivais, segredos, relações) para sustentar o improviso na mesa."}
            </p>
          </div>

          <div className="radar-hero-actions">
            <button
              type="button"
              className="ghost-button"
              onClick={() => void loadRadar()}
              disabled={loading}
            >
              <RefreshCw size={14} /> Reanalisar
            </button>
            <button
              type="button"
              className={showDismissed ? "primary-button" : "ghost-button"}
              onClick={() => setShowDismissed((prev) => !prev)}
            >
              <EyeOff size={14} /> Descartados ({summary.dismissedCount})
            </button>
          </div>
        </div>

        <div className="radar-metrics-row">
          <div className="radar-depth-box">
            <div className="radar-depth-label">
              <span>Profundidade do mundo</span>
              <strong>{summary.depthScore}%</strong>
            </div>
            <div className="radar-depth-track">
              <div
                className="radar-depth-fill"
                style={{ width: `${summary.depthScore}%` }}
              />
            </div>
          </div>

          <div className="radar-counters-strip">
            <span className="radar-stat-pill is-high">
              <AlertCircle size={13} /> {summary.highCount} alta(s)
            </span>
            <span className="radar-stat-pill is-media">
              <Compass size={13} /> {summary.mediumCount} média(s)
            </span>
            <span className="radar-stat-pill is-sug">
              <Lightbulb size={13} /> {summary.suggestionCount} sugestão(ões)
            </span>
          </div>
        </div>

        <div className="radar-filters-row">
          <div className="radar-category-chips">
            <button
              type="button"
              className={`gm-tag-pill ${selectedCategory === "todas" ? "is-active" : ""}`}
              onClick={() => setSelectedCategory("todas")}
            >
              Todas ({sourceList.length})
            </button>
            {CATEGORY_ORDER.filter((cat) => categoryCounts[cat] > 0).map((cat) => (
              <button
                key={cat}
                type="button"
                className={`gm-tag-pill ${selectedCategory === cat ? "is-active" : ""}`}
                onClick={() => setSelectedCategory(cat)}
              >
                {RADAR_CATEGORY_LABELS[cat]} ({categoryCounts[cat]})
              </button>
            ))}
          </div>

          <label className="radar-search-wrap">
            <Search size={14} />
            <input
              className="text-input"
              placeholder="Buscar alerta ou entidade..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
        </div>
      </div>

      {/* Lista de alertas */}
      {visibleAlerts.length === 0 ? (
        <div className="panel-card radar-empty-card">
          <Sparkles size={26} className="accent-icon" />
          <h3>
            {showDismissed
              ? "Nenhum alerta descartado"
              : "Nenhuma lacuna aberta neste filtro"}
          </h3>
          <p className="field-help">
            {showDismissed
              ? "Quando você descartar uma sugestão do Radar, ela ficará guardada aqui caso queira restaurar depois."
              : "Seu mundo está bem conectado neste recorte! Conforme criar novos lugares, casas e personagens, o Radar atualiza automaticamente."}
          </p>
        </div>
      ) : (
        <div className="radar-alerts-list">
          {visibleAlerts.map((alert) => {
            const isEditingThisFix = editingFixKey === alert.key;
            const isBusy = busyKey === alert.key;

            return (
              <article
                key={alert.key}
                className={`panel-card radar-alert-card severity-${alert.severity}`}
              >
                <div className="radar-alert-head">
                  <div className="radar-alert-badges">
                    <span className={`radar-sev-badge severity-${alert.severity}`}>
                      {RADAR_SEVERITY_LABELS[alert.severity]}
                    </span>
                    <span className="entity-type-badge">
                      {RADAR_CATEGORY_LABELS[alert.category]}
                    </span>
                  </div>

                  {!showDismissed ? (
                    <button
                      type="button"
                      className="ghost-button gm-mini-btn"
                      disabled={isBusy}
                      onClick={() => void handleDismissAlert(alert)}
                      title="Ocultar este alerta (você pode restaurar depois)"
                    >
                      <X size={13} /> Descartar
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ghost-button gm-mini-btn"
                      disabled={isBusy}
                      onClick={() => void handleRestoreAlert(alert)}
                    >
                      <RotateCcw size={13} /> Restaurar alerta
                    </button>
                  )}
                </div>

                <h3 className="radar-alert-title">{alert.title}</h3>
                <p className="radar-alert-desc">{alert.description}</p>

                <div className="radar-suggestion-box">
                  <div className="radar-suggestion-head">
                    <Lightbulb size={14} className="accent-icon" />
                    <span>Sugestão do Radar</span>
                  </div>
                  <p>{aiNoteByAlert[alert.key] ?? alert.suggestion}</p>

                  {isEditingThisFix && alert.quickFix && (
                    <div className="radar-edit-fix-box">
                      <textarea
                        className="textarea-input"
                        rows={2}
                        value={editingFixText}
                        onChange={(e) => setEditingFixText(e.target.value)}
                      />
                      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                        <button
                          type="button"
                          className="ghost-button gm-mini-btn"
                          onClick={() => setEditingFixKey(null)}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          className="primary-button gm-mini-btn"
                          disabled={isBusy || !editingFixText.trim()}
                          onClick={() => void handleApplyQuickFix(alert, editingFixText)}
                        >
                          <Check size={13} /> Salvar no mundo
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="radar-alert-actions">
                  {alert.quickFix && !isEditingThisFix && !showDismissed && (
                    <>
                      <button
                        type="button"
                        className="primary-button gm-mini-btn"
                        disabled={isBusy}
                        onClick={() =>
                          void handleApplyQuickFix(alert, alert.quickFix!.suggestedValue)
                        }
                      >
                        <Check size={13} /> Aceitar sugestão
                      </button>
                      <button
                        type="button"
                        className="ghost-button gm-mini-btn"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingFixKey(alert.key);
                          setEditingFixText(alert.quickFix!.suggestedValue);
                        }}
                      >
                        <Edit3 size={13} /> Editar antes de salvar
                      </button>
                    </>
                  )}

                  {!showDismissed && (
                    <button
                      type="button"
                      className="ghost-button gm-mini-btn"
                      disabled={isBusy}
                      onClick={() => void handleAskAiForAlert(alert)}
                      title="Gerar sugestão coerente com o mundo usando a IA configurada"
                    >
                      <Sparkles size={13} /> {isBusy ? "Gerando..." : "Sugerir com IA"}
                    </button>
                  )}

                  {alert.targetKind === "entity" && alert.targetId && (
                    <button
                      type="button"
                      className="ghost-button gm-mini-btn"
                      onClick={() => setOpenEntityId(alert.targetId!)}
                    >
                      Abrir painel de {alert.targetName ?? "entidade"}
                    </button>
                  )}

                  {alert.targetKind === "sheet" && alert.targetId && (
                    <button
                      type="button"
                      className="ghost-button gm-mini-btn"
                      onClick={() => setOpenSheetId(alert.targetId!)}
                    >
                      <FileText size={13} /> Abrir ficha de {alert.targetName ?? "personagem"}
                    </button>
                  )}

                  {alert.targetKind === "tab" && alert.targetTab && onNavigateTab && (
                    <button
                      type="button"
                      className="ghost-button gm-mini-btn"
                      onClick={() => onNavigateTab(alert.targetTab as WorldTabId)}
                    >
                      <Compass size={13} /> Ir para aba
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Drawer lateral da entidade sem sair do Radar */}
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
              onDataChanged={loadRadar}
              onRequestDelete={(entity) => setConfirmDeleteEntity(entity)}
            />
          </div>
        </div>
      )}

      {/* Modal da Ficha sem sair do Radar */}
      {openSheet && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setOpenSheetId(null)}>
          <div
            className="modal-panel is-fixed-shell gm-sheet-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-sticky">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <FileText size={18} />
                <strong>Ficha — {openSheet.name}</strong>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setOpenSheetId(null)}
                aria-label="Voltar ao Radar"
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body-scroll">
              <SheetEditor
                worldId={worldId}
                sheet={openSheet}
                allEntities={entities}
                onBack={() => setOpenSheetId(null)}
                onSheetUpdated={() => {
                  void loadRadar();
                }}
                onWorldDataChanged={loadRadar}
                onTemplateSaved={async () => {
                  flashNotice("Template salvo.");
                }}
              />
            </div>
          </div>
        </div>
      )}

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
              Ela será removida do mundo, mas você poderá desfazer logo em seguida.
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
                  await loadRadar();
                  if (res.snapshot) {
                    const snap: DeletedEntitySnapshot = res.snapshot;
                    showUndo(`"${target.name}" excluído.`, async () => {
                      await restoreEntity(worldId, snap);
                      await loadRadar();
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

      {undoAction && (
        <div className="undo-toast" role="status">
          <span>{undoAction.label}</span>
          <button
            type="button"
            className="primary-button gm-mini-btn"
            onClick={async () => {
              const fn = undoAction.run;
              setUndoAction(null);
              await fn();
            }}
          >
            <RotateCcw size={14} /> Desfazer
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => setUndoAction(null)}
            aria-label="Fechar"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </section>
  );
}
