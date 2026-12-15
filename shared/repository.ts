import type {
  AiAssistRequest,
  AiAssistResponse,
  AiConfigView,
  AiImageGenerateRequest,
  AiImageGenerateResponse,
  UpdateAiConfigInput,
} from "./ai.js";
import type {
  ConfirmGoogleDocsImportInput,
  GoogleDocsImportBatchResult,
  GoogleDocsPreviewRequest,
  GoogleDocsPreviewResult,
} from "./googleDocsImport.js";
import type {
  BackupConfig,
  BackupOverview,
  BackupSnapshotEntry,
  ExportFormat,
  UpdateBackupConfigInput,
  WorldExportBundle,
} from "./backup.js";
import type {
  CreateQuickCreatureTemplateInput,
  GmScreenState,
  PromoteQuickCreatureInput,
  PromoteQuickCreatureResult,
  QuickCreatureTemplate,
  UpdateGmScreenInput,
} from "./gmScreen.js";
import type { RadarAnalysisResult } from "./radar.js";
import type {
  ApplySessionProposalsResult,
  ConfirmedSessionProposalInput,
  CreateQuickCaptureInput,
  CreateSessionInput,
  QuickCaptureNote,
  SessionLog,
  UpdateQuickCaptureInput,
  UpdateSessionInput,
} from "./sessions.js";
import type {
  CreateEmotionInput,
  CreateWritingDocumentInput,
  DocumentExportFormat,
  DocumentExportScope,
  EmotionTag,
  EscaletaScene,
  UpdateEmotionInput,
  UpdateWritingDocumentInput,
  WritingDocument,
  WritingVersionSnapshot,
} from "./writing.js";
import type {
  CharacterSheet,
  DeletedSheetSnapshot,
  SheetPortraitCrop,
  SheetRole,
  SheetSection,
  SheetTemplate,
  StorySection,
} from "./sheets.js";
import type {
  CreateEntityInput,
  CreateMapInput,
  CreateMarkerInput,
  CreateRelationInput,
  CreateWorldInput,
  DeletedEntitySnapshot,
  EntityRelation,
  MapMarker,
  UpdateEntityInput,
  UpdateMapInput,
  UpdateMarkerInput,
  UpdateWorldInput,
  WorldEntity,
  WorldMap,
  WorldSummary,
} from "./world.js";

export interface StorageLocationInfo {
  mode: "local-sqlite";
  folderPath: string;
}

export interface BinaryAsset {
  id: string;
  mimeType: string;
  data: Buffer;
}

export interface CreateSheetInput {
  name: string;
  role: SheetRole;
  templateId?: string;
  entityId?: string | null;
  createLinkedEntity?: boolean;
}

export interface UpdateSheetInput {
  name?: string;
  role?: SheetRole;
  systemName?: string;
  entityId?: string | null;
  imageDataUrl?: string | null;
  portraitCrop?: SheetPortraitCrop;
  sections?: SheetSection[];
  storySections?: StorySection[];
}

export interface CreateSheetTemplateInput {
  name: string;
  description?: string;
  systemName: string;
  sections: SheetSection[];
  storySections: StorySection[];
}

export interface WorldRepository {
  listWorlds(): Promise<WorldSummary[]>;
  getWorld(id: string): Promise<WorldSummary | null>;
  createWorld(input: CreateWorldInput): Promise<WorldSummary>;
  updateWorld(id: string, input: UpdateWorldInput): Promise<WorldSummary | null>;
  deleteWorld(id: string): Promise<{ deletedId: string; name: string } | null>;
  restoreWorld(id: string): Promise<WorldSummary | null>;
  getStorageInfo(): Promise<StorageLocationInfo>;

  // Shared entities & relations
  listEntities(worldId: string): Promise<WorldEntity[]>;
  createEntity(worldId: string, input: CreateEntityInput): Promise<WorldEntity>;
  updateEntity(worldId: string, entityId: string, input: UpdateEntityInput): Promise<WorldEntity | null>;
  deleteEntity(worldId: string, entityId: string): Promise<DeletedEntitySnapshot | null>;
  restoreEntity(worldId: string, snapshot: DeletedEntitySnapshot): Promise<WorldEntity>;

