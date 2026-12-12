import { useState, type FormEvent } from "react";
import { MapPin, X } from "lucide-react";
import {
  ENTITY_TYPE_LABELS,
  MARKER_COLORS,
  PIN_TYPE_LABELS,
  type CreateMarkerInput,
  type EntityType,
  type PinType,
  type WorldEntity,
} from "../types";

interface CreateMarkerModalProps {
  entities: WorldEntity[];
  onClose: () => void;
  onConfirm: (input: Omit<CreateMarkerInput, "x" | "y">) => Promise<void>;
}

export function CreateMarkerModal({ entities, onClose, onConfirm }: CreateMarkerModalProps) {
  const [linkMode, setLinkMode] = useState<"new" | "existing">("new");
  const [name, setName] = useState("");
  const [entityType, setEntityType] = useState<EntityType>("local");
  const [summary, setSummary] = useState("");
  const [existingEntityId, setExistingEntityId] = useState<string>(entities[0]?.id ?? "");
  const [pinType, setPinType] = useState<PinType>("cidade");
  const [color, setColor] = useState<string>(MARKER_COLORS[0].hex);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (linkMode === "new") {
      const trimmed = name.trim();
      if (!trimmed) {
        setError("Dê um nome a este lugar ou entidade.");
        return;
      }
      setSubmitting(true);
      try {
        await onConfirm({
          pinType,
          color,
          newEntity: {
            name: trimmed,
            type: entityType,
            summary: summary.trim(),
          },
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao criar marcador.");
        setSubmitting(false);
      }
      return;
    }

    if (!existingEntityId) {
      setError("Escolha uma entidade da lista.");
      return;
    }

    setSubmitting(true);
    try {
      await onConfirm({
        pinType,
        color,
        entityId: existingEntityId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao ligar marcador.");
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-marker-title"
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <MapPin size={20} className="accent-icon" />
            <h2 id="create-marker-title">Novo marcador no mapa</h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        {entities.length > 0 ? (
          <div className="marker-mode-switch">
            <button
              type="button"
              className={`kind-option ${linkMode === "new" ? "is-active" : ""}`}
              onClick={() => setLinkMode("new")}
            >
              Criar entidade nova
            </button>
            <button
              type="button"
              className={`kind-option ${linkMode === "existing" ? "is-active" : ""}`}
              onClick={() => setLinkMode("existing")}
            >
              Ligar a existente ({entities.length})
            </button>
          </div>
        ) : null}

        {error ? <div className="error-banner">{error}</div> : null}

        <form onSubmit={handleSubmit}>
          {linkMode === "new" ? (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="marker-entity-name">
                  Nome do lugar ou entidade
                </label>
                <input
                  id="marker-entity-name"
                  type="text"
                  className="field-input"
                  placeholder="Ex.: Porto de Cinzas, Casa Valdren, Taverna do Corvo..."
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoFocus
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="marker-entity-type">
                  O que é isso no mundo?
                </label>
                <select
                  id="marker-entity-type"
                  className="field-input"
                  value={entityType}
                  onChange={(event) => setEntityType(event.target.value as EntityType)}
                >
                  {(Object.keys(ENTITY_TYPE_LABELS) as EntityType[]).map((key) => (
                    <option key={key} value={key}>
                      {ENTITY_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="marker-entity-summary">
                  Uma frase sobre ela
                  <span className="field-hint">(opcional)</span>
                </label>
                <textarea
                  id="marker-entity-summary"
                  className="field-textarea"
                  rows={2}
                  placeholder="Ex.: Cidade portuária cercada por neblina, governada por contrabandistas."
                  value={summary}
                  onChange={(event) => setSummary(event.target.value)}
                />
              </div>
            </>
          ) : (
            <div className="field-group">
              <label className="field-label" htmlFor="marker-existing-select">
                Escolha uma entidade já cadastrada
              </label>
              <select
                id="marker-existing-select"
                className="field-input"
                value={existingEntityId}
                onChange={(event) => setExistingEntityId(event.target.value)}
              >
                {entities.map((ent) => (
                  <option key={ent.id} value={ent.id}>
                    {ent.name} ({ENTITY_TYPE_LABELS[ent.type]})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="marker-pin-type">
              Tipo do pino no mapa
            </label>
            <select
              id="marker-pin-type"
              className="field-input"
              value={pinType}
              onChange={(event) => setPinType(event.target.value as PinType)}
            >
              {(Object.keys(PIN_TYPE_LABELS) as PinType[]).map((key) => (
                <option key={key} value={key}>
                  {PIN_TYPE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <span className="field-label">Cor do marcador</span>
            <div className="marker-color-row">
              {MARKER_COLORS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  className={`marker-color-dot ${color === item.hex ? "is-active" : ""}`}
                  style={{ backgroundColor: item.hex }}
                  onClick={() => setColor(item.hex)}
                />
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Salvando..." : "Fixar no mapa"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
