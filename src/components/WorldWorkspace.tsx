import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ArrowLeft, Check, Compass, Cpu, Database, Download, FolderSync, ImagePlus, Layers, Sparkles } from "lucide-react";
import {
  COVER_PRESETS,
  WORLD_KIND_LABELS,
  WORLD_TAB_GROUPS,
  WORLD_TABS,
  type CoverPreset,
  type UpdateWorldInput,
  type WorldKind,
  type WorldSummary,
  type WorldTabGroupId,
  type WorldTabId,
} from "../types";
import { AiConfigModal } from "./AiConfigModal";
import { AiImprovModal } from "./AiImprovModal";
import { AtlasLogo } from "./AtlasLogo";
import { BackupAndExportModal } from "./BackupAndExportModal";
import { compressCoverImage } from "./CreateWorldModal";
import { DiceRollerPanel } from "./DiceRollerPanel";
import { DiaryTab } from "./DiaryTab";
import { EntitiesDirectory } from "./EntitiesDirectory";
import { EntityCollectionTab } from "./EntityCollectionTab";
import { EscaletaTab } from "./EscaletaTab";
import { FloatingQuickCapture } from "./FloatingQuickCapture";
import { GmScreenTab } from "./GmScreenTab";
import { GraphTab } from "./GraphTab";
import { ItemsTab } from "./ItemsTab";
import { MapTab } from "./MapTab";
import { RadarTab } from "./RadarTab";
import { SessionsTab } from "./SessionsTab";
import { SheetsTab } from "./SheetsTab";
import { ThemeSlider } from "./ThemeSlider";
import { TimelineTab } from "./TimelineTab";
import { WritingTab } from "./WritingTab";
import type { ThemeStep } from "../theme";

interface WorldWorkspaceProps {
  world: WorldSummary;
  themeLevel: ThemeStep;
  onThemeChange: (next: ThemeStep) => void;
  onBack: () => void;
  onUpdate: (id: string, input: UpdateWorldInput) => Promise<WorldSummary>;
  onActiveTabChange?: (tab: string) => void;
  onWorldRestored?: (world: WorldSummary) => Promise<void> | void;
}

type ActiveTab = "visao_geral" | WorldTabId;

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "Agora";
  }
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const LAST_TAB_STORAGE_PREFIX = "atlas_last_tab_v1_";

function resolveInitialTabForWorld(w: WorldSummary): ActiveTab {
  if (w.kind === "livro" || w.kind === "teatro") {
    return w.enabledTabs.includes("escrita") ? "escrita" : "visao_geral";
  }

  // World Building (rpg): lembra última aba usada; na primeira vez abre em Locais e mapas
  try {
    const rawSaved = localStorage.getItem(`${LAST_TAB_STORAGE_PREFIX}${w.id}`);
    const saved = (
      rawSaved === "mapa" ? "locais_mapa" : rawSaved === "capitulos" ? "estrutura" : rawSaved
    ) as ActiveTab | null;
    if (saved && (saved === "visao_geral" || w.enabledTabs.includes(saved))) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }

  if (w.enabledTabs.includes("locais_mapa")) return "locais_mapa";
  return "visao_geral";
}

