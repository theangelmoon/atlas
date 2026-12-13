import { useState, type FormEvent } from "react";
import { Check, MapPin, Settings, Sparkles, Users, X } from "lucide-react";
import { createEntity, createRelation, runAiAssist } from "../api/worlds";
import type { AiAssistAction, AiImprovPlaceSuggestion } from "../../shared/ai";

interface AiImprovModalProps {
  worldId: string;
  onClose: () => void;
  onOpenAiConfig?: () => void;
  onSavedImprov?: (saved: { placeId?: string; npcId?: string }) => Promise<void> | void;
}

export function AiImprovModal({
  worldId,
  onClose,
  onOpenAiConfig,
  onSavedImprov,
}: AiImprovModalProps) {
  const [action, setAction] = useState<AiAssistAction>("improv_place");
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rawText, setRawText] = useState("");
  const [placeDraft, setPlaceDraft] = useState<AiImprovPlaceSuggestion | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  async function handleGenerate(event: FormEvent) {
    event.preventDefault();
    const clean = prompt.trim();
    if (!clean) {
      setError("Digite duas palavras ou uma ideia curta (ex.: porto sombrio, mercado voador).");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setSavedNotice(null);
      const res = await runAiAssist(worldId, {
        action,
        prompt: clean,
      });
      setRawText(res.suggestionText);
      setPlaceDraft(res.improvPlace ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar sugestão com a IA.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveImprovPlace() {
    if (!placeDraft) return;
    try {
      setSaving(true);
      setError(null);
      const place = await createEntity(worldId, {
        type: "local",
        name: placeDraft.placeName.trim() || "Lugar improvisado",
        summary: placeDraft.climate.trim(),
        data: {
          clima: placeDraft.climate.trim(),
          segredo: placeDraft.secret.trim(),
        },
      });

      let npcId: string | undefined;
      if (placeDraft.npcName.trim()) {
        const npc = await createEntity(worldId, {
          type: "personagem",
          name: placeDraft.npcName.trim(),
          summary: placeDraft.npcSummary.trim(),
          data: {
            papel: placeDraft.npcRole.trim() || "Figurante",
            notes: placeDraft.npcSummary.trim(),
          },
        });
        npcId = npc.id;

        await createRelation(worldId, {
          fromEntityId: npc.id,
          toEntityId: place.id,
          relationType: "mora_em",
          notes: "Gerado em improviso com IA",
        });
      }

      await onSavedImprov?.({ placeId: place.id, npcId });
      setSavedNotice(`"${place.name}" e "${placeDraft.npcName}" salvos no mundo!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar entidades no mundo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-panel is-fixed-shell modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-sticky">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Improvisar com IA (coerente com o mundo)</h2>
            <p className="field-help" style={{ marginTop: 4 }}>
              Digite duas palavras — a IA lê as entidades do seu mundo e sugere detalhes sem
              contradizer nada.
            </p>
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {onOpenAiConfig && (
              <button
                type="button"
                className="ghost-button gm-mini-btn"
                onClick={onOpenAiConfig}
                title="Escolher provedor ou chave da IA"
              >
                <Settings size={14} /> Configurar IA
              </button>
            )}
            <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body-scroll">
          <div className="marker-mode-switch" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={`kind-option ${action === "improv_place" ? "is-active" : ""}`}
              onClick={() => {
                setAction("improv_place");
                setPlaceDraft(null);
              }}
            >
              <MapPin size={14} /> Lugar + Clima + Segredo + NPC
            </button>
            <button
              type="button"
              className={`kind-option ${action === "improv_npc" ? "is-active" : ""}`}
              onClick={() => {
                setAction("improv_npc");
                setPlaceDraft(null);
              }}
            >
              <Users size={14} /> NPC rápido
            </button>
            <button
              type="button"
              className={`kind-option ${action === "custom_prompt" ? "is-active" : ""}`}
              onClick={() => {
                setAction("custom_prompt");
                setPlaceDraft(null);
              }}
            >
              <Sparkles size={14} /> Ideia / Gancho livre
            </button>
          </div>

          <form onSubmit={handleGenerate} style={{ display: "flex", gap: 8 }}>
            <input
              className="text-input"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                action === "improv_place"
                  ? "Ex.: porto sombrio, taverna nas árvores, cidade mineira..."
                  : action === "improv_npc"
                    ? "Ex.: ferreiro ex-soldado, contrabandista gentil..."
                    : "Ex.: que rumor está circulando na taverna hoje?"
              }
              autoFocus
            />
            <button type="submit" className="primary-button" disabled={loading}>
              <Sparkles size={15} /> {loading ? "Gerando..." : "Sugerir"}
            </button>
          </form>

          {error && <div className="error-banner" style={{ marginTop: 12 }}>{error}</div>}
          {savedNotice && (
            <div className="inline-saved-badge" style={{ marginTop: 12 }}>
              <Check size={14} /> {savedNotice}
            </div>
          )}

          {placeDraft ? (
            <div className="ai-improv-result-card">
              <div className="gm-modal-row-3">
                <label className="field-group" style={{ flex: 1 }}>
                  <span className="field-label">Nome do lugar</span>
                  <input
                    className="text-input"
                    value={placeDraft.placeName}
                    onChange={(e) =>
                      setPlaceDraft({ ...placeDraft, placeName: e.target.value })
                    }
                  />
                </label>
                <label className="field-group" style={{ flex: 1 }}>
                  <span className="field-label">NPC encontrado lá</span>
                  <input
                    className="text-input"
                    value={placeDraft.npcName}
                    onChange={(e) =>
                      setPlaceDraft({ ...placeDraft, npcName: e.target.value })
                    }
                  />
                </label>
                <label className="field-group" style={{ flex: 0.7 }}>
                  <span className="field-label">Papel do NPC</span>
                  <input
                    className="text-input"
                    value={placeDraft.npcRole}
                    onChange={(e) =>
                      setPlaceDraft({ ...placeDraft, npcRole: e.target.value })
                    }
                  />
                </label>
              </div>

              <label className="field-group">
                <span className="field-label">Clima e atmosfera</span>
                <textarea
                  className="textarea-input"
                  rows={2}
                  value={placeDraft.climate}
                  onChange={(e) => setPlaceDraft({ ...placeDraft, climate: e.target.value })}
                />
              </label>

              <label className="field-group">
                <span className="field-label">Segredo / Gancho</span>
                <textarea
                  className="textarea-input"
                  rows={2}
                  value={placeDraft.secret}
                  onChange={(e) => setPlaceDraft({ ...placeDraft, secret: e.target.value })}
                />
              </label>

              <label className="field-group">
                <span className="field-label">Sobre o NPC</span>
                <textarea
                  className="textarea-input"
                  rows={2}
                  value={placeDraft.npcSummary}
                  onChange={(e) =>
                    setPlaceDraft({ ...placeDraft, npcSummary: e.target.value })
                  }
                />
              </label>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="primary-button"
                  disabled={saving}
                  onClick={() => void handleSaveImprovPlace()}
                >
                  <Check size={15} /> {saving ? "Salvando..." : "Salvar lugar e NPC no mundo"}
                </button>
              </div>
            </div>
          ) : rawText ? (
            <div className="ai-improv-result-card">
              <span className="field-label">Sugestão da IA</span>
              <pre className="ai-suggestion-pre">{rawText}</pre>
            </div>
          ) : null}
        </div>

        <div className="modal-actions modal-actions-sticky">
          <button type="button" className="ghost-button" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
