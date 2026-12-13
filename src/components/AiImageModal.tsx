import { useEffect, useState } from "react";
import { Check, Palette, RefreshCw, Settings, Sparkles, X } from "lucide-react";
import { generateWorldImage, getWorld, updateWorld } from "../api/worlds";
import {
  AI_IMAGE_TARGET_LABELS,
  IMAGE_STYLE_PRESETS,
  getDefaultWorldVisualStyle,
  type AiImageGenerateResponse,
  type AiImageTargetKind,
} from "../../shared/ai";
import { AiConfigModal } from "./AiConfigModal";

interface AiImageModalProps {
  worldId: string;
  targetKind: AiImageTargetKind;
  defaultPrompt: string;
  entityId?: string;
  title?: string;
  onAcceptImage: (imageDataUrl: string) => Promise<void> | void;
  onClose: () => void;
}

export function AiImageModal({
  worldId,
  targetKind,
  defaultPrompt,
  entityId,
  title,
  onAcceptImage,
  onClose,
}: AiImageModalProps) {
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [visualStyle, setVisualStyle] = useState("");
  const [worldName, setWorldName] = useState("");
  const [savedStyleNotice, setSavedStyleNotice] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<AiImageGenerateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showConfigModal, setShowConfigModal] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const w = await getWorld(worldId);
        setWorldName(w.name);
        setVisualStyle(w.visualStyle || getDefaultWorldVisualStyle(w.kind));
      } catch {
        // Fallback silently; world style can still be typed
      }
    })();
  }, [worldId]);

  async function handleSaveWorldStyle() {
    try {
      await updateWorld(worldId, { visualStyle });
      setSavedStyleNotice(true);
      window.setTimeout(() => setSavedStyleNotice(false), 2200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar o estilo visual.");
    }
  }

  async function handleGenerate() {
    if (!prompt.trim()) {
      setError("Descreva o que a IA deve desenhar antes de gerar.");
      return;
    }
    try {
      setGenerating(true);
      setError(null);
      if (visualStyle.trim()) {
        await updateWorld(worldId, { visualStyle: visualStyle.trim() }).catch(() => undefined);
      }
      const generated = await generateWorldImage(worldId, {
        targetKind,
        prompt: prompt.trim(),
        entityId,
        visualStyleOverride: visualStyle.trim(),
        aspectRatio: targetKind === "map" ? "16:9" : "1:1",
      });
      setResult(generated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar imagem com a IA.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleAccept() {
    if (!result) return;
    try {
      setApplying(true);
      await onAcceptImage(result.imageDataUrl);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao aplicar imagem.");
    } finally {
      setApplying(false);
    }
  }

  return (
    <>
      <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
        <div className="modal-panel is-fixed-shell modal-wide" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header-sticky">
            <div>
              <h2 style={{ margin: 0, fontSize: "1.18rem", display: "flex", alignItems: "center", gap: 8 }}>
                <Sparkles size={18} className="accent-icon" />
                {title || `Gerar ${AI_IMAGE_TARGET_LABELS[targetKind].toLowerCase()} com IA`}
              </h2>
              <p className="field-help" style={{ marginTop: 4 }}>
                A IA usa o <strong>estilo visual</strong> de {worldName || "seu projeto"} para manter
                todas as artes combinando entre si.
              </p>
            </div>
            <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
              <X size={18} />
            </button>
          </div>

          <div className="modal-form-shell">
            <div className="modal-body-scroll">
              {error && (
                <div className="error-banner" style={{ marginBottom: 12 }}>
                  <span>{error}</span>
                  <button
                    type="button"
                    className="ghost-button"
                    style={{ marginLeft: 10, padding: "4px 10px" }}
                    onClick={() => setShowConfigModal(true)}
                  >
                    <Settings size={13} /> Configurar IA de imagem
                  </button>
                </div>
              )}

              <div className="field-group">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <label className="field-label" htmlFor="ai-visual-style-input">
                    <Palette size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                    Estilo visual do mundo (reaproveitado em todos os pedidos)
                  </label>
                  <button
                    type="button"
                    className="ghost-button gm-mini-btn"
                    onClick={() => void handleSaveWorldStyle()}
                  >
                    {savedStyleNotice ? (
                      <>
                        <Check size={12} /> Estilo salvo!
                      </>
                    ) : (
                      "Salvar estilo padrão"
                    )}
                  </button>
                </div>
                <input
                  id="ai-visual-style-input"
                  className="text-input"
                  value={visualStyle}
                  onChange={(e) => setVisualStyle(e.target.value)}
                  placeholder="Ex.: Pintura em aquarela sombria com traços em nanquim..."
                />
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                  {IMAGE_STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`gm-tag-pill ${visualStyle === preset ? "is-active" : ""}`}
                      onClick={() => setVisualStyle(preset)}
                    >
                      {preset.split(" com ")[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-group" style={{ marginTop: 12 }}>
                <label className="field-label" htmlFor="ai-image-subject">
                  O que desenhar ({AI_IMAGE_TARGET_LABELS[targetKind]})
                </label>
                <textarea
                  id="ai-image-subject"
                  className="text-area"
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Descreva aparência, cores, atmosfera ou elementos marcantes..."
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  className="primary-button"
                  disabled={generating}
                  onClick={() => void handleGenerate()}
                >
                  {generating ? (
                    <>
                      <RefreshCw size={14} className="spin-icon" /> Gerando imagem...
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} /> {result ? "Gerar outra variação" : "Gerar imagem"}
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => setShowConfigModal(true)}
                >
                  <Settings size={14} /> Configurar provedor de imagem
                </button>
              </div>

              {result && (
                <div className="ai-image-preview-card">
                  <img
                    src={result.imageDataUrl}
                    alt="Prévia gerada pela IA"
                    className={`ai-image-preview-img ${targetKind === "map" ? "is-wide" : ""}`}
                  />
                  <small className="field-help">
                    Gerado com <strong>{result.provider}</strong> ({result.model}). Confira a imagem e
                    clique em <strong>Usar esta imagem</strong> para salvar no projeto.
                  </small>
                </div>
              )}
            </div>

            <div className="modal-actions modal-actions-sticky">
              <button type="button" className="ghost-button" onClick={onClose}>
                Cancelar
              </button>
              {result && (
                <button
                  type="button"
                  className="primary-button"
                  disabled={applying}
                  onClick={() => void handleAccept()}
                >
                  <Check size={14} /> {applying ? "Aplicando..." : "Usar esta imagem"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {showConfigModal && <AiConfigModal onClose={() => setShowConfigModal(false)} />}
    </>
  );
}