  listRelations(worldId: string): Promise<EntityRelation[]>;
  createRelation(worldId: string, input: CreateRelationInput): Promise<EntityRelation>;
  deleteRelation(worldId: string, relationId: string): Promise<boolean>;

  // Maps & markers
  listMaps(worldId: string): Promise<WorldMap[]>;
  createMap(worldId: string, input: CreateMapInput): Promise<WorldMap>;
  updateMap(worldId: string, mapId: string, input: UpdateMapInput): Promise<WorldMap | null>;
  deleteMap(worldId: string, mapId: string): Promise<boolean>;
  createMarker(worldId: string, mapId: string, input: CreateMarkerInput): Promise<MapMarker>;
  updateMarker(worldId: string, markerId: string, input: UpdateMarkerInput): Promise<MapMarker | null>;
  deleteMarker(worldId: string, markerId: string): Promise<boolean>;
  getAsset(worldId: string, assetId: string): Promise<BinaryAsset | null>;

  // Character sheets & templates
  listSheets(worldId: string): Promise<CharacterSheet[]>;
  getSheet(worldId: string, sheetId: string): Promise<CharacterSheet | null>;
  createSheet(worldId: string, input: CreateSheetInput): Promise<CharacterSheet>;
  updateSheet(worldId: string, sheetId: string, input: UpdateSheetInput): Promise<CharacterSheet | null>;
  deleteSheet(worldId: string, sheetId: string): Promise<DeletedSheetSnapshot | null>;
  restoreSheet(worldId: string, snapshot: DeletedSheetSnapshot): Promise<CharacterSheet>;

  listSheetTemplates(worldId: string): Promise<SheetTemplate[]>;
  createSheetTemplate(worldId: string, input: CreateSheetTemplateInput): Promise<SheetTemplate>;
  deleteSheetTemplate(worldId: string, templateId: string): Promise<boolean>;

  // Escudo do Mestre (GM Screen)
  getGmScreenState(worldId: string): Promise<GmScreenState>;
  updateGmScreenState(worldId: string, input: UpdateGmScreenInput): Promise<GmScreenState>;
  listQuickCreatureTemplates(worldId: string): Promise<QuickCreatureTemplate[]>;
  createQuickCreatureTemplate(
    worldId: string,
    input: CreateQuickCreatureTemplateInput
  ): Promise<QuickCreatureTemplate>;
  deleteQuickCreatureTemplate(worldId: string, templateId: string): Promise<boolean>;
  promoteQuickCreatureToEntity(
    worldId: string,
    input: PromoteQuickCreatureInput
  ): Promise<PromoteQuickCreatureResult>;

  // Radar de profundidade
  getRadarReport(worldId: string): Promise<RadarAnalysisResult>;
  dismissRadarAlert(worldId: string, alertKey: string): Promise<RadarAnalysisResult>;
  restoreRadarAlert(worldId: string, alertKey: string): Promise<RadarAnalysisResult>;

  // Sessões e Captura rápida
  listSessions(worldId: string): Promise<SessionLog[]>;
  createSession(worldId: string, input: CreateSessionInput): Promise<SessionLog>;
  updateSession(worldId: string, sessionId: string, input: UpdateSessionInput): Promise<SessionLog | null>;
  deleteSession(worldId: string, sessionId: string): Promise<SessionLog | null>;
  restoreSession(worldId: string, snapshot: SessionLog): Promise<SessionLog>;

  listQuickCaptures(worldId: string): Promise<QuickCaptureNote[]>;
  createQuickCapture(worldId: string, input: CreateQuickCaptureInput): Promise<QuickCaptureNote>;
  updateQuickCapture(
    worldId: string,
    captureId: string,
    input: UpdateQuickCaptureInput
  ): Promise<QuickCaptureNote | null>;
  deleteQuickCapture(worldId: string, captureId: string): Promise<boolean>;
  applySessionProposals(
    worldId: string,
    sessionId: string | null,
    proposals: ConfirmedSessionProposalInput[]
  ): Promise<ApplySessionProposalsResult>;

