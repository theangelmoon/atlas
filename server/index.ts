import express from "express";
import fs from "node:fs";
import path from "node:path";
import type { WorldRepository } from "../shared/repository.js";
import { SqliteWorldRepository } from "./worldStore.js";

const PORT = Number(process.env.PORT || 5173);
const isProduction = process.env.NODE_ENV === "production";

export interface AtlasServerOptions {
  isProduction?: boolean;
  distDir?: string;
}

export async function createAtlasServer(
  repositoryOrDir?: WorldRepository | string,
  options?: AtlasServerOptions
) {
  const app = express();
  const repo: WorldRepository =
    typeof repositoryOrDir === "string" || repositoryOrDir === undefined
      ? new SqliteWorldRepository(repositoryOrDir)
      : repositoryOrDir;

  app.use(express.json({ limit: "25mb" }));

  type WorldLiveScope =
    | "gm_screen"
    | "sheets"
    | "entities"
    | "relations"
    | "maps"
    | "sessions"
    | "world";

  const worldEventListeners = new Map<string, Set<(chunk: string) => void>>();

  function emitWorldChange(
    worldId: string,
    scope: WorldLiveScope,
    req?: express.Request
  ): void {
    const listeners = worldEventListeners.get(worldId);
    if (!listeners || listeners.size === 0) return;
    const rawClientId = req?.header("x-atlas-client-id");
    const sourceClientId =
      typeof rawClientId === "string" && rawClientId.trim() ? rawClientId.trim() : null;
    const payload = JSON.stringify({
      scope,
      worldId,
      sourceClientId,
      at: new Date().toISOString(),
    });
    const chunk = `event: world-change\ndata: ${payload}\n\n`;
    for (const send of Array.from(listeners)) {
      try {
        send(chunk);
      } catch {
        listeners.delete(send);
      }
    }
  }

  app.get("/api/worlds/:id/events", (req, res) => {
    const worldId = req.params.id;
    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let listeners = worldEventListeners.get(worldId);
    if (!listeners) {
      listeners = new Set();
      worldEventListeners.set(worldId, listeners);
    }

    const send = (chunk: string) => {
      if (!res.writableEnded) {
        res.write(chunk);
      }
    };
    listeners.add(send);
    send(`event: ready\ndata: ${JSON.stringify({ ok: true, worldId })}\n\n`);

    const keepAlive = setInterval(() => {
      send(`: ping\n\n`);
    }, 25_000);
    keepAlive.unref();

    req.on("close", () => {
      clearInterval(keepAlive);
      listeners?.delete(send);
      if (listeners && listeners.size === 0) {
        worldEventListeners.delete(worldId);
      }
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/api/worlds", async (_req, res) => {
    try {
      const [worlds, storageInfo] = await Promise.all([
        repo.listWorlds(),
        repo.getStorageInfo(),
      ]);
      res.json({ worlds, storageInfo });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Erro ao listar projetos.",
      });
    }
  });

  app.get("/api/worlds/:id", async (req, res) => {
    try {
      const world = await repo.getWorld(req.params.id);
      if (!world) {
        res.status(404).json({ error: "Projeto não encontrado." });
        return;
      }
      res.json(world);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao abrir projeto.",
      });
    }
  });

  app.post("/api/worlds", async (req, res) => {
    try {
      const created = await repo.createWorld(req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao criar projeto.",
      });
    }
  });

  app.patch("/api/worlds/:id", async (req, res) => {
    try {
      const updated = await repo.updateWorld(req.params.id, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Projeto não encontrado." });
        return;
      }
      emitWorldChange(req.params.id, "world", req);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar projeto.",
      });
    }
  });

  app.delete("/api/worlds/:id", async (req, res) => {
    try {
      const deleted = await repo.deleteWorld(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "Projeto não encontrado." });
        return;
      }
      res.json(deleted);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar projeto.",
      });
    }
  });

  app.post("/api/worlds/:id/restore", async (req, res) => {
    try {
      const restored = await repo.restoreWorld(req.params.id);
      if (!restored) {
        res.status(404).json({ error: "Projeto não encontrado na lixeira." });
        return;
      }
      res.json(restored);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao restaurar projeto.",
      });
    }
  });

  // Assets
  app.get("/api/worlds/:id/assets/:assetId", async (req, res) => {
    try {
      const asset = await repo.getAsset(req.params.id, req.params.assetId);
      if (!asset) {
        res.status(404).json({ error: "Imagem não encontrada." });
        return;
      }
      res.setHeader("Content-Type", asset.mimeType);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.send(asset.data);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar imagem.",
      });
    }
  });

  // Shared entities
  app.get("/api/worlds/:id/entities", async (req, res) => {
    try {
      const entities = await repo.listEntities(req.params.id);
      res.json({ entities });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao listar entidades.",
      });
    }
  });

  app.post("/api/worlds/:id/entities", async (req, res) => {
    try {
      const created = await repo.createEntity(req.params.id, req.body ?? {});
      emitWorldChange(req.params.id, "entities", req);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao criar entidade.",
      });
    }
  });

  app.patch("/api/worlds/:id/entities/:entityId", async (req, res) => {
    try {
      const updated = await repo.updateEntity(req.params.id, req.params.entityId, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Entidade não encontrada." });
        return;
      }
      emitWorldChange(req.params.id, "entities", req);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao atualizar entidade.",
      });
    }
  });

  app.delete("/api/worlds/:id/entities/:entityId", async (req, res) => {
    try {
      const snapshot = await repo.deleteEntity(req.params.id, req.params.entityId);
      if (!snapshot) {
        res.status(404).json({ error: "Entidade não encontrada." });
        return;
      }
      emitWorldChange(req.params.id, "entities", req);
      res.json({ deleted: true, snapshot });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar entidade.",
      });
    }
  });

  app.post("/api/worlds/:id/entities/restore", async (req, res) => {
    try {
      const restored = await repo.restoreEntity(req.params.id, req.body);
      emitWorldChange(req.params.id, "entities", req);
      res.status(201).json(restored);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao restaurar entidade.",
      });
    }
  });

  // Relations
  app.get("/api/worlds/:id/relations", async (req, res) => {
    try {
      const relations = await repo.listRelations(req.params.id);
      res.json({ relations });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao listar relações.",
      });
    }
  });

  app.post("/api/worlds/:id/relations", async (req, res) => {
    try {
      const created = await repo.createRelation(req.params.id, req.body ?? {});
      emitWorldChange(req.params.id, "relations", req);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao criar relação.",
      });
    }
  });

  app.delete("/api/worlds/:id/relations/:relationId", async (req, res) => {
    try {
      const ok = await repo.deleteRelation(req.params.id, req.params.relationId);
      if (!ok) {
        res.status(404).json({ error: "Relação não encontrada." });
        return;
      }
      emitWorldChange(req.params.id, "relations", req);
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar relação.",
      });
    }
  });

  // Maps & markers
  app.get("/api/worlds/:id/maps", async (req, res) => {
    try {
      const maps = await repo.listMaps(req.params.id);
      res.json({ maps });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar mapas.",
      });
    }
  });

  app.post("/api/worlds/:id/maps", async (req, res) => {
    try {
      const created = await repo.createMap(req.params.id, req.body ?? {});
      emitWorldChange(req.params.id, "maps", req);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao importar mapa.",
      });
    }
  });

  app.patch("/api/worlds/:id/maps/:mapId", async (req, res) => {
    try {
      const updated = await repo.updateMap(req.params.id, req.params.mapId, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Mapa não encontrado." });
        return;
      }
      emitWorldChange(req.params.id, "maps", req);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao atualizar mapa.",
      });
    }
  });

  app.delete("/api/worlds/:id/maps/:mapId", async (req, res) => {
    try {
      const ok = await repo.deleteMap(req.params.id, req.params.mapId);
      if (!ok) {
        res.status(404).json({ error: "Mapa não encontrado." });
        return;
      }
      emitWorldChange(req.params.id, "maps", req);
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar mapa.",
      });
    }
  });

  app.post("/api/worlds/:id/maps/:mapId/markers", async (req, res) => {
    try {
      const created = await repo.createMarker(req.params.id, req.params.mapId, req.body ?? {});
      emitWorldChange(req.params.id, "maps", req);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao criar marcador.",
      });
    }
  });

  app.patch("/api/worlds/:id/markers/:markerId", async (req, res) => {
    try {
      const updated = await repo.updateMarker(req.params.id, req.params.markerId, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Marcador não encontrado." });
        return;
      }
      emitWorldChange(req.params.id, "maps", req);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao atualizar marcador.",
      });
    }
  });

  app.delete("/api/worlds/:id/markers/:markerId", async (req, res) => {
    try {
      const ok = await repo.deleteMarker(req.params.id, req.params.markerId);
      if (!ok) {
        res.status(404).json({ error: "Marcador não encontrado." });
        return;
      }
      emitWorldChange(req.params.id, "maps", req);
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar marcador.",
      });
    }
  });

  // Character sheets & templates
  app.get("/api/worlds/:id/sheets", async (req, res) => {
    try {
      const sheets = await repo.listSheets(req.params.id);
      res.json({ sheets });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao listar fichas.",
      });
    }
  });

  app.get("/api/worlds/:id/sheets/:sheetId", async (req, res) => {
    try {
      const sheet = await repo.getSheet(req.params.id, req.params.sheetId);
      if (!sheet) {
        res.status(404).json({ error: "Ficha não encontrada." });
        return;
      }
      res.json(sheet);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar ficha.",
      });
    }
  });

  app.post("/api/worlds/:id/sheets", async (req, res) => {
    try {
      const created = await repo.createSheet(req.params.id, req.body ?? {});
      emitWorldChange(req.params.id, "sheets", req);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao criar ficha.",
      });
    }
  });

  app.patch("/api/worlds/:id/sheets/:sheetId", async (req, res) => {
    try {
      const updated = await repo.updateSheet(req.params.id, req.params.sheetId, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Ficha não encontrada." });
        return;
      }
      emitWorldChange(req.params.id, "sheets", req);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar ficha.",
      });
    }
  });

  app.delete("/api/worlds/:id/sheets/:sheetId", async (req, res) => {
    try {
      const snapshot = await repo.deleteSheet(req.params.id, req.params.sheetId);
      if (!snapshot) {
        res.status(404).json({ error: "Ficha não encontrada." });
        return;
      }
      emitWorldChange(req.params.id, "sheets", req);
      res.json({ deleted: true, snapshot });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar ficha.",
      });
    }
  });

  app.post("/api/worlds/:id/sheets/restore", async (req, res) => {
    try {
      const restored = await repo.restoreSheet(req.params.id, req.body);
      emitWorldChange(req.params.id, "sheets", req);
      res.status(201).json(restored);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao restaurar ficha.",
      });
    }
  });

  app.get("/api/worlds/:id/sheet-templates", async (req, res) => {
    try {
      const templates = await repo.listSheetTemplates(req.params.id);
      res.json({ templates });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao listar templates.",
      });
    }
  });

  app.post("/api/worlds/:id/sheet-templates", async (req, res) => {
    try {
      const created = await repo.createSheetTemplate(req.params.id, req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar template.",
      });
    }
  });

  app.delete("/api/worlds/:id/sheet-templates/:templateId", async (req, res) => {
    try {
      const ok = await repo.deleteSheetTemplate(req.params.id, req.params.templateId);
      if (!ok) {
        res.status(404).json({ error: "Template não encontrado." });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar template.",
      });
    }
  });

  // Escudo do Mestre (GM Screen)
  app.get("/api/worlds/:id/gm-screen", async (req, res) => {
    try {
      const state = await repo.getGmScreenState(req.params.id);
      res.json(state);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar Escudo do Mestre.",
      });
    }
  });

  app.patch("/api/worlds/:id/gm-screen", async (req, res) => {
    try {
      const updated = await repo.updateGmScreenState(req.params.id, req.body ?? {});
      emitWorldChange(req.params.id, "gm_screen", req);
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar Escudo do Mestre.",
      });
    }
  });

  app.get("/api/worlds/:id/quick-creature-templates", async (req, res) => {
    try {
      const templates = await repo.listQuickCreatureTemplates(req.params.id);
      res.json({ templates });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao listar modelos rápidos.",
      });
    }
  });

  app.post("/api/worlds/:id/quick-creature-templates", async (req, res) => {
    try {
      const created = await repo.createQuickCreatureTemplate(req.params.id, req.body ?? {});
      emitWorldChange(req.params.id, "gm_screen", req);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar modelo rápido.",
      });
    }
  });

  app.delete("/api/worlds/:id/quick-creature-templates/:templateId", async (req, res) => {
    try {
      const ok = await repo.deleteQuickCreatureTemplate(req.params.id, req.params.templateId);
      if (!ok) {
        res.status(404).json({ error: "Modelo rápido não encontrado." });
        return;
      }
      emitWorldChange(req.params.id, "gm_screen", req);
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar modelo rápido.",
      });
    }
  });

  app.post("/api/worlds/:id/gm-screen/promote-creature", async (req, res) => {
    try {
      const result = await repo.promoteQuickCreatureToEntity(req.params.id, req.body ?? {});
      emitWorldChange(req.params.id, "gm_screen", req);
      emitWorldChange(req.params.id, "entities", req);
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar criatura no mundo.",
      });
    }
  });

  // Radar de profundidade
  app.get("/api/worlds/:id/radar", async (req, res) => {
    try {
      const report = await repo.getRadarReport(req.params.id);
      res.json(report);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao analisar o Radar do mundo.",
      });
    }
  });

  app.post("/api/worlds/:id/radar/dismiss", async (req, res) => {
    try {
      const alertKey = String(req.body?.alertKey ?? "");
      const report = await repo.dismissRadarAlert(req.params.id, alertKey);
      res.json(report);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao descartar alerta do Radar.",
      });
    }
  });

  app.post("/api/worlds/:id/radar/restore", async (req, res) => {
    try {
      const alertKey = String(req.body?.alertKey ?? "");
      const report = await repo.restoreRadarAlert(req.params.id, alertKey);
      res.json(report);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao restaurar alerta do Radar.",
      });
    }
  });

  // Sessões e Captura rápida
  app.get("/api/worlds/:id/sessions", async (req, res) => {
    try {
      const sessions = await repo.listSessions(req.params.id);
      res.json({ sessions });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao listar sessões.",
      });
    }
  });

  app.post("/api/worlds/:id/sessions", async (req, res) => {
    try {
      const created = await repo.createSession(req.params.id, req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao criar sessão.",
      });
    }
  });

  app.patch("/api/worlds/:id/sessions/:sessionId", async (req, res) => {
    try {
      const updated = await repo.updateSession(req.params.id, req.params.sessionId, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Sessão não encontrada." });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao atualizar sessão.",
      });
    }
  });

  app.delete("/api/worlds/:id/sessions/:sessionId", async (req, res) => {
    try {
      const snapshot = await repo.deleteSession(req.params.id, req.params.sessionId);
      if (!snapshot) {
        res.status(404).json({ error: "Sessão não encontrada." });
        return;
      }
      res.json({ deleted: true, snapshot });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar sessão.",
      });
    }
  });

  app.post("/api/worlds/:id/sessions/restore", async (req, res) => {
    try {
      const restored = await repo.restoreSession(req.params.id, req.body);
      res.status(201).json(restored);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao restaurar sessão.",
      });
    }
  });

  app.post("/api/worlds/:id/sessions/apply-proposals", async (req, res) => {
    try {
      const sessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId : null;
      const proposals = Array.isArray(req.body?.proposals) ? req.body.proposals : [];
      const result = await repo.applySessionProposals(req.params.id, sessionId, proposals);
      emitWorldChange(req.params.id, "entities", req);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao aplicar alterações no mundo.",
      });
    }
  });

  app.get("/api/worlds/:id/quick-captures", async (req, res) => {
    try {
      const captures = await repo.listQuickCaptures(req.params.id);
      res.json({ captures });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar capturas rápidas.",
      });
    }
  });

  app.post("/api/worlds/:id/quick-captures", async (req, res) => {
    try {
      const created = await repo.createQuickCapture(req.params.id, req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar captura rápida.",
      });
    }
  });

  app.patch("/api/worlds/:id/quick-captures/:captureId", async (req, res) => {
    try {
      const updated = await repo.updateQuickCapture(
        req.params.id,
        req.params.captureId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: "Captura não encontrada." });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao atualizar captura.",
      });
    }
  });

  app.delete("/api/worlds/:id/quick-captures/:captureId", async (req, res) => {
    try {
      const ok = await repo.deleteQuickCapture(req.params.id, req.params.captureId);
      if (!ok) {
        res.status(404).json({ error: "Captura não encontrada." });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar captura.",
      });
    }
  });

  // Backup automático e Exportação
  app.get("/api/backup", async (req, res) => {
    try {
      const worldId = typeof req.query.worldId === "string" ? req.query.worldId : undefined;
      const overview = await repo.getBackupOverview(worldId);
      res.json(overview);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar backups.",
      });
    }
  });

  app.patch("/api/backup/config", async (req, res) => {
    try {
      const updated = await repo.updateBackupConfig(req.body ?? {});
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao configurar pasta de backup.",
      });
    }
  });

  app.post("/api/backup/run", async (req, res) => {
    try {
      const worldId = typeof req.body?.worldId === "string" ? req.body.worldId : undefined;
      const result = await repo.runBackupNow(worldId);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao executar backup.",
      });
    }
  });

  app.post("/api/backup/restore", async (req, res) => {
    try {
      const fileName = String(req.body?.fileName ?? "");
      const world = await repo.restoreBackupSnapshot(fileName);
      res.json(world);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao restaurar backup.",
      });
    }
  });

  app.get("/api/worlds/:id/export", async (req, res) => {
    try {
      const rawFmt = String(req.query.format ?? "markdown");
      const format =
        rawFmt === "txt" || rawFmt === "json" || rawFmt === "sqlite" ? rawFmt : "markdown";
      const file = await repo.exportWorldFile(req.params.id, format);
      res.setHeader("Content-Type", file.mimeType);
      res.setHeader("Content-Disposition", `attachment; filename="${file.fileName}"`);
      res.send(file.content);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao exportar projeto.",
      });
    }
  });

  app.post("/api/worlds/import-json", async (req, res) => {
    try {
      const world = await repo.importWorldFromJson(req.body);
      res.status(201).json(world);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao importar projeto de JSON.",
      });
    }
  });

  // Escrita, histórico de versões, emoções e exportação PDF/Word
  app.get("/api/worlds/:id/writing", async (req, res) => {
    try {
      const documents = await repo.listWritingDocuments(req.params.id);
      res.json({ documents });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao listar textos.",
      });
    }
  });

  app.get("/api/worlds/:id/writing-structure", async (req, res) => {
    try {
      const docIds = await repo.getWritingStructure(req.params.id);
      res.json({ docIds });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar estrutura.",
      });
    }
  });

  app.put("/api/worlds/:id/writing-structure", async (req, res) => {
    try {
      const docIds = Array.isArray(req.body?.docIds) ? req.body.docIds : [];
      const saved = await repo.updateWritingStructure(req.params.id, docIds);
      res.json({ docIds: saved });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar estrutura.",
      });
    }
  });

  app.get("/api/worlds/:id/escaleta", async (req, res) => {
    try {
      const scenes = await repo.getEscaleta(req.params.id);
      res.json({ scenes });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar escaleta.",
      });
    }
  });

  app.put("/api/worlds/:id/escaleta", async (req, res) => {
    try {
      const scenes = Array.isArray(req.body?.scenes) ? req.body.scenes : [];
      const saved = await repo.updateEscaleta(req.params.id, scenes);
      res.json({ scenes: saved });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar escaleta.",
      });
    }
  });

  app.post("/api/worlds/:id/writing", async (req, res) => {
    try {
      const created = await repo.createWritingDocument(req.params.id, req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao criar texto.",
      });
    }
  });

  app.post("/api/worlds/:id/writing/reorder", async (req, res) => {
    try {
      const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
      const documents = await repo.reorderWritingDocuments(req.params.id, orderedIds);
      res.json({ documents });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao reordenar textos.",
      });
    }
  });

  app.get("/api/worlds/:id/writing/export", async (req, res) => {
    try {
      const rawFmt = String(req.query.format ?? "pdf");
      const format =
        rawFmt === "docx" || rawFmt === "markdown" ? rawFmt : "pdf";
      const scope = req.query.scope === "document" ? "document" : "all";
      const documentId =
        typeof req.query.documentId === "string" && req.query.documentId
          ? req.query.documentId
          : undefined;
      const includeEmotions = req.query.includeEmotions !== "false";

      const file = await repo.exportWritingDocuments(req.params.id, {
        format,
        scope,
        documentId,
        includeEmotions,
      });
      res.setHeader("Content-Type", file.mimeType);
      res.setHeader("Content-Disposition", `attachment; filename="${file.fileName}"`);
      res.send(file.content);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao exportar documento.",
      });
    }
  });

  app.patch("/api/worlds/:id/writing/:docId", async (req, res) => {
    try {
      const updated = await repo.updateWritingDocument(req.params.id, req.params.docId, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Texto não encontrado." });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar texto.",
      });
    }
  });

  app.delete("/api/worlds/:id/writing/:docId", async (req, res) => {
    try {
      const snapshot = await repo.deleteWritingDocument(req.params.id, req.params.docId);
      if (!snapshot) {
        res.status(404).json({ error: "Texto não encontrado." });
        return;
      }
      res.json({ deleted: true, snapshot });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar texto.",
      });
    }
  });

  app.post("/api/worlds/:id/writing/restore", async (req, res) => {
    try {
      const restored = await repo.restoreWritingDocument(req.params.id, req.body);
      res.status(201).json(restored);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao restaurar texto.",
      });
    }
  });

  app.get("/api/worlds/:id/writing/:docId/versions", async (req, res) => {
    try {
      const versions = await repo.listWritingVersions(req.params.id, req.params.docId);
      res.json({ versions });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao listar histórico de versões.",
      });
    }
  });

  app.post("/api/worlds/:id/writing/:docId/versions", async (req, res) => {
    try {
      const label = typeof req.body?.label === "string" ? req.body.label : undefined;
      const created = await repo.createWritingVersion(req.params.id, req.params.docId, label);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar versão.",
      });
    }
  });

  app.post("/api/worlds/:id/writing/:docId/versions/:versionId/restore", async (req, res) => {
    try {
      const restored = await repo.restoreWritingVersion(
        req.params.id,
        req.params.docId,
        req.params.versionId
      );
      if (!restored) {
        res.status(404).json({ error: "Versão não encontrada." });
        return;
      }
      res.json(restored);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao restaurar versão.",
      });
    }
  });

  app.get("/api/worlds/:id/emotions", async (req, res) => {
    try {
      const emotions = await repo.listEmotions(req.params.id);
      res.json({ emotions });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar emoções.",
      });
    }
  });

  app.post("/api/worlds/:id/emotions", async (req, res) => {
    try {
      const created = await repo.createEmotion(req.params.id, req.body ?? {});
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao criar emoção.",
      });
    }
  });

  app.patch("/api/worlds/:id/emotions/:emotionId", async (req, res) => {
    try {
      const updated = await repo.updateEmotion(req.params.id, req.params.emotionId, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Emoção não encontrada." });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao atualizar emoção.",
      });
    }
  });

  app.delete("/api/worlds/:id/emotions/:emotionId", async (req, res) => {
    try {
      const ok = await repo.deleteEmotion(req.params.id, req.params.emotionId);
      if (!ok) {
        res.status(404).json({ error: "Emoção não encontrada." });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao apagar emoção.",
      });
    }
  });

  // IA de texto integrada ao mundo
  app.get("/api/ai/config", async (_req, res) => {
    try {
      const config = await repo.getAiConfig();
      res.json(config);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao carregar configuração da IA.",
      });
    }
  });

  app.patch("/api/ai/config", async (req, res) => {
    try {
      const updated = await repo.updateAiConfig(req.body ?? {});
      res.json(updated);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao salvar configuração da IA.",
      });
    }
  });

  app.post("/api/worlds/:id/ai/assist", async (req, res) => {
    try {
      const result = await repo.runAiAssist(req.params.id, req.body ?? {});
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao gerar sugestão com a IA.",
      });
    }
  });

  app.post("/api/worlds/:id/ai/image", async (req, res) => {
    try {
      const result = await repo.generateWorldImage(req.params.id, req.body ?? {});
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao gerar imagem com a IA.",
      });
    }
  });

  // Importação do Google Docs (pré-visualização, confirmação explícita e desfazer)
  app.post("/api/worlds/:id/import/google-docs/preview", async (req, res) => {
    try {
      const result = await repo.previewGoogleDocsImport(req.params.id, req.body ?? {});
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao analisar o documento.",
      });
    }
  });

  app.post("/api/worlds/:id/import/google-docs/confirm", async (req, res) => {
    try {
      const result = await repo.confirmGoogleDocsImport(req.params.id, req.body ?? {});
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao concluir importação.",
      });
    }
  });

  app.post("/api/worlds/:id/import/google-docs/:batchId/undo", async (req, res) => {
    try {
      const result = await repo.undoGoogleDocsImport(req.params.id, req.params.batchId);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : "Erro ao desfazer importação.",
      });
    }
  });

  const useProd = options?.isProduction ?? isProduction;
  if (useProd) {
    const distDir = options?.distDir ?? path.resolve(process.cwd(), "dist");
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

let isDirectRun = false;
try {
  isDirectRun =
    Boolean(process.argv[1]) &&
    fs.realpathSync(process.argv[1]) === fs.realpathSync(new URL(import.meta.url));
} catch {
  isDirectRun = false;
}

if (isDirectRun) {
  const app = await createAtlasServer();
  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Atlas rodando em http://localhost:${PORT}`);
  });
}
