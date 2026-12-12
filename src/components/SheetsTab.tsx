import { useEffect, useState } from "react";
import { ArrowRight, Link2, Plus, RotateCcw, ScrollText, Trash2, X } from "lucide-react";
import {
  createSheet,
  deleteSheet,
  deleteSheetTemplate,
  listEntities,
  listSheets,
  listSheetTemplates,
  restoreSheet,
} from "../api/worlds";
import type { CreateSheetInput } from "../../shared/repository";
import { isBarValue, type CharacterSheet, type DeletedSheetSnapshot, type SheetTemplate } from "../../shared/sheets";
import type { WorldEntity } from "../types";
import { CircularCrest } from "./CircularCrest";
import { CreateSheetModal } from "./CreateSheetModal";
import { SheetEditor } from "./SheetEditor";

interface SheetsTabProps {
  worldId: string;
  onEntitiesCountChange?: (count: number) => void;
}

function getVitalBarSummary(sheet: CharacterSheet): { current: number; max: number } | null {
  for (const sec of sheet.sections) {
    for (const f of sec.fields) {
      if (f.type === "bar" && isBarValue(f.value)) {
        return { current: f.value.current, max: f.value.max };
      }
    }
  }
  return null;
}

export function SheetsTab({ worldId, onEntitiesCountChange }: SheetsTabProps) {
  const [sheets, setSheets] = useState<CharacterSheet[]>([]);
  const [templates, setTemplates] = useState<SheetTemplate[]>([]);
  const [entities, setEntities] = useState<WorldEntity[]>([]);
  const [openedSheetId, setOpenedSheetId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<CharacterSheet | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<DeletedSheetSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function reloadAll() {
    const [sheetsData, tplData, entData] = await Promise.all([
      listSheets(worldId),
      listSheetTemplates(worldId),
      listEntities(worldId),
    ]);
    setSheets(sheetsData.sheets);
    setTemplates(tplData.templates);
    setEntities(entData.entities);
    onEntitiesCountChange?.(entData.entities.length);
  }

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOpenedSheetId(null);

    void reloadAll()
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Erro ao carregar fichas.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [worldId]);

  async function handleCreateSheet(input: CreateSheetInput) {
    const created = await createSheet(worldId, input);
    setIsCreateOpen(false);
    await reloadAll();
    setOpenedSheetId(created.id);
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setConfirmDelete(null);
    setError(null);
    try {
      const res = await deleteSheet(worldId, target.id);
      if (openedSheetId === target.id) {
        setOpenedSheetId(null);
      }
      setUndoSnapshot(res.snapshot);
      await reloadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao apagar ficha.");
    }
  }

  async function handleUndoDelete() {
    if (!undoSnapshot) return;
    const snap = undoSnapshot;
    setUndoSnapshot(null);
    try {
      const restored = await restoreSheet(worldId, snap);
      await reloadAll();
      setOpenedSheetId(restored.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível restaurar a ficha.");
    }
  }

  async function handleDeleteTemplate(templateId: string) {
    try {
      await deleteSheetTemplate(worldId, templateId);
      const tplData = await listSheetTemplates(worldId);
      setTemplates(tplData.templates);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao apagar template.");
    }
  }

  const openedSheet = sheets.find((s) => s.id === openedSheetId) ?? null;
  const characters = entities.filter((e) => e.type === "personagem");
  const entityById = new Map(entities.map((e) => [e.id, e]));

  if (loading) {
    return (
      <div className="panel-card" style={{ textAlign: "center", padding: 48 }}>
        Carregando fichas...
      </div>
    );
  }

  if (openedSheet) {
    return (
      <SheetEditor
        worldId={worldId}
        sheet={openedSheet}
        allEntities={entities}
        onBack={() => {
          setOpenedSheetId(null);
          void reloadAll();
        }}
        onSheetUpdated={(next) => {
          setSheets((prev) => prev.map((s) => (s.id === next.id ? next : s)));
        }}
        onWorldDataChanged={async () => {
          const entData = await listEntities(worldId);
          setEntities(entData.entities);
          onEntitiesCountChange?.(entData.entities.length);
        }}
        onTemplateSaved={async () => {
          const tplData = await listSheetTemplates(worldId);
          setTemplates(tplData.templates);
        }}
      />
    );
  }

  return (
    <div className="factions-workspace">
      {error ? <div className="error-banner">{error}</div> : null}

      <div className="map-toolbar">
        <div className="map-toolbar-left">
          <strong className="map-title-label">Fichas de personagem ({sheets.length})</strong>
        </div>
        <div className="map-toolbar-right">
          <button type="button" className="btn btn-primary" onClick={() => setIsCreateOpen(true)}>
            <Plus size={16} /> Nova ficha
          </button>
        </div>
      </div>

      {sheets.length === 0 ? (
        <section className="empty-state">
          <div className="empty-state-icon">
            <ScrollText size={30} />
          </div>
          <h2>Nenhuma ficha criada ainda</h2>
          <p>
            Crie fichas para seus jogadores ou NPCs usando o modelo completo de{" "}
            <strong>D&D 5e (SRD 5.1)</strong> com rolagem integrada, ou monte uma ficha totalmente
            personalizada para qualquer outro sistema — já com a aba <strong>História</strong> inclusa.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => setIsCreateOpen(true)}>
            <Plus size={18} /> Criar primeira ficha
          </button>
        </section>
      ) : (
        <div className="factions-grid">
          {sheets.map((sheet) => {
            const hp = getVitalBarSummary(sheet);
            const linkedEntity = sheet.entityId ? entityById.get(sheet.entityId) : null;

            return (
              <article
                key={sheet.id}
                className="faction-card"
                onClick={() => setOpenedSheetId(sheet.id)}
              >
                <div
                  className="faction-card-banner"
                  style={{
                    background: `linear-gradient(135deg, ${sheet.portraitCrop.color}44 0%, rgba(17,22,29,0.86) 100%)`,
                    borderBottom: `2px solid ${sheet.portraitCrop.color}`,
                  }}
                >
                  <div className="faction-card-top">
                    <CircularCrest
                      imageSrc={sheet.imageUrl}
                      fallbackText={sheet.name}
                      backgroundColor={sheet.portraitCrop.color}
                      size={54}
                      scale={sheet.portraitCrop.scale}
                      offsetX={sheet.portraitCrop.x}
                      offsetY={sheet.portraitCrop.y}
                    />
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="world-kind-pill">
                        {sheet.role === "npc" ? "NPC" : "Jogador"}
                      </span>
                      <button
                        type="button"
                        className="world-card-delete-btn"
                        title={`Apagar ${sheet.name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setConfirmDelete(sheet);
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <h3 className="faction-card-title">{sheet.name}</h3>
                </div>

                <div className="faction-card-body">
                  <div className="sheet-card-meta-line">
                    <span className="sheet-system-pill">{sheet.systemName}</span>
                    {hp ? (
                      <span className="sheet-hp-pill">
                        PV {hp.current}/{hp.max}
                      </span>
                    ) : null}
                  </div>

                  {linkedEntity ? (
                    <div className="sheet-linked-note">
                      <Link2 size={13} /> Ligada a <strong>{linkedEntity.name}</strong>
                    </div>
                  ) : (
                    <p className="faction-summary is-empty">Sem vínculo com personagem do mundo</p>
                  )}

                  <div className="world-card-footer">
                    <span className="world-card-meta">{sheet.sections.length} seções</span>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={(event) => {
                        event.stopPropagation();
                        setOpenedSheetId(sheet.id);
                      }}
                    >
                      Abrir <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {isCreateOpen ? (
        <CreateSheetModal
          templates={templates}
          characters={characters}
          onClose={() => setIsCreateOpen(false)}
          onCreate={handleCreateSheet}
          onDeleteTemplate={handleDeleteTemplate}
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
              A ficha será removida (o personagem vinculado no mundo, se houver, continua salvo).
              Você poderá desfazer logo em seguida.
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>
                Cancelar
              </button>
              <button type="button" className="btn btn-danger" onClick={handleConfirmDelete}>
                Apagar ficha
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {undoSnapshot ? (
        <div className="toast-bar" role="status">
          <span>
            Ficha <strong>{undoSnapshot.sheet.name}</strong> removida.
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
