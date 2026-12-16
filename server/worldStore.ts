import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  DEFAULT_IMAGE_MODELS_BY_PROVIDER,
  DEFAULT_IMAGE_URLS_BY_PROVIDER,
  DEFAULT_MODELS_BY_PROVIDER,
  DEFAULT_URLS_BY_PROVIDER,
  buildWorldContextSummary,
  buildWorldImagePrompt,
  type AiAssistRequest,
  type AiAssistResponse,
  type AiConfigView,
  type AiImageGenerateRequest,
  type AiImageGenerateResponse,
  type AiImageProviderKind,
  type AiImprovPlaceSuggestion,
  type AiProviderKind,
  type UpdateAiConfigInput,
} from "../shared/ai.js";
import {
  StandardAiTextProvider,
  extractJsonObjectSafe,
  maskApiKey,
  resolveEffectiveApiKey,
  resolveEffectiveImageApiKey,
  type AiCombinedProvider,
  type StoredAiConfig,
} from "./aiProvider.js";
import {
  formatWorldAsMarkdown,
  formatWorldAsPlainText,
  slugifyExportFileName,
  type BackupConfig,
  type BackupFolderSuggestion,
  type BackupOverview,
  type BackupSnapshotEntry,
  type ExportFormat,
  type UpdateBackupConfigInput,
  type WorldExportBundle,
} from "../shared/backup.js";
import { exportWritingDocumentsFile } from "./documentExport.js";
import {
  parseImportedTextForProject,
  type ConfirmGoogleDocsImportInput,
  type GoogleDocsImportBatchResult,
  type GoogleDocsPreviewRequest,
  type GoogleDocsPreviewResult,
} from "../shared/googleDocsImport.js";
import {
  extractTextFromUploadedFile,
  fetchGoogleDocAsPlainText,
} from "./googleDocsImporter.js";
import {
  DEFAULT_EMOTION_PRESETS,
  countWords,
  createEmptyTipTapDoc,
  extractPlainTextFromTipTap,
  resolveWritingDocFormat,
  stripEmotionFromTipTapDoc,
  syncEmotionInTipTapDoc,
  type CreateEmotionInput,
  type CreateWritingDocumentInput,
  type DocumentExportFormat,
  type DocumentExportScope,
  type EmotionTag,
  type EscaletaScene,
  type UpdateEmotionInput,
  type UpdateWritingDocumentInput,
  type WritingDocFormat,
  type WritingDocKind,
  type WritingDocument,
  type WritingJsonContent,
  type WritingVersionSnapshot,
} from "../shared/writing.js";
import type {
  BinaryAsset,
  CreateSheetInput,
  CreateSheetTemplateInput,
  StorageLocationInfo,
  UpdateSheetInput,
  WorldRepository,
} from "../shared/repository.js";
import {
  BUILT_IN_QUICK_CREATURE_TEMPLATES,
  DEFAULT_GM_PANEL_ORDER,
  createDefaultGmScreenState,
  createDefaultPanelSizes,
  formatQuickCreatureAsEntityNotes,
  formatQuickCreatureAsEntitySummary,
  normalizePanelOrder,
  normalizePanelSizes,
  type CreateQuickCreatureTemplateInput,
  type GmScreenState,
  type InitiativeEntry,
  type PromoteQuickCreatureInput,
  type PromoteQuickCreatureResult,
  type QuickCreature,
  type QuickCreatureAttack,
  type QuickCreatureAttributes,
  type QuickCreatureTemplate,
  type QuickSaveAttr,
  type UpdateGmScreenInput,
} from "../shared/gmScreen.js";
import { analyzeWorldRadar, type RadarAnalysisResult } from "../shared/radar.js";
import type {
  ApplySessionProposalsResult,
  ConfirmedSessionProposalInput,
  CreateQuickCaptureInput,
  CreateSessionInput,
  QuickCaptureCategory,
  QuickCaptureNote,
  SessionExtractionProposal,
  SessionLog,
  UpdateQuickCaptureInput,
  UpdateSessionInput,
} from "../shared/sessions.js";
import {
  createDnd5eTemplate,
  getBuiltInSheetTemplates,
  instantiateSheetFromTemplate,
  type CharacterSheet,
  type DeletedSheetSnapshot,
  type SheetPortraitCrop,
  type SheetRole,
  type SheetSection,
  type SheetTemplate,
  type StorySection,
} from "../shared/sheets.js";
import {
  DEFAULT_TABS_BY_KIND,
  extractWikiMentions,
  normalizeEnabledTabs,
  normalizeEventOrigin,
  normalizeVisibility,
  type CoverPreset,
  type CreateEntityInput,
  type CreateMapInput,
  type CreateMarkerInput,
  type CreateRelationInput,
  type CreateWorldInput,
  type DeletedEntitySnapshot,
  type EntityRelation,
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
  visual_style?: string;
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
  image_asset_id: string | null;
  data_json: string;
  visibility?: string;
  created_at: string;
  updated_at: string;
}

interface RelationRow {
  id: string;
  from_entity_id: string;
  to_entity_id: string;
  relation_type: string;
  notes: string;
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

interface CharacterSheetRow {
  id: string;
  name: string;
  role: string;
  system_name: string;
  entity_id: string | null;
  image_asset_id: string | null;
  portrait_crop_json: string;
  sections_json: string;
  story_sections_json: string;
  created_at: string;
  updated_at: string;
}

interface SheetTemplateRow {
  id: string;
  name: string;
  description: string;
  system_name: string;
  sections_json: string;
  story_sections_json: string;
  created_at: string;
  updated_at: string;
}

interface GmScreenRow {
  id: string;
  location_entity_ids_json: string;
  recent_location_entity_ids_json: string;
  situation_text: string;
  situation_tags_json: string;
  pinned_sheet_ids_json: string;
  sheet_conditions_json: string;
  quick_creatures_json: string;
  initiative_round: number;
  initiative_active_index: number;
  initiative_entries_json: string;
  quick_notes: string;
  panel_order_json: string;
  panel_sizes_json: string;
  narration_mode: number;
  created_at: string;
  updated_at: string;
}

interface QuickCreatureTemplateRow {
  id: string;
  name: string;
  description: string;
  hp_max: number;
  ac: number;
  attributes_json: string;
  attacks_json: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface SessionRow {
  id: string;
  session_number: number | null;
  title: string;
  played_date: string;
  summary: string;
  content: string;
  hooks_text: string;
  mood_tags_json: string;
  created_at: string;
  updated_at: string;
}

interface QuickCaptureRow {
  id: string;
  text: string;
  category: string;
  pinned: number;
  session_id: string | null;
  linked_entity_id: string | null;
  created_at: string;
  updated_at: string;
}

interface WritingDocumentRow {
  id: string;
  parent_id: string | null;
  kind: string;
  format?: string;
  visibility?: string;
  title: string;
  summary: string;
  sort_order: number;
  content_json: string;
  plain_text: string;
  word_count: number;
  daily_word_goal: number;
  created_at: string;
  updated_at: string;
}

interface WritingVersionRow {
  id: string;
  document_id: string;
  label: string;
  title: string;
  content_json: string;
  plain_text: string;
  word_count: number;
  created_at: string;
}

interface EmotionTagRow {
  id: string;
  name: string;
  color: string;
  is_default: number;
  sort_order: number;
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
      visual_style TEXT NOT NULL DEFAULT '',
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
      image_asset_id TEXT,
      data_json TEXT NOT NULL DEFAULT '{}',
      visibility TEXT NOT NULL DEFAULT 'privado',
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

