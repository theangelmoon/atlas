import { useEffect, useState } from "react";
import { Cpu, FolderOpen, FolderSync, Plus, RotateCcw } from "lucide-react";
import {
  createWorld,
  deleteWorld,
  getWorld,
  listWorlds,
  restoreWorld,
  updateWorld,
} from "./api/worlds";
import { AiConfigModal } from "./components/AiConfigModal";
import { AtlasLogo } from "./components/AtlasLogo";
import { BackupAndExportModal } from "./components/BackupAndExportModal";
import { CreateWorldModal } from "./components/CreateWorldModal";
import { DeleteWorldModal } from "./components/DeleteWorldModal";
import { FloatingDiceRoller } from "./components/FloatingDiceRoller";
import { ThemeSlider } from "./components/ThemeSlider";
import { WorldCard } from "./components/WorldCard";
import { WorldWorkspace } from "./components/WorldWorkspace";
import { DiceProvider } from "./context/DiceContext";
import { applyThemeLevel, loadSavedThemeLevel, saveThemeLevel, type ThemeStep } from "./theme";
import type { CreateWorldInput, UpdateWorldInput, WorldSummary } from "./types";

function readWorldIdFromHash(): string | null {
  const match = window.location.hash.match(/^#\/mundo\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function App() {
  const [worlds, setWorlds] = useState<WorldSummary[]>([]);
  const [storageFolder, setStorageFolder] = useState<string>("");
  const [selectedWorldId, setSelectedWorldId] = useState<string | null>(() => readWorldIdFromHash());
  const [activeWorld, setActiveWorld] = useState<WorldSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [worldToDelete, setWorldToDelete] = useState<WorldSummary | null>(null);
  const [undoDelete, setUndoDelete] = useState<{ id: string; name: string } | null>(null);
  const [themeLevel, setThemeLevel] = useState<ThemeStep>(() => loadSavedThemeLevel());
  const [activeWorldTab, setActiveWorldTab] = useState<string>("visao_geral");
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [isAiConfigOpen, setIsAiConfigOpen] = useState(false);

  useEffect(() => {
    applyThemeLevel(themeLevel);
    saveThemeLevel(themeLevel);
  }, [themeLevel]);

  async function refreshWorlds() {
    const data = await listWorlds();
    setWorlds(data.worlds);
    setStorageFolder(data.storageInfo.folderPath);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadInitial() {
      setLoading(true);
      setError(null);
      try {
        const data = await listWorlds();
        if (cancelled) return;
        setWorlds(data.worlds);
        setStorageFolder(data.storageInfo.folderPath);

        if (selectedWorldId) {
          try {
            const opened = await getWorld(selectedWorldId);
            if (!cancelled) {
              setActiveWorld(opened);
            }
          } catch {
            if (!cancelled) {
              window.location.hash = "";
              setSelectedWorldId(null);
            }
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Não foi possível carregar os projetos.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleHashChange() {
      const nextId = readWorldIdFromHash();
      setSelectedWorldId(nextId);
      if (!nextId) {
        setActiveWorld(null);
      } else {
        void openWorld(nextId);
      }
    }

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  async function openWorld(id: string) {
    setError(null);
    try {
      const world = await getWorld(id);
      setActiveWorld(world);
      setSelectedWorldId(id);
      window.location.hash = `#/mundo/${encodeURIComponent(id)}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível abrir esse projeto.");
    }
  }

  function closeWorld() {
    setActiveWorld(null);
    setSelectedWorldId(null);
    window.location.hash = "";
    void refreshWorlds();
  }

  async function handleCreateWorld(input: CreateWorldInput) {
    const created = await createWorld(input);
    setIsCreateOpen(false);
    await refreshWorlds();
    setActiveWorld(created);
    setSelectedWorldId(created.id);
    window.location.hash = `#/mundo/${encodeURIComponent(created.id)}`;
  }

  async function handleUpdateWorld(id: string, input: UpdateWorldInput): Promise<WorldSummary> {
    const updated = await updateWorld(id, input);
    setActiveWorld(updated);
    setWorlds((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    return updated;
  }

  async function handleConfirmDelete(world: WorldSummary) {
    setError(null);
    try {
      const result = await deleteWorld(world.id);
      setWorldToDelete(null);
      setUndoDelete({ id: result.deletedId, name: result.name });
      await refreshWorlds();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível apagar o projeto.");
    }
  }

  async function handleUndoDelete() {
    if (!undoDelete) return;
    setError(null);
    try {
      await restoreWorld(undoDelete.id);
      setUndoDelete(null);
      await refreshWorlds();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível restaurar o projeto.");
    }
  }

  return (
    <DiceProvider>
      {activeWorld ? (
        <WorldWorkspace
          world={activeWorld}
          themeLevel={themeLevel}
          onThemeChange={setThemeLevel}
          onBack={closeWorld}
          onUpdate={handleUpdateWorld}
          onActiveTabChange={setActiveWorldTab}
          onWorldRestored={async (restored) => {
            setActiveWorld(restored);
            await refreshWorlds();
          }}
        />
      ) : (
        <div className="atlas-container">
          <header className="atlas-topbar">
            <div className="atlas-brand">
              <AtlasLogo size={48} />
              <div>
                <h1>Atlas</h1>
                <p>Seus projetos de world building, peças e livros salvos no computador.</p>
              </div>
            </div>

            <div className="atlas-topbar-actions">
              <ThemeSlider value={themeLevel} onChange={setThemeLevel} />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsAiConfigOpen(true)}
              >
                <Cpu size={17} /> Configurar IA
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsBackupModalOpen(true)}
              >
                <FolderSync size={17} /> Backup
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setIsCreateOpen(true)}>
                <Plus size={18} /> Novo projeto
              </button>
            </div>
          </header>

          {error ? <div className="error-banner">{error}</div> : null}

          {loading ? (
            <div className="empty-state">
              <p style={{ margin: 0 }}>Abrindo seus projetos...</p>
            </div>
          ) : worlds.length === 0 ? (
            <section className="empty-state">
              <div style={{ margin: "0 auto 18px", width: "fit-content" }}>
                <AtlasLogo size={64} />
              </div>
              <h2>Nenhum projeto criado ainda</h2>
              <p>
                Crie seu primeiro universo em poucos segundos. Escolha se é um projeto de World
                Building, uma peça de teatro ou um livro — cada projeto vira um arquivo SQLite
                próprio no seu computador.
              </p>
              <button type="button" className="btn btn-primary" onClick={() => setIsCreateOpen(true)}>
                <Plus size={18} /> Criar meu primeiro projeto
              </button>
            </section>
          ) : (
            <section className="worlds-grid" aria-label="Lista de projetos">
              {worlds.map((world) => (
                <WorldCard
                  key={world.id}
                  world={world}
                  onOpen={(id) => void openWorld(id)}
                  onRequestDelete={setWorldToDelete}
                />
              ))}
            </section>
          )}

          {storageFolder ? (
            <div className="storage-banner">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <FolderOpen size={16} className="accent-icon" />
                <span>Seus projetos são salvos automaticamente em SQLite na pasta:</span>
              </div>
              <code>{storageFolder}</code>
            </div>
          ) : null}

          {isCreateOpen ? (
            <CreateWorldModal
              onClose={() => setIsCreateOpen(false)}
              onCreate={handleCreateWorld}
            />
          ) : null}

          {worldToDelete ? (
            <DeleteWorldModal
              world={worldToDelete}
              onClose={() => setWorldToDelete(null)}
              onConfirm={handleConfirmDelete}
            />
          ) : null}

          {isBackupModalOpen ? (
            <BackupAndExportModal
              initialMode="backup"
              onClose={() => setIsBackupModalOpen(false)}
              onWorldRestored={async () => {
                await refreshWorlds();
              }}
            />
          ) : null}

          {isAiConfigOpen ? <AiConfigModal onClose={() => setIsAiConfigOpen(false)} /> : null}

          {undoDelete ? (
            <div className="toast-bar" role="status">
              <span>
                Projeto <strong>{undoDelete.name}</strong> movido para a lixeira.
              </span>
              <button type="button" className="btn btn-secondary" onClick={handleUndoDelete}>
                <RotateCcw size={15} /> Desfazer
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setUndoDelete(null)}
                aria-label="Fechar aviso"
              >
                Fechar
              </button>
            </div>
          ) : null}
        </div>
      )}

      <FloatingDiceRoller hidden={Boolean(activeWorld && activeWorldTab === "dados")} />
    </DiceProvider>
  );
}
