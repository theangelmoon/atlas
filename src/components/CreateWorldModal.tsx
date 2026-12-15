import { useState, type ChangeEvent, type FormEvent } from "react";
import { ImagePlus, Sparkles, X } from "lucide-react";
import {
  COVER_PRESETS,
  WORLD_KIND_LABELS,
  type CoverPreset,
  type CreateWorldInput,
  type WorldKind,
} from "../types";

interface CreateWorldModalProps {
  onClose: () => void;
  onCreate: (input: CreateWorldInput) => Promise<void>;
}

export async function compressCoverImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem escolhida."));
    reader.readAsDataURL(file);
  });

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("O arquivo escolhido não é uma imagem válida."));
    img.src = dataUrl;
  });

  const maxWidth = 900;
  const scale = image.width > maxWidth ? maxWidth / image.width : 1;
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    return dataUrl;
  }

  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export function CreateWorldModal({ onClose, onCreate }: CreateWorldModalProps) {
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [kind, setKind] = useState<WorldKind>("rpg");
  const [coverPreset, setCoverPreset] = useState<CoverPreset>("atlas");
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverNotice, setCoverNotice] = useState<string | null>(null);

  async function handleOpenGeminiCoverHelper() {
    const projectName = name.trim() || "meu projeto";
    const kindLabel = WORLD_KIND_LABELS[kind];
    const extra = tagline.trim() ? ` Tema/premissa: ${tagline.trim()}.` : "";
    const prompt = `Crie uma imagem de capa horizontal (proporção 16:9 / 900x450 px) sem texto nem letras para um projeto do tipo "${kindLabel}" chamado "${projectName}".${extra} Estilo artístico rico, atmosférico e marcante.`;

    try {
      await navigator.clipboard.writeText(prompt);
      setCoverNotice(
        `Pedido copiado para a área de transferência! Cole no Gemini (Ctrl+V), baixe a imagem gerada e envie aqui.`
      );
    } catch {
      setCoverNotice(
        `Gemini aberto! Use este pedido de capa: ${prompt}`
      );
    }
    window.open("https://gemini.google.com/app", "_blank", "noopener,noreferrer");
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressCoverImage(file);
      setCoverImage(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar imagem.");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Dê um nome ao seu projeto para começar.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        name: trimmedName,
        tagline: tagline.trim(),
        kind,
        coverPreset,
        coverImage,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar o projeto.");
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
        aria-labelledby="create-world-title"
      >
        <div className="modal-header">
          <h2 id="create-world-title">Criar novo projeto</h2>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        {error ? <div className="error-banner">{error}</div> : null}

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label className="field-label" htmlFor="world-name-input">
              Como esse projeto se chama?
            </label>
            <input
              id="world-name-input"
              className="field-input"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
            />
          </div>

          <div className="field-group">
            <span className="field-label">Tipo de projeto</span>
            <div className="kind-selector">
              {(Object.keys(WORLD_KIND_LABELS) as WorldKind[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`kind-option ${kind === item ? "is-active" : ""}`}
                  onClick={() => setKind(item)}
                >
                  {WORLD_KIND_LABELS[item]}
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="world-tagline-input">
              Uma frase sobre ele
              <span className="field-hint">(opcional)</span>
            </label>
            <textarea
              id="world-tagline-input"
              className="field-textarea"
              rows={2}
              value={tagline}
              onChange={(event) => setTagline(event.target.value)}
            />
          </div>

          <div className="field-group">
            <span className="field-label">
              Capa do cartão
              <span className="field-hint">(opcional)</span>
            </span>
            <div className="cover-swatches">
              {(Object.keys(COVER_PRESETS) as CoverPreset[]).map((presetKey) => (
                <button
                  key={presetKey}
                  type="button"
                  title={COVER_PRESETS[presetKey].label}
                  className={`cover-swatch ${coverPreset === presetKey && !coverImage ? "is-active" : ""}`}
                  style={{ background: COVER_PRESETS[presetKey].gradient }}
                  onClick={() => {
                    setCoverPreset(presetKey);
                    setCoverImage(null);
                  }}
                />
              ))}
            </div>

            <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <label className="btn btn-secondary" style={{ fontSize: "0.84rem", padding: "8px 12px" }}>
                <ImagePlus size={15} />
                {coverImage ? "Trocar imagem de capa" : "Ou enviar imagem do computador"}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={handleFileChange}
                />
              </label>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: "0.84rem", padding: "8px 12px" }}
                onClick={() => void handleOpenGeminiCoverHelper()}
              >
                <Sparkles size={15} className="accent-icon" /> Criar imagem
              </button>

              {coverImage ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ fontSize: "0.84rem" }}
                  onClick={() => setCoverImage(null)}
                >
                  Remover imagem
                </button>
              ) : null}
            </div>
            {coverNotice && (
              <p className="field-help" style={{ marginTop: 8, color: "var(--accent-text)" }}>
                {coverNotice}
              </p>
            )}
            <p className="resolution-hint">
              Recomendado para capa: <strong>900×450 px</strong> (formato horizontal, PNG ou JPG).
            </p>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Criando..." : "Criar projeto"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