    CREATE TABLE IF NOT EXISTS character_sheets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'jogador',
      system_name TEXT NOT NULL DEFAULT 'Personalizado',
      entity_id TEXT,
      image_asset_id TEXT,
      portrait_crop_json TEXT NOT NULL DEFAULT '{}',
      sections_json TEXT NOT NULL,
      story_sections_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sheet_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      system_name TEXT NOT NULL DEFAULT 'Personalizado',
      sections_json TEXT NOT NULL,
      story_sections_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gm_screen_state (
      id TEXT PRIMARY KEY,
      location_entity_ids_json TEXT NOT NULL DEFAULT '[]',
      recent_location_entity_ids_json TEXT NOT NULL DEFAULT '[]',
      situation_text TEXT NOT NULL DEFAULT '',
      situation_tags_json TEXT NOT NULL DEFAULT '[]',
      pinned_sheet_ids_json TEXT NOT NULL DEFAULT '[]',
      sheet_conditions_json TEXT NOT NULL DEFAULT '{}',
      quick_creatures_json TEXT NOT NULL DEFAULT '[]',
      initiative_round INTEGER NOT NULL DEFAULT 1,
      initiative_active_index INTEGER NOT NULL DEFAULT 0,
      initiative_entries_json TEXT NOT NULL DEFAULT '[]',
      quick_notes TEXT NOT NULL DEFAULT '',
      panel_order_json TEXT NOT NULL DEFAULT '[]',
      panel_sizes_json TEXT NOT NULL DEFAULT '{}',
      narration_mode INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quick_creature_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      hp_max INTEGER NOT NULL DEFAULT 10,
      ac INTEGER NOT NULL DEFAULT 10,
      attributes_json TEXT NOT NULL DEFAULT '{}',
      attacks_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS radar_dismissed_alerts (
      id TEXT PRIMARY KEY,
      alert_key TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      session_number INTEGER,
      title TEXT NOT NULL,
      played_date TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      hooks_text TEXT NOT NULL DEFAULT '',
      mood_tags_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quick_captures (
      id TEXT PRIMARY KEY,
      text TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'ideia',
      pinned INTEGER NOT NULL DEFAULT 0,
      session_id TEXT,
      linked_entity_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL,
      FOREIGN KEY (linked_entity_id) REFERENCES entities(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS writing_documents (
      id TEXT PRIMARY KEY,
      parent_id TEXT,
      kind TEXT NOT NULL DEFAULT 'capitulo',
      format TEXT NOT NULL DEFAULT '',
      visibility TEXT NOT NULL DEFAULT 'privado',
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      content_json TEXT NOT NULL,
      plain_text TEXT NOT NULL DEFAULT '',
      word_count INTEGER NOT NULL DEFAULT 0,
      daily_word_goal INTEGER NOT NULL DEFAULT 500,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (parent_id) REFERENCES writing_documents(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS writing_versions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      content_json TEXT NOT NULL,
      plain_text TEXT NOT NULL DEFAULT '',
      word_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES writing_documents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS emotion_tags (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS writing_meta_flags (
      flag_key TEXT PRIMARY KEY,
      flag_value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id TEXT PRIMARY KEY,
      source_title TEXT NOT NULL,
      created_document_ids_json TEXT NOT NULL DEFAULT '[]',
      created_entity_ids_json TEXT NOT NULL DEFAULT '[]',
      created_relation_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );
  `);

  if (!hasColumn(db, "world_meta", "cover_asset_id")) {
    db.exec(`ALTER TABLE world_meta ADD COLUMN cover_asset_id TEXT;`);
  }

  if (!hasColumn(db, "entities", "image_asset_id")) {
    db.exec(`ALTER TABLE entities ADD COLUMN image_asset_id TEXT;`);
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

  if (!hasColumn(db, "world_meta", "visual_style")) {
    db.exec(`ALTER TABLE world_meta ADD COLUMN visual_style TEXT NOT NULL DEFAULT '';`);
  }

  if (!hasColumn(db, "writing_documents", "format")) {
    db.exec(`ALTER TABLE writing_documents ADD COLUMN format TEXT NOT NULL DEFAULT '';`);
  }

  if (!hasColumn(db, "entities", "visibility")) {
    db.exec(`ALTER TABLE entities ADD COLUMN visibility TEXT NOT NULL DEFAULT 'privado';`);
  }

  if (!hasColumn(db, "writing_documents", "visibility")) {
    db.exec(`ALTER TABLE writing_documents ADD COLUMN visibility TEXT NOT NULL DEFAULT 'privado';`);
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

function mapEntityRow(worldId: string, row: EntityRow): WorldEntity {
  let data: Record<string, string> = {};
  try {
    const parsed = JSON.parse(row.data_json);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      data = parsed as Record<string, string>;
    }
  } catch {
    data = {};
  }

  const imageAssetId = row.image_asset_id ?? null;
  return {
    id: row.id,
    type: normalizeEntityType(row.type),
    name: row.name,
    summary: row.summary ?? "",
    imageAssetId,
    imageUrl: imageAssetId
      ? `/api/worlds/${encodeURIComponent(worldId)}/assets/${encodeURIComponent(imageAssetId)}`
      : null,
    data,
    visibility: normalizeVisibility(row.visibility),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readEntityById(db: DatabaseSync, worldId: string, entityId: string): WorldEntity | null {
  const row = db
    .prepare(
      `SELECT id, type, name, summary, image_asset_id, data_json, visibility, created_at, updated_at
       FROM entities WHERE id = ?`
    )
    .get(entityId) as EntityRow | undefined;
  return row ? mapEntityRow(worldId, row) : null;
}

function mapRelationRow(row: RelationRow): EntityRelation {
  return {
    id: row.id,
    fromEntityId: row.from_entity_id,
    toEntityId: row.to_entity_id,
    relationType: row.relation_type,
    notes: row.notes ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
  };
}

function syncMentionRelations(
  db: DatabaseSync,
  fromEntityId: string,
  summary: string,
  data: Record<string, string>
): void {
  const allText = [summary, ...Object.values(data)].join("\n");
  const mentionNames = extractWikiMentions(allText);
  if (mentionNames.length === 0) {
    return;
  }

  const allEntities = db.prepare(`SELECT id, name FROM entities`).all() as Array<{
    id: string;
    name: string;
  }>;

  const byLowerName = new Map<string, string>();
  for (const ent of allEntities) {
    byLowerName.set(ent.name.trim().toLowerCase(), ent.id);
  }

  const now = new Date().toISOString();
  for (const name of mentionNames) {
    const targetId = byLowerName.get(name.trim().toLowerCase());
    if (!targetId || targetId === fromEntityId) {
      continue;
    }

    const existing = db
      .prepare(
        `SELECT id FROM relations
         WHERE (from_entity_id = ? AND to_entity_id = ?)
            OR (from_entity_id = ? AND to_entity_id = ?)`
      )
      .get(fromEntityId, targetId, targetId, fromEntityId);

    if (!existing) {
      db.prepare(
        `INSERT INTO relations (id, from_entity_id, to_entity_id, relation_type, notes, created_at, updated_at)
         VALUES (?, ?, ?, 'ligada_a', ?, ?, ?)`
      ).run(crypto.randomUUID(), fromEntityId, targetId, `Menção [[${name}]]`, now, now);
    }
  }
}

function mapMarkerRow(db: DatabaseSync, worldId: string, row: MarkerRow): MapMarker {
  const entity = row.entity_id ? readEntityById(db, worldId, row.entity_id) : null;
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
    markers: markerRows.map((m) => mapMarkerRow(db, worldId, m)),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readWorldSummaryFromFile(filePath: string): WorldSummary {
  return withWorldDb(filePath, (db) => {
    const row = db
      .prepare(
        `SELECT world_id, name, tagline, visual_style, kind, cover_preset, cover_asset_id, cover_image, enabled_tabs_json, created_at, updated_at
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
      enabledTabs = normalizeEnabledTabs(parsed, kind);
    } catch {
      // Fallback to default tabs
    }

    return {
      id: row.world_id,
      name: row.name,
      tagline: row.tagline ?? "",
      visualStyle: row.visual_style ?? "",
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

function deleteAssetIfUnused(db: DatabaseSync, assetId: string | null): void {
  if (!assetId) return;
  const used = db
    .prepare(
      `SELECT 1 FROM world_meta WHERE cover_asset_id = ?
       UNION ALL SELECT 1 FROM entities WHERE image_asset_id = ?
       UNION ALL SELECT 1 FROM maps WHERE image_asset_id = ?
       UNION ALL SELECT 1 FROM character_sheets WHERE image_asset_id = ?
       LIMIT 1`
    )
    .get(assetId, assetId, assetId, assetId);
  if (!used) {
    db.prepare(`DELETE FROM assets WHERE id = ?`).run(assetId);
  }
}

function saveImageAsset(
  db: DatabaseSync,
  dataUrl: string | null | undefined,
  oldAssetId: string | null
): string | null {
  if (dataUrl === undefined) {
    return oldAssetId;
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

function normalizeSheetRole(raw: string | undefined): SheetRole {
  return raw === "npc" ? "npc" : "jogador";
}

function parsePortraitCrop(raw: string): SheetPortraitCrop {
  try {
    const parsed = JSON.parse(raw) as Partial<SheetPortraitCrop>;
    return {
      color: typeof parsed.color === "string" && /^#[0-9a-f]{6}$/i.test(parsed.color)
        ? parsed.color
        : "#22a2e0",
      scale: typeof parsed.scale === "number" && Number.isFinite(parsed.scale) ? parsed.scale : 1,
      x: typeof parsed.x === "number" && Number.isFinite(parsed.x) ? parsed.x : 0,
      y: typeof parsed.y === "number" && Number.isFinite(parsed.y) ? parsed.y : 0,
    };
  } catch {
    return { color: "#22a2e0", scale: 1, x: 0, y: 0 };
  }
}

function mapSheetRow(worldId: string, row: CharacterSheetRow): CharacterSheet {
  let sections: SheetSection[] = [];
  let storySections: StorySection[] = [];
  try {
    const parsed = JSON.parse(row.sections_json);
    if (Array.isArray(parsed)) sections = parsed as SheetSection[];
  } catch {
    sections = [];
  }
  try {
    const parsed = JSON.parse(row.story_sections_json);
    if (Array.isArray(parsed)) storySections = parsed as StorySection[];
  } catch {
    storySections = [];
  }

  const imageAssetId = row.image_asset_id ?? null;
  return {
    id: row.id,
    name: row.name,
    role: normalizeSheetRole(row.role),
    systemName: row.system_name || "Personalizado",
    entityId: row.entity_id ?? null,
    imageAssetId,
    imageUrl: imageAssetId
      ? `/api/worlds/${encodeURIComponent(worldId)}/assets/${encodeURIComponent(imageAssetId)}`
      : null,
    portraitCrop: parsePortraitCrop(row.portrait_crop_json),
    sections,
    storySections,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTemplateRow(row: SheetTemplateRow): SheetTemplate {
  let sections: SheetSection[] = [];
  let storySections: StorySection[] = [];
  try {
    const parsed = JSON.parse(row.sections_json);
    if (Array.isArray(parsed)) sections = parsed as SheetSection[];
  } catch {
    sections = [];
  }
  try {
    const parsed = JSON.parse(row.story_sections_json);
    if (Array.isArray(parsed)) storySections = parsed as StorySection[];
  } catch {
    storySections = [];
  }

  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    systemName: row.system_name || "Personalizado",
    sections,
    storySections,
    isBuiltIn: false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseJsonSafe<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeQuickCreatureAttributes(raw: Partial<QuickCreatureAttributes> | undefined): QuickCreatureAttributes {
  const num = (val: unknown) =>
    typeof val === "number" && Number.isFinite(val) ? Math.max(1, Math.min(30, Math.trunc(val))) : 10;
  return {
    for: num(raw?.for),
    des: num(raw?.des),
    con: num(raw?.con),
    int: num(raw?.int),
    sab: num(raw?.sab),
    car: num(raw?.car),
  };
}

function normalizeQuickCreatureAttacks(raw: unknown): QuickCreatureAttack[] {
  if (!Array.isArray(raw)) return [];
  const validSaveAttrs = new Set(["FOR", "DES", "CON", "INT", "SAB", "CAR"]);
  return raw.map((item) => {
    const rec = (item && typeof item === "object" ? item : {}) as Partial<QuickCreatureAttack>;
    return {
      id: typeof rec.id === "string" && UUID_RE.test(rec.id) ? rec.id : crypto.randomUUID(),
      name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : "Ataque",
      mode: rec.mode === "salvaguarda" ? "salvaguarda" : "acerto",
      attackBonus:
        typeof rec.attackBonus === "number" && Number.isFinite(rec.attackBonus)
          ? Math.trunc(rec.attackBonus)
          : 0,
      saveDc:
        typeof rec.saveDc === "number" && Number.isFinite(rec.saveDc)
          ? Math.max(1, Math.trunc(rec.saveDc))
          : 13,
      saveAttr:
        typeof rec.saveAttr === "string" && validSaveAttrs.has(rec.saveAttr)
          ? (rec.saveAttr as QuickSaveAttr)
          : "DES",
      damageExpr:
        typeof rec.damageExpr === "string" && rec.damageExpr.trim() ? rec.damageExpr.trim() : "1d6",
    };
  });
}

function normalizeQuickCreatures(raw: unknown): QuickCreature[] {
  if (!Array.isArray(raw)) return [];
  const now = new Date().toISOString();
  return raw.map((item) => {
    const rec = (item && typeof item === "object" ? item : {}) as Partial<QuickCreature>;
    const hpMax =
      typeof rec.hpMax === "number" && Number.isFinite(rec.hpMax)
        ? Math.max(1, Math.trunc(rec.hpMax))
        : 10;
    const hpCurrent =
      typeof rec.hpCurrent === "number" && Number.isFinite(rec.hpCurrent)
        ? Math.max(0, Math.trunc(rec.hpCurrent))
        : hpMax;
    const ac =
      typeof rec.ac === "number" && Number.isFinite(rec.ac) ? Math.max(0, Math.trunc(rec.ac)) : 10;

    return {
      id: typeof rec.id === "string" && UUID_RE.test(rec.id) ? rec.id : crypto.randomUUID(),
      name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : "Criatura",
      hpCurrent,
      hpMax,
      ac,
      attributes: normalizeQuickCreatureAttributes(rec.attributes),
      attacks: normalizeQuickCreatureAttacks(rec.attacks),
      notes: typeof rec.notes === "string" ? rec.notes : "",
      conditions: Array.isArray(rec.conditions)
        ? rec.conditions.filter((c): c is string => typeof c === "string" && Boolean(c.trim()))
        : [],
      linkedEntityId:
        typeof rec.linkedEntityId === "string" && UUID_RE.test(rec.linkedEntityId)
          ? rec.linkedEntityId
          : null,
      createdAt: typeof rec.createdAt === "string" && rec.createdAt ? rec.createdAt : now,
      updatedAt: typeof rec.updatedAt === "string" && rec.updatedAt ? rec.updatedAt : now,
    };
  });
}

function mapQuickCreatureTemplateRow(row: QuickCreatureTemplateRow): QuickCreatureTemplate {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? "",
    hpMax: Math.max(1, Number(row.hp_max) || 10),
    ac: Math.max(0, Number(row.ac) || 10),
    attributes: normalizeQuickCreatureAttributes(
      parseJsonSafe<Partial<QuickCreatureAttributes>>(row.attributes_json, {})
    ),
    attacks: normalizeQuickCreatureAttacks(parseJsonSafe<unknown[]>(row.attacks_json, [])),
    notes: row.notes ?? "",
    isBuiltIn: false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapGmScreenRow(db: DatabaseSync, worldId: string, row: GmScreenRow): GmScreenState {
  const existingEntityIds = new Set(
    (db.prepare(`SELECT id FROM entities`).all() as Array<{ id: string }>).map((r) => r.id)
  );
  const existingSheetIds = new Set(
    (db.prepare(`SELECT id FROM character_sheets`).all() as Array<{ id: string }>).map((r) => r.id)
  );

  const filterExistingStrings = (arr: unknown, validSet: Set<string>): string[] => {
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of arr) {
      if (typeof item === "string" && validSet.has(item) && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out;
  };

  const rawSheetConditions = parseJsonSafe<Record<string, unknown>>(row.sheet_conditions_json, {});
  const sheetConditions: Record<string, string[]> = {};
  for (const [sheetId, conds] of Object.entries(rawSheetConditions)) {
    if (existingSheetIds.has(sheetId) && Array.isArray(conds)) {
      const cleaned = conds.filter((c): c is string => typeof c === "string" && Boolean(c.trim()));
      if (cleaned.length > 0) {
        sheetConditions[sheetId] = cleaned;
      }
    }
  }

  const rawInitiativeEntries = parseJsonSafe<unknown[]>(row.initiative_entries_json, []);
  const initiativeEntries: InitiativeEntry[] = Array.isArray(rawInitiativeEntries)
    ? rawInitiativeEntries.map((item) => {
        const rec = (item && typeof item === "object" ? item : {}) as Partial<InitiativeEntry>;
        const kind =
          rec.kind === "sheet" || rec.kind === "creature" || rec.kind === "custom"
            ? rec.kind
            : "custom";
        return {
          id: typeof rec.id === "string" && UUID_RE.test(rec.id) ? rec.id : crypto.randomUUID(),
          name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : "Participante",
          initiative:
            typeof rec.initiative === "number" && Number.isFinite(rec.initiative)
              ? Math.trunc(rec.initiative)
              : 0,
          kind,
          refId: typeof rec.refId === "string" && rec.refId ? rec.refId : null,
        };
      })
    : [];

  const round = Math.max(1, Math.trunc(Number(row.initiative_round) || 1));
  const rawIdx = Math.max(0, Math.trunc(Number(row.initiative_active_index) || 0));
  const activeIndex = initiativeEntries.length > 0 ? Math.min(rawIdx, initiativeEntries.length - 1) : 0;

  return {
    id: row.id,
    worldId,
    locationEntityIds: filterExistingStrings(
      parseJsonSafe<unknown[]>(row.location_entity_ids_json, []),
      existingEntityIds
    ),
    recentLocationEntityIds: filterExistingStrings(
      parseJsonSafe<unknown[]>(row.recent_location_entity_ids_json, []),
      existingEntityIds
    ),
    situationText: row.situation_text ?? "",
    situationTags: parseJsonSafe<unknown[]>(row.situation_tags_json, []).filter(
      (t): t is string => typeof t === "string" && Boolean(t.trim())
    ),
    pinnedSheetIds: filterExistingStrings(
      parseJsonSafe<unknown[]>(row.pinned_sheet_ids_json, []),
      existingSheetIds
    ),
    sheetConditions,
    quickCreatures: normalizeQuickCreatures(
      parseJsonSafe<unknown[]>(row.quick_creatures_json, [])
    ).map((creature) => ({
      ...creature,
      linkedEntityId:
        creature.linkedEntityId && existingEntityIds.has(creature.linkedEntityId)
          ? creature.linkedEntityId
          : null,
    })),
    initiativeRound: round,
    initiativeActiveIndex: activeIndex,
    initiativeEntries,
    quickNotes: row.quick_notes ?? "",
    panelOrder: normalizePanelOrder(parseJsonSafe<unknown[]>(row.panel_order_json, [])),
    panelSizes: normalizePanelSizes(parseJsonSafe<Record<string, unknown>>(row.panel_sizes_json, {})),
    narrationMode: Boolean(row.narration_mode),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function ensureGmScreenState(db: DatabaseSync, worldId: string): GmScreenState {
  const existing = db
    .prepare(
      `SELECT id, location_entity_ids_json, recent_location_entity_ids_json, situation_text,
              situation_tags_json, pinned_sheet_ids_json, sheet_conditions_json, quick_creatures_json,
              initiative_round, initiative_active_index, initiative_entries_json, quick_notes,
              panel_order_json, panel_sizes_json, narration_mode, created_at, updated_at
       FROM gm_screen_state
       LIMIT 1`
    )
    .get() as unknown as GmScreenRow | undefined;

  if (existing) {
    return mapGmScreenRow(db, worldId, existing);
  }

  const now = new Date().toISOString();
  const initial = createDefaultGmScreenState(worldId, now);
  db.prepare(
    `INSERT INTO gm_screen_state (
       id, location_entity_ids_json, recent_location_entity_ids_json, situation_text,
       situation_tags_json, pinned_sheet_ids_json, sheet_conditions_json, quick_creatures_json,
       initiative_round, initiative_active_index, initiative_entries_json, quick_notes,
       panel_order_json, panel_sizes_json, narration_mode, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    initial.id,
    JSON.stringify(initial.locationEntityIds),
    JSON.stringify(initial.recentLocationEntityIds),
    initial.situationText,
    JSON.stringify(initial.situationTags),
    JSON.stringify(initial.pinnedSheetIds),
    JSON.stringify(initial.sheetConditions),
    JSON.stringify(initial.quickCreatures),
    initial.initiativeRound,
    initial.initiativeActiveIndex,
    JSON.stringify(initial.initiativeEntries),
    initial.quickNotes,
    JSON.stringify(initial.panelOrder),
    JSON.stringify(initial.panelSizes),
    initial.narrationMode ? 1 : 0,
    initial.createdAt,
    initial.updatedAt
  );
  return initial;
}

function syncSheetToLinkedEntity(
  db: DatabaseSync,
  worldId: string,
  sheet: CharacterSheet
): void {
  if (!sheet.entityId) return;
  const entity = readEntityById(db, worldId, sheet.entityId);
  if (!entity) return;

  const findStoryContent = (needle: string): string => {
    const found = sheet.storySections.find((sec) =>
      sec.title.toLowerCase().includes(needle.toLowerCase())
    );
    return found?.content ?? "";
  };

  const aparencia = findStoryContent("aparência") || findStoryContent("aparencia");
  const personalidade = findStoryContent("personalidade");
  const historia = findStoryContent("história") || findStoryContent("historia");

  const nextData: Record<string, string> = {
    ...entity.data,
    cor: sheet.portraitCrop.color,
    imagem_escala: String(sheet.portraitCrop.scale),
    imagem_x: String(sheet.portraitCrop.x),
    imagem_y: String(sheet.portraitCrop.y),
  };

  if (aparencia.trim()) nextData.aparencia = aparencia;
  if (personalidade.trim()) nextData.personalidade = personalidade;
  if (historia.trim()) nextData.historia = historia;

  const allStoryText = sheet.storySections.map((s) => `${s.title}: ${s.content}`).join("\n");
  const nextImageAssetId = sheet.imageAssetId ?? entity.imageAssetId;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE entities
     SET image_asset_id = ?, data_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextImageAssetId, JSON.stringify(nextData), now, entity.id);

  syncMentionRelations(db, entity.id, entity.summary, {
    ...nextData,
    __story_sync: allStoryText,
  });
}

function insertEntityInDb(db: DatabaseSync, worldId: string, input: CreateEntityInput): WorldEntity {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("O nome da entidade não pode ficar vazio.");
  }

  const id = crypto.randomUUID();
  const type = normalizeEntityType(input.type);
  const summary = (input.summary ?? "").trim();
  const rawData = { ...(input.data ?? {}) };
  if (type === "evento") {
    rawData.origem = normalizeEventOrigin(rawData.origem);
  }
  const dataJson = JSON.stringify(rawData);
  const imageAssetId = saveImageAsset(db, input.imageDataUrl, null);
  const visibility = normalizeVisibility(input.visibility);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO entities (id, type, name, summary, image_asset_id, data_json, visibility, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, type, trimmedName, summary, imageAssetId, dataJson, visibility, now, now);

  syncMentionRelations(db, id, summary, rawData);
  db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
  return readEntityById(db, worldId, id)!;
}

export class SqliteWorldRepository implements WorldRepository {
  readonly worldsDir: string;
  readonly trashDir: string;
  readonly backupConfigPath: string;
  readonly aiConfigPath: string;
  private readonly aiProvider: AiCombinedProvider;
  private backupTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    worldsDir = path.resolve(process.cwd(), "mundos"),
    aiProvider: AiCombinedProvider = new StandardAiTextProvider()
  ) {
    this.worldsDir = worldsDir;
    this.trashDir = path.join(worldsDir, "_lixeira");
    this.backupConfigPath = path.join(worldsDir, "atlas-backup-config.json");
    this.aiConfigPath = path.join(worldsDir, "atlas-ai-config.json");
    this.aiProvider = aiProvider;
    this.ensureDirs();
    this.startAutoBackupLoop();
  }

  private readStoredAiConfig(): StoredAiConfig {
    const now = new Date().toISOString();
    const defaults: StoredAiConfig = {
      id: crypto.randomUUID(),
      provider: "ollama",
      model: DEFAULT_MODELS_BY_PROVIDER.ollama,
      baseUrl: DEFAULT_URLS_BY_PROVIDER.ollama,
      apiKey: "",
      imageProvider: "openai",
      imageModel: DEFAULT_IMAGE_MODELS_BY_PROVIDER.openai,
      imageBaseUrl: DEFAULT_IMAGE_URLS_BY_PROVIDER.openai,
      imageApiKey: "",
      updatedAt: now,
    };

    if (!fs.existsSync(this.aiConfigPath)) {
      return defaults;
    }

    try {
      const raw = JSON.parse(fs.readFileSync(this.aiConfigPath, "utf8")) as Partial<StoredAiConfig>;
      const provider: AiProviderKind =
        raw.provider === "claude" ||
        raw.provider === "gemini" ||
        raw.provider === "openai" ||
        raw.provider === "custom_openai"
          ? raw.provider
          : "ollama";
      const imageProvider: AiImageProviderKind =
        raw.imageProvider === "gemini" ||
        raw.imageProvider === "custom_openai" ||
        raw.imageProvider === "openai"
          ? raw.imageProvider
          : provider === "gemini"
            ? "gemini"
            : "openai";
      return {
        id: typeof raw.id === "string" && UUID_RE.test(raw.id) ? raw.id : defaults.id,
        provider,
        model:
          typeof raw.model === "string" && raw.model.trim()
            ? raw.model.trim()
            : DEFAULT_MODELS_BY_PROVIDER[provider],
        baseUrl:
          typeof raw.baseUrl === "string" && raw.baseUrl.trim()
            ? raw.baseUrl.trim()
            : DEFAULT_URLS_BY_PROVIDER[provider],
        apiKey: typeof raw.apiKey === "string" ? raw.apiKey : "",
        imageProvider,
        imageModel:
          typeof raw.imageModel === "string" && raw.imageModel.trim()
            ? raw.imageModel.trim()
            : DEFAULT_IMAGE_MODELS_BY_PROVIDER[imageProvider],
        imageBaseUrl:
          typeof raw.imageBaseUrl === "string" && raw.imageBaseUrl.trim()
            ? raw.imageBaseUrl.trim()
            : DEFAULT_IMAGE_URLS_BY_PROVIDER[imageProvider],
        imageApiKey: typeof raw.imageApiKey === "string" ? raw.imageApiKey : "",
        updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
      };
    } catch {
      return defaults;
    }
  }

  private toAiConfigView(cfg: StoredAiConfig): AiConfigView {
    const effectiveKey = resolveEffectiveApiKey(cfg);
    const effectiveImageKey = resolveEffectiveImageApiKey(cfg);
    return {
      id: cfg.id,
      provider: cfg.provider,
      model: cfg.model,
      baseUrl: cfg.baseUrl,
      hasApiKey: effectiveKey.length > 0,
      apiKeyMasked: maskApiKey(effectiveKey),
      imageProvider: cfg.imageProvider,
      imageModel: cfg.imageModel,
      imageBaseUrl: cfg.imageBaseUrl,
      hasImageApiKey: effectiveImageKey.length > 0,
      imageApiKeyMasked: maskApiKey(effectiveImageKey),
      updatedAt: cfg.updatedAt,
    };
  }

  private startAutoBackupLoop(): void {
    this.backupTimer = setInterval(() => {
      void this.checkScheduledBackup();
    }, 60_000);
    this.backupTimer.unref();
  }

  private readBackupConfig(): BackupConfig {
    const now = new Date().toISOString();
    const defaults: BackupConfig = {
      id: crypto.randomUUID(),
      enabled: false,
      backupDir: path.join(this.worldsDir, "_backups"),
      keepVersions: 5,
      intervalMinutes: 15,
      lastBackupAt: null,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    };

    if (!fs.existsSync(this.backupConfigPath)) {
      return defaults;
    }

    try {
      const raw = JSON.parse(fs.readFileSync(this.backupConfigPath, "utf8")) as Partial<BackupConfig>;
      return {
        id: typeof raw.id === "string" && UUID_RE.test(raw.id) ? raw.id : defaults.id,
        enabled: Boolean(raw.enabled),
        backupDir:
          typeof raw.backupDir === "string" && raw.backupDir.trim()
            ? raw.backupDir.trim()
            : defaults.backupDir,
        keepVersions:
          typeof raw.keepVersions === "number" && Number.isFinite(raw.keepVersions)
            ? Math.max(1, Math.min(30, Math.trunc(raw.keepVersions)))
            : 5,
        intervalMinutes:
          typeof raw.intervalMinutes === "number" && Number.isFinite(raw.intervalMinutes)
            ? Math.max(1, Math.min(1440, Math.trunc(raw.intervalMinutes)))
            : 15,
        lastBackupAt: typeof raw.lastBackupAt === "string" ? raw.lastBackupAt : null,
        lastError: typeof raw.lastError === "string" ? raw.lastError : null,
        createdAt: typeof raw.createdAt === "string" ? raw.createdAt : now,
        updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : now,
      };
    } catch {
      return defaults;
    }
  }

  private writeBackupConfig(config: BackupConfig): void {
    this.ensureDirs();
    fs.writeFileSync(this.backupConfigPath, JSON.stringify(config, null, 2), "utf8");
  }

  private detectBackupFolderSuggestions(): BackupFolderSuggestion[] {
    const suggestions: BackupFolderSuggestion[] = [
      {
        label: "Pasta padrão do Atlas (_backups)",
        path: path.join(this.worldsDir, "_backups"),
      },
    ];
    const home = os.homedir();
    const candidates = [
      { label: "Google Drive", sub: path.join(home, "Google Drive") },
      { label: "Meu Drive", sub: path.join(home, "Meu Drive") },
      { label: "OneDrive", sub: path.join(home, "OneDrive") },
      { label: "Dropbox", sub: path.join(home, "Dropbox") },
      { label: "Documentos", sub: path.join(home, "Documents") },
    ];
    for (const c of candidates) {
      if (fs.existsSync(c.sub)) {
        suggestions.push({
          label: `${c.label} (Backups Atlas)`,
          path: path.join(c.sub, "Backups Atlas"),
        });
      }
    }
    return suggestions;
  }

  private listSnapshotEntries(backupDir: string, filterWorldId?: string): BackupSnapshotEntry[] {
    if (!backupDir || !fs.existsSync(backupDir)) {
      return [];
    }
    const entries = fs.readdirSync(backupDir, { withFileTypes: true });
    const result: BackupSnapshotEntry[] = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".sqlite")) continue;
      const fullPath = path.join(backupDir, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        const summary = readWorldSummaryFromFile(fullPath);
        if (filterWorldId && summary.id !== filterWorldId) continue;
        result.push({
          id: crypto.randomUUID(),
          fileName: entry.name,
          worldId: summary.id,
          worldName: summary.name,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        });
      } catch {
        // Ignore unrelated or corrupt sqlite files
      }
    }

    return result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private async checkScheduledBackup(): Promise<void> {
    const config = this.readBackupConfig();
    if (!config.enabled || !config.backupDir.trim()) return;

    const lastMs = config.lastBackupAt ? new Date(config.lastBackupAt).getTime() : 0;
    const dueMs = config.intervalMinutes * 60_000;
    if (Date.now() - lastMs < dueMs) return;

    try {
      await this.runBackupNow();
    } catch {
      // Errors are persisted onto config.lastError inside runBackupNow
    }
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
          id, world_id, name, tagline, visual_style, kind, cover_preset, cover_asset_id, cover_image, enabled_tabs_json, created_at, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`
      ).run(
        id,
        trimmedName,
        (input.tagline ?? "").trim(),
        (input.visualStyle ?? "").trim(),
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
    const nextVisualStyle =
      input.visualStyle !== undefined ? input.visualStyle.trim() : current.visualStyle;
    const nextKind = input.kind !== undefined ? normalizeKind(input.kind) : current.kind;
    const nextCoverPreset =
      input.coverPreset !== undefined ? normalizeCoverPreset(input.coverPreset) : current.coverPreset;
    const nextTabs =
      input.enabledTabs !== undefined
        ? normalizeEnabledTabs(input.enabledTabs, nextKind)
        : current.enabledTabs;
    const now = new Date().toISOString();

    withWorldDb(filePath, (db) => {
      const nextCoverAssetId = saveImageAsset(db, input.coverImage, current.coverAssetId);
      db.prepare(
        `UPDATE world_meta
         SET name = ?,
             tagline = ?,
             visual_style = ?,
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
        nextVisualStyle,
        nextKind,
        nextCoverPreset,
        nextCoverAssetId,
        JSON.stringify(nextTabs),
        now
      );

      if (current.coverAssetId && current.coverAssetId !== nextCoverAssetId) {
        deleteAssetIfUnused(db, current.coverAssetId);
      }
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
          `SELECT id, type, name, summary, image_asset_id, data_json, visibility, created_at, updated_at
           FROM entities
           ORDER BY name COLLATE NOCASE ASC`
        )
        .all() as unknown as EntityRow[];
      return rows.map((row) => mapEntityRow(worldId, row));
    });
  }

  async createEntity(worldId: string, input: CreateEntityInput): Promise<WorldEntity> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => insertEntityInDb(db, worldId, input));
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
      const current = readEntityById(db, worldId, safeEntityId);
      if (!current) {
        return null;
      }

      const nextName = input.name !== undefined ? input.name.trim() : current.name;
      if (!nextName) {
        throw new Error("O nome da entidade não pode ficar vazio.");
      }

      const nextType = input.type !== undefined ? normalizeEntityType(input.type) : current.type;
      const nextSummary = input.summary !== undefined ? input.summary : current.summary;
      const nextData = input.data !== undefined ? { ...current.data, ...input.data } : { ...current.data };
      if (nextType === "evento") {
        nextData.origem = normalizeEventOrigin(nextData.origem);
      }
      const nextVisibility =
        input.visibility !== undefined ? normalizeVisibility(input.visibility) : current.visibility;
      const nextImageAssetId = saveImageAsset(db, input.imageDataUrl, current.imageAssetId);
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE entities
         SET type = ?, name = ?, summary = ?, image_asset_id = ?, data_json = ?, visibility = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        nextType,
        nextName,
        nextSummary,
        nextImageAssetId,
        JSON.stringify(nextData),
        nextVisibility,
        now,
        safeEntityId
      );

      if (current.imageAssetId && current.imageAssetId !== nextImageAssetId) {
        deleteAssetIfUnused(db, current.imageAssetId);
      }

      syncMentionRelations(db, safeEntityId, nextSummary, nextData);
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return readEntityById(db, worldId, safeEntityId);
    });
  }

  async deleteEntity(worldId: string, entityId: string): Promise<DeletedEntitySnapshot | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return null;
    }
    const safeEntityId = assertValidUuid(entityId, "entidade");

    return withWorldDb(filePath, (db) => {
      const entity = readEntityById(db, worldId, safeEntityId);
      if (!entity) {
        return null;
      }

      let imageDataUrl: string | null = null;
      if (entity.imageAssetId) {
        const assetRow = db
          .prepare(`SELECT mime_type, data_base64 FROM assets WHERE id = ?`)
          .get(entity.imageAssetId) as AssetRow | undefined;
        if (assetRow) {
          imageDataUrl = `data:${assetRow.mime_type};base64,${assetRow.data_base64}`;
        }
      }

      const relationRows = db
        .prepare(
          `SELECT id, from_entity_id, to_entity_id, relation_type, notes, created_at, updated_at
           FROM relations
           WHERE from_entity_id = ? OR to_entity_id = ?`
        )
        .all(safeEntityId, safeEntityId) as unknown as RelationRow[];

      const markerRows = db
        .prepare(`SELECT id FROM map_markers WHERE entity_id = ?`)
        .all(safeEntityId) as Array<{ id: string }>;

      db.prepare(`DELETE FROM entities WHERE id = ?`).run(safeEntityId);
      if (entity.imageAssetId) {
        db.prepare(`DELETE FROM assets WHERE id = ?`).run(entity.imageAssetId);
      }
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(new Date().toISOString());

      return {
        entity,
        imageDataUrl,
        relations: relationRows.map(mapRelationRow),
        markerIds: markerRows.map((m) => m.id),
      };
    });
  }

  async restoreEntity(worldId: string, snapshot: DeletedEntitySnapshot): Promise<WorldEntity> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const { entity, imageDataUrl, relations, markerIds } = snapshot;
    const safeId = assertValidUuid(entity.id, "entidade");

    return withWorldDb(filePath, (db) => {
      const existing = readEntityById(db, worldId, safeId);
      if (existing) {
        return existing;
      }

      const restoredAssetId = saveImageAsset(db, imageDataUrl, null);
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO entities (id, type, name, summary, image_asset_id, data_json, visibility, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        safeId,
        normalizeEntityType(entity.type),
        entity.name,
        entity.summary ?? "",
        restoredAssetId,
        JSON.stringify(entity.data ?? {}),
        normalizeVisibility(entity.visibility),
        entity.createdAt || now,
        now
      );

      for (const rel of relations) {
        const otherId = rel.fromEntityId === safeId ? rel.toEntityId : rel.fromEntityId;
        const otherExists = db.prepare(`SELECT id FROM entities WHERE id = ?`).get(otherId);
        if (otherExists) {
          db.prepare(
            `INSERT OR IGNORE INTO relations (id, from_entity_id, to_entity_id, relation_type, notes, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).run(
            assertValidUuid(rel.id, "relação"),
            rel.fromEntityId,
            rel.toEntityId,
            rel.relationType,
            rel.notes ?? "",
            rel.createdAt || now,
            rel.updatedAt || now
          );
        }
      }

      for (const markerId of markerIds) {
        db.prepare(`UPDATE map_markers SET entity_id = ? WHERE id = ?`).run(safeId, markerId);
      }

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return readEntityById(db, worldId, safeId)!;
    });
  }

  async listRelations(worldId: string): Promise<EntityRelation[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(
          `SELECT id, from_entity_id, to_entity_id, relation_type, notes, created_at, updated_at
           FROM relations
           ORDER BY created_at ASC`
        )
        .all() as unknown as RelationRow[];
      return rows.map(mapRelationRow);
    });
  }

  async createRelation(worldId: string, input: CreateRelationInput): Promise<EntityRelation> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const fromId = assertValidUuid(input.fromEntityId, "entidade de origem");
    const toId = assertValidUuid(input.toEntityId, "entidade de destino");
    if (fromId === toId) {
      throw new Error("Escolha duas entidades diferentes para criar uma relação.");
    }

    const relationType = (input.relationType ?? "ligada_a").trim() || "ligada_a";
    const notes = (input.notes ?? "").trim();

    return withWorldDb(filePath, (db) => {
      const fromExists = readEntityById(db, worldId, fromId);
      const toExists = readEntityById(db, worldId, toId);
      if (!fromExists || !toExists) {
        throw new Error("Uma das entidades escolhidas não existe neste projeto.");
      }

      const duplicate = db
        .prepare(
          `SELECT id, from_entity_id, to_entity_id, relation_type, notes, created_at, updated_at
           FROM relations
           WHERE from_entity_id = ? AND to_entity_id = ? AND relation_type = ?`
        )
        .get(fromId, toId, relationType) as RelationRow | undefined;

      if (duplicate) {
        return mapRelationRow(duplicate);
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO relations (id, from_entity_id, to_entity_id, relation_type, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(id, fromId, toId, relationType, notes, now, now);

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const created = db
        .prepare(
          `SELECT id, from_entity_id, to_entity_id, relation_type, notes, created_at, updated_at
           FROM relations WHERE id = ?`
        )
        .get(id) as unknown as RelationRow;
      return mapRelationRow(created);
    });
  }

  async deleteRelation(worldId: string, relationId: string): Promise<boolean> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return false;
    }
    const safeRelId = assertValidUuid(relationId, "relação");

    return withWorldDb(filePath, (db) => {
      const info = db.prepare(`DELETE FROM relations WHERE id = ?`).run(safeRelId);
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

      if (current.image_asset_id && current.image_asset_id !== nextAssetId) {
        deleteAssetIfUnused(db, current.image_asset_id);
      }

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
        const existing = readEntityById(db, worldId, safeEntityId);
        if (!existing) {
          throw new Error("A entidade escolhida não existe neste projeto.");
        }
        entityId = existing.id;
      } else if (input.newEntity) {
        const createdEntity = insertEntityInDb(db, worldId, input.newEntity);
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
      return mapMarkerRow(db, worldId, row);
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
          const existing = readEntityById(db, worldId, safeEntityId);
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
      return mapMarkerRow(db, worldId, updated);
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

  async listSheets(worldId: string): Promise<CharacterSheet[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(
          `SELECT id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
           FROM character_sheets
           ORDER BY updated_at DESC`
        )
        .all() as unknown as CharacterSheetRow[];
      return rows.map((row) => mapSheetRow(worldId, row));
    });
  }

  async getSheet(worldId: string, sheetId: string): Promise<CharacterSheet | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return null;
    }
    const safeSheetId = assertValidUuid(sheetId, "ficha");

    return withWorldDb(filePath, (db) => {
      const row = db
        .prepare(
          `SELECT id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
           FROM character_sheets
           WHERE id = ?`
        )
        .get(safeSheetId) as unknown as CharacterSheetRow | undefined;
      return row ? mapSheetRow(worldId, row) : null;
    });
  }

  async createSheet(worldId: string, input: CreateSheetInput): Promise<CharacterSheet> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error("Dê um nome para a ficha.");
    }

    return withWorldDb(filePath, (db) => {
      const builtIns = getBuiltInSheetTemplates();
      let chosenTemplate = builtIns.find((t) => t.id === input.templateId);

      if (!chosenTemplate && input.templateId) {
        const safeTplId = assertValidUuid(input.templateId, "template");
        const tplRow = db
          .prepare(
            `SELECT id, name, description, system_name, sections_json, story_sections_json, created_at, updated_at
             FROM sheet_templates WHERE id = ?`
          )
          .get(safeTplId) as unknown as SheetTemplateRow | undefined;
        if (tplRow) {
          chosenTemplate = mapTemplateRow(tplRow);
        }
      }

      if (!chosenTemplate) {
        chosenTemplate = createDnd5eTemplate();
      }

      let entityId: string | null = null;
      let inheritedAssetId: string | null = null;
      let inheritedCrop: SheetPortraitCrop | null = null;
      let inheritedAparencia = "";
      let inheritedPersonalidade = "";
      let inheritedHistoria = "";

      if (input.entityId) {
        const safeEntityId = assertValidUuid(input.entityId, "entidade");
        const linked = readEntityById(db, worldId, safeEntityId);
        if (!linked) {
          throw new Error("O personagem escolhido não existe neste projeto.");
        }
        entityId = linked.id;
        inheritedAssetId = linked.imageAssetId;
        if (linked.data.cor || linked.data.imagem_escala) {
          inheritedCrop = {
            color: linked.data.cor || "#22a2e0",
            scale: Number(linked.data.imagem_escala || 1) || 1,
            x: Number(linked.data.imagem_x || 0) || 0,
            y: Number(linked.data.imagem_y || 0) || 0,
          };
        }
        inheritedAparencia = linked.data.aparencia ?? "";
        inheritedPersonalidade = linked.data.personalidade ?? "";
        inheritedHistoria = linked.data.historia ?? linked.summary ?? "";
      } else if (input.createLinkedEntity) {
        const createdEnt = insertEntityInDb(db, worldId, {
          name: trimmedName,
          type: "personagem",
        });
        entityId = createdEnt.id;
      }

      const sheet = instantiateSheetFromTemplate(chosenTemplate, {
        name: trimmedName,
        role: normalizeSheetRole(input.role),
        entityId,
      });

      if (inheritedCrop) {
        sheet.portraitCrop = inheritedCrop;
      }
      if (inheritedAparencia || inheritedPersonalidade || inheritedHistoria) {
        sheet.storySections = sheet.storySections.map((sec) => {
          const lower = sec.title.toLowerCase();
          if (lower.includes("apar") && inheritedAparencia) {
            return { ...sec, content: inheritedAparencia };
          }
          if (lower.includes("person") && inheritedPersonalidade) {
            return { ...sec, content: inheritedPersonalidade };
          }
          if (lower.includes("hist") && inheritedHistoria) {
            return { ...sec, content: inheritedHistoria };
          }
          return sec;
        });
      }

      db.prepare(
        `INSERT INTO character_sheets (
          id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        sheet.id,
        sheet.name,
        sheet.role,
        sheet.systemName,
        sheet.entityId,
        inheritedAssetId,
        JSON.stringify(sheet.portraitCrop),
        JSON.stringify(sheet.sections),
        JSON.stringify(sheet.storySections),
        sheet.createdAt,
        sheet.updatedAt
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(sheet.createdAt);

      const createdRow = db
        .prepare(
          `SELECT id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
           FROM character_sheets WHERE id = ?`
        )
        .get(sheet.id) as unknown as CharacterSheetRow;
      return mapSheetRow(worldId, createdRow);
    });
  }

  async updateSheet(
    worldId: string,
    sheetId: string,
    input: UpdateSheetInput
  ): Promise<CharacterSheet | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return null;
    }
    const safeSheetId = assertValidUuid(sheetId, "ficha");

    return withWorldDb(filePath, (db) => {
      const currentRow = db
        .prepare(
          `SELECT id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
           FROM character_sheets WHERE id = ?`
        )
        .get(safeSheetId) as unknown as CharacterSheetRow | undefined;

      if (!currentRow) {
        return null;
      }

      const current = mapSheetRow(worldId, currentRow);
      const nextName = input.name !== undefined ? input.name.trim() : current.name;
      if (!nextName) {
        throw new Error("O nome da ficha não pode ficar vazio.");
      }

      const nextRole = input.role !== undefined ? normalizeSheetRole(input.role) : current.role;
      const nextSystemName =
        input.systemName !== undefined ? input.systemName.trim() || current.systemName : current.systemName;

      let nextEntityId = current.entityId;
      if (input.entityId !== undefined) {
        if (input.entityId === null) {
          nextEntityId = null;
        } else {
          const safeEntityId = assertValidUuid(input.entityId, "entidade");
          const exists = readEntityById(db, worldId, safeEntityId);
          if (!exists) {
            throw new Error("A entidade escolhida não existe neste projeto.");
          }
          nextEntityId = exists.id;
        }
      }

      const nextAssetId = saveImageAsset(db, input.imageDataUrl, current.imageAssetId);
      const nextCrop = input.portraitCrop ?? current.portraitCrop;
      const nextSections = input.sections ?? current.sections;
      const nextStorySections = input.storySections ?? current.storySections;
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE character_sheets
         SET name = ?, role = ?, system_name = ?, entity_id = ?, image_asset_id = ?, portrait_crop_json = ?, sections_json = ?, story_sections_json = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        nextName,
        nextRole,
        nextSystemName,
        nextEntityId,
        nextAssetId,
        JSON.stringify(nextCrop),
        JSON.stringify(nextSections),
        JSON.stringify(nextStorySections),
        now,
        safeSheetId
      );

      if (current.imageAssetId && current.imageAssetId !== nextAssetId) {
        deleteAssetIfUnused(db, current.imageAssetId);
      }

      const updatedRow = db
        .prepare(
          `SELECT id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
           FROM character_sheets WHERE id = ?`
        )
        .get(safeSheetId) as unknown as CharacterSheetRow;
      const updated = mapSheetRow(worldId, updatedRow);

      syncSheetToLinkedEntity(db, worldId, updated);
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return updated;
    });
  }

  async deleteSheet(worldId: string, sheetId: string): Promise<DeletedSheetSnapshot | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return null;
    }
    const safeSheetId = assertValidUuid(sheetId, "ficha");

    return withWorldDb(filePath, (db) => {
      const row = db
        .prepare(
          `SELECT id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
           FROM character_sheets WHERE id = ?`
        )
        .get(safeSheetId) as unknown as CharacterSheetRow | undefined;

      if (!row) {
        return null;
      }

      const sheet = mapSheetRow(worldId, row);
      let imageDataUrl: string | null = null;
      if (sheet.imageAssetId) {
        const asset = db
          .prepare(`SELECT mime_type, data_base64 FROM assets WHERE id = ?`)
          .get(sheet.imageAssetId) as AssetRow | undefined;
        if (asset) {
          imageDataUrl = `data:${asset.mime_type};base64,${asset.data_base64}`;
        }
      }

      db.prepare(`DELETE FROM character_sheets WHERE id = ?`).run(safeSheetId);
      deleteAssetIfUnused(db, sheet.imageAssetId);
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(new Date().toISOString());

      return {
        sheet,
        imageDataUrl,
      };
    });
  }

  async restoreSheet(worldId: string, snapshot: DeletedSheetSnapshot): Promise<CharacterSheet> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const { sheet, imageDataUrl } = snapshot;
    const safeId = assertValidUuid(sheet.id, "ficha");

    return withWorldDb(filePath, (db) => {
      const existing = db
        .prepare(
          `SELECT id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
           FROM character_sheets WHERE id = ?`
        )
        .get(safeId) as unknown as CharacterSheetRow | undefined;

      if (existing) {
        return mapSheetRow(worldId, existing);
      }

      let restoredEntityId = sheet.entityId;
      if (restoredEntityId) {
        const entExists = readEntityById(db, worldId, restoredEntityId);
        if (!entExists) restoredEntityId = null;
      }

      const restoredAssetId = saveImageAsset(db, imageDataUrl, null);
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO character_sheets (
          id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        safeId,
        sheet.name,
        normalizeSheetRole(sheet.role),
        sheet.systemName,
        restoredEntityId,
        restoredAssetId,
        JSON.stringify(sheet.portraitCrop),
        JSON.stringify(sheet.sections),
        JSON.stringify(sheet.storySections),
        sheet.createdAt || now,
        now
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const row = db
        .prepare(
          `SELECT id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
           FROM character_sheets WHERE id = ?`
        )
        .get(safeId) as unknown as CharacterSheetRow;
      return mapSheetRow(worldId, row);
    });
  }

  async listSheetTemplates(worldId: string): Promise<SheetTemplate[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(
          `SELECT id, name, description, system_name, sections_json, story_sections_json, created_at, updated_at
           FROM sheet_templates
           ORDER BY created_at DESC`
        )
        .all() as unknown as SheetTemplateRow[];
      return [...getBuiltInSheetTemplates(), ...rows.map(mapTemplateRow)];
    });
  }

  async createSheetTemplate(
    worldId: string,
    input: CreateSheetTemplateInput
  ): Promise<SheetTemplate> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error("Dê um nome ao template.");
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    return withWorldDb(filePath, (db) => {
      db.prepare(
        `INSERT INTO sheet_templates (id, name, description, system_name, sections_json, story_sections_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        trimmedName,
        (input.description ?? "").trim(),
        (input.systemName ?? "Personalizado").trim() || "Personalizado",
        JSON.stringify(input.sections ?? []),
        JSON.stringify(input.storySections ?? []),
        now,
        now
      );

      const row = db
        .prepare(
          `SELECT id, name, description, system_name, sections_json, story_sections_json, created_at, updated_at
           FROM sheet_templates WHERE id = ?`
        )
        .get(id) as unknown as SheetTemplateRow;
      return mapTemplateRow(row);
    });
  }

  async deleteSheetTemplate(worldId: string, templateId: string): Promise<boolean> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return false;
    }
    const safeTplId = assertValidUuid(templateId, "template");

    return withWorldDb(filePath, (db) => {
      const info = db.prepare(`DELETE FROM sheet_templates WHERE id = ?`).run(safeTplId);
      return Number(info.changes) > 0;
    });
  }

  async getGmScreenState(worldId: string): Promise<GmScreenState> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => ensureGmScreenState(db, worldId));
  }

  async updateGmScreenState(worldId: string, input: UpdateGmScreenInput): Promise<GmScreenState> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const current = ensureGmScreenState(db, worldId);
      const now = new Date().toISOString();

      const next: GmScreenState = {
        ...current,
        locationEntityIds:
          input.locationEntityIds !== undefined ? input.locationEntityIds : current.locationEntityIds,
        recentLocationEntityIds:
          input.recentLocationEntityIds !== undefined
            ? input.recentLocationEntityIds.slice(0, 12)
            : current.recentLocationEntityIds,
        situationText:
          input.situationText !== undefined ? input.situationText : current.situationText,
        situationTags:
          input.situationTags !== undefined ? input.situationTags : current.situationTags,
        pinnedSheetIds:
          input.pinnedSheetIds !== undefined ? input.pinnedSheetIds : current.pinnedSheetIds,
        sheetConditions:
          input.sheetConditions !== undefined ? input.sheetConditions : current.sheetConditions,
        quickCreatures:
          input.quickCreatures !== undefined
            ? normalizeQuickCreatures(input.quickCreatures)
            : current.quickCreatures,
        initiativeRound:
          input.initiativeRound !== undefined
            ? Math.max(1, Math.trunc(input.initiativeRound))
            : current.initiativeRound,
        initiativeActiveIndex:
          input.initiativeActiveIndex !== undefined
            ? Math.max(0, Math.trunc(input.initiativeActiveIndex))
            : current.initiativeActiveIndex,
        initiativeEntries:
          input.initiativeEntries !== undefined
            ? input.initiativeEntries
            : current.initiativeEntries,
        quickNotes: input.quickNotes !== undefined ? input.quickNotes : current.quickNotes,
        panelOrder:
          input.panelOrder !== undefined
            ? normalizePanelOrder(input.panelOrder)
            : current.panelOrder,
        panelSizes:
          input.panelSizes !== undefined
            ? normalizePanelSizes(input.panelSizes)
            : current.panelSizes,
        narrationMode:
          input.narrationMode !== undefined ? Boolean(input.narrationMode) : current.narrationMode,
        updatedAt: now,
      };

      db.prepare(
        `UPDATE gm_screen_state SET
           location_entity_ids_json = ?,
           recent_location_entity_ids_json = ?,
           situation_text = ?,
           situation_tags_json = ?,
           pinned_sheet_ids_json = ?,
           sheet_conditions_json = ?,
           quick_creatures_json = ?,
           initiative_round = ?,
           initiative_active_index = ?,
           initiative_entries_json = ?,
           quick_notes = ?,
           panel_order_json = ?,
           panel_sizes_json = ?,
           narration_mode = ?,
           updated_at = ?
         WHERE id = ?`
      ).run(
        JSON.stringify(next.locationEntityIds),
        JSON.stringify(next.recentLocationEntityIds),
        next.situationText,
        JSON.stringify(next.situationTags),
        JSON.stringify(next.pinnedSheetIds),
        JSON.stringify(next.sheetConditions),
        JSON.stringify(next.quickCreatures),
        next.initiativeRound,
        next.initiativeActiveIndex,
        JSON.stringify(next.initiativeEntries),
        next.quickNotes,
        JSON.stringify(next.panelOrder),
        JSON.stringify(next.panelSizes),
        next.narrationMode ? 1 : 0,
        now,
        current.id
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return ensureGmScreenState(db, worldId);
    });
  }

  async listQuickCreatureTemplates(worldId: string): Promise<QuickCreatureTemplate[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(
          `SELECT id, name, description, hp_max, ac, attributes_json, attacks_json, notes, created_at, updated_at
           FROM quick_creature_templates
           ORDER BY created_at DESC`
        )
        .all() as unknown as QuickCreatureTemplateRow[];
      return [...BUILT_IN_QUICK_CREATURE_TEMPLATES, ...rows.map(mapQuickCreatureTemplateRow)];
    });
  }

  async createQuickCreatureTemplate(
    worldId: string,
    input: CreateQuickCreatureTemplateInput
  ): Promise<QuickCreatureTemplate> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error("Dê um nome ao modelo rápido.");
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const hpMax = Math.max(1, Math.trunc(Number(input.hpMax) || 10));
    const ac = Math.max(0, Math.trunc(Number(input.ac) || 10));
    const attrs = normalizeQuickCreatureAttributes(input.attributes);
    const attacks = normalizeQuickCreatureAttacks(input.attacks);

    return withWorldDb(filePath, (db) => {
      db.prepare(
        `INSERT INTO quick_creature_templates (
           id, name, description, hp_max, ac, attributes_json, attacks_json, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        trimmedName,
        (input.description ?? "").trim(),
        hpMax,
        ac,
        JSON.stringify(attrs),
        JSON.stringify(attacks),
        (input.notes ?? "").trim(),
        now,
        now
      );

      const row = db
        .prepare(
          `SELECT id, name, description, hp_max, ac, attributes_json, attacks_json, notes, created_at, updated_at
           FROM quick_creature_templates WHERE id = ?`
        )
        .get(id) as unknown as QuickCreatureTemplateRow;
      return mapQuickCreatureTemplateRow(row);
    });
  }

  async deleteQuickCreatureTemplate(worldId: string, templateId: string): Promise<boolean> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      return false;
    }
    const safeId = assertValidUuid(templateId, "modelo rápido");

    return withWorldDb(filePath, (db) => {
      const info = db.prepare(`DELETE FROM quick_creature_templates WHERE id = ?`).run(safeId);
      return Number(info.changes) > 0;
    });
  }

  async promoteQuickCreatureToEntity(
    worldId: string,
    input: PromoteQuickCreatureInput
  ): Promise<PromoteQuickCreatureResult> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const safeCreatureId = assertValidUuid(input.creatureId, "ficha rápida");
    const targetType = normalizeEntityType(input.entityType ?? "personagem");

    return withWorldDb(filePath, (db) => {
      const current = ensureGmScreenState(db, worldId);
      const target = current.quickCreatures.find((c) => c.id === safeCreatureId);
      if (!target) {
        throw new Error("Ficha rápida não encontrada no Escudo do Mestre.");
      }

      if (target.linkedEntityId) {
        const existingEntity = readEntityById(db, worldId, target.linkedEntityId);
        if (existingEntity) {
          return { entity: existingEntity, gmScreen: current };
        }
      }

      const entityId = crypto.randomUUID();
      const now = new Date().toISOString();
      const summary = formatQuickCreatureAsEntitySummary(target);
      const notes = formatQuickCreatureAsEntityNotes(target);
      const dataObj: Record<string, string> = {
        papel: "Figurante / Criatura",
        notes,
        combate: `PV ${target.hpMax} · CA ${target.ac}`,
      };

      db.prepare(
        `INSERT INTO entities (id, type, name, summary, image_asset_id, data_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`
      ).run(entityId, targetType, target.name, summary, JSON.stringify(dataObj), now, now);

      syncMentionRelations(db, entityId, summary, dataObj);

      const updatedCreatures = current.quickCreatures.map((c) =>
        c.id === safeCreatureId ? { ...c, linkedEntityId: entityId, updatedAt: now } : c
      );

      db.prepare(
        `UPDATE gm_screen_state SET quick_creatures_json = ?, updated_at = ? WHERE id = ?`
      ).run(JSON.stringify(updatedCreatures), now, current.id);
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);

      const createdEntity = readEntityById(db, worldId, entityId);
      if (!createdEntity) {
        throw new Error("Erro ao salvar entidade no mundo.");
      }

      return {
        entity: createdEntity,
        gmScreen: ensureGmScreenState(db, worldId),
      };
    });
  }

  async getRadarReport(worldId: string): Promise<RadarAnalysisResult> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const [world, entities, relations, maps, sheets] = await Promise.all([
      this.getWorld(worldId),
      this.listEntities(worldId),
      this.listRelations(worldId),
      this.listMaps(worldId),
      this.listSheets(worldId),
    ]);

    if (!world) {
      throw new Error("Projeto não encontrado.");
    }

    const dismissedKeys = withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(`SELECT alert_key FROM radar_dismissed_alerts ORDER BY created_at DESC`)
        .all() as Array<{ alert_key: string }>;
      return rows.map((r) => r.alert_key);
    });

    return analyzeWorldRadar({
      worldKind: world.kind,
      entities,
      relations,
      maps,
      sheets,
      dismissedKeys,
    });
  }

  async dismissRadarAlert(worldId: string, alertKey: string): Promise<RadarAnalysisResult> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }
    const cleanKey = alertKey.trim();
    if (!cleanKey) {
      throw new Error("Chave do alerta inválida.");
    }

    withWorldDb(filePath, (db) => {
      const now = new Date().toISOString();
      const existing = db
        .prepare(`SELECT id FROM radar_dismissed_alerts WHERE alert_key = ?`)
        .get(cleanKey) as { id: string } | undefined;
      if (existing) {
        db.prepare(`UPDATE radar_dismissed_alerts SET updated_at = ? WHERE id = ?`).run(
          now,
          existing.id
        );
      } else {
        db.prepare(
          `INSERT INTO radar_dismissed_alerts (id, alert_key, created_at, updated_at)
           VALUES (?, ?, ?, ?)`
        ).run(crypto.randomUUID(), cleanKey, now, now);
      }
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
    });

    return this.getRadarReport(worldId);
  }

  async restoreRadarAlert(worldId: string, alertKey: string): Promise<RadarAnalysisResult> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }
    const cleanKey = alertKey.trim();
    if (!cleanKey) {
      throw new Error("Chave do alerta inválida.");
    }

    withWorldDb(filePath, (db) => {
      db.prepare(`DELETE FROM radar_dismissed_alerts WHERE alert_key = ?`).run(cleanKey);
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(
        new Date().toISOString()
      );
    });

    return this.getRadarReport(worldId);
  }

  async listSessions(worldId: string): Promise<SessionLog[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(
          `SELECT id, session_number, title, played_date, summary, content, hooks_text, mood_tags_json, created_at, updated_at
           FROM sessions
           ORDER BY COALESCE(session_number, 0) DESC, created_at DESC`
        )
        .all() as unknown as SessionRow[];
      return rows.map(mapSessionRow);
    });
  }

  async createSession(worldId: string, input: CreateSessionInput): Promise<SessionLog> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const trimmedTitle = input.title.trim();
    if (!trimmedTitle) {
      throw new Error("Dê um título para a sessão ou caderno de notas.");
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    return withWorldDb(filePath, (db) => {
      db.prepare(
        `INSERT INTO sessions (id, session_number, title, played_date, summary, content, hooks_text, mood_tags_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        input.sessionNumber ?? null,
        trimmedTitle,
        (input.playedDate ?? "").trim(),
        (input.summary ?? "").trim(),
        input.content ?? "",
        input.hooksText ?? "",
        JSON.stringify(input.moodTags ?? []),
        now,
        now
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const row = db
        .prepare(
          `SELECT id, session_number, title, played_date, summary, content, hooks_text, mood_tags_json, created_at, updated_at
           FROM sessions WHERE id = ?`
        )
        .get(id) as unknown as SessionRow;
      return mapSessionRow(row);
    });
  }

  async updateSession(
    worldId: string,
    sessionId: string,
    input: UpdateSessionInput
  ): Promise<SessionLog | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) return null;
    const safeId = assertValidUuid(sessionId, "sessão");

    return withWorldDb(filePath, (db) => {
      const current = db
        .prepare(
          `SELECT id, session_number, title, played_date, summary, content, hooks_text, mood_tags_json, created_at, updated_at
           FROM sessions WHERE id = ?`
        )
        .get(safeId) as unknown as SessionRow | undefined;
      if (!current) return null;

      const mapped = mapSessionRow(current);
      const nextTitle = input.title !== undefined ? input.title.trim() || mapped.title : mapped.title;
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE sessions SET
           session_number = ?,
           title = ?,
           played_date = ?,
           summary = ?,
           content = ?,
           hooks_text = ?,
           mood_tags_json = ?,
           updated_at = ?
         WHERE id = ?`
      ).run(
        input.sessionNumber !== undefined ? input.sessionNumber : mapped.sessionNumber,
        nextTitle,
        input.playedDate !== undefined ? input.playedDate.trim() : mapped.playedDate,
        input.summary !== undefined ? input.summary.trim() : mapped.summary,
        input.content !== undefined ? input.content : mapped.content,
        input.hooksText !== undefined ? input.hooksText : mapped.hooksText,
        JSON.stringify(input.moodTags !== undefined ? input.moodTags : mapped.moodTags),
        now,
        safeId
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const updated = db
        .prepare(
          `SELECT id, session_number, title, played_date, summary, content, hooks_text, mood_tags_json, created_at, updated_at
           FROM sessions WHERE id = ?`
        )
        .get(safeId) as unknown as SessionRow;
      return mapSessionRow(updated);
    });
  }

  async deleteSession(worldId: string, sessionId: string): Promise<SessionLog | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) return null;
    const safeId = assertValidUuid(sessionId, "sessão");

    return withWorldDb(filePath, (db) => {
      const current = db
        .prepare(
          `SELECT id, session_number, title, played_date, summary, content, hooks_text, mood_tags_json, created_at, updated_at
           FROM sessions WHERE id = ?`
        )
        .get(safeId) as unknown as SessionRow | undefined;
      if (!current) return null;

      const snapshot = mapSessionRow(current);
      db.prepare(`DELETE FROM sessions WHERE id = ?`).run(safeId);

      // Clear orphan sessao_id on evento entities referencing the deleted session
      const eventRows = db
        .prepare(`SELECT id, data_json FROM entities WHERE type = 'evento'`)
        .all() as Array<{ id: string; data_json: string }>;
      const now = new Date().toISOString();
      for (const evRow of eventRows) {
        const parsed = parseJsonSafe<Record<string, string>>(evRow.data_json, {});
        if (parsed.sessao_id === safeId) {
          delete parsed.sessao_id;
          db.prepare(`UPDATE entities SET data_json = ?, updated_at = ? WHERE id = ?`).run(
            JSON.stringify(parsed),
            now,
            evRow.id
          );
        }
      }

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return snapshot;
    });
  }

  async restoreSession(worldId: string, snapshot: SessionLog): Promise<SessionLog> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }
    const safeId = assertValidUuid(snapshot.id, "sessão");
    const now = new Date().toISOString();

    return withWorldDb(filePath, (db) => {
      db.prepare(
        `INSERT OR REPLACE INTO sessions (
           id, session_number, title, played_date, summary, content, hooks_text, mood_tags_json, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        safeId,
        snapshot.sessionNumber ?? null,
        snapshot.title,
        snapshot.playedDate ?? "",
        snapshot.summary ?? "",
        snapshot.content ?? "",
        snapshot.hooksText ?? "",
        JSON.stringify(snapshot.moodTags ?? []),
        snapshot.createdAt || now,
        now
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const row = db
        .prepare(
          `SELECT id, session_number, title, played_date, summary, content, hooks_text, mood_tags_json, created_at, updated_at
           FROM sessions WHERE id = ?`
        )
        .get(safeId) as unknown as SessionRow;
      return mapSessionRow(row);
    });
  }

  async listQuickCaptures(worldId: string): Promise<QuickCaptureNote[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(
          `SELECT id, text, category, pinned, session_id, linked_entity_id, created_at, updated_at
           FROM quick_captures
           ORDER BY pinned DESC, created_at DESC`
        )
        .all() as unknown as QuickCaptureRow[];
      return rows.map(mapQuickCaptureRow);
    });
  }

  async createQuickCapture(
    worldId: string,
    input: CreateQuickCaptureInput
  ): Promise<QuickCaptureNote> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const trimmed = input.text.trim();
    if (!trimmed) {
      throw new Error("Escreva algo para salvar na captura rápida.");
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const category = normalizeQuickCaptureCategory(input.category);

    return withWorldDb(filePath, (db) => {
      db.prepare(
        `INSERT INTO quick_captures (
           id, text, category, pinned, session_id, linked_entity_id, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        trimmed,
        category,
        input.pinned ? 1 : 0,
        input.sessionId && UUID_RE.test(input.sessionId) ? input.sessionId : null,
        input.linkedEntityId && UUID_RE.test(input.linkedEntityId) ? input.linkedEntityId : null,
        now,
        now
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const row = db
        .prepare(
          `SELECT id, text, category, pinned, session_id, linked_entity_id, created_at, updated_at
           FROM quick_captures WHERE id = ?`
        )
        .get(id) as unknown as QuickCaptureRow;
      return mapQuickCaptureRow(row);
    });
  }

  async updateQuickCapture(
    worldId: string,
    captureId: string,
    input: UpdateQuickCaptureInput
  ): Promise<QuickCaptureNote | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) return null;
    const safeId = assertValidUuid(captureId, "captura rápida");

    return withWorldDb(filePath, (db) => {
      const current = db
        .prepare(
          `SELECT id, text, category, pinned, session_id, linked_entity_id, created_at, updated_at
           FROM quick_captures WHERE id = ?`
        )
        .get(safeId) as unknown as QuickCaptureRow | undefined;
      if (!current) return null;

      const mapped = mapQuickCaptureRow(current);
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE quick_captures SET
           text = ?,
           category = ?,
           pinned = ?,
           session_id = ?,
           linked_entity_id = ?,
           updated_at = ?
         WHERE id = ?`
      ).run(
        input.text !== undefined ? input.text.trim() || mapped.text : mapped.text,
        input.category !== undefined ? normalizeQuickCaptureCategory(input.category) : mapped.category,
        input.pinned !== undefined ? (input.pinned ? 1 : 0) : mapped.pinned ? 1 : 0,
        input.sessionId !== undefined ? input.sessionId : mapped.sessionId,
        input.linkedEntityId !== undefined ? input.linkedEntityId : mapped.linkedEntityId,
        now,
        safeId
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const updated = db
        .prepare(
          `SELECT id, text, category, pinned, session_id, linked_entity_id, created_at, updated_at
           FROM quick_captures WHERE id = ?`
        )
        .get(safeId) as unknown as QuickCaptureRow;
      return mapQuickCaptureRow(updated);
    });
  }

  async deleteQuickCapture(worldId: string, captureId: string): Promise<boolean> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) return false;
    const safeId = assertValidUuid(captureId, "captura rápida");

    return withWorldDb(filePath, (db) => {
      const info = db.prepare(`DELETE FROM quick_captures WHERE id = ?`).run(safeId);
      if (Number(info.changes) > 0) {
        db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(
          new Date().toISOString()
        );
        return true;
      }
      return false;
    });
  }

  async applySessionProposals(
    worldId: string,
    sessionId: string | null,
    proposals: ConfirmedSessionProposalInput[]
  ): Promise<ApplySessionProposalsResult> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const now = new Date().toISOString();
      const createdEntities: WorldEntity[] = [];
      const updatedEntities: WorldEntity[] = [];
      const addedPromises: string[] = [];

      for (const prop of proposals) {
        const cleanName = prop.name.trim();
        if (!cleanName) continue;

        if (prop.action === "add_promise") {
          addedPromises.push(cleanName);
          continue;
        }

        if (prop.action === "update_entity" && prop.existingEntityId) {
          const existing = readEntityById(db, worldId, prop.existingEntityId);
          if (existing) {
            const nextNotes = [existing.data.notes ?? "", prop.excerpt]
              .map((s) => s.trim())
              .filter(Boolean)
              .join("\n\n");
            const nextData = { ...existing.data, notes: nextNotes };
            db.prepare(
              `UPDATE entities SET data_json = ?, updated_at = ? WHERE id = ?`
            ).run(JSON.stringify(nextData), now, existing.id);
            syncMentionRelations(db, existing.id, existing.summary, nextData);
            const updated = readEntityById(db, worldId, existing.id);
            if (updated) updatedEntities.push(updated);
            continue;
          }
        }

        const newId = crypto.randomUUID();
        const type = normalizeEntityType(prop.entityType);
        const summary = prop.excerpt.trim() || "Criada a partir de notas de sessão.";
        const dataObj: Record<string, string> = {
          notes: prop.excerpt.trim(),
        };
        if (type === "evento") {
          dataObj.origem = "session_extract";
          dataObj.texto = prop.excerpt.trim();
          dataObj.era = "Presente";
          if (sessionId && UUID_RE.test(sessionId)) {
            dataObj.sessao_id = sessionId;
            const sessInfo = db
              .prepare(`SELECT title, played_date FROM sessions WHERE id = ?`)
              .get(sessionId) as { title: string; played_date: string } | undefined;
            if (sessInfo) {
              dataObj.quando = sessInfo.played_date || sessInfo.title;
            }
          }
        }
        db.prepare(
          `INSERT INTO entities (id, type, name, summary, image_asset_id, data_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`
        ).run(newId, type, cleanName, summary, JSON.stringify(dataObj), now, now);
        syncMentionRelations(db, newId, summary, dataObj);
        const created = readEntityById(db, worldId, newId);
        if (created) createdEntities.push(created);
      }

      if (addedPromises.length > 0 && sessionId && UUID_RE.test(sessionId)) {
        const sessRow = db
          .prepare(`SELECT hooks_text FROM sessions WHERE id = ?`)
          .get(sessionId) as { hooks_text: string } | undefined;
        if (sessRow) {
          const mergedHooks = [
            sessRow.hooks_text.trim(),
            ...addedPromises.map((p) => `• ${p}`),
          ]
            .filter(Boolean)
            .join("\n");
          db.prepare(`UPDATE sessions SET hooks_text = ?, updated_at = ? WHERE id = ?`).run(
            mergedHooks,
            now,
            sessionId
          );
        }
      }

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return { createdEntities, updatedEntities, addedPromises };
    });
  }

