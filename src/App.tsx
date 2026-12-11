import { useEffect, useState } from "react";
import { Compass, FolderOpen, Plus, RotateCcw } from "lucide-react";
import {
  createWorld,
  deleteWorld,
  getWorld,
  listWorlds,
  restoreWorld,
  updateWorld,
} from "./api/worlds";
import { CreateWorldModal } from "./components/CreateWorldModal";
import { DeleteWorldModal } from "./components/DeleteWorldModal";
import { WorldCard } from "./components/WorldCard";
import { WorldWorkspace } from "./components/WorldWorkspace";
import type { CreateWorldInput, UpdateWorldInput, WorldSummary } from "./types";

function readWorldIdFromHash(): string | null {
  const match = window.location.hash.match(/^#\/mundo\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function App() {
  const [worlds, setWorlds] = useState<WorldSummary[]>([]);
  const [folderPath, setFolderPath] = useState<string>("");
  const [selectedWorldId, setSelectedWorldId] = useState<string | null>(() => readWorldIdFromHash());
  const [activeWorld, setActiveWorld] = useState<WorldSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [worldToDelete, setWorldToDelete] = useState<WorldSummary | null>(null);
  const [undoDelete, setUndoDelete] = useState<{ id: string; name: string } | null>(null);

  async function refreshWorlds() {
    const data = await listWorlds();
    setWorlds(data.worlds);
    setFolderPath(data.folderPath);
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
        setFolderPath(data.folderPath);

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
          setError(err instanceof Error ? err.message : "Não foi possível carregar os mundos.");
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
      setError(err instanceof Error ? err.message : "Não foi possível abrir esse mundo.");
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
      setError(err instanceof Error ? err.message : "Não foi possível apagar o mundo.");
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
      setError(err instanceof Error ? err.message : "Não foi possível restaurar o mundo.");
    }
  }

  if (activeWorld) {
    return (
      <WorldWorkspace
        world={activeWorld}
        onBack={closeWorld}
        onUpdate={handleUpdateWorld}
      />
    );
  }

  return (
    <div className="atlas-container">
      <header className="atlas-topbar">
        <div className="atlas-brand">
          <div className="atlas-logo-badge">
            <Compass size={24} />
          </div>
          <div>
            <h1>Atlas</h1>
            <p>Seus mundos de campanha e teatro, salvos direto no computador.</p>
          </div>
        </div>

        <button type="button" className="btn btn-primary" onClick={() => setIsCreateOpen(true)}>
          <Plus size={18} /> Novo mundo
        </button>
      </header>

      {error ? <div className="error-banner">{error}</div> : null}

      {loading ? (
        <div className="empty-state">
          <p style={{ margin: 0 }}>Abrindo seus mundos...</p>
        </div>
      ) : worlds.length === 0 ? (
        <section className="empty-state">
          <div className="empty-state-icon">
            <Compass size={30} />
          </div>
          <h2>Nenhum mundo criado ainda</h2>
          <p>
            Crie seu primeiro mundo em poucos segundos. Basta dar um nome — cada mundo vira um arquivo
            SQLite próprio no seu computador, pronto para você explorar.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => setIsCreateOpen(true)}>
            <Plus size={18} /> Criar meu primeiro mundo
          </button>
        </section>
      ) : (
        <section className="worlds-grid" aria-label="Lista de mundos">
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

      {folderPath ? (
        <div className="storage-banner">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <FolderOpen size={16} color="#d9a441" />
            <span>Seus mundos são salvos automaticamente na pasta:</span>
          </div>
          <code>{folderPath}</code>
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

      {undoDelete ? (
        <div className="toast-bar" role="status">
          <span>
            Mundo <strong>{undoDelete.name}</strong> movido para a lixeira.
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
  );
}
