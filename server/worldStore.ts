import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { StorageLocationInfo, WorldRepository } from "../shared/repository.js";
import {
  DEFAULT_TABS_BY_KIND,
  type CoverPreset,
  type CreateWorldInput,
  type UpdateWorldInput,
  type WorldKind,
  type WorldSummary,
  type WorldTabId,
} from "../shared/world.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface WorldMetaRow {
  world_id: string;
  name: string;
  tagline: string;
  kind: string;
  cover_preset: string;
  cover_asset_id: string | null;
  cover_image: string | null;
  enabled_tabs_json: string;
  created_at: string;
  updated_at: string;
}

interface AssetRow {
  id: string;
  mime_type: string;
  data_base64: string;
}

function assertValidUuid(id: string): string {
  if (!UUID_RE.test(id)) {
    throw new Error("Identificador único (UUID) do mundo inválido.");
  }
  return id;
}

function normalizeKind(raw: string | undefined): WorldKind {
  if (raw === "teatro" || raw === "livro") {
    return raw;
  }
  if (raw === "outro") {
    return "livro";
  }
  return "rpg";
}

function normalizeCoverPreset(raw: string | undefined): CoverPreset {
  switch (raw) {
    case "atlas":
    case "oceano":
    case "ardosia":
    case "bosque":
    case "carmesim":
    case "crepusculo":
      return raw;
    case "esmeralda":
      return "bosque";
    case "obsidiana":
      return "ardosia";
    default:
      return "atlas";
  }
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Formato de imagem inválido.");
  }
  return { mimeType: match[1], base64: match[2] };
}

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((col) => col.name === column);
}

function initAndMigrateSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS world_meta (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      world_id TEXT NOT NULL,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT 'rpg',
      cover_preset TEXT NOT NULL DEFAULT 'atlas',
      cover_asset_id TEXT,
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
      updated_at TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (from_entity_id) REFERENCES entities(id) ON DELETE CASCADE,
      FOREIGN KEY (to_entity_id) REFERENCES entities(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  if (!hasColumn(db, "world_meta", "cover_asset_id")) {
    db.exec(`ALTER TABLE world_meta ADD COLUMN cover_asset_id TEXT;`);
  }

  if (!hasColumn(db, "relations", "updated_at")) {
    db.exec(`ALTER TABLE relations ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';`);
    db.exec(`UPDATE relations SET updated_at = created_at WHERE updated_at = '';`);
  }

  // Upgrade legacy pre-UUID world_id or legacy inline cover_image if needed
  const row = db
    .prepare(
      `SELECT world_id, kind, cover_preset, cover_asset_id, cover_image, created_at, updated_at
       FROM world_meta
       WHERE id = 1`
    )
    .get() as WorldMetaRow | undefined;

  if (!row) {
    return;
  }

  if (!UUID_RE.test(row.world_id)) {
    const newUuid = crypto.randomUUID();
    db.prepare(`UPDATE world_meta SET world_id = ? WHERE id = 1`).run(newUuid);
  }

  if (row.cover_image && !row.cover_asset_id) {
    try {
      const { mimeType, base64 } = parseDataUrl(row.cover_image);
      const assetId = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO assets (id, mime_type, data_base64, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      ).run(assetId, mimeType, base64, row.created_at || now, row.updated_at || now);
      db.prepare(`UPDATE world_meta SET cover_asset_id = ?, cover_image = NULL WHERE id = 1`).run(
        assetId
      );
    } catch {
      // Keep legacy cover_image untouched if malformed
    }
  }
}

function withWorldDb<T>(filePath: string, fn: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(filePath);
  try {
    initAndMigrateSchema(db);
    return fn(db);
  } finally {
    db.close();
  }
}

function readWorldSummaryFromFile(filePath: string): WorldSummary {
  return withWorldDb(filePath, (db) => {
    const row = db
      .prepare(
        `SELECT world_id, name, tagline, kind, cover_preset, cover_asset_id, cover_image, enabled_tabs_json, created_at, updated_at
         FROM world_meta
         WHERE id = 1`
      )
      .get() as WorldMetaRow | undefined;

    if (!row) {
      throw new Error(`O arquivo ${path.basename(filePath)} não contém metadados válidos de um projeto.`);
    }

    let coverImage: string | null = row.cover_image ?? null;
    if (row.cover_asset_id) {
      const asset = db
        .prepare(`SELECT id, mime_type, data_base64 FROM assets WHERE id = ?`)
        .get(row.cover_asset_id) as AssetRow | undefined;
      if (asset) {
        coverImage = `data:${asset.mime_type};base64,${asset.data_base64}`;
      }
    }

    const countRow = db.prepare(`SELECT COUNT(*) as total FROM entities`).get() as { total: number };
    const kind = normalizeKind(row.kind);

    let enabledTabs: WorldTabId[] = DEFAULT_TABS_BY_KIND[kind];
    try {
      const parsed = JSON.parse(row.enabled_tabs_json);
      if (Array.isArray(parsed)) {
        enabledTabs = parsed as WorldTabId[];
      }
    } catch {
      // Fallback to default tabs
    }

    return {
      id: row.world_id,
      name: row.name,
      tagline: row.tagline ?? "",
      kind,
      coverPreset: normalizeCoverPreset(row.cover_preset),
      coverAssetId: row.cover_asset_id ?? null,
      coverImage,
      enabledTabs,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      entityCount: Number(countRow?.total ?? 0),
    };
  });
}

function saveCoverAsset(db: DatabaseSync, dataUrl: string | null | undefined, oldAssetId: string | null): string | null {
  if (dataUrl === undefined) {
    return oldAssetId;
  }

  if (oldAssetId) {
    db.prepare(`DELETE FROM assets WHERE id = ?`).run(oldAssetId);
  }

  if (dataUrl === null || dataUrl === "") {
    return null;
  }

  const { mimeType, base64 } = parseDataUrl(dataUrl);
  const assetId = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO assets (id, mime_type, data_base64, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(assetId, mimeType, base64, now, now);
  return assetId;
}

export class SqliteWorldRepository implements WorldRepository {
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

  private findFileInDirByUuid(dir: string, id: string): string | null {
    const safeId = assertValidUuid(id);
    const directPath = path.join(dir, `${safeId}.sqlite`);
    if (fs.existsSync(directPath)) {
      return directPath;
    }

    if (!fs.existsSync(dir)) {
      return null;
    }

    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".sqlite")) {
        continue;
      }
      const candidatePath = path.join(dir, entry.name);
      try {
        const summary = readWorldSummaryFromFile(candidatePath);
        if (summary.id === safeId) {
          return candidatePath;
        }
      } catch {
        // Ignore invalid files
      }
    }

    return null;
  }

  async getStorageInfo(): Promise<StorageLocationInfo> {
    this.ensureDirs();
    return {
      mode: "local-sqlite",
      folderPath: this.worldsDir,
    };
  }

  async listWorlds(): Promise<WorldSummary[]> {
    this.ensureDirs();
    const entries = fs.readdirSync(this.worldsDir, { withFileTypes: true });
    const summaries: WorldSummary[] = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".sqlite")) {
        continue;
      }

      const fullPath = path.join(this.worldsDir, entry.name);
      try {
        summaries.push(readWorldSummaryFromFile(fullPath));
      } catch {
        // Ignore non-Atlas or incomplete SQLite files
      }
    }

    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getWorld(id: string): Promise<WorldSummary | null> {
    const filePath = this.findFileInDirByUuid(this.worldsDir, id);
    if (!filePath) {
      return null;
    }
    return readWorldSummaryFromFile(filePath);
  }

  async createWorld(input: CreateWorldInput): Promise<WorldSummary> {
    this.ensureDirs();
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error("O nome do projeto não pode ficar vazio.");
    }

    const id = crypto.randomUUID();
    const filePath = path.join(this.worldsDir, `${id}.sqlite`);
    const now = new Date().toISOString();
    const kind = normalizeKind(input.kind);
    const coverPreset = normalizeCoverPreset(input.coverPreset);
    const enabledTabs = DEFAULT_TABS_BY_KIND[kind];

    withWorldDb(filePath, (db) => {
      const coverAssetId = saveCoverAsset(db, input.coverImage ?? null, null);
      db.prepare(
        `INSERT INTO world_meta (
          id, world_id, name, tagline, kind, cover_preset, cover_asset_id, cover_image, enabled_tabs_json, created_at, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`
      ).run(
        id,
        trimmedName,
        (input.tagline ?? "").trim(),
        kind,
        coverPreset,
        coverAssetId,
        JSON.stringify(enabledTabs),
        now,
        now
      );
    });

    return readWorldSummaryFromFile(filePath);
  }

  async updateWorld(id: string, input: UpdateWorldInput): Promise<WorldSummary | null> {
    const filePath = this.findFileInDirByUuid(this.worldsDir, id);
    if (!filePath) {
      return null;
    }

    const current = readWorldSummaryFromFile(filePath);
    const nextName = input.name !== undefined ? input.name.trim() : current.name;
    if (!nextName) {
      throw new Error("O nome do projeto não pode ficar vazio.");
    }

    const nextTagline = input.tagline !== undefined ? input.tagline : current.tagline;
    const nextKind = input.kind !== undefined ? normalizeKind(input.kind) : current.kind;
    const nextCoverPreset =
      input.coverPreset !== undefined ? normalizeCoverPreset(input.coverPreset) : current.coverPreset;
    const nextTabs = input.enabledTabs !== undefined ? input.enabledTabs : current.enabledTabs;
    const now = new Date().toISOString();

    withWorldDb(filePath, (db) => {
      const nextCoverAssetId = saveCoverAsset(db, input.coverImage, current.coverAssetId);
      db.prepare(
        `UPDATE world_meta
         SET name = ?,
             tagline = ?,
             kind = ?,
             cover_preset = ?,
             cover_asset_id = ?,
             cover_image = NULL,
             enabled_tabs_json = ?,
             updated_at = ?
         WHERE id = 1`
      ).run(
        nextName,
        nextTagline,
        nextKind,
        nextCoverPreset,
        nextCoverAssetId,
        JSON.stringify(nextTabs),
        now
      );
    });

    return readWorldSummaryFromFile(filePath);
  }

  async deleteWorld(id: string): Promise<{ deletedId: string; name: string } | null> {
    this.ensureDirs();
    const filePath = this.findFileInDirByUuid(this.worldsDir, id);
    if (!filePath) {
      return null;
    }

    const summary = readWorldSummaryFromFile(filePath);
    const destPath = path.join(this.trashDir, `${summary.id}.sqlite`);
    if (fs.existsSync(destPath)) {
      fs.unlinkSync(destPath);
    }
    fs.renameSync(filePath, destPath);
    return { deletedId: summary.id, name: summary.name };
  }

  async restoreWorld(id: string): Promise<WorldSummary | null> {
    this.ensureDirs();
    const trashPath = this.findFileInDirByUuid(this.trashDir, id);
    if (!trashPath) {
      return null;
    }

    const summary = readWorldSummaryFromFile(trashPath);
    const destPath = path.join(this.worldsDir, `${summary.id}.sqlite`);
    if (fs.existsSync(destPath)) {
      throw new Error("Já existe um projeto ativo com esse identificador.");
    }

    fs.renameSync(trashPath, destPath);
    return readWorldSummaryFromFile(destPath);
  }
}