  async getBackupOverview(worldId?: string): Promise<BackupOverview> {
    const config = this.readBackupConfig();
    const snapshots = this.listSnapshotEntries(config.backupDir, worldId);
    return {
      config,
      snapshots,
      suggestions: this.detectBackupFolderSuggestions(),
    };
  }

  async updateBackupConfig(input: UpdateBackupConfigInput): Promise<BackupConfig> {
    const current = this.readBackupConfig();
    const now = new Date().toISOString();

    const nextDir =
      input.backupDir !== undefined
        ? input.backupDir.trim() || current.backupDir
        : current.backupDir;
    const nextEnabled =
      input.enabled !== undefined ? Boolean(input.enabled) : current.enabled;

    if (nextEnabled) {
      if (!nextDir) {
        throw new Error("Escolha uma pasta para salvar os backups automáticos.");
      }
      fs.mkdirSync(nextDir, { recursive: true });
      const probe = path.join(nextDir, `.atlas-write-test-${Date.now()}.tmp`);
      fs.writeFileSync(probe, "ok", "utf8");
      fs.unlinkSync(probe);
    }

    const next: BackupConfig = {
      ...current,
      enabled: nextEnabled,
      backupDir: nextDir,
      keepVersions:
        input.keepVersions !== undefined
          ? Math.max(1, Math.min(30, Math.trunc(input.keepVersions)))
          : current.keepVersions,
      intervalMinutes:
        input.intervalMinutes !== undefined
          ? Math.max(1, Math.min(1440, Math.trunc(input.intervalMinutes)))
          : current.intervalMinutes,
      lastError: null,
      updatedAt: now,
    };

    this.writeBackupConfig(next);
    return next;
  }

