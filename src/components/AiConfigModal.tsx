import { useEffect, useState, type FormEvent } from "react";
import { Check, Cpu, KeyRound, Trash2, X } from "lucide-react";
import { getAiConfig, updateAiConfig } from "../api/worlds";
import {
  AI_PROVIDER_LABELS,
  DEFAULT_MODELS_BY_PROVIDER,
  DEFAULT_URLS_BY_PROVIDER,
  type AiConfigView,
  type AiProviderKind,
} from "../../shared/ai";

interface AiConfigModalProps {
  onClose: () => void;
}

const PROVIDERS: AiProviderKind[] = ["ollama", "gemini", "openai", "custom_openai"];

export function AiConfigModal({ onClose }: AiConfigModalProps) {
  const [config, setConfig] = useState<AiConfigView | null>(null);
  const [provider, setProvider] = useState<AiProviderKind>("ollama");
  const [model, setModel] = useState("llama3.2");
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:11434");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const cfg = await getAiConfig();
        setConfig(cfg);
        setProvider(cfg.provider);
        setModel(cfg.model);
        setBaseUrl(cfg.baseUrl);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao carregar configuração da IA.");
      }
    })();
  }, []);

  function handleProviderChange(nextProvider: AiProviderKind) {
    setProvider(nextProvider);
    setModel(DEFAULT_MODELS_BY_PROVIDER[nextProvider]);
    setBaseUrl(DEFAULT_URLS_BY_PROVIDER[nextProvider]);
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    try {
      setSaving(true);
      setError(null);
      const updated = await updateAiConfig({
        provider,
        model,
        baseUrl,
        ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
      });
      setConfig(updated);
      setApiKeyInput("");
      setNotice("Configuração de IA salva com segurança.");
      window.setTimeout(() => setNotice(null), 2600);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar configuração.");
    } finally {
      setSaving(false);
    }
  }

  async function handleClearKey() {
    try {
      setSaving(true);
      const updated = await updateAiConfig({ clearApiKey: true });
      setConfig(updated);
      setApiKeyInput("");
      setNotice("Chave removida.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-panel is-fixed-shell modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-sticky">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Configurar IA de texto</h2>
            <p className="field-help" style={{ marginTop: 4 }}>
              Escolha um provedor na nuvem (Gemini, ChatGPT) ou um modelo local grátis no seu
              computador via Ollama.
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} className="modal-form-shell">
          <div className="modal-body-scroll">
            {error && <div className="error-banner" style={{ marginBottom: 12 }}>{error}</div>}
            {notice && (
              <div className="inline-saved-badge" style={{ marginBottom: 12 }}>
                <Check size={14} /> {notice}
              </div>
            )}

            <div className="field-group">
              <span className="field-label">Provedor de IA</span>
              <div className="ai-provider-grid">
                {PROVIDERS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`kind-option ${provider === p ? "is-active" : ""}`}
                    onClick={() => handleProviderChange(p)}
                  >
                    <Cpu size={14} /> {AI_PROVIDER_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>

            <div className="gm-modal-row-3" style={{ marginTop: 12 }}>
              <label className="field-group" style={{ flex: 1 }}>
                <span className="field-label">Nome do modelo</span>
                <input
                  className="text-input"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={DEFAULT_MODELS_BY_PROVIDER[provider]}
                />
              </label>

              <label className="field-group" style={{ flex: 1.4 }}>
                <span className="field-label">Endereço da API (URL)</span>
                <input
                  className="text-input"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder={DEFAULT_URLS_BY_PROVIDER[provider]}
                />
              </label>
            </div>

            {provider !== "ollama" ? (
              <div className="field-group" style={{ marginTop: 12 }}>
                <span className="field-label">
                  <KeyRound size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                  Chave de API {config?.hasApiKey ? `(salva: ${config.apiKeyMasked})` : "(não configurada)"}
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="password"
                    className="text-input"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={
                      config?.hasApiKey
                        ? "Digite uma nova chave para substituir ou deixe em branco..."
                        : "Cole sua chave de API aqui..."
                    }
                  />
                  {config?.hasApiKey && (
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => void handleClearKey()}
                      title="Remover chave salva"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
                <small className="field-help" style={{ marginTop: 6 }}>
                  Sua chave fica salva apenas neste computador (nunca vai nos arquivos de mundo nem
                  para o GitHub).
                </small>
              </div>
            ) : (
              <p className="field-help" style={{ marginTop: 12 }}>
                <strong>Ollama:</strong> não precisa de chave de API nem internet! Basta ter o
                Ollama instalado e rodando no computador (ex.: modelo <code>llama3.2</code> ou{" "}
                <code>qwen2.5</code>).
              </p>
            )}
          </div>

          <div className="modal-actions modal-actions-sticky">
            <button type="button" className="ghost-button" onClick={onClose}>
              Fechar
            </button>
            <button type="submit" className="primary-button" disabled={saving}>
              {saving ? "Salvando..." : "Salvar configuração de IA"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
