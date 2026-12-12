import { useState, type ChangeEvent, type FormEvent } from "react";
import { ImagePlus, Sparkles, X } from "lucide-react";
import {
  ENTITY_PROMPTS_BY_TYPE,
  ENTITY_TYPE_LABELS,
  MARKER_COLORS,
  type CreateEntityInput,
  type EntityType,
} from "../types";
import {
  CircleImageCropper,
  prepareEntityImage,
  type CircleCropValue,
} from "./CircleImageCropper";
import { ColorWheelPicker } from "./ColorWheelPicker";

interface CreateEntityModalProps {
  defaultType?: EntityType;
  title?: string;
  onClose: () => void;
  onCreate: (input: CreateEntityInput) => Promise<void>;
}

export function CreateEntityModal({
  defaultType = "casa",
  title = "Nova entidade",
  onClose,
  onCreate,
}: CreateEntityModalProps) {
  const [name, setName] = useState("");
  const [type, setType] = useState<EntityType>(defaultType);
  const [summary, setSummary] = useState("");
  const [color, setColor] = useState<string>(MARKER_COLORS[0].hex);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageCrop, setImageCrop] = useState<CircleCropValue>({ scale: 1, x: 0, y: 0 });
  const [extraData, setExtraData] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const prompts = (ENTITY_PROMPTS_BY_TYPE[type] ?? []).slice(0, 2);

  async function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const prepared = await prepareEntityImage(file);
      setImageDataUrl(prepared);
      setImageCrop({ scale: 1, x: 0, y: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar imagem.");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Dê um nome para começar.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        name: trimmed,
        type,
        summary: summary.trim(),
        imageDataUrl,
        data: {
          ...extraData,
          cor: color,
          imagem_escala: String(imageCrop.scale),
          imagem_x: String(imageCrop.x),
          imagem_y: String(imageCrop.y),
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar entidade.");
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel is-fixed-shell"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-entity-title"
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Sparkles size={20} className="accent-icon" />
            <h2 id="create-entity-title">{title}</h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form-shell">
          <div className="modal-body-scroll">
            {error ? <div className="error-banner">{error}</div> : null}

            <div className="modal-two-col">
              <div className="field-group">
                <label className="field-label" htmlFor="new-entity-name">
                  Nome
                </label>
                <input
                  id="new-entity-name"
                  type="text"
                  className="field-input"
                  placeholder={
                    type === "casa"
                      ? "Ex.: Casa Valdren, Guilda do Corvo..."
                      : "Ex.: Porto de Cinzas, Capitão Mirek..."
                  }
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoFocus
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="new-entity-type">
                  Tipo
                </label>
                <select
                  id="new-entity-type"
                  className="field-input"
                  value={type}
                  onChange={(event) => setType(event.target.value as EntityType)}
                >
                  {(Object.keys(ENTITY_TYPE_LABELS) as EntityType[]).map((key) => (
                    <option key={key} value={key}>
                      {ENTITY_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="new-entity-summary">
                Uma frase de resumo
                <span className="field-hint">(opcional)</span>
              </label>
              <textarea
                id="new-entity-summary"
                className="field-textarea"
                rows={2}
                placeholder="Ex.: Antiga casa mercante que controla os barcos do estuário."
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
              />
            </div>

            {prompts.map((prompt) => (
              <div className="field-group" key={prompt.key}>
                <label className="field-label" htmlFor={`new-prompt-${prompt.key}`}>
                  {prompt.label}
                  <span className="field-hint">(opcional)</span>
                </label>
                <input
                  id={`new-prompt-${prompt.key}`}
                  type="text"
                  className="field-input"
                  placeholder={prompt.placeholder}
                  value={extraData[prompt.key] ?? ""}
                  onChange={(event) =>
                    setExtraData((prev) => ({ ...prev, [prompt.key]: event.target.value }))
                  }
                />
              </div>
            ))}

            <div className="field-group">
              <span className="field-label">
                Cor da carta / fundo do brasão
                <span className="field-hint">(opcional)</span>
              </span>
              <ColorWheelPicker value={color} onChange={setColor} />
            </div>

            <div className="field-group" style={{ marginBottom: 4 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <label className="btn btn-secondary" style={{ fontSize: "0.84rem", padding: "8px 12px" }}>
                  <ImagePlus size={15} />
                  {imageDataUrl ? "Trocar brasão / imagem" : "Enviar brasão ou imagem (opcional)"}
                  <input type="file" accept="image/*" style={{ display: "none" }} onChange={handleImageChange} />
                </label>
                {imageDataUrl ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ fontSize: "0.82rem" }}
                    onClick={() => {
                      setImageDataUrl(null);
                      setImageCrop({ scale: 1, x: 0, y: 0 });
                    }}
                  >
                    Remover imagem
                  </button>
                ) : null}
              </div>

              <p className="resolution-hint">
                Recomendado para brasão ou retrato: <strong>512×512 px</strong> (quadrado). Envie em{" "}
                <strong>PNG transparente</strong> para encaixar sobre a cor escolhida acima.
              </p>

              {imageDataUrl ? (
                <CircleImageCropper
                  imageSrc={imageDataUrl}
                  backgroundColor={color}
                  value={imageCrop}
                  onChange={setImageCrop}
                />
              ) : null}
            </div>
          </div>

          <div className="modal-actions modal-actions-sticky">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Criando..." : "Criar carta"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