  // Backup automático e Exportação
  getBackupOverview(worldId?: string): Promise<BackupOverview>;
  updateBackupConfig(input: UpdateBackupConfigInput): Promise<BackupConfig>;
  runBackupNow(worldId?: string): Promise<{ created: BackupSnapshotEntry[]; overview: BackupOverview }>;
  restoreBackupSnapshot(fileName: string): Promise<WorldSummary>;
  getWorldExportBundle(worldId: string): Promise<WorldExportBundle>;
  exportWorldFile(
    worldId: string,
    format: ExportFormat
  ): Promise<{ fileName: string; mimeType: string; content: string | Buffer }>;
  importWorldFromJson(rawBundle: unknown): Promise<WorldSummary>;

  // Escrita (Máquina de escrever, Teatro, Livro, Emoções e Exportação PDF/Word)
  listWritingDocuments(worldId: string): Promise<WritingDocument[]>;
  getWritingStructure(worldId: string): Promise<string[]>;
  updateWritingStructure(worldId: string, docIds: string[]): Promise<string[]>;
  getEscaleta(worldId: string): Promise<EscaletaScene[]>;
  updateEscaleta(worldId: string, scenes: EscaletaScene[]): Promise<EscaletaScene[]>;
  createWritingDocument(
    worldId: string,
    input: CreateWritingDocumentInput
  ): Promise<WritingDocument>;
  updateWritingDocument(
    worldId: string,
    docId: string,
    input: UpdateWritingDocumentInput
  ): Promise<WritingDocument | null>;
  reorderWritingDocuments(worldId: string, orderedIds: string[]): Promise<WritingDocument[]>;
  deleteWritingDocument(worldId: string, docId: string): Promise<WritingDocument | null>;
  restoreWritingDocument(worldId: string, snapshot: WritingDocument): Promise<WritingDocument>;

  listWritingVersions(worldId: string, docId: string): Promise<WritingVersionSnapshot[]>;
  createWritingVersion(
    worldId: string,
    docId: string,
    label?: string
  ): Promise<WritingVersionSnapshot>;
  restoreWritingVersion(
    worldId: string,
    docId: string,
    versionId: string
  ): Promise<WritingDocument | null>;

  listEmotions(worldId: string): Promise<EmotionTag[]>;
  createEmotion(worldId: string, input: CreateEmotionInput): Promise<EmotionTag>;
  updateEmotion(
    worldId: string,
    emotionId: string,
    input: UpdateEmotionInput
  ): Promise<EmotionTag | null>;
  deleteEmotion(worldId: string, emotionId: string): Promise<boolean>;

  exportWritingDocuments(
    worldId: string,
    options: {
      format: DocumentExportFormat;
      scope: DocumentExportScope;
      documentId?: string;
      includeEmotions: boolean;
    }
  ): Promise<{ fileName: string; mimeType: string; content: string | Buffer }>;

  // IA de texto integrada ao mundo (provedor trocável)
  getAiConfig(): Promise<AiConfigView>;
  updateAiConfig(input: UpdateAiConfigInput): Promise<AiConfigView>;
  runAiAssist(worldId: string, request: AiAssistRequest): Promise<AiAssistResponse>;
  generateWorldImage(
    worldId: string,
    request: AiImageGenerateRequest
  ): Promise<AiImageGenerateResponse>;

  // Importação do Google Docs (preview, confirmação explícita e desfazer)
  previewGoogleDocsImport(
    worldId: string,
    request: GoogleDocsPreviewRequest
  ): Promise<GoogleDocsPreviewResult>;
  confirmGoogleDocsImport(
    worldId: string,
    input: ConfirmGoogleDocsImportInput
  ): Promise<GoogleDocsImportBatchResult>;
  undoGoogleDocsImport(
    worldId: string,
    batchId: string
  ): Promise<{ undone: boolean; deletedDocs: number; deletedEntities: number; deletedRelations: number }>;
}
