import { useEffect, useState, type FormEvent } from "react";
import { Check, Cpu, Image as ImageIcon, KeyRound, Trash2, X } from "lucide-react";
import { getAiConfig, updateAiConfig } from "../api/worlds";
import {
  AI_IMAGE_PROVIDER_LABELS,
  AI_PROVIDER_LABELS,
  DEFAULT_IMAGE_MODELS_BY_PROVIDER,
  DEFAULT_IMAGE_URLS_BY_PROVIDER,
  DEFAULT_MODELS_BY_PROVIDER,
  DEFAULT_URLS_BY_PROVIDER,
  type AiConfigView,
  type AiImageProviderKind,
  type AiProviderKind,
} from "../../shared/ai";

interface AiConfigModalProps {
  onClose: () => void;
}

const PROVIDERS: AiProviderKind[] = ["ollama", "claude", "gemini", "openai", "custom_openai"];
const IMAGE_PROVIDERS: AiImageProviderKind[] = ["openai", "gemini", "custom_openai"];

export function AiConfigModal({ onClose }: AiConfigModalProps) {
  const [config, setConfig] = useState<AiConfigView | null>(null);
  const [sectionTab, setSectionTab] = useState<"text" | "image">("text");
  const [provider, setProvider] = useState<AiProviderKind>("ollama");
  const [model, setModel] = useState("llama3.2");
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:11434");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [imageProvider, setImageProvider] = useState<AiImageProviderKind>("openai");
  const [imageModel, setImageModel] = useState("gpt-image-1");
  const [imageBaseUrl, setImageBaseUrl] = useState("https://api.openai.com/v1");
  const [imageApiKeyInput, setImageApiKeyInput] = useState("");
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
        setImageProvider(cfg.imageProvider);
        setImageModel(cfg.imageModel);
        setImageBaseUrl(cfg.imageBaseUrl);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erro ao carregar configuração da IA.");
      }
    })();
  }, []);

  function handleProviderChange(nextProvider: AiProviderKind) {
    setProvider(nextProvider);
    setModel(DEFAULT_MODELS_BY_PROVIDER[nextProvider]);
    setBaseUrl(DEFAULT_URLS_BY_PROVIDER[nextProvider]);
    if (nextProvider !== config?.provider) {
      setApiKeyInput("");
    }
    setError(null);
  }

  function handleImageProviderChange(nextProvider: AiImageProviderKind) {
    setImageProvider(nextProvider);
    setImageModel(DEFAULT_IMAGE_MODELS_BY_PROVIDER[nextProvider]);
    setImageBaseUrl(DEFAULT_IMAGE_URLS_BY_PROVIDER[nextProvider]);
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
        imageProvider,
        imageModel,
        imageBaseUrl,
        ...(imageApiKeyInput.trim() ? { imageApiKey: imageApiKeyInput.trim() } : {}),
      });
      setConfig(updated);
      setApiKeyInput("");
      setImageApiKeyInput("");
      if (
        (provider === "claude" || provider === "gemini" || provider === "openai") &&
        !updated.hasApiKey
      ) {
        setNotice(null);
        setError(`Falta a chave de API do provedor ${AI_PROVIDER_LABELS[provider]}. Cole a chave acima e clique em Salvar.`);
      } else {
        setNotice("Configuração de IA salva com segurança.");
        window.setTimeout(() => setNotice(null), 2600);
      }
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
      setNotice("Chave de texto removida.");
    } finally {
      setSaving(false);
    }
  }

  async function handleClearImageKey() {
    try {
      setSaving(true);
      const updated = await updateAiConfig({ clearImageApiKey: true });
      setConfig(updated);
      setImageApiKeyInput("");
      setNotice("Chave de imagem removida.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-panel is-fixed-shell modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-sticky">
          <div>
            <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Configurar IA (Texto e Imagem)</h2>
            <p className="field-help" style={{ marginTop: 4 }}>
              Escolha provedores trocáveis na nuvem ou localmente no seu computador.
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

            <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              <button
                type="button"
                className={`gm-tag-pill ${sectionTab === "text" ? "is-active" : ""}`}
                onClick={() => setSectionTab("text")}
              >
                <Cpu size={13} /> IA de Texto
              </button>
              <button
                type="button"
                className={`gm-tag-pill ${sectionTab === "image" ? "is-active" : ""}`}
                onClick={() => setSectionTab("image")}
              >
                <ImageIcon size={13} /> IA de Imagem
              </button>
            </div>

            {sectionTab === "text" ? (
              <>
                <div className="field-group">
                  <span className="field-label">Provedor de IA de texto</span>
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
                      Chave de API{" "}
                      {config?.hasApiKey && config.provider === provider
                        ? `(salva: ${config.apiKeyMasked})`
                        : "(não configurada)"}
                    </span>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        type="password"
                        className="text-input"
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder={
                          config?.hasApiKey && config.provider === provider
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
              </>
            ) : (
              <>
                <div className="field-group">
                  <span className="field-label">Provedor de IA de imagem</span>
                  <div className="ai-provider-grid">
                    {IMAGE_PROVIDERS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`kind-option ${imageProvider === p ? "is-active" : ""}`}
                        onClick={() => handleImageProviderChange(p)}
                      >
                        <ImageIcon size={14} /> {AI_IMAGE_PROVIDER_LABELS[p]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="gm-modal-row-3" style={{ marginTop: 12 }}>
                  <label className="field-group" style={{ flex: 1 }}>
                    <span className="field-label">Modelo de imagem</span>
                    <input
                      className="text-input"
                      value={imageModel}
                      onChange={(e) => setImageModel(e.target.value)}
                      placeholder={DEFAULT_IMAGE_MODELS_BY_PROVIDER[imageProvider]}
                    />
                  </label>

                  <label className="field-group" style={{ flex: 1.4 }}>
                    <span className="field-label">Endereço da API (URL)</span>
                    <input
                      className="text-input"
                      value={imageBaseUrl}
                      onChange={(e) => setImageBaseUrl(e.target.value)}
                      placeholder={DEFAULT_IMAGE_URLS_BY_PROVIDER[imageProvider]}
                    />
                  </label>
                </div>

                <div className="field-group" style={{ marginTop: 12 }}>
                  <span className="field-label">
                    <KeyRound size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                    Chave de API para imagem{" "}
                    {config?.hasImageApiKey ? `(ativa: ${config.imageApiKeyMasked})` : "(não configurada)"}
                  </span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      type="password"
                      className="text-input"
                      value={imageApiKeyInput}
                      onChange={(e) => setImageApiKeyInput(e.target.value)}
                      placeholder={
                        config?.hasImageApiKey
                          ? "Deixe em branco para manter a chave atual (ou digite outra)..."
                          : "Cole sua chave de API (ou use a mesma de texto se for o mesmo provedor)..."
                      }
                    />
                    {config?.hasImageApiKey && (
                      <button
                        type="button"
                        className="ghost-button"
                        onClick={() => void handleClearImageKey()}
                        title="Remover chave própria de imagem"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <small className="field-help" style={{ marginTop: 6 }}>
                    Dica: se você escolher o mesmo provedor usado na IA de Texto (ex.: Gemini ou
                    OpenAI), a chave de texto já é reaproveitada automaticamente.
                  </small>
                </div>
              </>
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
