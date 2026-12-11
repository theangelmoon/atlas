import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ArrowLeft, Check, Compass, Database, ImagePlus, Layers, Sparkles } from "lucide-react";
import {
  COVER_PRESETS,
  WORLD_KIND_LABELS,
  WORLD_TABS,
  type CoverPreset,
  type UpdateWorldInput,
  type WorldKind,
  type WorldSummary,
  type WorldTabId,
} from "../types";
import { compressCoverImage } from "./CreateWorldModal";

interface WorldWorkspaceProps {
  world: WorldSummary;
  onBack: () => void;
  onUpdate: (id: string, input: UpdateWorldInput) => Promise<WorldSummary>;
}

type ActiveTab = "visao_geral" | WorldTabId;

export function WorldWorkspace({ world, onBack, onUpdate }: WorldWorkspaceProps) {
  const [name, setName] = useState(world.name);
  const [tagline, setTagline] = useState(world.tagline);
  const [kind, setKind] = useState<WorldKind>(world.kind);
  const [coverPreset, setCoverPreset] = useState<CoverPreset>(world.coverPreset);
  const [coverImage, setCoverImage] = useState<string | null>(world.coverImage);
  const [enabledTabs, setEnabledTabs] = useState<WorldTabId[]>(world.enabledTabs);
  const [activeTab, setActiveTab] = useState<ActiveTab>("visao_geral");
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    setName(world.name);
    setTagline(world.tagline);
    setKind(world.kind);
    setCoverPreset(world.coverPreset);
    setCoverImage(world.coverImage);
    setEnabledTabs(world.enabledTabs);
  }, [world.id]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  async function savePatch(patch: UpdateWorldInput) {
    setSaveState("saving");
    setErrorMessage(null);
    try {
      await onUpdate(world.id, patch);
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      setErrorMessage(err instanceof Error ? err.message : "Erro ao salvar alterações.");
    }
  }

  function scheduleTextSave(nextName: string, nextTagline: string) {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }

    const trimmedName = nextName.trim();
    if (!trimmedName) {
      return;
    }

    debounceRef.current = window.setTimeout(() => {
      void savePatch({
        name: trimmedName,
        tagline: nextTagline,
      });
    }, 450);
  }

  function handleNameChange(next: string) {
    setName(next);
    scheduleTextSave(next, tagline);
  }

  function handleTaglineChange(next: string) {
    setTagline(next);
    scheduleTextSave(name, next);
  }

  function handleKindChange(nextKind: WorldKind) {
    setKind(nextKind);
    void savePatch({ kind: nextKind });
  }

  function handlePresetChange(nextPreset: CoverPreset) {
    setCoverPreset(nextPreset);
    setCoverImage(null);
    void savePatch({ coverPreset: nextPreset, coverImage: null });
  }

  async function handleCoverUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressCoverImage(file);
      setCoverImage(compressed);
      await savePatch({ coverImage: compressed });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Não foi possível carregar a capa.");
    }
  }

  function toggleTab(tabId: WorldTabId) {
    const exists = enabledTabs.includes(tabId);
    const nextTabs = exists ? enabledTabs.filter((id) => id !== tabId) : [...enabledTabs, tabId];
    setEnabledTabs(nextTabs);
    if (exists && activeTab === tabId) {
      setActiveTab("visao_geral");
    }
    void savePatch({ enabledTabs: nextTabs });
  }

  const visibleTabs = WORLD_TABS.filter((tab) => enabledTabs.includes(tab.id));
  const selectedFutureTab = WORLD_TABS.find((tab) => tab.id === activeTab);
  const activePreset = COVER_PRESETS[coverPreset] ?? COVER_PRESETS.cartografia;

  return (
    <div className="workspace-shell">
      <header className="workspace-header">
        <div className="workspace-header-inner">
          <div className="workspace-title-row">
            <div className="workspace-title-left">
              <button type="button" className="btn btn-secondary" onClick={onBack}>
                <ArrowLeft size={16} /> Todos os mundos
              </button>
              <input
                type="text"
                className="workspace-name-input"
                value={name}
                aria-label="Nome do mundo"
                onChange={(event) => handleNameChange(event.target.value)}
              />
            </div>

            <div className={`save-indicator ${saveState === "saving" ? "is-saving" : ""}`}>
              <Check size={14} />
              {saveState === "saving"
                ? "Salvando no arquivo..."
                : saveState === "error"
                  ? "Erro ao salvar"
                  : "Salvo automaticamente"}
            </div>
          </div>

          <nav className="workspace-tabs" aria-label="Abas do mundo">
            <button
              type="button"
              className={`workspace-tab ${activeTab === "visao_geral" ? "is-active" : ""}`}
              onClick={() => setActiveTab("visao_geral")}
            >
              Visão geral
            </button>
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`workspace-tab ${activeTab === tab.id ? "is-active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="workspace-main">
        {errorMessage ? <div className="error-banner">{errorMessage}</div> : null}

        {activeTab === "visao_geral" ? (
          <>
            <div className="workspace-grid">
              <section className="panel-card">
                <h3>Sobre este mundo</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginTop: 0 }}>
                  Tudo o que você editar aqui é salvo na hora dentro do arquivo deste mundo.
                </p>

                <div className="field-group">
                  <label className="field-label" htmlFor="workspace-tagline">
                    Resumo em poucas palavras
                  </label>
                  <textarea
                    id="workspace-tagline"
                    className="field-textarea"
                    rows={3}
                    placeholder="Escreva uma frase sobre o clima, o conflito ou a ideia central desse mundo..."
                    value={tagline}
                    onChange={(event) => handleTaglineChange(event.target.value)}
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
                        onClick={() => handleKindChange(item)}
                      >
                        {WORLD_KIND_LABELS[item]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field-group" style={{ marginBottom: 0 }}>
                  <span className="field-label">Capa na tela inicial</span>
                  <div
                    style={{
                      height: 84,
                      borderRadius: 12,
                      background: activePreset.gradient,
                      position: "relative",
                      overflow: "hidden",
                      marginBottom: 10,
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    {coverImage ? (
                      <img
                        src={coverImage}
                        alt="Capa do mundo"
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : null}
                  </div>
                  <div className="cover-swatches">
                    {(Object.keys(COVER_PRESETS) as CoverPreset[]).map((presetKey) => (
                      <button
                        key={presetKey}
                        type="button"
                        title={COVER_PRESETS[presetKey].label}
                        className={`cover-swatch ${
                          coverPreset === presetKey && !coverImage ? "is-active" : ""
                        }`}
                        style={{ background: COVER_PRESETS[presetKey].gradient }}
                        onClick={() => handlePresetChange(presetKey)}
                      />
                    ))}
                  </div>

                  <div style={{ marginTop: 10, display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <label
                      className="btn btn-secondary"
                      style={{ fontSize: "0.84rem", padding: "8px 12px" }}
                    >
                      <ImagePlus size={15} />
                      {coverImage ? "Trocar imagem" : "Enviar imagem de capa"}
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={handleCoverUpload}
                      />
                    </label>
                    {coverImage ? (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ fontSize: "0.84rem" }}
                        onClick={() => {
                          setCoverImage(null);
                          void savePatch({ coverImage: null });
                        }}
                      >
                        Usar cor da capa
                      </button>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="panel-card">
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <Database size={20} color="#d9a441" />
                  <h3 style={{ margin: 0 }}>Arquivo e segurança</h3>
                </div>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                  Cada mundo do Atlas é um arquivo SQLite independente no seu computador. Se você fechar o
                  navegador agora e abrir depois, tudo continuará aqui.
                </p>

                <div
                  style={{
                    background: "var(--bg-canvas)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: 10,
                    padding: 14,
                    fontSize: "0.85rem",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Arquivo: </span>
                    <strong>{world.fileName}</strong>
                  </div>
                  <div style={{ wordBreak: "break-all" }}>
                    <span style={{ color: "var(--text-muted)" }}>Pasta: </span>
                    <code>{world.filePath}</code>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Entidades registradas: </span>
                    <strong>{world.entityCount}</strong>
                    <span style={{ color: "var(--text-muted)" }}> (mapas, casas e NPCs chegam nas próximas etapas)</span>
                  </div>
                </div>

                <div
                  style={{
                    marginTop: 16,
                    padding: 14,
                    borderRadius: 10,
                    background: "rgba(217, 164, 65, 0.08)",
                    border: "1px solid var(--border-strong)",
                    fontSize: "0.86rem",
                    color: "var(--text-secondary)",
                    lineHeight: 1.55,
                  }}
                >
                  <strong style={{ color: "var(--accent-gold)" }}>Etapa 1 concluída:</strong> você já
                  consegue criar mundos, abrir, editar o título/resumo com salvamento automático em SQLite e
                  apagar com segurança. Na <strong>Etapa 2</strong>, a aba <strong>Mapa</strong> ganha vida!
                </div>
              </section>
            </div>

            <section className="panel-card" style={{ marginTop: 22 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Layers size={20} color="#d9a441" />
                <h3 style={{ margin: 0 }}>Abas ativas neste mundo</h3>
              </div>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", margin: "8px 0 0" }}>
                Escolha quais abas fazem sentido para este projeto. Todas compartilharão os mesmos dados do
                mundo.
              </p>

              <div className="tabs-toggle-grid">
                {WORLD_TABS.map((tab) => {
                  const isEnabled = enabledTabs.includes(tab.id);
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      className={`tab-toggle-item ${isEnabled ? "is-enabled" : ""}`}
                      onClick={() => toggleTab(tab.id)}
                    >
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        readOnly
                        style={{ marginTop: 3, accentColor: "#d9a441" }}
                      />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{tab.label}</div>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 3 }}>
                          Etapa {tab.stage}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        ) : (
          <section className="panel-card" style={{ maxWidth: 640, margin: "24px auto", textAlign: "center", padding: 36 }}>
            <div className="empty-state-icon">
              {selectedFutureTab?.id === "mapa" ? <Compass size={28} /> : <Sparkles size={28} />}
            </div>
            <h2 style={{ margin: "0 0 10px" }}>{selectedFutureTab?.label}</h2>
            <p style={{ color: "var(--text-secondary)", lineHeight: 1.6, margin: "0 0 22px" }}>
              {selectedFutureTab?.description}
              <br />
              <br />
              Esta aba será construída na <strong>Etapa {selectedFutureTab?.stage}</strong> do plano, usando
              este mesmo arquivo SQLite do mundo <strong>{world.name}</strong>.
            </p>
            <button type="button" className="btn btn-primary" onClick={() => setActiveTab("visao_geral")}>
              Voltar para Visão geral
            </button>
          </section>
        )}
      </main>
    </div>
  );
}
