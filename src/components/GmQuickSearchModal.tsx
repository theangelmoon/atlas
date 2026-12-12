import { useMemo, useState } from "react";
import { FileText, MapPin, Search, Shield, Users, X } from "lucide-react";
import type { CharacterSheet } from "../../shared/sheets";
import { ENTITY_TYPE_LABELS, type WorldEntity } from "../types";

interface GmQuickSearchModalProps {
  entities: WorldEntity[];
  sheets: CharacterSheet[];
  onOpenEntity: (entityId: string) => void;
  onSetLocation: (entityId: string) => Promise<void>;
  onOpenSheet: (sheetId: string) => void;
  onPinSheet: (sheetId: string) => Promise<void>;
  onClose: () => void;
}

export function GmQuickSearchModal({
  entities,
  sheets,
  onOpenEntity,
  onSetLocation,
  onOpenSheet,
  onPinSheet,
  onClose,
}: GmQuickSearchModalProps) {
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();

  const matchingSheets = useMemo(() => {
    if (!q) return sheets.slice(0, 6);
    return sheets.filter(
      (s) => s.name.toLowerCase().includes(q) || s.systemName.toLowerCase().includes(q)
    );
  }, [sheets, q]);

  const matchingEntities = useMemo(() => {
    if (!q) return entities.slice(0, 10);
    return entities.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.summary.toLowerCase().includes(q) ||
        ENTITY_TYPE_LABELS[e.type].toLowerCase().includes(q)
    );
  }, [entities, q]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-panel is-fixed-shell modal-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header-sticky">
          <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1 }}>
            <Search size={18} />
            <input
              className="text-input"
              style={{ flex: 1 }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar qualquer entidade, lugar, personagem ou ficha (Ctrl+K)..."
              autoFocus
            />
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body-scroll">
          {matchingSheets.length > 0 && (
            <div className="gm-search-section">
              <h4 className="gm-search-section-title">
                <FileText size={14} /> Fichas de personagem
              </h4>
              <div className="gm-search-results">
                {matchingSheets.map((sheet) => (
                  <div key={sheet.id} className="gm-search-result-row">
                    <div>
                      <strong>{sheet.name}</strong>
                      <span className="entity-type-badge" style={{ marginLeft: 8 }}>
                        {sheet.role === "npc" ? "NPC" : "Jogador"}
                      </span>
                    </div>
                    <div className="gm-search-result-actions">
                      <button
                        type="button"
                        className="ghost-button"
                        onClick={async () => {
                          await onPinSheet(sheet.id);
                          onClose();
                        }}
                      >
                        <Shield size={13} /> Fixar no Escudo
                      </button>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => {
                          onOpenSheet(sheet.id);
                          onClose();
                        }}
                      >
                        Abrir ficha
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="gm-search-section" style={{ marginTop: 14 }}>
            <h4 className="gm-search-section-title">
              <Users size={14} /> Entidades do mundo
            </h4>
            {matchingEntities.length === 0 ? (
              <p className="field-help">Nenhuma entidade encontrada para "{query}".</p>
            ) : (
              <div className="gm-search-results">
                {matchingEntities.map((entity) => (
                  <div key={entity.id} className="gm-search-result-row">
                    <div>
                      <strong>{entity.name}</strong>
                      <span className="entity-type-badge" style={{ marginLeft: 8 }}>
                        {ENTITY_TYPE_LABELS[entity.type]}
                      </span>
                      {entity.summary && (
                        <div className="field-help" style={{ marginTop: 2 }}>
                          {entity.summary}
                        </div>
                      )}
                    </div>
                    <div className="gm-search-result-actions">
                      <button
                        type="button"
                        className="ghost-button"
                        onClick={async () => {
                          await onSetLocation(entity.id);
                          onClose();
                        }}
                      >
                        <MapPin size={13} /> Ir para cá
                      </button>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => {
                          onOpenEntity(entity.id);
                          onClose();
                        }}
                      >
                        Ver painel
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="modal-actions modal-actions-sticky">
          <span className="field-help">Dica: aperte Ctrl+K a qualquer momento no Escudo.</span>
          <button type="button" className="ghost-button" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
