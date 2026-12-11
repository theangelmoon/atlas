import express from "express";
import fs from "node:fs";
import path from "node:path";
import { WorldStore } from "./worldStore.js";

const PORT = Number(process.env.PORT || 5173);
const isProduction = process.env.NODE_ENV === "production";

export async function createAtlasServer(worldsDir?: string) {
  const app = express();
  const store = new WorldStore(worldsDir);

  app.use(express.json({ limit: "5mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/worlds", (_req, res) => {
    try {
      res.json({
        worlds: store.listWorlds(),
        folderPath: store.worldsDir,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Erro ao listar mundos.",
      });
    }
  });

  app.get("/api/worlds/:id", (req, res) => {
    try {
      const world = store.getWorld(req.params.id);
      if (!world) {
        res.status(404).json({ error: "Mundo não encontrado." });
        return;
      }
      res.json(world);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao abrir mundo.",
      });
    }
  });

  app.post("/api/worlds", (req, res) => {
    try {
      const created = store.createWorld(req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao criar mundo.",
      });
    }
  });

  app.patch("/api/worlds/:id", (req, res) => {
    try {
      const updated = store.updateWorld(req.params.id, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Mundo não encontrado." });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar mundo.",
      });
    }
  });

  app.delete("/api/worlds/:id", (req, res) => {
    try {
      const deleted = store.deleteWorld(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "Mundo não encontrado." });
        return;
      }
      res.json(deleted);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar mundo.",
      });
    }
  });

  app.post("/api/worlds/:id/restore", (req, res) => {
    try {
      const restored = store.restoreWorld(req.params.id);
      if (!restored) {
        res.status(404).json({ error: "Mundo não encontrado na lixeira." });
        return;
      }
      res.json(restored);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao restaurar mundo.",
      });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  return app;
}

const isDirectRun =
  process.argv[1] &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url));

if (isDirectRun) {
  const app = await createAtlasServer();
  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Atlas rodando em http://localhost:${PORT}`);
  });
}