  async runBackupNow(
    worldId?: string
  ): Promise<{ created: BackupSnapshotEntry[]; overview: BackupOverview }> {
    const config = this.readBackupConfig();
    const targetDir = config.backupDir.trim();
    if (!targetDir) {
      throw new Error("Configure uma pasta de backup antes de executar.");
    }

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const stamp = nowIso.replace(/[:.]/g, "-");

    try {
      fs.mkdirSync(targetDir, { recursive: true });
      const worldsToBackup = worldId
        ? (() => {
            const one = readWorldSummaryFromFile(
              this.requireWorldFile(worldId) ??
                (() => {
                  throw new Error("Projeto não encontrado.");
                })()
            );
            return [one];
          })()
        : await this.listWorlds();

      const created: BackupSnapshotEntry[] = [];

      for (const world of worldsToBackup) {
        const srcPath = this.requireWorldFile(world.id);
        if (!srcPath) continue;

        const slug = slugifyExportFileName(world.name);
        const destName = `${slug}__${world.id}__${stamp}.sqlite`;
        const destPath = path.join(targetDir, destName);
        fs.copyFileSync(srcPath, destPath);

        const stat = fs.statSync(destPath);
        created.push({
          id: crypto.randomUUID(),
          fileName: destName,
          worldId: world.id,
          worldName: world.name,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        });

        // Keep only the latest keepVersions backups per world
        const existingForWorld = this.listSnapshotEntries(targetDir, world.id);
        const toDelete = existingForWorld.slice(config.keepVersions);
        for (const old of toDelete) {
          const oldPath = path.join(targetDir, old.fileName);
          if (fs.existsSync(oldPath)) {
            fs.unlinkSync(oldPath);
          }
        }
      }

      const updatedConfig: BackupConfig = {
        ...config,
        lastBackupAt: nowIso,
        lastError: null,
        updatedAt: nowIso,
      };
      this.writeBackupConfig(updatedConfig);

      return {
        created,
        overview: await this.getBackupOverview(worldId),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar backup.";
      this.writeBackupConfig({
        ...config,
        lastError: msg,
        updatedAt: nowIso,
      });
      throw new Error(msg);
    }
  }

  async restoreBackupSnapshot(fileName: string): Promise<WorldSummary> {
    const config = this.readBackupConfig();
    const safeBaseName = path.basename(fileName.trim());
    if (!safeBaseName || !safeBaseName.endsWith(".sqlite")) {
      throw new Error("Arquivo de backup inválido.");
    }

    const srcPath = path.join(config.backupDir, safeBaseName);
    if (!fs.existsSync(srcPath)) {
      throw new Error("Arquivo de backup não encontrado na pasta configurada.");
    }

    const summary = readWorldSummaryFromFile(srcPath);
    const destPath = path.join(this.worldsDir, `${summary.id}.sqlite`);

    // Save safety copy in _lixeira before overwriting any existing active world
    if (fs.existsSync(destPath)) {
      const safetyPath = path.join(
        this.trashDir,
        `${summary.id}_pre_restore_${Date.now()}.sqlite`
      );
      fs.copyFileSync(destPath, safetyPath);
    }

    fs.copyFileSync(srcPath, destPath);
    return readWorldSummaryFromFile(destPath);
  }

  async getWorldExportBundle(worldId: string): Promise<WorldExportBundle> {
    const [
      world,
      entities,
      relations,
      maps,
      sheets,
      sessions,
      quickCaptures,
      gmScreen,
      writingDocuments,
      emotionTags,
      structureDocIds,
      escaletaScenes,
    ] = await Promise.all([
      this.getWorld(worldId),
      this.listEntities(worldId),
      this.listRelations(worldId),
      this.listMaps(worldId),
      this.listSheets(worldId),
      this.listSessions(worldId),
      this.listQuickCaptures(worldId),
      this.getGmScreenState(worldId),
      this.listWritingDocuments(worldId),
      this.listEmotions(worldId),
      this.getWritingStructure(worldId),
      this.getEscaleta(worldId),
    ]);

    if (!world) {
      throw new Error("Projeto não encontrado.");
    }

    return {
      exportedAt: new Date().toISOString(),
      atlasVersion: "0.1.0",
      world,
      entities,
      relations,
      maps,
      sheets,
      sessions,
      quickCaptures,
      gmScreen,
      writingDocuments,
      emotionTags,
      structureDocIds,
      escaletaScenes,
    };
  }

  async importWorldFromJson(rawBundle: unknown): Promise<WorldSummary> {
    this.ensureDirs();
    const bundle = rawBundle as Partial<WorldExportBundle> | null;
    if (!bundle || typeof bundle !== "object" || !bundle.world || !bundle.world.name?.trim()) {
      throw new Error("Arquivo JSON inválido ou não corresponde a um projeto do Atlas.");
    }

    const now = new Date().toISOString();
    const srcWorld = bundle.world;
    const requestedId =
      typeof srcWorld.id === "string" && UUID_RE.test(srcWorld.id) ? srcWorld.id : null;
    const newWorldId =
      requestedId && !this.requireWorldFile(requestedId) ? requestedId : crypto.randomUUID();
    const filePath = path.join(this.worldsDir, `${newWorldId}.sqlite`);
    const kind = normalizeKind(srcWorld.kind);
    const coverPreset = normalizeCoverPreset(srcWorld.coverPreset);
    const enabledTabs = normalizeEnabledTabs(srcWorld.enabledTabs, kind);

    withWorldDb(filePath, (db) => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const coverAssetId = saveImageAsset(db, srcWorld.coverImage ?? null, null);
        db.prepare(
          `INSERT INTO world_meta (
            id, world_id, name, tagline, visual_style, kind, cover_preset, cover_asset_id, cover_image, enabled_tabs_json, created_at, updated_at
          ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`
        ).run(
          newWorldId,
          srcWorld.name.trim(),
          (srcWorld.tagline ?? "").trim(),
          (srcWorld.visualStyle ?? "").trim(),
          kind,
          coverPreset,
          coverAssetId,
          JSON.stringify(enabledTabs),
          srcWorld.createdAt || now,
          now
        );

        const validEntityIds = new Set<string>();
        const insertEnt = db.prepare(
          `INSERT OR REPLACE INTO entities (id, type, name, summary, image_asset_id, data_json, visibility, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const ent of bundle.entities ?? []) {
          const eid = typeof ent.id === "string" && UUID_RE.test(ent.id) ? ent.id : crypto.randomUUID();
          validEntityIds.add(eid);
          insertEnt.run(
            eid,
            normalizeEntityType(ent.type),
            (ent.name || "Sem nome").trim(),
            ent.summary ?? "",
            null,
            JSON.stringify(ent.data ?? {}),
            normalizeVisibility(ent.visibility),
            ent.createdAt || now,
            ent.updatedAt || now
          );
        }

        const insertRel = db.prepare(
          `INSERT OR REPLACE INTO relations (id, from_entity_id, to_entity_id, relation_type, notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        for (const rel of bundle.relations ?? []) {
          if (!validEntityIds.has(rel.fromEntityId) || !validEntityIds.has(rel.toEntityId)) continue;
          const rid = typeof rel.id === "string" && UUID_RE.test(rel.id) ? rel.id : crypto.randomUUID();
          insertRel.run(
            rid,
            rel.fromEntityId,
            rel.toEntityId,
            (rel.relationType || "ligada_a").trim(),
            rel.notes ?? "",
            rel.createdAt || now,
            rel.updatedAt || now
          );
        }

        const insertSheet = db.prepare(
          `INSERT OR REPLACE INTO character_sheets (
            id, name, role, system_name, entity_id, image_asset_id, portrait_crop_json, sections_json, story_sections_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`
        );
        for (const sh of bundle.sheets ?? []) {
          const sid = typeof sh.id === "string" && UUID_RE.test(sh.id) ? sh.id : crypto.randomUUID();
          insertSheet.run(
            sid,
            (sh.name || "Sem nome").trim(),
            normalizeSheetRole(sh.role),
            sh.systemName || "Personalizado",
            sh.entityId && validEntityIds.has(sh.entityId) ? sh.entityId : null,
            JSON.stringify(sh.portraitCrop ?? { color: "#22a2e0", scale: 1, x: 0, y: 0 }),
            JSON.stringify(sh.sections ?? []),
            JSON.stringify(sh.storySections ?? []),
            sh.createdAt || now,
            sh.updatedAt || now
          );
        }

        const validSessionIds = new Set<string>();
        const insertSess = db.prepare(
          `INSERT OR REPLACE INTO sessions (
            id, session_number, title, played_date, summary, content, hooks_text, mood_tags_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const sess of bundle.sessions ?? []) {
          const sid = typeof sess.id === "string" && UUID_RE.test(sess.id) ? sess.id : crypto.randomUUID();
          validSessionIds.add(sid);
          insertSess.run(
            sid,
            sess.sessionNumber ?? null,
            (sess.title || "Sessão").trim(),
            sess.playedDate ?? "",
            sess.summary ?? "",
            sess.content ?? "",
            sess.hooksText ?? "",
            JSON.stringify(sess.moodTags ?? []),
            sess.createdAt || now,
            sess.updatedAt || now
          );
        }

        const insertCap = db.prepare(
          `INSERT OR REPLACE INTO quick_captures (
            id, text, category, pinned, session_id, linked_entity_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const cap of bundle.quickCaptures ?? []) {
          const cid = typeof cap.id === "string" && UUID_RE.test(cap.id) ? cap.id : crypto.randomUUID();
          insertCap.run(
            cid,
            cap.text ?? "",
            normalizeQuickCaptureCategory(cap.category),
            cap.pinned ? 1 : 0,
            cap.sessionId && validSessionIds.has(cap.sessionId) ? cap.sessionId : null,
            cap.linkedEntityId && validEntityIds.has(cap.linkedEntityId) ? cap.linkedEntityId : null,
            cap.createdAt || now,
            cap.updatedAt || now
          );
        }

        if (bundle.emotionTags && bundle.emotionTags.length > 0) {
          const insertEmo = db.prepare(
            `INSERT OR REPLACE INTO emotion_tags (id, name, color, is_default, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          );
          bundle.emotionTags.forEach((em, idx) => {
            const emId = typeof em.id === "string" && UUID_RE.test(em.id) ? em.id : crypto.randomUUID();
            insertEmo.run(
              emId,
              em.name || "Emoção",
              em.color || "#22a2e0",
              em.isDefault ? 1 : 0,
              em.sortOrder ?? idx,
              em.createdAt || now,
              em.updatedAt || now
            );
          });
          db.prepare(
            `INSERT OR REPLACE INTO writing_meta_flags (flag_key, flag_value) VALUES ('emotions_seeded', '1')`
          ).run();
        }

        if (bundle.writingDocuments && bundle.writingDocuments.length > 0) {
          const docIdMap = new Map<string, string>();
          for (const d of bundle.writingDocuments) {
            const did = typeof d.id === "string" && UUID_RE.test(d.id) ? d.id : crypto.randomUUID();
            docIdMap.set(d.id, did);
          }
          const insertDoc = db.prepare(
            `INSERT OR REPLACE INTO writing_documents (
              id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          );
          bundle.writingDocuments.forEach((doc, idx) => {
            const did = docIdMap.get(doc.id) ?? crypto.randomUUID();
            const parentId = doc.parentId ? docIdMap.get(doc.parentId) ?? null : null;
            const safeContent = doc.contentJson?.type === "doc" ? doc.contentJson : createEmptyTipTapDoc();
            const plain = doc.plainText ?? extractPlainTextFromTipTap(safeContent);
            const fmt = resolveWritingDocFormat(doc.format, kind);
            insertDoc.run(
              did,
              parentId,
              normalizeWritingDocKind(doc.kind),
              fmt,
              normalizeVisibility(doc.visibility),
              (doc.title || "Sem título").trim(),
              doc.summary ?? "",
              doc.sortOrder ?? idx,
              JSON.stringify(safeContent),
              plain,
              doc.wordCount ?? countWords(plain),
              Math.max(50, Math.trunc(Number(doc.dailyWordGoal) || 500)),
              doc.createdAt || now,
              doc.updatedAt || now
            );
          });

          if (Array.isArray(bundle.structureDocIds) && bundle.structureDocIds.length > 0) {
            const mappedIds = bundle.structureDocIds
              .map((oldId) => docIdMap.get(oldId))
              .filter((id): id is string => Boolean(id));
            db.prepare(
              `INSERT OR REPLACE INTO writing_meta_flags (flag_key, flag_value) VALUES ('structure_doc_ids', ?)`
            ).run(JSON.stringify(mappedIds));
          }
        }

        if (Array.isArray(bundle.escaletaScenes) && bundle.escaletaScenes.length > 0) {
          const sanitizedScenes: EscaletaScene[] = bundle.escaletaScenes
            .filter((s): s is EscaletaScene => Boolean(s && typeof s === "object"))
            .map((s) => ({
              id: typeof s.id === "string" && UUID_RE.test(s.id) ? s.id : crypto.randomUUID(),
              title: typeof s.title === "string" ? s.title : "Cena sem título",
              notes: typeof s.notes === "string" ? s.notes : "",
              visibility: normalizeVisibility(s.visibility),
              createdAt: typeof s.createdAt === "string" && s.createdAt ? s.createdAt : now,
              updatedAt: typeof s.updatedAt === "string" && s.updatedAt ? s.updatedAt : now,
            }));
          db.prepare(
            `INSERT OR REPLACE INTO writing_meta_flags (flag_key, flag_value) VALUES ('escaleta', ?)`
          ).run(JSON.stringify(sanitizedScenes));
        }

        if (bundle.gmScreen) {
          const gm = bundle.gmScreen;
          db.prepare(
            `INSERT OR REPLACE INTO gm_screen_state (
              id, location_entity_ids_json, recent_location_entity_ids_json, situation_text, situation_tags_json,
              pinned_sheet_ids_json, sheet_conditions_json, quick_creatures_json, initiative_round,
              initiative_active_index, initiative_entries_json, quick_notes, panel_order_json, panel_sizes_json,
              narration_mode, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            typeof gm.id === "string" && UUID_RE.test(gm.id) ? gm.id : crypto.randomUUID(),
            JSON.stringify(gm.locationEntityIds ?? []),
            JSON.stringify(gm.recentLocationEntityIds ?? []),
            gm.situationText ?? "",
            JSON.stringify(gm.situationTags ?? []),
            JSON.stringify(gm.pinnedSheetIds ?? []),
            JSON.stringify(gm.sheetConditions ?? {}),
            JSON.stringify(gm.quickCreatures ?? []),
            gm.initiativeRound ?? 1,
            gm.initiativeActiveIndex ?? 0,
            JSON.stringify(gm.initiativeEntries ?? []),
            gm.quickNotes ?? "",
            JSON.stringify(gm.panelOrder ?? DEFAULT_GM_PANEL_ORDER),
            JSON.stringify(gm.panelSizes ?? createDefaultPanelSizes()),
            gm.narrationMode ? 1 : 0,
            gm.createdAt || now,
            gm.updatedAt || now
          );
        }

        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    });

    return readWorldSummaryFromFile(filePath);
  }

  async exportWorldFile(
    worldId: string,
    format: ExportFormat
  ): Promise<{ fileName: string; mimeType: string; content: string | Buffer }> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const summary = readWorldSummaryFromFile(filePath);
    const slug = slugifyExportFileName(summary.name);

    if (format === "sqlite") {
      return {
        fileName: `${slug}.sqlite`,
        mimeType: "application/octet-stream",
        content: fs.readFileSync(filePath),
      };
    }

    const bundle = await this.getWorldExportBundle(worldId);

    if (format === "json") {
      return {
        fileName: `${slug}.json`,
        mimeType: "application/json; charset=utf-8",
        content: JSON.stringify(bundle, null, 2),
      };
    }

    if (format === "txt") {
      return {
        fileName: `${slug}.txt`,
        mimeType: "text/plain; charset=utf-8",
        content: formatWorldAsPlainText(bundle),
      };
    }

    return {
      fileName: `${slug}.md`,
      mimeType: "text/markdown; charset=utf-8",
      content: formatWorldAsMarkdown(bundle),
    };
  }

  async listWritingDocuments(worldId: string): Promise<WritingDocument[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const worldKind = readWorldKindFromDb(db);
      const rows = db
        .prepare(
          `SELECT id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
           FROM writing_documents
           ORDER BY sort_order ASC, created_at ASC`
        )
        .all() as unknown as WritingDocumentRow[];
      return rows.map((r) => mapWritingDocumentRow(r, worldKind));
    });
  }

  async getWritingStructure(worldId: string): Promise<string[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const flagRow = db
        .prepare(`SELECT flag_value FROM writing_meta_flags WHERE flag_key = 'structure_doc_ids'`)
        .get() as { flag_value: string } | undefined;
      if (!flagRow) return [];

      let parsed: string[] = [];
      try {
        const raw = JSON.parse(flagRow.flag_value);
        if (Array.isArray(raw)) {
          parsed = raw.filter((id): id is string => typeof id === "string" && UUID_RE.test(id));
        }
      } catch {
        return [];
      }

      const existingRows = db.prepare(`SELECT id FROM writing_documents`).all() as Array<{
        id: string;
      }>;
      const validSet = new Set(existingRows.map((r) => r.id));
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const id of parsed) {
        if (validSet.has(id) && !seen.has(id)) {
          seen.add(id);
          cleaned.push(id);
        }
      }
      return cleaned;
    });
  }

  async updateWritingStructure(worldId: string, docIds: string[]): Promise<string[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const existingRows = db.prepare(`SELECT id FROM writing_documents`).all() as Array<{
        id: string;
      }>;
      const validSet = new Set(existingRows.map((r) => r.id));
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const rawId of docIds) {
        if (typeof rawId === "string" && validSet.has(rawId) && !seen.has(rawId)) {
          seen.add(rawId);
          cleaned.push(rawId);
        }
      }

      const now = new Date().toISOString();
      db.prepare(
        `INSERT OR REPLACE INTO writing_meta_flags (flag_key, flag_value) VALUES ('structure_doc_ids', ?)`
      ).run(JSON.stringify(cleaned));
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return cleaned;
    });
  }

  async getEscaleta(worldId: string): Promise<EscaletaScene[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const flagRow = db
        .prepare(`SELECT flag_value FROM writing_meta_flags WHERE flag_key = 'escaleta'`)
        .get() as { flag_value: string } | undefined;
      if (!flagRow) return [];

      try {
        const raw = JSON.parse(flagRow.flag_value);
        if (!Array.isArray(raw)) return [];
        const now = new Date().toISOString();
        return raw
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
          .map((item) => ({
            id: typeof item.id === "string" && UUID_RE.test(item.id) ? item.id : crypto.randomUUID(),
            title: typeof item.title === "string" ? item.title : "Cena sem título",
            notes: typeof item.notes === "string" ? item.notes : "",
            visibility: normalizeVisibility(item.visibility),
            createdAt: typeof item.createdAt === "string" && item.createdAt ? item.createdAt : now,
            updatedAt: typeof item.updatedAt === "string" && item.updatedAt ? item.updatedAt : now,
          }));
      } catch {
        return [];
      }
    });
  }

  async updateEscaleta(worldId: string, scenes: EscaletaScene[]): Promise<EscaletaScene[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const now = new Date().toISOString();
      const sanitized: EscaletaScene[] = (Array.isArray(scenes) ? scenes : [])
        .filter((item): item is EscaletaScene => Boolean(item && typeof item === "object"))
        .map((item) => ({
          id: typeof item.id === "string" && UUID_RE.test(item.id) ? item.id : crypto.randomUUID(),
          title: typeof item.title === "string" ? item.title : "Cena sem título",
          notes: typeof item.notes === "string" ? item.notes : "",
          visibility: normalizeVisibility(item.visibility),
          createdAt: typeof item.createdAt === "string" && item.createdAt ? item.createdAt : now,
          updatedAt: now,
        }));

      db.prepare(
        `INSERT OR REPLACE INTO writing_meta_flags (flag_key, flag_value) VALUES ('escaleta', ?)`
      ).run(JSON.stringify(sanitized));
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return sanitized;
    });
  }

  async createWritingDocument(
    worldId: string,
    input: CreateWritingDocumentInput
  ): Promise<WritingDocument> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const trimmedTitle = input.title.trim();
    if (!trimmedTitle) {
      throw new Error("Dê um título ao texto, capítulo ou cena.");
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const contentJson = input.contentJson ?? createEmptyTipTapDoc();
    const plainText = extractPlainTextFromTipTap(contentJson);
    const wordCount = countWords(plainText);
    const kind = normalizeWritingDocKind(input.kind);

    return withWorldDb(filePath, (db) => {
      const worldKind = readWorldKindFromDb(db);
    const format = resolveWritingDocFormat(input.format, worldKind);
    const visibility = normalizeVisibility(input.visibility);
    const maxOrderRow = db
      .prepare(`SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM writing_documents`)
      .get() as { max_order: number } | undefined;
    const sortOrder =
      input.sortOrder !== undefined ? input.sortOrder : Number(maxOrderRow?.max_order ?? -1) + 1;

    db.prepare(
      `INSERT INTO writing_documents (
         id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.parentId && UUID_RE.test(input.parentId) ? input.parentId : null,
      kind,
      format,
      visibility,
      trimmedTitle,
      (input.summary ?? "").trim(),
      sortOrder,
      JSON.stringify(contentJson),
      plainText,
      wordCount,
      Math.max(50, Math.trunc(Number(input.dailyWordGoal) || 500)),
      now,
      now
    );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const row = db
        .prepare(
          `SELECT id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
           FROM writing_documents WHERE id = ?`
        )
        .get(id) as unknown as WritingDocumentRow;
      return mapWritingDocumentRow(row, worldKind);
    });
  }

  async updateWritingDocument(
    worldId: string,
    docId: string,
    input: UpdateWritingDocumentInput
  ): Promise<WritingDocument | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) return null;
    const safeId = assertValidUuid(docId, "documento de escrita");

    return withWorldDb(filePath, (db) => {
      const worldKind = readWorldKindFromDb(db);
      const current = db
        .prepare(
          `SELECT id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
           FROM writing_documents WHERE id = ?`
        )
        .get(safeId) as unknown as WritingDocumentRow | undefined;
      if (!current) return null;

      const mapped = mapWritingDocumentRow(current, worldKind);
      const nextContent = input.contentJson ?? mapped.contentJson;
      const nextPlain = extractPlainTextFromTipTap(nextContent);
      const nextWordCount = countWords(nextPlain);
      const nextFormat =
        input.format !== undefined ? normalizeWritingDocFormat(input.format, worldKind) : mapped.format;
      const nextVisibility =
        input.visibility !== undefined ? normalizeVisibility(input.visibility) : mapped.visibility;
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE writing_documents SET
           parent_id = ?,
           kind = ?,
           format = ?,
           visibility = ?,
           title = ?,
           summary = ?,
           sort_order = ?,
           content_json = ?,
           plain_text = ?,
           word_count = ?,
           daily_word_goal = ?,
           updated_at = ?
         WHERE id = ?`
      ).run(
        input.parentId !== undefined ? input.parentId : mapped.parentId,
        input.kind !== undefined ? normalizeWritingDocKind(input.kind) : mapped.kind,
        nextFormat,
        nextVisibility,
        input.title !== undefined ? input.title.trim() || mapped.title : mapped.title,
        input.summary !== undefined ? input.summary.trim() : mapped.summary,
        input.sortOrder !== undefined ? Math.trunc(input.sortOrder) : mapped.sortOrder,
        JSON.stringify(nextContent),
        nextPlain,
        nextWordCount,
        input.dailyWordGoal !== undefined
          ? Math.max(50, Math.trunc(input.dailyWordGoal))
          : mapped.dailyWordGoal,
        now,
        safeId
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const row = db
        .prepare(
          `SELECT id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
           FROM writing_documents WHERE id = ?`
        )
        .get(safeId) as unknown as WritingDocumentRow;
      return mapWritingDocumentRow(row, worldKind);
    });
  }

  async reorderWritingDocuments(worldId: string, orderedIds: string[]): Promise<WritingDocument[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const worldKind = readWorldKindFromDb(db);
      const now = new Date().toISOString();
      orderedIds.forEach((docId, index) => {
        if (UUID_RE.test(docId)) {
          db.prepare(
            `UPDATE writing_documents SET sort_order = ?, updated_at = ? WHERE id = ?`
          ).run(index, now, docId);
        }
      });
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);

      const rows = db
        .prepare(
          `SELECT id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
           FROM writing_documents
           ORDER BY sort_order ASC, created_at ASC`
        )
        .all() as unknown as WritingDocumentRow[];
      return rows.map((r) => mapWritingDocumentRow(r, worldKind));
    });
  }

  async deleteWritingDocument(worldId: string, docId: string): Promise<WritingDocument | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) return null;
    const safeId = assertValidUuid(docId, "documento de escrita");

    return withWorldDb(filePath, (db) => {
      const worldKind = readWorldKindFromDb(db);
      const current = db
        .prepare(
          `SELECT id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
           FROM writing_documents WHERE id = ?`
        )
        .get(safeId) as unknown as WritingDocumentRow | undefined;
      if (!current) return null;

      const snapshot = mapWritingDocumentRow(current, worldKind);
      db.prepare(`DELETE FROM writing_documents WHERE id = ?`).run(safeId);
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(new Date().toISOString());
      return snapshot;
    });
  }

  async restoreWritingDocument(
    worldId: string,
    snapshot: WritingDocument
  ): Promise<WritingDocument> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }
    const safeId = assertValidUuid(snapshot.id, "documento de escrita");
    const now = new Date().toISOString();

    return withWorldDb(filePath, (db) => {
      const worldKind = readWorldKindFromDb(db);
      const format = resolveWritingDocFormat(snapshot.format, worldKind);
      const visibility = normalizeVisibility(snapshot.visibility);
      db.prepare(
        `INSERT OR REPLACE INTO writing_documents (
           id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        safeId,
        snapshot.parentId,
        normalizeWritingDocKind(snapshot.kind),
        format,
        visibility,
        snapshot.title,
        snapshot.summary ?? "",
        snapshot.sortOrder ?? 0,
        JSON.stringify(snapshot.contentJson),
        snapshot.plainText ?? "",
        snapshot.wordCount ?? 0,
        snapshot.dailyWordGoal ?? 500,
        snapshot.createdAt || now,
        now
      );

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      const row = db
        .prepare(
          `SELECT id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
           FROM writing_documents WHERE id = ?`
        )
        .get(safeId) as unknown as WritingDocumentRow;
      return mapWritingDocumentRow(row, worldKind);
    });
  }

  async listWritingVersions(
    worldId: string,
    docId: string
  ): Promise<WritingVersionSnapshot[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }
    const safeId = assertValidUuid(docId, "documento de escrita");

    return withWorldDb(filePath, (db) => {
      const rows = db
        .prepare(
          `SELECT id, document_id, label, title, content_json, plain_text, word_count, created_at
           FROM writing_versions
           WHERE document_id = ?
           ORDER BY created_at DESC`
        )
        .all(safeId) as unknown as WritingVersionRow[];
      return rows.map(mapWritingVersionRow);
    });
  }

  async createWritingVersion(
    worldId: string,
    docId: string,
    label?: string
  ): Promise<WritingVersionSnapshot> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }
    const safeId = assertValidUuid(docId, "documento de escrita");

    return withWorldDb(filePath, (db) => {
      const docRow = db
        .prepare(
          `SELECT id, parent_id, kind, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
           FROM writing_documents WHERE id = ?`
        )
        .get(safeId) as unknown as WritingDocumentRow | undefined;
      if (!docRow) {
        throw new Error("Documento não encontrado.");
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      const cleanLabel = (label ?? "").trim() || `Rascunho salvo`;

      db.prepare(
        `INSERT INTO writing_versions (
           id, document_id, label, title, content_json, plain_text, word_count, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        safeId,
        cleanLabel,
        docRow.title,
        docRow.content_json,
        docRow.plain_text,
        docRow.word_count,
        now
      );

      const inserted = db
        .prepare(
          `SELECT id, document_id, label, title, content_json, plain_text, word_count, created_at
           FROM writing_versions WHERE id = ?`
        )
        .get(id) as unknown as WritingVersionRow;
      return mapWritingVersionRow(inserted);
    });
  }

  async restoreWritingVersion(
    worldId: string,
    docId: string,
    versionId: string
  ): Promise<WritingDocument | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) return null;
    const safeDocId = assertValidUuid(docId, "documento de escrita");
    const safeVerId = assertValidUuid(versionId, "versão do texto");

    return withWorldDb(filePath, (db) => {
      const versionRow = db
        .prepare(
          `SELECT id, document_id, label, title, content_json, plain_text, word_count, created_at
           FROM writing_versions WHERE id = ? AND document_id = ?`
        )
        .get(safeVerId, safeDocId) as unknown as WritingVersionRow | undefined;
      if (!versionRow) return null;

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE writing_documents SET
           title = ?,
           content_json = ?,
           plain_text = ?,
           word_count = ?,
           updated_at = ?
         WHERE id = ?`
      ).run(
        versionRow.title,
        versionRow.content_json,
        versionRow.plain_text,
        versionRow.word_count,
        now,
        safeDocId
      );
      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);

      const docRow = db
        .prepare(
          `SELECT id, parent_id, kind, format, visibility, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
           FROM writing_documents WHERE id = ?`
        )
        .get(safeDocId) as unknown as WritingDocumentRow;
      return mapWritingDocumentRow(docRow, readWorldKindFromDb(db));
    });
  }

  async listEmotions(worldId: string): Promise<EmotionTag[]> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    return withWorldDb(filePath, (db) => {
      const seededFlag = db
        .prepare(`SELECT flag_value FROM writing_meta_flags WHERE flag_key = 'emotions_seeded'`)
        .get() as { flag_value: string } | undefined;

      if (!seededFlag) {
        const now = new Date().toISOString();
        DEFAULT_EMOTION_PRESETS.forEach((preset, idx) => {
          db.prepare(
            `INSERT OR IGNORE INTO emotion_tags (id, name, color, is_default, sort_order, created_at, updated_at)
             VALUES (?, ?, ?, 1, ?, ?, ?)`
          ).run(preset.id, preset.name, preset.color, idx, now, now);
        });
        db.prepare(
          `INSERT OR REPLACE INTO writing_meta_flags (flag_key, flag_value) VALUES ('emotions_seeded', '1')`
        ).run();
      }

      const rows = db
        .prepare(
          `SELECT id, name, color, is_default, sort_order, created_at, updated_at
           FROM emotion_tags
           ORDER BY sort_order ASC, created_at ASC`
        )
        .all() as unknown as EmotionTagRow[];
      return rows.map(mapEmotionTagRow);
    });
  }