export function WorldWorkspace({
  world,
  themeLevel,
  onThemeChange,
  onBack,
  onUpdate,
  onActiveTabChange,
  onWorldRestored,
}: WorldWorkspaceProps) {
  const [name, setName] = useState(world.name);
  const [tagline, setTagline] = useState(world.tagline);
  const [kind, setKind] = useState<WorldKind>(world.kind);
  const [coverPreset, setCoverPreset] = useState<CoverPreset>(world.coverPreset);
  const [coverImage, setCoverImage] = useState<string | null>(world.coverImage);
  const [enabledTabs, setEnabledTabs] = useState<WorldTabId[]>(world.enabledTabs);
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => resolveInitialTabForWorld(world));
  const [entityCount, setEntityCount] = useState<number>(world.entityCount);
  const [captureRefreshToken, setCaptureRefreshToken] = useState(0);
  const [selectedWritingDocId, setSelectedWritingDocId] = useState<string | null>(null);
  const [backupModalMode, setBackupModalMode] = useState<"export" | "backup" | null>(null);
  const [showAiImprovModal, setShowAiImprovModal] = useState(false);
  const [showAiConfigModal, setShowAiConfigModal] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [draggedTabId, setDraggedTabId] = useState<WorldTabId | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<WorldTabId | null>(null);

  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    setName(world.name);
    setTagline(world.tagline);
    setKind(world.kind);
    setCoverPreset(world.coverPreset);
    setCoverImage(world.coverImage);
    setEnabledTabs(world.enabledTabs);
    setEntityCount(world.entityCount);
    setActiveTab(resolveInitialTabForWorld(world));
  }, [world.id]);

  useEffect(() => {
    onActiveTabChange?.(activeTab);
    if (world.kind === "rpg") {
      try {
        localStorage.setItem(`${LAST_TAB_STORAGE_PREFIX}${world.id}`, activeTab);
      } catch {
        // ignore storage errors
      }
    }
  }, [activeTab, onActiveTabChange, world.id, world.kind]);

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

  function toggleTabGroup(groupId: WorldTabGroupId) {
    const groupTabs = WORLD_TABS.filter((t) => t.group === groupId).map((t) => t.id);
    const allEnabled = groupTabs.every((id) => enabledTabs.includes(id));
    let nextTabs: WorldTabId[];
    if (allEnabled) {
      nextTabs = enabledTabs.filter((id) => !groupTabs.includes(id));
      if (activeTab !== "visao_geral" && groupTabs.includes(activeTab)) {
        setActiveTab("visao_geral");
      }
    } else {
      nextTabs = [...enabledTabs];
      for (const id of groupTabs) {
        if (!nextTabs.includes(id)) nextTabs.push(id);
      }
    }
    setEnabledTabs(nextTabs);
    void savePatch({ enabledTabs: nextTabs });
  }

  function handleReorderTab(fromTabId: WorldTabId, toTabId: WorldTabId) {
    setDraggedTabId(null);
    setDragOverTabId(null);
    if (fromTabId === toTabId) return;
    const fromDef = WORLD_TABS.find((t) => t.id === fromTabId);
    const toDef = WORLD_TABS.find((t) => t.id === toTabId);
    if (!fromDef || !toDef || fromDef.group !== toDef.group) return;
    const fromIdx = enabledTabs.indexOf(fromTabId);
    const toIdx = enabledTabs.indexOf(toTabId);
    if (fromIdx < 0 || toIdx < 0) return;
    const nextTabs = [...enabledTabs];
    const [moved] = nextTabs.splice(fromIdx, 1);
    nextTabs.splice(toIdx, 0, moved);
    setEnabledTabs(nextTabs);
    void savePatch({ enabledTabs: nextTabs });
  }

  const tabDefById = new Map(WORLD_TABS.map((t) => [t.id, t]));
  const groupedVisibleTabs = WORLD_TAB_GROUPS.map((group) => ({
    group,
    tabs: enabledTabs
      .map((id) => tabDefById.get(id))
      .filter((tab): tab is NonNullable<typeof tab> => Boolean(tab && tab.group === group.id)),
  })).filter((entry) => entry.tabs.length > 0);

  const selectedFutureTab = WORLD_TABS.find((tab) => tab.id === activeTab);
  const activePreset = COVER_PRESETS[coverPreset] ?? COVER_PRESETS.atlas;

  return (
    <div className="workspace-shell">
      <header className="workspace-header">
        <div className="workspace-header-inner">
          <div className="workspace-title-row">
            <div className="workspace-title-left">
              <button type="button" className="btn btn-secondary" onClick={onBack}>
                <ArrowLeft size={16} /> Todos os projetos
              </button>
              <AtlasLogo size={26} />
              <input
                type="text"
                className="workspace-name-input"
                value={name}
                aria-label="Nome do projeto"
                onChange={(event) => handleNameChange(event.target.value)}
              />
            </div>

            <div className="workspace-title-right">
              <ThemeSlider value={themeLevel} onChange={onThemeChange} />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowAiImprovModal(true)}
                title="Gerar lugar, NPC ou ideia coerente com o mundo usando IA"
              >
                <Sparkles size={15} /> IA
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowAiConfigModal(true)}
                title="Configurar provedor e chave da IA"
              >
                <Cpu size={15} />
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setBackupModalMode("backup")}
                title="Configurar pasta e fazer backup automático"
              >
                <FolderSync size={15} /> Backup
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setBackupModalMode("export")}
                title="Baixar mundo em Markdown, Texto, JSON ou SQLite"
              >
                <Download size={15} /> Exportar
              </button>
              <div className={`save-indicator ${saveState === "saving" ? "is-saving" : ""}`}>
                <Check size={14} />
                {saveState === "saving"
                  ? "Salvando..."
                  : saveState === "error"
                    ? "Erro ao salvar"
                    : "Salvo automaticamente"}
              </div>
            </div>
          </div>

          <nav className="workspace-tabs" aria-label="Abas do projeto">
            <button
              type="button"
              className={`workspace-tab workspace-tab-overview ${activeTab === "visao_geral" ? "is-active" : ""}`}
              onClick={() => setActiveTab("visao_geral")}
            >
              Visão geral
            </button>
            {groupedVisibleTabs.map(({ group, tabs }) => (
              <div key={group.id} className="workspace-tab-group" data-group={group.id}>
                <span className="workspace-tab-group-label">{group.label}</span>
                <div className="workspace-tab-group-items">
                  {tabs.map((tab) => {
                    const draggedDef = draggedTabId ? tabDefById.get(draggedTabId) : null;
                    const canDropHere = Boolean(
                      draggedDef && draggedDef.id !== tab.id && draggedDef.group === tab.group
                    );
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        draggable
                        onDragStart={() => setDraggedTabId(tab.id)}
                        onDragOver={(e) => {
                          if (canDropHere) {
                            e.preventDefault();
                            if (dragOverTabId !== tab.id) setDragOverTabId(tab.id);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverTabId === tab.id) setDragOverTabId(null);
                        }}
                        onDrop={() => {
                          if (draggedTabId) handleReorderTab(draggedTabId, tab.id);
                        }}
                        onDragEnd={() => {
                          setDraggedTabId(null);
                          setDragOverTabId(null);
                        }}
                        className={`workspace-tab ${activeTab === tab.id ? "is-active" : ""} ${
                          draggedTabId === tab.id ? "is-dragging" : ""
                        } ${dragOverTabId === tab.id && canDropHere ? "is-drag-over" : ""}`}
                        onClick={() => setActiveTab(tab.id)}
                        title={`${tab.label} — arraste para reordenar no grupo ${group.label}`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>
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
                <h3>Sobre este projeto</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", marginTop: 0 }}>
                  Tudo o que você editar aqui é salvo na hora no banco SQLite deste projeto.
                </p>

                <div className="field-group">
                  <label className="field-label" htmlFor="workspace-tagline">
                    Resumo em poucas palavras
                  </label>
                  <textarea
                    id="workspace-tagline"
                    className="field-textarea"
                    rows={3}
                    placeholder="Escreva uma frase sobre o clima, o conflito ou a ideia central..."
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
                        alt="Capa do projeto"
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
                  <p className="resolution-hint">
                    Recomendado para capa: <strong>900×450 px</strong> (formato horizontal, PNG ou JPG).
                  </p>
                </div>
              </section>

              <section className="panel-card">
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <Database size={20} className="accent-icon" />
                  <h3 style={{ margin: 0 }}>Registro e segurança</h3>
                </div>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.6 }}>
                  Cada projeto do Atlas é salvo em um arquivo SQLite próprio, identificado por um código
                  único universal (UUID) que nunca muda — já preparado para sincronizar no futuro.
                </p>

                <div className="info-box">
                  <div style={{ wordBreak: "break-all" }}>
                    <span style={{ color: "var(--text-muted)" }}>Identificador único (UUID): </span>
                    <code>{world.id}</code>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Criado em: </span>
                    <strong>{formatDateTime(world.createdAt)}</strong>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Última alteração: </span>
                    <strong>{formatDateTime(world.updatedAt)}</strong>
                  </div>
                  <div>
                    <span style={{ color: "var(--text-muted)" }}>Entidades registradas: </span>
                    <strong>{entityCount}</strong>
                  </div>
                </div>

                <div className="stage-callout">
                  <strong className="accent-link-text">Fase 1 concluída (Etapas 1 a 13):</strong>{" "}
                  todas as ferramentas do Atlas estão ativas — incluindo{" "}
                  <strong>IA de imagem</strong> com estilo visual do projeto,{" "}
                  <strong>importação do Google Docs</strong> e{" "}
                  <strong>aplicativo de desktop</strong> próprio. Pronto para criar mundos,
                  peças de teatro e livros!
                </div>
              </section>
            </div>

            <section className="panel-card" style={{ marginTop: 22 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Layers size={20} className="accent-icon" />
                <h3 style={{ margin: 0 }}>Abas ativas neste projeto</h3>
              </div>
              <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", margin: "8px 0 0" }}>
                Ligue ou desligue grupos inteiros de uma vez, ou escolha aba por aba. Para mudar a
                ordem na barra superior, arraste as abas dentro do grupo.
              </p>

              <div className="tabs-groups-list">
                {WORLD_TAB_GROUPS.map((group) => {
                  const groupTabs = WORLD_TABS.filter((t) => t.group === group.id);
                  const activeInGroupCount = groupTabs.filter((t) =>
                    enabledTabs.includes(t.id)
                  ).length;
                  const allGroupEnabled = activeInGroupCount === groupTabs.length;
                  return (
                    <div key={group.id} className="tabs-group-card">
                      <button
                        type="button"
                        className={`tabs-group-header ${allGroupEnabled ? "is-all-enabled" : ""}`}
                        onClick={() => toggleTabGroup(group.id)}
                      >
                        <div className="tabs-group-header-left">
                          <input
                            type="checkbox"
                            checked={allGroupEnabled}
                            ref={(el) => {
                              if (el) {
                                el.indeterminate =
                                  activeInGroupCount > 0 && activeInGroupCount < groupTabs.length;
                              }
                            }}
                            readOnly
                            className="tab-checkbox"
                          />
                          <div>
                            <strong>{group.label}</strong>
                            <span className="tabs-group-desc">{group.description}</span>
                          </div>
                        </div>
                        <span className="tabs-group-count">
                          {activeInGroupCount}/{groupTabs.length} ativas
                        </span>
                      </button>

                      <div className="tabs-toggle-grid">
                        {groupTabs.map((tab) => {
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
                                className="tab-checkbox"
                              />
                              <div>
                                <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{tab.label}</div>
                                <div
                                  style={{
                                    fontSize: "0.78rem",
                                    color: "var(--text-muted)",
                                    marginTop: 3,
                                  }}
                                >
                                  {tab.description}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <EntitiesDirectory worldId={world.id} onEntitiesCountChange={setEntityCount} />
          </>
        ) : activeTab === "locais_mapa" || activeTab === "cenarios" ? (
          <MapTab worldId={world.id} onEntitiesCountChange={setEntityCount} />
        ) : activeTab === "casas" ? (
          <EntityCollectionTab
            worldId={world.id}
            entityType="casa"
            onEntitiesCountChange={setEntityCount}
          />
        ) : activeTab === "personagens" ? (
          <EntityCollectionTab
            worldId={world.id}
            entityType="personagem"
            onEntitiesCountChange={setEntityCount}
          />
        ) : activeTab === "fichas" ? (
          <SheetsTab worldId={world.id} onEntitiesCountChange={setEntityCount} />
        ) : activeTab === "escudo" ? (
          <GmScreenTab worldId={world.id} onEntitiesCountChange={setEntityCount} />
        ) : activeTab === "radar" ? (
          <RadarTab
            worldId={world.id}
            worldKind={world.kind}
            onEntitiesCountChange={setEntityCount}
            onNavigateTab={(tabId) => setActiveTab(tabId)}
          />
        ) : activeTab === "sessoes" || activeTab === "notas" ? (
          <SessionsTab
            worldId={world.id}
            worldKind={world.kind}
            captureRefreshToken={captureRefreshToken}
            onEntitiesCountChange={setEntityCount}
            onOpenDiaryTab={
              enabledTabs.includes("diario") ? () => setActiveTab("diario") : undefined
            }
          />
        ) : activeTab === "diario" ? (
          <DiaryTab
            worldId={world.id}
            worldKind={world.kind}
            onEntitiesCountChange={setEntityCount}
          />
        ) : activeTab === "grafo" ? (
          <GraphTab
            worldId={world.id}
            worldKind={world.kind}
            onEntitiesCountChange={setEntityCount}
            onNavigateTab={(tabId) => setActiveTab(tabId)}
          />
        ) : activeTab === "escrita" ? (
          <WritingTab
            worldId={world.id}
            worldKind={world.kind}
            mode="editor"
            initialDocId={selectedWritingDocId}
            onEntitiesCountChange={setEntityCount}
          />
        ) : activeTab === "estrutura" ? (
          <WritingTab
            worldId={world.id}
            worldKind={world.kind}
            mode="structure"
            onOpenDocInEditor={(docId) => {
              setSelectedWritingDocId(docId);
              setActiveTab("escrita");
            }}
            onEntitiesCountChange={setEntityCount}
          />
        ) : activeTab === "itens" ? (
          <ItemsTab
            worldId={world.id}
            onEntitiesCountChange={setEntityCount}
          />
        ) : activeTab === "props" ? (
          <ItemsTab
            worldId={world.id}
            title="Props (objetos de cena)"
            subtitle="Objetos de cena e adereços da peça (usa os mesmos dados de Itens)."
            searchPlaceholder="Buscar prop ou cena..."
            createButtonLabel="Novo prop"
            emptyTitle="Nenhum prop registrado ainda"
            emptySubtitle="Cadastre objetos de cena, adereços e peças de figurino ligados ao elenco e cenários."
            emptyButtonLabel="Criar primeiro prop"
            onEntitiesCountChange={setEntityCount}
          />
        ) : activeTab === "escaleta" ? (
          <EscaletaTab worldId={world.id} />
        ) : activeTab === "linha_do_tempo" ? (
          <TimelineTab
            worldId={world.id}
            worldKind={world.kind}
            onEntitiesCountChange={setEntityCount}
          />
        ) : activeTab === "dados" ? (
          <section className="panel-card">
            <div style={{ marginBottom: 18 }}>
              <h2 style={{ margin: "0 0 6px", fontSize: "1.35rem" }}>Rolador de dados</h2>
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.92rem" }}>
                Role qualquer dado comum ou personalizado, use vantagem/desvantagem ou digite expressões
                como <code>2d8+3</code> e <code>4d6 menor 3</code>.
              </p>
            </div>
            <DiceRollerPanel />
          </section>
        ) : (
          <section
            className="panel-card"
            style={{ maxWidth: 640, margin: "24px auto", textAlign: "center", padding: 36 }}
          >
            <div className="empty-state-icon">
              {selectedFutureTab?.id === "locais_mapa" ? <Compass size={28} /> : <Sparkles size={28} />}
            </div>
            <h2 style={{ margin: "0 0 10px" }}>{selectedFutureTab?.label}</h2>
            <p style={{ color: "var(--text-secondary)", lineHeight: 1.6, margin: "0 0 22px" }}>
              {selectedFutureTab?.description}
              <br />
              <br />
              Esta aba será construída na <strong>Etapa {selectedFutureTab?.stage}</strong> do plano,
              usando esta mesma base SQLite do projeto <strong>{world.name}</strong>.
            </p>
            <button type="button" className="btn btn-primary" onClick={() => setActiveTab("visao_geral")}>
              Voltar para Visão geral
            </button>
          </section>
        )}
      </main>

      <FloatingQuickCapture
        worldId={world.id}
        hidden={activeTab === "sessoes" || activeTab === "notas"}
        onCaptureCreated={() => setCaptureRefreshToken((n) => n + 1)}
      />

      {backupModalMode && (
        <BackupAndExportModal
          world={world}
          initialMode={backupModalMode}
          onClose={() => setBackupModalMode(null)}
          onWorldRestored={async (restored) => {
            setBackupModalMode(null);
            await onWorldRestored?.(restored);
          }}
        />
      )}

      {showAiImprovModal && (
        <AiImprovModal
          worldId={world.id}
          onClose={() => setShowAiImprovModal(false)}
          onOpenAiConfig={() => {
            setShowAiImprovModal(false);
            setShowAiConfigModal(true);
          }}
          onSavedImprov={() => {
            setEntityCount((n) => n + 2);
          }}
        />
      )}

      {showAiConfigModal && <AiConfigModal onClose={() => setShowAiConfigModal(false)} />}
    </div>
  );
}
