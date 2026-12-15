import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  ListOrdered,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { getEscaleta, updateEscaleta } from "../api/worlds";
import type { EscaletaScene } from "../../shared/writing";
import { VISIBILITY_LABELS, VISIBILITY_OPTIONS, type VisibilityLevel } from "../types";

interface EscaletaTabProps {
  worldId: string;
}

export function EscaletaTab({ worldId }: EscaletaTabProps) {
  const [scenes, setScenes] = useState<EscaletaScene[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{ label: string; restore: () => void } | null>(null);

  const saveTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const loadEscaleta = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getEscaleta(worldId);
      setScenes(res.scenes);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar escaleta.");
    } finally {
      setLoading(false);
    }
  }, [worldId]);

  useEffect(() => {
    void loadEscaleta();
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, [loadEscaleta]);

  const persistImmediately = useCallback(
    async (nextScenes: EscaletaScene[]) => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setSaveState("saving");
      setError(null);
      try {
        const res = await updateEscaleta(worldId, nextScenes);
        setSaveState("saved");
        return res.scenes;
      } catch (err) {
        setSaveState("error");
        setError(err instanceof Error ? err.message : "Erro ao salvar escaleta.");
        return null;
      }
    },
    [worldId]
  );

  const schedulePersist = useCallback(
    (nextScenes: EscaletaScene[]) => {
      setSaveState("saving");
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        void persistImmediately(nextScenes);
      }, 400);
    },
    [persistImmediately]
  );

  function handleAddScene() {
    const now = new Date().toISOString();
    const nextScene: EscaletaScene = {
      id: crypto.randomUUID(),
      title: `Cena ${scenes.length + 1}`,
      notes: "",
      visibility: "privado",
      createdAt: now,
      updatedAt: now,
    };
    const next = [...scenes, nextScene];
    setScenes(next);
    void persistImmediately(next);
  }

  function handleUpdateScene(
    sceneId: string,
    patch: { title?: string; notes?: string; visibility?: VisibilityLevel },
    immediate = false
  ) {
    const now = new Date().toISOString();
    const next = scenes.map((s) => (s.id === sceneId ? { ...s, ...patch, updatedAt: now } : s));
    setScenes(next);
    if (immediate) {
      void persistImmediately(next);
    } else {
      schedulePersist(next);
    }
  }

  function handleMoveScene(sceneId: string, direction: -1 | 1) {
    const idx = scenes.findIndex((s) => s.id === sceneId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= scenes.length) return;
    const next = [...scenes];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setScenes(next);
    void persistImmediately(next);
  }

  function handleDropScene(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const next = [...scenes];
    const fromIdx = next.findIndex((s) => s.id === draggedId);
    const toIdx = next.findIndex((s) => s.id === targetId);
    setDraggedId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setScenes(next);
    void persistImmediately(next);
  }

  function handleDeleteScene(scene: EscaletaScene) {
    const previous = [...scenes];
    const next = scenes.filter((s) => s.id !== scene.id);
    setScenes(next);
    void persistImmediately(next);

    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoToast({
      label: `"${scene.title || "Cena"}" removida da escaleta.`,
      restore: () => {
        setScenes(previous);
        void persistImmediately(previous);
        setUndoToast(null);
      },
    });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 8000);
  }

  return (
    <section className="escaleta-root">
      {error && <div className="error-banner">{error}</div>}

      <div className="panel-card items-topbar">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <ListOrdered size={20} className="accent-icon" />
            <h2 style={{ margin: 0, fontSize: "1.35rem" }}>Escaleta</h2>
          </div>
          <p className="field-help">
            Lista de cenas da peça com título e anotações rápidas. Arraste ou use as setas para
            mudar a ordem.
          </p>
        </div>

        <div className="items-topbar-actions">
          <div className={`save-indicator ${saveState === "saving" ? "is-saving" : ""}`}>
            <Check size={14} />
            {saveState === "saving" ? "Salvando..." : saveState === "error" ? "Erro" : "Salvo"}
          </div>
          <button type="button" className="primary-button" onClick={handleAddScene}>
            <Plus size={15} /> Nova cena
          </button>
        </div>
      </div>

      {loading && scenes.length === 0 ? (
        <div className="panel-card">
          <p className="field-help">Carregando escaleta...</p>
        </div>
      ) : scenes.length === 0 ? (
        <div className="panel-card radar-empty-card">
          <ListOrdered size={28} className="accent-icon" />
          <h3>Nenhuma cena na escaleta ainda</h3>
          <p className="field-help">
            Adicione as cenas para planejar o ritmo, entradas, saídas e anotações da peça.
          </p>
          <button type="button" className="primary-button" onClick={handleAddScene}>
            <Plus size={15} /> Nova cena
          </button>
        </div>
      ) : (
        <div className="escaleta-list">
          {scenes.map((scene, idx) => (
            <article
              key={scene.id}
              draggable
              onDragStart={() => setDraggedId(scene.id)}
              onDragOver={(e) => {
                if (draggedId && draggedId !== scene.id) e.preventDefault();
              }}
              onDrop={() => handleDropScene(scene.id)}
              onDragEnd={() => setDraggedId(null)}
              className={`panel-card escaleta-card ${draggedId === scene.id ? "is-dragging" : ""}`}
            >
              <div className="escaleta-card-head">
                <div className="escaleta-card-left">
                  <span className="escaleta-drag-handle" title="Arrastar cena">
                    <GripVertical size={15} />
                  </span>
                  <span className="structure-block-num">{idx + 1}</span>
                  <input
                    type="text"
                    className="text-input escaleta-title-input"
                    value={scene.title}
                    aria-label={`Título da cena ${idx + 1}`}
                    placeholder={`Título da cena ${idx + 1}`}
                    onChange={(e) => handleUpdateScene(scene.id, { title: e.target.value })}
                  />
                </div>

                <div className="escaleta-card-actions">
                  <select
                    className="select-input tw-mini-select"
                    aria-label={`Visibilidade da cena ${idx + 1}`}
                    title="Visibilidade desta cena"
                    value={scene.visibility}
                    onChange={(e) =>
                      handleUpdateScene(
                        scene.id,
                        { visibility: e.target.value as VisibilityLevel },
                        true
                      )
                    }
                  >
                    {VISIBILITY_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {VISIBILITY_LABELS[opt]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={idx === 0}
                    onClick={() => handleMoveScene(scene.id, -1)}
                    title="Mover cena para cima"
                  >
                    <ArrowUp size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={idx === scenes.length - 1}
                    onClick={() => handleMoveScene(scene.id, 1)}
                    title="Mover cena para baixo"
                  >
                    <ArrowDown size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-button danger"
                    onClick={() => handleDeleteScene(scene)}
                    title="Apagar cena da escaleta"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <textarea
                className="field-textarea escaleta-notes-input"
                rows={3}
                value={scene.notes}
                placeholder="Anotações da cena (o que acontece, quem entra, ritmo, iluminação...)"
                onChange={(e) => handleUpdateScene(scene.id, { notes: e.target.value })}
              />
            </article>
          ))}
        </div>
      )}

      {undoToast && (
        <div className="toast-bar">
          <span>{undoToast.label}</span>
          <button type="button" className="btn btn-secondary" onClick={undoToast.restore}>
            <RotateCcw size={14} /> Desfazer
          </button>
        </div>
      )}
    </section>
  );
}