  async createEmotion(worldId: string, input: CreateEmotionInput): Promise<EmotionTag> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }
    const cleanName = input.name.trim();
    if (!cleanName) {
      throw new Error("Dê um nome à emoção.");
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const color = /^#[0-9a-f]{6}$/i.test(input.color.trim()) ? input.color.trim() : "#22a2e0";

    return withWorldDb(filePath, (db) => {
      const maxRow = db
        .prepare(`SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM emotion_tags`)
        .get() as { max_order: number } | undefined;
      const sortOrder = Number(maxRow?.max_order ?? 0) + 1;

      db.prepare(
        `INSERT INTO emotion_tags (id, name, color, is_default, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, 0, ?, ?, ?)`
      ).run(id, cleanName, color, sortOrder, now, now);

      const row = db
        .prepare(
          `SELECT id, name, color, is_default, sort_order, created_at, updated_at
           FROM emotion_tags WHERE id = ?`
        )
        .get(id) as unknown as EmotionTagRow;
      return mapEmotionTagRow(row);
    });
  }

  async updateEmotion(
    worldId: string,
    emotionId: string,
    input: UpdateEmotionInput
  ): Promise<EmotionTag | null> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) return null;
    const safeId = assertValidUuid(emotionId, "emoção");

    return withWorldDb(filePath, (db) => {
      const current = db
        .prepare(
          `SELECT id, name, color, is_default, sort_order, created_at, updated_at
           FROM emotion_tags WHERE id = ?`
        )
        .get(safeId) as unknown as EmotionTagRow | undefined;
      if (!current) return null;

      const mapped = mapEmotionTagRow(current);
      const nextName =
        input.name !== undefined ? input.name.trim() || mapped.name : mapped.name;
      const nextColor =
        input.color !== undefined && /^#[0-9a-f]{6}$/i.test(input.color.trim())
          ? input.color.trim()
          : mapped.color;
      const now = new Date().toISOString();

      db.prepare(
        `UPDATE emotion_tags SET name = ?, color = ?, updated_at = ? WHERE id = ?`
      ).run(nextName, nextColor, now, safeId);

      const updatedTag: EmotionTag = {
        ...mapped,
        name: nextName,
        color: nextColor,
        updatedAt: now,
      };

      // Sync emotion name & color across existing writing documents without altering text
      const docRows = db
        .prepare(`SELECT id, content_json FROM writing_documents`)
        .all() as Array<{ id: string; content_json: string }>;
      for (const docRow of docRows) {
        const parsed = parseJsonSafe<WritingJsonContent>(
          docRow.content_json,
          createEmptyTipTapDoc()
        );
        const synced = syncEmotionInTipTapDoc(parsed, updatedTag);
        db.prepare(`UPDATE writing_documents SET content_json = ?, updated_at = ? WHERE id = ?`).run(
          JSON.stringify(synced),
          now,
          docRow.id
        );
      }

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return updatedTag;
    });
  }

  async deleteEmotion(worldId: string, emotionId: string): Promise<boolean> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) return false;
    const safeId = assertValidUuid(emotionId, "emoção");

    return withWorldDb(filePath, (db) => {
      const info = db.prepare(`DELETE FROM emotion_tags WHERE id = ?`).run(safeId);
      if (Number(info.changes) === 0) return false;

      // Remove ONLY emotion highlight marks from writing documents, NEVER the text
      const now = new Date().toISOString();
      const docRows = db
        .prepare(`SELECT id, content_json FROM writing_documents`)
        .all() as Array<{ id: string; content_json: string }>;
      for (const docRow of docRows) {
        const parsed = parseJsonSafe<WritingJsonContent>(
          docRow.content_json,
          createEmptyTipTapDoc()
        );
        const stripped = stripEmotionFromTipTapDoc(parsed, safeId);
        db.prepare(`UPDATE writing_documents SET content_json = ?, updated_at = ? WHERE id = ?`).run(
          JSON.stringify(stripped),
          now,
          docRow.id
        );
      }

      db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
      return true;
    });
  }

  async exportWritingDocuments(
    worldId: string,
    options: {
      format: DocumentExportFormat;
      scope: DocumentExportScope;
      documentId?: string;
      includeEmotions: boolean;
    }
  ): Promise<{ fileName: string; mimeType: string; content: string | Buffer }> {
    const world = await this.getWorld(worldId);
    if (!world) {
      throw new Error("Projeto não encontrado.");
    }

    const allDocs = await this.listWritingDocuments(worldId);
    let selectedDocs = allDocs;
    if (options.scope === "document" && options.documentId) {
      const direct = allDocs.find((d) => d.id === options.documentId);
      if (!direct) {
        throw new Error("Texto selecionado não encontrado.");
      }
      const children = allDocs.filter((d) => d.parentId === direct.id);
      selectedDocs = [direct, ...children];
    }

    if (selectedDocs.length === 0) {
      throw new Error("Ainda não há nenhum capítulo, ato ou texto escrito para exportar.");
    }

    return exportWritingDocumentsFile({
      worldName: world.name,
      worldKind: world.kind,
      docs: selectedDocs,
      format: options.format,
      includeEmotions: options.includeEmotions,
    });
  }

  async getAiConfig(): Promise<AiConfigView> {
    return this.toAiConfigView(this.readStoredAiConfig());
  }

  async updateAiConfig(input: UpdateAiConfigInput): Promise<AiConfigView> {
    const current = this.readStoredAiConfig();
    const provider: AiProviderKind =
      input.provider === "ollama" ||
      input.provider === "claude" ||
      input.provider === "gemini" ||
      input.provider === "openai" ||
      input.provider === "custom_openai"
        ? input.provider
        : current.provider;

    const providerChanged = provider !== current.provider;
    const model =
      input.model !== undefined && input.model.trim()
        ? input.model.trim()
        : providerChanged
          ? DEFAULT_MODELS_BY_PROVIDER[provider]
          : current.model;
    const baseUrl =
      input.baseUrl !== undefined && input.baseUrl.trim()
        ? input.baseUrl.trim()
        : providerChanged
          ? DEFAULT_URLS_BY_PROVIDER[provider]
          : current.baseUrl;

    let apiKey = providerChanged ? "" : current.apiKey;
    if (input.clearApiKey) {
      apiKey = "";
    } else if (input.apiKey !== undefined && input.apiKey.trim()) {
      apiKey = input.apiKey.trim();
    }

    const imageProvider: AiImageProviderKind =
      input.imageProvider === "openai" ||
      input.imageProvider === "gemini" ||
      input.imageProvider === "custom_openai"
        ? input.imageProvider
        : current.imageProvider;
    const imageProviderChanged = imageProvider !== current.imageProvider;
    const imageModel =
      input.imageModel !== undefined && input.imageModel.trim()
        ? input.imageModel.trim()
        : imageProviderChanged
          ? DEFAULT_IMAGE_MODELS_BY_PROVIDER[imageProvider]
          : current.imageModel;
    const imageBaseUrl =
      input.imageBaseUrl !== undefined && input.imageBaseUrl.trim()
        ? input.imageBaseUrl.trim()
        : imageProviderChanged
          ? DEFAULT_IMAGE_URLS_BY_PROVIDER[imageProvider]
          : current.imageBaseUrl;

    let imageApiKey = current.imageApiKey;
    if (input.clearImageApiKey) {
      imageApiKey = "";
    } else if (input.imageApiKey !== undefined && input.imageApiKey.trim()) {
      imageApiKey = input.imageApiKey.trim();
    }

    const next: StoredAiConfig = {
      id: current.id,
      provider,
      model,
      baseUrl,
      apiKey,
      imageProvider,
      imageModel,
      imageBaseUrl,
      imageApiKey,
      updatedAt: new Date().toISOString(),
    };

    this.ensureDirs();
    fs.writeFileSync(this.aiConfigPath, JSON.stringify(next, null, 2), "utf8");
    return this.toAiConfigView(next);
  }

  async runAiAssist(worldId: string, request: AiAssistRequest): Promise<AiAssistResponse> {
    const [world, entities, relations, sheets, gmScreen] = await Promise.all([
      this.getWorld(worldId),
      this.listEntities(worldId),
      this.listRelations(worldId),
      this.listSheets(worldId),
      this.getGmScreenState(worldId),
    ]);

    if (!world) {
      throw new Error("Projeto não encontrado.");
    }

    const config = this.readStoredAiConfig();
    const worldContext = buildWorldContextSummary({
      world,
      entities,
      relations,
      sheets,
      situationText: gmScreen.situationText,
    });

    const systemBase = [
      "Você é o assistente criativo do aplicativo Atlas.",
      "Responda SEMPRE em português do Brasil claro, natural e envolvente.",
      "Consulte as entidades e relações abaixo para NUNCA contradizer o mundo que já existe.",
      "",
      worldContext,
    ].join("\n");

    let userPrompt = request.prompt.trim();
    let jsonMode = false;

    if (request.action === "improv_place") {
      jsonMode = true;
      userPrompt = [
        `Os jogadores entraram num lugar improvisado a partir desta ideia curta: "${request.prompt}".`,
        "Crie um lugar coerente com o mundo e retorne EXATAMENTE um JSON com estes campos:",
        `{`,
        `  "placeName": "nome evocativo do lugar",`,
        `  "climate": "clima, cheiro e atmosfera em 1-2 frases",`,
        `  "secret": "um segredo ou gancho escondido neste lugar",`,
        `  "npcName": "nome de um NPC encontrado lá",`,
        `  "npcRole": "papel do NPC (ex.: estalajadeiro, guarda)",`,
        `  "npcSummary": "1 frase sobre aparência, desejo ou comportamento deste NPC"`,
        `}`,
      ].join("\n");
    } else if (request.action === "improv_npc") {
      userPrompt = [
        `Crie um NPC rápido coerente com este mundo a partir do pedido: "${request.prompt}".`,
        "Informe: Nome, Papel, 1 traço marcante de aparência, o que ele quer e 1 segredo curto.",
      ].join("\n");
    } else if (request.action === "radar_suggestion") {
      userPrompt = [
        `Alerta do Radar para ${request.targetName ? `"${request.targetName}"` : "o mundo"}: ${request.prompt}`,
        request.contextExcerpt ? `Contexto atual: ${request.contextExcerpt}` : "",
        "Escreva APENAS o texto sugerido (1 a 3 frases curtas, direto ao ponto) pronto para preencher o campo sem explicações extras.",
      ]
        .filter(Boolean)
        .join("\n");
    } else if (request.action === "writing_continue") {
      userPrompt = [
        request.contextExcerpt
          ? `Trecho recente do texto:\n"""\n${request.contextExcerpt.slice(-1800)}\n"""`
          : "",
        `Pedido do autor: ${request.prompt || "Continue este trecho naturalmente no mesmo tom e estilo."}`,
        "Retorne apenas 1 ou 2 parágrafos sugeridos para continuar a cena.",
      ]
        .filter(Boolean)
        .join("\n\n");
    } else if (request.action === "writing_dialogue") {
      userPrompt = [
        request.contextExcerpt
          ? `Cena atual:\n"""\n${request.contextExcerpt.slice(-1800)}\n"""`
          : "",
        `Pedido do autor: ${request.prompt || "Sugira falas ou reviravoltas coerentes com os personagens envolvidos."}`,
      ]
        .filter(Boolean)
        .join("\n\n");
    } else if (request.action === "session_extract") {
      jsonMode = true;
      userPrompt = [
        "Analise as notas de sessão abaixo e extraia NPCs, locais, casas, itens ou promessas/ganchos abertos.",
        `Notas:\n"""\n${(request.contextExcerpt || request.prompt).slice(0, 6000)}\n"""`,
        "Retorne EXATAMENTE um JSON neste formato:",
        `{`,
        `  "proposals": [`,
        `    {`,
        `      "name": "nome da entidade ou texto curto da promessa",`,
        `      "suggestedType": "personagem | local | casa | item | evento",`,
        `      "action": "create_entity | update_entity | add_promise",`,
        `      "reason": "motivo curto",`,
        `      "excerpt": "resumo do que aconteceu com isso na sessão"`,
        `    }`,
        `  ]`,
        `}`,
      ].join("\n");
    }

    const generated = await this.aiProvider.generateText(config, {
      systemPrompt: systemBase,
      userPrompt,
      temperature: jsonMode ? 0.5 : 0.75,
      jsonMode,
    });

    if (request.action === "improv_place") {
      const parsed = extractJsonObjectSafe<Partial<AiImprovPlaceSuggestion>>(generated.text);
      if (parsed?.placeName) {
        const improvPlace: AiImprovPlaceSuggestion = {
          placeName: String(parsed.placeName).trim(),
          climate: String(parsed.climate ?? "").trim(),
          secret: String(parsed.secret ?? "").trim(),
          npcName: String(parsed.npcName ?? "Morador local").trim(),
          npcRole: String(parsed.npcRole ?? "Figurante").trim(),
          npcSummary: String(parsed.npcSummary ?? "").trim(),
        };
        const formatted = [
          `Local: ${improvPlace.placeName}`,
          `Clima: ${improvPlace.climate}`,
          `Segredo: ${improvPlace.secret}`,
          `NPC: ${improvPlace.npcName} (${improvPlace.npcRole}) — ${improvPlace.npcSummary}`,
        ].join("\n");
        return {
          suggestionText: formatted,
          provider: generated.provider,
          model: generated.model,
          improvPlace,
        };
      }
    }

    if (request.action === "session_extract") {
      const parsed = extractJsonObjectSafe<{
        proposals?: Array<{
          name?: string;
          suggestedType?: string;
          action?: string;
          reason?: string;
          excerpt?: string;
        }>;
      }>(generated.text);

      if (Array.isArray(parsed?.proposals)) {
        const byLowerName = new Map(entities.map((e) => [e.name.trim().toLowerCase(), e]));
        const extractedProposals: SessionExtractionProposal[] = parsed.proposals
          .filter((p) => typeof p.name === "string" && p.name.trim())
          .map((p) => {
            const cleanName = String(p.name).trim();
            const existing = byLowerName.get(cleanName.toLowerCase()) ?? null;
            const action =
              p.action === "add_promise"
                ? "add_promise"
                : existing
                  ? "update_entity"
                  : p.action === "update_entity" && existing
                    ? "update_entity"
                    : "create_entity";
            return {
              id: crypto.randomUUID(),
              name: cleanName,
              suggestedType: existing
                ? existing.type
                : normalizeEntityType(p.suggestedType),
              action,
              reason: String(p.reason ?? "Extraído das notas pela IA.").trim(),
              excerpt: String(p.excerpt ?? cleanName).trim(),
              existingEntityId: existing?.id ?? null,
            };
          });

        return {
          suggestionText: `${extractedProposals.length} item(ns) extraído(s) pela IA para revisão.`,
          provider: generated.provider,
          model: generated.model,
          extractedProposals,
        };
      }
    }

    return {
      suggestionText: generated.text,
      provider: generated.provider,
      model: generated.model,
    };
  }

  async generateWorldImage(
    worldId: string,
    request: AiImageGenerateRequest
  ): Promise<AiImageGenerateResponse> {
    const world = await this.getWorld(worldId);
    if (!world) {
      throw new Error("Projeto não encontrado.");
    }

    const entities = request.entityId ? await this.listEntities(worldId) : [];
    const entity = request.entityId
      ? entities.find((e) => e.id === request.entityId) ?? null
      : null;

    const { prompt, visualStyleUsed } = buildWorldImagePrompt({
      world,
      targetKind: request.targetKind,
      userPrompt: request.prompt,
      entity,
      visualStyleOverride: request.visualStyleOverride,
    });

    const config = this.readStoredAiConfig();
    const generated = await this.aiProvider.generateImage(config, {
      prompt,
      aspectRatio: request.aspectRatio ?? (request.targetKind === "map" ? "16:9" : "1:1"),
    });

    return {
      imageDataUrl: generated.imageDataUrl,
      promptUsed: prompt,
      visualStyleUsed,
      provider: generated.provider,
      model: generated.model,
    };
  }

  async previewGoogleDocsImport(
    worldId: string,
    request: GoogleDocsPreviewRequest
  ): Promise<GoogleDocsPreviewResult> {
    const world = await this.getWorld(worldId);
    if (!world) {
      throw new Error("Projeto não encontrado.");
    }

    let sourceTitle = "Documento do Google Docs";
    let rawText = "";

    if (request.url?.trim()) {
      const fetched = await fetchGoogleDocAsPlainText(request.url.trim());
      sourceTitle = fetched.title;
      rawText = fetched.text;
    } else if (request.fileBase64?.trim()) {
      const extracted = extractTextFromUploadedFile(
        request.fileName ?? "documento.txt",
        request.fileBase64
      );
      sourceTitle = extracted.title;
      rawText = extracted.text;
    } else if (request.rawText?.trim()) {
      sourceTitle =
        request.fileName?.trim() ||
        (world.kind === "teatro"
          ? "Peça importada"
          : world.kind === "livro"
            ? "Manuscrito importado"
            : "Crônica importada");
      rawText = request.rawText;
    } else {
      throw new Error("Cole um texto, escolha um arquivo (.docx/.txt) ou cole um link do Google Docs.");
    }

    const existingEntities = await this.listEntities(worldId);
    return parseImportedTextForProject({
      rawText,
      sourceTitle,
      worldKind: world.kind,
      existingEntities,
    });
  }

  async confirmGoogleDocsImport(
    worldId: string,
    input: ConfirmGoogleDocsImportInput
  ): Promise<GoogleDocsImportBatchResult> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const now = new Date().toISOString();
    const batchId = crypto.randomUUID();
    const createdDocumentIds: string[] = [];
    const createdEntityIds: string[] = [];
    const createdRelationIds: string[] = [];

    withWorldDb(filePath, (db) => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const orderRow = db
          .prepare(`SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM writing_documents`)
          .get() as { max_order: number } | undefined;
        let nextOrder = Number(orderRow?.max_order ?? -1) + 1;

        const tempDocToUuid = new Map<string, string>();
        for (const doc of input.documents ?? []) {
          const newId = crypto.randomUUID();
          tempDocToUuid.set(doc.tempId, newId);
        }

        const worldKind = readWorldKindFromDb(db);
        const docFormat: WritingDocFormat = worldKind === "teatro" ? "roteiro" : "prosa";
        const insertDoc = db.prepare(
          `INSERT INTO writing_documents (
            id, parent_id, kind, format, title, summary, sort_order, content_json, plain_text, word_count, daily_word_goal, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );

        for (const doc of input.documents ?? []) {
          const docId = tempDocToUuid.get(doc.tempId) ?? crypto.randomUUID();
          const parentId = doc.parentTempId ? tempDocToUuid.get(doc.parentTempId) ?? null : null;
          const safeContent = doc.contentJson?.type === "doc" ? doc.contentJson : createEmptyTipTapDoc();
          const plain = extractPlainTextFromTipTap(safeContent);
          const words = countWords(plain);
          const kind = normalizeWritingDocKind(doc.kind);

          insertDoc.run(
            docId,
            parentId,
            kind,
            docFormat,
            (doc.title || "Sem título").trim(),
            (doc.summary || "").trim(),
            nextOrder++,
            JSON.stringify(safeContent),
            plain,
            words,
            500,
            now,
            now
          );
          createdDocumentIds.push(docId);
        }

        // Load current entity names to link existing or create new shared entities
        const entityByNameLower = new Map<string, string>();
        const existingRows = db
          .prepare(`SELECT id, name FROM entities`)
          .all() as Array<{ id: string; name: string }>;
        for (const row of existingRows) {
          entityByNameLower.set(row.name.trim().toLowerCase(), row.id);
        }

        const insertEntity = db.prepare(
          `INSERT INTO entities (id, type, name, summary, image_asset_id, data_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`
        );

        for (const ent of input.entities ?? []) {
          const cleanName = (ent.name || "").trim();
          if (!cleanName) continue;
          const lower = cleanName.toLowerCase();

          if (ent.existingEntityId) {
            entityByNameLower.set(lower, ent.existingEntityId);
            continue;
          }
          if (entityByNameLower.has(lower)) {
            continue;
          }

          const newEntId = crypto.randomUUID();
          insertEntity.run(
            newEntId,
            normalizeEntityType(ent.type),
            cleanName,
            (ent.summary || "").trim(),
            JSON.stringify({}),
            now,
            now
          );
          entityByNameLower.set(lower, newEntId);
          createdEntityIds.push(newEntId);
        }

        const insertRel = db.prepare(
          `INSERT INTO relations (id, from_entity_id, to_entity_id, relation_type, notes, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        );
        const relPairsSeen = new Set<string>();
        const existingRels = db
          .prepare(`SELECT from_entity_id, to_entity_id, relation_type FROM relations`)
          .all() as Array<{ from_entity_id: string; to_entity_id: string; relation_type: string }>;
        for (const r of existingRels) {
          relPairsSeen.add(`${r.from_entity_id}|${r.to_entity_id}|${r.relation_type}`);
        }

        for (const rel of input.relations ?? []) {
          const fromId = entityByNameLower.get(rel.fromName.trim().toLowerCase());
          const toId = entityByNameLower.get(rel.toName.trim().toLowerCase());
          if (!fromId || !toId || fromId === toId) continue;
          const relType = (rel.relationType || "ligada_a").trim() || "ligada_a";
          const key = `${fromId}|${toId}|${relType}`;
          const reverseKey = `${toId}|${fromId}|${relType}`;
          if (relPairsSeen.has(key) || relPairsSeen.has(reverseKey)) continue;

          const relId = crypto.randomUUID();
          insertRel.run(relId, fromId, toId, relType, (rel.note || "").trim(), now, now);
          relPairsSeen.add(key);
          createdRelationIds.push(relId);
        }

        db.prepare(
          `INSERT INTO import_batches (
            id, source_title, created_document_ids_json, created_entity_ids_json, created_relation_ids_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?)`
        ).run(
          batchId,
          (input.sourceTitle || "Google Docs").trim(),
          JSON.stringify(createdDocumentIds),
          JSON.stringify(createdEntityIds),
          JSON.stringify(createdRelationIds),
          now
        );

        db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(now);
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    });

    return {
      batchId,
      createdDocumentIds,
      createdEntityIds,
      createdRelationIds,
      summaryText: `Importado: ${createdDocumentIds.length} texto(s), ${createdEntityIds.length} nova(s) entidade(s) e ${createdRelationIds.length} vínculo(s).`,
    };
  }

  async undoGoogleDocsImport(
    worldId: string,
    batchId: string
  ): Promise<{ undone: boolean; deletedDocs: number; deletedEntities: number; deletedRelations: number }> {
    const filePath = this.requireWorldFile(worldId);
    if (!filePath) {
      throw new Error("Projeto não encontrado.");
    }

    const safeBatchId = assertValidUuid(batchId, "batchId");
    let deletedDocs = 0;
    let deletedEntities = 0;
    let deletedRelations = 0;

    withWorldDb(filePath, (db) => {
      const row = db
        .prepare(
          `SELECT created_document_ids_json, created_entity_ids_json, created_relation_ids_json
           FROM import_batches WHERE id = ?`
        )
        .get(safeBatchId) as
        | {
            created_document_ids_json: string;
            created_entity_ids_json: string;
            created_relation_ids_json: string;
          }
        | undefined;

      if (!row) {
        throw new Error("Registro desta importação não encontrado para desfazer.");
      }

      const docIds = JSON.parse(row.created_document_ids_json || "[]") as string[];
      const entIds = JSON.parse(row.created_entity_ids_json || "[]") as string[];
      const relIds = JSON.parse(row.created_relation_ids_json || "[]") as string[];

      db.exec("BEGIN IMMEDIATE");
      try {
        for (const relId of relIds) {
          const res = db.prepare(`DELETE FROM relations WHERE id = ?`).run(relId);
          deletedRelations += Number(res.changes ?? 0);
        }
        for (const entId of entIds) {
          db.prepare(`DELETE FROM relations WHERE from_entity_id = ? OR to_entity_id = ?`).run(
            entId,
            entId
          );
          const res = db.prepare(`DELETE FROM entities WHERE id = ?`).run(entId);
          deletedEntities += Number(res.changes ?? 0);
        }
        for (const docId of docIds) {
          const res = db.prepare(`DELETE FROM writing_documents WHERE id = ?`).run(docId);
          deletedDocs += Number(res.changes ?? 0);
        }
        db.prepare(`DELETE FROM import_batches WHERE id = ?`).run(safeBatchId);
        db.prepare(`UPDATE world_meta SET updated_at = ? WHERE id = 1`).run(
          new Date().toISOString()
        );
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    });

    return {
      undone: true,
      deletedDocs,
      deletedEntities,
      deletedRelations,
    };
  }
}

