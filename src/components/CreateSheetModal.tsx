import { useState, type FormEvent } from "react";
import { ScrollText, Trash2, X } from "lucide-react";
import type { CreateSheetInput } from "../../shared/repository";
import { BUILTIN_DND5E_TEMPLATE_ID, type SheetRole, type SheetTemplate } from "../../shared/sheets";
import type { WorldEntity } from "../types";

interface CreateSheetModalProps {
  templates: SheetTemplate[];
  characters: WorldEntity[];
  onClose: () => void;
  onCreate: (input: CreateSheetInput) => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
}

export function CreateSheetModal({
  templates,
  characters,
  onClose,
  onCreate,
  onDeleteTemplate,
}: CreateSheetModalProps) {
  const [name, setName] = useState("");
  const [role, setRole] = useState<SheetRole>("jogador");
  const [templateId, setTemplateId] = useState<string>(
    templates.find((t) => t.id === BUILTIN_DND5E_TEMPLATE_ID)?.id ?? templates[0]?.id ?? ""
  );
  const [linkMode, setLinkMode] = useState<"create" | "existing" | "none">("create");
  const [existingEntityId, setExistingEntityId] = useState<string>(characters[0]?.id ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Dê um nome para a ficha do personagem.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        name: trimmed,
        role,
        templateId,
        entityId: linkMode === "existing" ? existingEntityId || null : null,
        createLinkedEntity: linkMode === "create",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar ficha.");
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
        aria-labelledby="create-sheet-title"
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ScrollText size={20} className="accent-icon" />
            <h2 id="create-sheet-title">Nova ficha de personagem</h2>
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
                <label className="field-label" htmlFor="sheet-name-input">
                  Nome do personagem
                </label>
                <input
                  id="sheet-name-input"
                  type="text"
                  className="field-input"
                  placeholder="Ex.: Lyra Cinzas, Thorin..."
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoFocus
                />
              </div>

              <div className="field-group">
                <span className="field-label">Tipo</span>
                <div className="marker-mode-switch" style={{ marginBottom: 0 }}>
                  <button
                    type="button"
                    className={`kind-option ${role === "jogador" ? "is-active" : ""}`}
                    onClick={() => setRole("jogador")}
                  >
                    Jogador
                  </button>
                  <button
                    type="button"
                    className={`kind-option ${role === "npc" ? "is-active" : ""}`}
                    onClick={() => setRole("npc")}
                  >
                    NPC
                  </button>
                </div>
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">Escolha o modelo (template)</span>
              <div className="sheet-templates-list">
                {templates.map((tpl) => {
                  const isActive = tpl.id === templateId;
                  return (
                    <div
                      key={tpl.id}
                      className={`sheet-template-option ${isActive ? "is-active" : ""}`}
                      onClick={() => setTemplateId(tpl.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setTemplateId(tpl.id);
                        }
                      }}
                    >
                      <div className="sheet-template-top">
                        <strong>{tpl.name}</strong>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span className="sheet-system-pill">{tpl.systemName}</span>
                          {!tpl.isBuiltIn ? (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: "2px 5px" }}
                              title="Apagar template salvo"
                              onClick={(event) => {
                                event.stopPropagation();
                                void onDeleteTemplate(tpl.id);
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          ) : null}
                        </div>
                      </div>
                      {tpl.description ? (
                        <p className="sheet-template-desc">{tpl.description}</p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">Ligação com os personagens do mundo</span>
              <div className="sheet-link-options">
                <button
                  type="button"
                  className={`kind-option ${linkMode === "create" ? "is-active" : ""}`}
                  onClick={() => setLinkMode("create")}
                >
                  Criar no mundo também
                </button>
                {characters.length > 0 ? (
                  <button
                    type="button"
                    className={`kind-option ${linkMode === "existing" ? "is-active" : ""}`}
                    onClick={() => setLinkMode("existing")}
                  >
                    Ligar a existente ({characters.length})
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`kind-option ${linkMode === "none" ? "is-active" : ""}`}
                  onClick={() => setLinkMode("none")}
                >
                  Só a ficha por enquanto
                </button>
              </div>

              {linkMode === "existing" && characters.length > 0 ? (
                <select
                  className="field-input"
                  style={{ marginTop: 8 }}
                  value={existingEntityId}
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setExistingEntityId(nextId);
                    const picked = characters.find((c) => c.id === nextId);
                    if (picked && !name.trim()) {
                      setName(picked.name);
                    }
                  }}
                >
                  {characters.map((char) => (
                    <option key={char.id} value={char.id}>
                      {char.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
          </div>

          <div className="modal-actions modal-actions-sticky">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Criando..." : "Criar ficha"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
