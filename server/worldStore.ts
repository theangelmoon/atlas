import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  CoverPreset,
  CreateWorldInput,
  UpdateWorldInput,
  WorldKind,
  WorldSummary,
  WorldTabId,
} from "../src/types.js";

const VALID_ID_RE = /^[a-z0-9][a-z0-9-_]*$/;

const DEFAULT_TABS_BY_KIND: Record<WorldKind, WorldTabId[]> = {
  rpg: ["mapa", "casas", "personagens", "itens", "linha_do_tempo", "radar", "sessoes"],
  teatro: ["personagens", "atos", "cenas", "cenarios", "radar"],
  outro: ["mapa", "casas", "personagens", "itens", "linha_do_tempo", "radar"],
};

interface WorldMetaRow {
  world_id: string;
  name: string;
  tagline: string;
  kind: string;
  cover_preset: string;
  cover_image: string | null;
  enabled_tabs_json: string;
  created_at: string;
  updated_at: string;
}

function slugifyName(name: string): string {
  const normalized = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);

  return normalized || "mundo";
}

function assertValidId(id: string): string {
  if (!VALID_ID_RE.test(id)) {
    throw new Error("Identificador de mundo inválido.");
  }
  return id;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS world_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      world_id TEXT NOT NULL,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT 'rpg',
      cover_preset TEXT NOT NULL DEFAULT 'cartografia',
      cover_image TEXT,
      enabled_tabs_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS entities (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      data_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS relations (
      id TEXT PRIMARY KEY,
      from_entity_id TEXT NOT NULL,
      to_entity_id TEXT NOT NULL,
      relation_type TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (from_entity_id) REFERENCES entities(id) ON DELETE CASCADE,
      FOREIGN KEY (to_entity_id) REFERENCES entities(id) ON DELETE CASCADE
    );
  `);
}

function withWorldDb<T>(filePath: string, fn: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(filePath);
  try {
    initSchema(db);
    return fn(db);
  } finally {
    db.close();
  }
}

function readWorldSummaryFromFile(filePath: string, fallbackId: string): WorldSummary {
  return withWorldDb(filePath, (db) => {
    const row = db
      .prepare(
        `SELECT world_id, name, tagline, kind, cover_preset, cover_image, enabled_tabs_json, created_at, updated_at
         FROM world_meta
         WHERE id = 1`
      )
      .get() as WorldMetaRow | undefined;

    if (!row) {
      throw new Error(`O arquivo ${path.basename(filePath)} não contém metadados válidos de um mundo.`);
    }

    const countRow = db.prepare(`SELECT COUNT(*) as total FROM entities`).get() as { total: number };

    let enabledTabs: WorldTabId[] = DEFAULT_TABS_BY_KIND.rpg;
    try {
      const parsed = JSON.parse(row.enabled_tabs_json);
      if (Array.isArray(parsed)) {
        enabledTabs = parsed as WorldTabId[];
      }
    } catch {
      // Fallback to default tabs
    }

    const kind = (row.kind === "teatro" || row.kind === "outro" ? row.kind : "rpg") as WorldKind;

    return {
      id: fallbackId,
      fileName: path.basename(filePath),
      filePath,
      name: row.name,
      tagline: row.tagline ?? "",
      kind,
      coverPreset: (row.cover_preset || "cartografia") as CoverPreset,
      coverImage: row.cover_image ?? null,
      enabledTabs,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      entityCount: Number(countRow?.total ?? 0),
    };
  });
}

export class WorldStore {
  readonly worldsDir: string;
  readonly trashDir: string;

  constructor(worldsDir = path.resolve(process.cwd(), "mundos")) {
    this.worldsDir = worldsDir;
    this.trashDir = path.join(worldsDir, "_lixeira");
    this.ensureDirs();
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.worldsDir, { recursive: true });
    fs.mkdirSync(this.trashDir, { recursive: true });
  }

  private worldFilePath(id: string): string {
    const safeId = assertValidId(id);
    return path.join(this.worldsDir, `${safeId}.sqlite`);
  }

  private trashFilePath(id: string): string {
    const safeId = assertValidId(id);
    return path.join(this.trashDir, `${safeId}.sqlite`);
  }

  listWorlds(): WorldSummary[] {
    this.ensureDirs();
    const entries = fs.readdirSync(this.worldsDir, { withFileTypes: true });
    const summaries: WorldSummary[] = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".sqlite")) {
        continue;
      }

      const id = entry.name.slice(0, -".sqlite".length);
      if (!VALID_ID_RE.test(id)) {
        continue;
      }

      const fullPath = path.join(this.worldsDir, entry.name);
      try {
        summaries.push(readWorldSummaryFromFile(fullPath, id));
      } catch {
        // Ignore non-Atlas or incomplete SQLite files without crashing the list
      }
    }

    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getWorld(id: string): WorldSummary | null {
    const filePath = this.worldFilePath(id);
    if (!fs.existsSync(filePath)) {
      return null;
    }
    return readWorldSummaryFromFile(filePath, id);
  }

  createWorld(input: CreateWorldInput): WorldSummary {
    this.ensureDirs();
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error("O nome do mundo não pode ficar vazio.");
    }

    const suffix = crypto.randomBytes(2).toString("hex");
    const id = `${slugifyName(trimmedName)}-${suffix}`;
    const filePath = this.worldFilePath(id);
    const now = new Date().toISOString();
    const kind: WorldKind = input.kind === "teatro" || input.kind === "outro" ? input.kind : "rpg";
    const enabledTabs = DEFAULT_TABS_BY_KIND[kind];

    withWorldDb(filePath, (db) => {
      db.prepare(
        `INSERT INTO world_meta (
          id, world_id, name, tagline, kind, cover_preset, cover_image, enabled_tabs_json, created_at, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        trimmedName,
        (input.tagline ?? "").trim(),
        kind,
        input.coverPreset || "cartografia",
        input.coverImage ?? null,
        JSON.stringify(enabledTabs),
        now,
        now
      );
    });

    return readWorldSummaryFromFile(filePath, id);
  }

  updateWorld(id: string, input: UpdateWorldInput): WorldSummary | null {
    const filePath = this.worldFilePath(id);
    if (!fs.existsSync(filePath)) {
      return null;
    }

    const current = readWorldSummaryFromFile(filePath, id);
    const nextName = input.name !== undefined ? input.name.trim() : current.name;
    if (!nextName) {
      throw new Error("O nome do mundo não pode ficar vazio.");
    }

    const nextTagline = input.tagline !== undefined ? input.tagline : current.tagline;
    const nextKind = input.kind !== undefined ? input.kind : current.kind;
    const nextCoverPreset = input.coverPreset !== undefined ? input.coverPreset : current.coverPreset;
    const nextCoverImage = input.coverImage !== undefined ? input.coverImage : current.coverImage;
    const nextTabs = input.enabledTabs !== undefined ? input.enabledTabs : current.enabledTabs;
    const now = new Date().toISOString();

    withWorldDb(filePath, (db) => {
      db.prepare(
        `UPDATE world_meta
         SET name = ?,
             tagline = ?,
             kind = ?,
             cover_preset = ?,
             cover_image = ?,
             enabled_tabs_json = ?,
             updated_at = ?
         WHERE id = 1`
      ).run(
        nextName,
        nextTagline,
        nextKind,
        nextCoverPreset,
        nextCoverImage,
        JSON.stringify(nextTabs),
        now
      );
    });

    return readWorldSummaryFromFile(filePath, id);
  }

  deleteWorld(id: string): { deletedId: string; name: string } | null {
    this.ensureDirs();
    const filePath = this.worldFilePath(id);
    if (!fs.existsSync(filePath)) {
      return null;
    }

    const summary = readWorldSummaryFromFile(filePath, id);
    const destPath = this.trashFilePath(id);
    if (fs.existsSync(destPath)) {
      fs.unlinkSync(destPath);
    }
    fs.renameSync(filePath, destPath);
    return { deletedId: id, name: summary.name };
  }

  restoreWorld(id: string): WorldSummary | null {
    this.ensureDirs();
    const trashPath = this.trashFilePath(id);
    const destPath = this.worldFilePath(id);
    if (!fs.existsSync(trashPath)) {
      return null;
    }

    if (fs.existsSync(destPath)) {
      throw new Error("Já existe um mundo ativo com esse identificador.");
    }

    fs.renameSync(trashPath, destPath);
    return readWorldSummaryFromFile(destPath, id);
  }
}
