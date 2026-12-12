import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { BinaryAsset, StorageLocationInfo, WorldRepository } from "../shared/repository.js";
import {
  DEFAULT_TABS_BY_KIND,
  type CoverPreset,
  type CreateEntityInput,
  type CreateMapInput,
  type CreateMarkerInput,
  type CreateWorldInput,
  type EntityType,
  type MapMarker,
  type PinType,
  type UpdateEntityInput,
  type UpdateMapInput,
  type UpdateMarkerInput,
  type UpdateWorldInput,
  type WorldEntity,
  type WorldKind,
  type WorldMap,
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

interface EntityRow {
  id: string;
  type: string;
  name: string;
  summary: string;
  data_json: string;
  created_at: string;
  updated_at: string;
}

interface MapRow {
  id: string;
  name: string;
  image_asset_id: string;
  width: number;
  height: number;
  created_at: string;
  updated_at: string;
}

interface MarkerRow {
  id: string;
  map_id: string;
  entity_id: string | null;
  x: number;
  y: number;
  pin_type: string;
  color: string;
  pin_scale: number;
  locked: number;
  created_at: string;
  updated_at: string;
}

function assertValidUuid(id: string, label = "identificador"): string {
  if (!UUID_RE.test(id)) {
    throw new Error(`Identificador único (UUID) inválido para ${label}.`);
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

function normalizeEntityType(raw: string | undefined): EntityType {
  switch (raw) {
    case "casa":
    case "personagem":
    case "item":
    case "evento":
      return raw;
    default:
      return "local";
  }
}

function normalizePinType(raw: string | undefined): PinType {
  switch (raw) {
    case "cidade":
    case "casa":
    case "regiao":
    case "masmorra":
    case "taverna":
    case "porto":
    case "ponto":
      return raw;
    default:
      return "cidade";
  }
}

function clampCoord(value: number): number {
  if (!Number.isFinite(value)) {
    throw new Error("Coordenada do marcador inválida.");
  }
  return Math.max(0, Math.min(1, value));
}

function clampPinScale(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return 1;
  }
  return Math.max(0.5, Math.min(2.5, Math.round(value * 100) / 100));
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Formato de imagem inválido. Envie PNG, JPG, WebP ou GIF.");
  }
  return { mimeType: match[1], base64: match[2] };
}

function hasColumn(db: DatabaseSync, table: string, column: string): boolean {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return cols.some((col) => col.name === column);
}

function initAndMigrateSchema(db: DatabaseSync): void {
  db.exec(`PRAGMA foreign_keys = ON;`);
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

    CREATE TABLE IF NOT EXISTS maps (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      image_asset_id TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS map_markers (
      id TEXT PRIMARY KEY,
      map_id TEXT NOT NULL,
      entity_id TEXT,
      x REAL NOT NULL,
      y REAL NOT NULL,
      pin_type TEXT NOT NULL DEFAULT 'cidade',
      color TEXT NOT NULL DEFAULT '#22a2e0',
      pin_scale REAL NOT NULL DEFAULT 1.0,
      locked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (map_id) REFERENCES maps(id) ON DELETE CASCADE,
      FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE SET NULL
    );
  `);

  if (!hasColumn(db, "world_meta", "cover_asset_id")) {
    db.exec(`ALTER TABLE world_meta ADD COLUMN cover_asset_id TEXT;`);
  }

  if (!hasColumn(db, "relations", "updated_at")) {
    db.exec(`ALTER TABLE relations ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';`);
    db.exec(`UPDATE relations SET updated_at = created_at WHERE updated_at = '';`);
  }

  if (!hasColumn(db, "map_markers", "pin_scale")) {
    db.exec(`ALTER TABLE map_markers ADD COLUMN pin_scale REAL NOT NULL DEFAULT 1.0;`);
  }

  if (!hasColumn(db, "map_markers", "locked")) {
    db.exec(`ALTER TABLE map_markers ADD COLUMN locked INTEGER NOT NULL DEFAULT 0;`);
  }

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

function mapEntityRow(row: EntityRow): WorldEntity {
  let data: Record<string, string> = {};
  try {
    const parsed = JSON.parse(row.data_json);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      data = parsed as Record<string, string>;
    }
  } catch {
    data = {};
  }

  return {
    id: row.id,
    type: normalizeEntityType(row.type),
    name: row.name,
    summary: row.summary ?? "",
    data,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readEntityById(db: DatabaseSync, entityId: string): WorldEntity | null {
  const row = db
    .prepare(`SELECT id, type, name, summary, data_json, created_at, updated_at FROM entities WHERE id = ?`)
    .get(entityId) as EntityRow | undefined;
  return row ? mapEntityRow(row) : null;
}

function mapMarkerRow(db: DatabaseSync, row: MarkerRow): MapMarker {
  const entity = row.entity_id ? readEntityById(db, row.entity_id) : null;
  return {
    id: row.id,
    mapId: row.map_id,
    entityId: row.entity_id ?? null,
    x: Number(row.x),
    y: Number(row.y),
    pinType: normalizePinType(row.pin_type),
    color: row.color || "#22a2e0",
    pinScale: clampPinScale(Number(row.pin_scale ?? 1)),
    locked: Boolean(row.locked),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    entity,
  };
}

function readWorldMapRow(db: DatabaseSync, worldId: string, row: MapRow): WorldMap {
  const markerRows = db
    .prepare(
      `SELECT id, map_id, entity_id, x, y, pin_type, color, pin_scale, locked, created_at, updated_at
       FROM map_markers
       WHERE map_id = ?
       ORDER BY created_at ASC`
    )
    .all(row.id) as unknown as MarkerRow[];

  return {
    id: row.id,
    name: row.name,
    imageAssetId: row.image_asset_id,
    imageUrl: `/api/worlds/${encodeURIComponent(worldId)}/assets/${encodeURIComponent(row.image_asset_id)}`,
    width: Number(row.width),
    height: Number(row.height),
    markers: markerRows.map((m) => mapMarkerRow(db, m)),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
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

function saveImageAsset(
  db: DatabaseSync,
  dataUrl: string | null | undefined,
  oldAssetId: string | null
): string | null {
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

function insertEntityInDb(db: DatabaseSync, input: CreateEntityInput): WorldEntity {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("O nome da entidade não pode ficar vazio.");
  }

  const id = crypto.randomUUID();
  const type = normalizeEntityType(input.type);
  const summary = (input.summary ?? "").trim();
  const dataJson = JSON.stringify(input.data ?? {});
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO entities (id, type, name, summary, data_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, type, trimmedName, summary, dataJson, now, now);

  db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
  return readEntityById(db, id)!;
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
    const safeId = assertValidUuid(id, "projeto");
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

  private requireWorldFile(worldId: string): string | null {
    return this.findFileInDirByUuid(this.worldsDir, worldId);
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
    const filePath = this.requireWorldFile(id);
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
      const coverAssetId = saveImageAsset(db, input.coverImage ?? null, null);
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
    const filePath = this.requireWorldFile(id);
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
      const nextCoverAssetId = saveImageAsset(db, input.coverImage, current.coverAssetId);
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
    const filePath = this.requireWorldFile(id);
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

  async listEntities(worldId: string): Promise<WorldEntity[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(
          `SELECT id, type, name, summary, data_json, created_at, updated_at
           FROM entities
           ORDER BY name COLLATE NOCASE ASC`
        )
        .all() as unknown as EntityRow[];
      return rows.map(mapEntityRow);
    });
  }

  async createEntity(worldId: string, input: CreateEntityInput): Promise<WorldEntity> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => insertEntityInDb(db, input));
  }

  async updateEntity(
    worldId: string,
    entityId: string,
    input: UpdateEntityInput
  ): Promise<WorldEntity | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return null;
    }
    const safeEntityId = assertValidUuid(entityId, "entidade");

    return withWorldDb(filePath, (db) => {
      const current = readEntityById(db, safeEntityId);
      if (!current) {
        return null;
      }

      const nextName = input.name !== undefined ? input.name.trim() : current.name;
      if (!nextName) {
        throw new Error("O nome da entidade não pode ficar vazio.");
      }

      const nextType = input.type !== undefined ? normalizeEntityType(input.type) : current.type;
      const nextSummary = input.summary !== undefined ? input.summary : current.summary;
      const nextData = input.data !== undefined ? { ...current.data, ...input.data } : current.data;
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE entities
         SET type = ?, name = ?, summary = ?, data_json = ?, updated_at = ?
         WHERE id = ?`
      ).run(nextType, nextName, nextSummary, JSON.stringify(nextData), now, safeEntityId);

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return readEntityById(db, safeEntityId);
    });
  }

  async deleteEntity(worldId: string, entityId: string): Promise<boolean> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return false;
    }
    const safeEntityId = assertValidUuid(entityId, "entidade");

    return withWorldDb(filePath, (db) => {
      const info = db.prepare(`DELETE FROM entities WHERE id = ?`).run(safeEntityId);
      if (Number(info.changes) > 0) {
        db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(new Date().toISOString());
        return true;
      }
      return false;
    });
  }

  async listMaps(worldId: string): Promise<WorldMap[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(
          `SELECT id, name, image_asset_id, width, height, created_at, updated_at
           FROM maps
           ORDER BY created_at ASC`
        )
        .all() as unknown as MapRow[];
      return rows.map((row) => readWorldMapRow(db, worldId, row));
    });
  }

  async createMap(worldId: string, input: CreateMapInput): Promise<WorldMap> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const trimmedName = input.name.trim() || "Mapa do mundo";
    const width = Math.max(1, Math.round(Number(input.width)));
    const height = Math.max(1, Math.round(Number(input.height)));

    return withWorldDb(filePath, (db) => {
      const assetId = saveImageAsset(db, input.imageDataUrl, null);
      if (!assetId) {
        throw new Error("Selecione uma imagem válida para o mapa.");
      }

      const mapId = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO maps (id, name, image_asset_id, width, height, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(mapId, trimmedName, assetId, width, height, now, now);

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const row = db
        .prepare(`SELECT id, name, image_asset_id, width, height, created_at, updated_at FROM maps WHERE id = ?`)
        .get(mapId) as unknown as MapRow;
      return readWorldMapRow(db, worldId, row);
    });
  }

  async updateMap(worldId: string, mapId: string, input: UpdateMapInput): Promise<WorldMap | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return null;
    }
    const safeMapId = assertValidUuid(mapId, "mapa");

    return withWorldDb(filePath, (db) => {
      const current = db
        .prepare(`SELECT id, name, image_asset_id, width, height, created_at, updated_at FROM maps WHERE id = ?`)
        .get(safeMapId) as MapRow | undefined;

      if (!current) {
        return null;
      }

      const nextName = input.name !== undefined ? input.name.trim() || current.name : current.name;
      let nextAssetId = current.image_asset_id;
      let nextWidth = current.width;
      let nextHeight = current.height;

      if (input.imageDataUrl) {
        const replaced = saveImageAsset(db, input.imageDataUrl, current.image_asset_id);
        if (replaced) {
          nextAssetId = replaced;
        }
        if (input.width && input.height) {
          nextWidth = Math.max(1, Math.round(Number(input.width)));
          nextHeight = Math.max(1, Math.round(Number(input.height)));
        }
      }

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE maps
         SET name = ?, image_asset_id = ?, width = ?, height = ?, updated_at = ?
         WHERE id = ?`
      ).run(nextName, nextAssetId, nextWidth, nextHeight, now, safeMapId);

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const updated = db
        .prepare(`SELECT id, name, image_asset_id, width, height, created_at, updated_at FROM maps WHERE id = ?`)
        .get(safeMapId) as unknown as MapRow;
      return readWorldMapRow(db, worldId, updated);
    });
  }

  async deleteMap(worldId: string, mapId: string): Promise<boolean> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return false;
    }
    const safeMapId = assertValidUuid(mapId, "mapa");

    return withWorldDb(filePath, (db) => {
      const row = db
        .prepare(`SELECT image_asset_id FROM maps WHERE id = ?`)
        .get(safeMapId) as { image_asset_id: string } | undefined;
      if (!row) {
        return false;
      }

      db.prepare(`DELETE FROM maps WHERE id = ?`).run(safeMapId);
      db.prepare(`DELETE FROM assets WHERE id = ?`).run(row.image_asset_id);
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(new Date().toISOString());
      return true;
    });
  }

  async createMarker(
    worldId: string,
    mapId: string,
    input: CreateMarkerInput
  ): Promise<MapMarker> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }
    const safeMapId = assertValidUuid(mapId, "mapa");
    const x = clampCoord(Number(input.x));
    const y = clampCoord(Number(input.y));
    const pinType = normalizePinType(input.pinType);
    const color = typeof input.color === "string" && /^#[0-9a-f]{6}$/i.test(input.color)
      ? input.color
      : "#22a2e0";
    const pinScale = clampPinScale(input.pinScale);
    const locked = input.locked ? 1 : 0;

    return withWorldDb(filePath, (db) => {
      const mapExists = db.prepare(`SELECT id FROM maps WHERE id = ?`).get(safeMapId);
      if (!mapExists) {
        throw new Error("Mapa não encontrado.");
      }

      let entityId: string | null = null;
      if (input.entityId) {
        const safeEntityId = assertValidUuid(input.entityId, "entidade");
        const existing = readEntityById(db, safeEntityId);
        if (!existing) {
          throw new Error("A entidade escolhida não existe neste projeto.");
        }
        entityId = existing.id;
      } else if (input.newEntity) {
        const createdEntity = insertEntityInDb(db, input.newEntity);
        entityId = createdEntity.id;
      }

      const markerId = crypto.randomUUID();
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO map_markers (id, map_id, entity_id, x, y, pin_type, color, pin_scale, locked, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(markerId, safeMapId, entityId, x, y, pinType, color, pinScale, locked, now, now);

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);

      const row = db
        .prepare(
          `SELECT id, map_id, entity_id, x, y, pin_type, color, pin_scale, locked, created_at, updated_at
           FROM map_markers WHERE id = ?`
        )
        .get(markerId) as unknown as MarkerRow;
      return mapMarkerRow(db, row);
    });
  }

  async updateMarker(
    worldId: string,
    markerId: string,
    input: UpdateMarkerInput
  ): Promise<MapMarker | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return null;
    }
    const safeMarkerId = assertValidUuid(markerId, "marcador");

    return withWorldDb(filePath, (db) => {
      const current = db
        .prepare(
          `SELECT id, map_id, entity_id, x, y, pin_type, color, pin_scale, locked, created_at, updated_at
           FROM map_markers WHERE id = ?`
        )
        .get(safeMarkerId) as unknown as MarkerRow | undefined;

      if (!current) {
        return null;
      }

      const nextX = input.x !== undefined ? clampCoord(Number(input.x)) : current.x;
      const nextY = input.y !== undefined ? clampCoord(Number(input.y)) : current.y;
      const nextPinType =
        input.pinType !== undefined ? normalizePinType(input.pinType) : normalizePinType(current.pin_type);
      const nextColor =
        input.color !== undefined && /^#[0-9a-f]{6}$/i.test(input.color) ? input.color : current.color;
      const nextScale =
        input.pinScale !== undefined ? clampPinScale(input.pinScale) : clampPinScale(Number(current.pin_scale ?? 1));
      const nextLocked = input.locked !== undefined ? (input.locked ? 1 : 0) : current.locked;

      let nextEntityId = current.entity_id;
      if (input.entityId !== undefined) {
        if (input.entityId === null) {
          nextEntityId = null;
        } else {
          const safeEntityId = assertValidUuid(input.entityId, "entidade");
          const existing = readEntityById(db, safeEntityId);
          if (!existing) {
            throw new Error("A entidade escolhida não existe neste projeto.");
          }
          nextEntityId = existing.id;
        }
      }

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE map_markers
         SET entity_id = ?, x = ?, y = ?, pin_type = ?, color = ?, pin_scale = ?, locked = ?, updated_at = ?
         WHERE id = ?`
      ).run(nextEntityId, nextX, nextY, nextPinType, nextColor, nextScale, nextLocked, now, safeMarkerId);

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const updated = db
        .prepare(
          `SELECT id, map_id, entity_id, x, y, pin_type, color, pin_scale, locked, created_at, updated_at
           FROM map_markers WHERE id = ?`
        )
        .get(safeMarkerId) as unknown as MarkerRow;
      return mapMarkerRow(db, updated);
    });
  }

  async deleteMarker(worldId: string, markerId: string): Promise<boolean> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return false;
    }
    const safeMarkerId = assertValidUuid(markerId, "marcador");

    return withWorldDb(filePath, (db) => {
      const info = db.prepare(`DELETE FROM map_markers WHERE id = ?`).run(safeMarkerId);
      if (Number(info.changes) > 0) {
        db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(new Date().toISOString());
        return true;
      }
      return false;
    });
  }

  async getAsset(worldId: string, assetId: string): Promise<BinaryAsset | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return null;
    }
    const safeAssetId = assertValidUuid(assetId, "imagem");

    return withWorldDb(filePath, (db) => {
      const row = db
        .prepare(`SELECT id, mime_type, data_base64 FROM assets WHERE id = ?`)
        .get(safeAssetId) as AssetRow | undefined;
      if (!row) {
        return null;
      }
      return {
        id: row.id,
        mimeType: row.mime_type,
        data: Buffer.from(row.data_base64, "base64"),
      };
    });
  }
}