function normalizeQuickCaptureCategory(raw: string | undefined): QuickCaptureCategory {
  switch (raw) {
    case "npc":
    case "local":
    case "promessa":
    case "cena":
    case "nota":
      return raw;
    default:
      return "ideia";
  }
}

function mapSessionRow(row: SessionRow): SessionLog {
  return {
    id: row.id,
    sessionNumber:
      row.session_number !== null && row.session_number !== undefined
        ? Number(row.session_number)
        : null,
    title: row.title,
    playedDate: row.played_date ?? "",
    summary: row.summary ?? "",
    content: row.content ?? "",
    hooksText: row.hooks_text ?? "",
    moodTags: parseJsonSafe<string[]>(row.mood_tags_json, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapQuickCaptureRow(row: QuickCaptureRow): QuickCaptureNote {
  return {
    id: row.id,
    text: row.text,
    category: normalizeQuickCaptureCategory(row.category),
    pinned: Boolean(row.pinned),
    sessionId: row.session_id ?? null,
    linkedEntityId: row.linked_entity_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readWorldKindFromDb(db: DatabaseSync): WorldKind {
  const row = db.prepare(`SELECT kind FROM world_meta WHERE id = 1`).get() as
    | { kind: string }
    | undefined;
  return normalizeKind(row?.kind);
}

function normalizeWritingDocFormat(
  raw: string | undefined,
  worldKind: WorldKind
): WritingDocFormat {
  return resolveWritingDocFormat(raw, worldKind);
}

function normalizeWritingDocKind(raw: string | undefined): WritingDocKind {
  switch (raw) {
    case "sem_classificacao":
    case "ato":
    case "cena":
    case "cronica":
    case "nota":
    case "anotacao":
      return raw;
    default:
      return "capitulo";
  }
}

function mapWritingDocumentRow(
  row: WritingDocumentRow,
  worldKind: WorldKind = "livro"
): WritingDocument {
  return {
    id: row.id,
    parentId: row.parent_id ?? null,
    kind: normalizeWritingDocKind(row.kind),
    format: resolveWritingDocFormat(row.format, worldKind),
    visibility: normalizeVisibility(row.visibility),
    title: row.title,
    summary: row.summary ?? "",
    sortOrder: Number(row.sort_order ?? 0),
    contentJson: parseJsonSafe<WritingJsonContent>(row.content_json, createEmptyTipTapDoc()),
    plainText: row.plain_text ?? "",
    wordCount: Number(row.word_count ?? 0),
    dailyWordGoal: Number(row.daily_word_goal ?? 500),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapWritingVersionRow(row: WritingVersionRow): WritingVersionSnapshot {
  return {
    id: row.id,
    documentId: row.document_id,
    label: row.label ?? "",
    title: row.title,
    contentJson: parseJsonSafe<WritingJsonContent>(row.content_json, createEmptyTipTapDoc()),
    plainText: row.plain_text ?? "",
    wordCount: Number(row.word_count ?? 0),
    createdAt: row.created_at,
  };
}

function mapEmotionTagRow(row: EmotionTagRow): EmotionTag {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    isDefault: Boolean(row.is_default),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
