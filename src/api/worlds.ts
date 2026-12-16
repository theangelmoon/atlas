import type {
  AiAssistRequest,
  AiAssistResponse,
  AiConfigView,
  AiImageGenerateRequest,
  AiImageGenerateResponse,
  UpdateAiConfigInput,
} from "../../shared/ai";
import type {
  ConfirmGoogleDocsImportInput,
  GoogleDocsImportBatchResult,
  GoogleDocsPreviewRequest,
  GoogleDocsPreviewResult,
} from "../../shared/googleDocsImport";
import type { BackupConfig, BackupOverview, BackupSnapshotEntry, ExportFormat, UpdateBackupConfigInput, WorldExportBundle } from "../../shared/backup";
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
} from "../../shared/writing";
import type {
  CreateQuickCreatureTemplateInput,
  GmScreenState,
  PromoteQuickCreatureInput,
  PromoteQuickCreatureResult,
  QuickCreatureTemplate,
  UpdateGmScreenInput,
} from "../../shared/gmScreen";
import type { RadarAnalysisResult } from "../../shared/radar";
import type {
  ApplySessionProposalsResult,
  ConfirmedSessionProposalInput,
  CreateQuickCaptureInput,
  CreateSessionInput,
  QuickCaptureNote,
  SessionLog,
  UpdateQuickCaptureInput,
  UpdateSessionInput,
} from "../../shared/sessions";
import type {
  CreateSheetInput,
  CreateSheetTemplateInput,
  StorageLocationInfo,
  UpdateSheetInput,
} from "../../shared/repository";
import type {
  CharacterSheet,
  DeletedSheetSnapshot,
  SheetTemplate,
} from "../../shared/sheets";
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
} from "../types";

export const ATLAS_CLIENT_ID: string =
  typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function"
    ? globalThis.crypto.randomUUID()
    : `win-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export type WorldLiveScope =
  | "gm_screen"
  | "sheets"
  | "entities"
  | "relations"
  | "maps"
  | "sessions"
  | "world";

export interface WorldLiveEvent {
  scope: WorldLiveScope;
  worldId: string;
  sourceClientId: string | null;
  at: string;
}

export function subscribeWorldEvents(
  worldId: string,
  onEvent: (event: WorldLiveEvent) => void
): () => void {
  if (typeof EventSource === "undefined") {
    return () => {};
  }
  const source = new EventSource(`/api/worlds/${encodeURIComponent(worldId)}/events`);
  const listener = (raw: MessageEvent) => {
    try {
      const parsed = JSON.parse(String(raw.data)) as WorldLiveEvent;
      if (parsed.sourceClientId && parsed.sourceClientId === ATLAS_CLIENT_ID) {
        return;
      }
      onEvent(parsed);
    } catch {
      // Ignore malformed SSE chunks
    }
  };
  source.addEventListener("world-change", listener as EventListener);
  return () => {
    source.removeEventListener("world-change", listener as EventListener);
    source.close();
  };
}

export function flushGmScreenKeepalive(worldId: string, input: Record<string, unknown>): void {
  try {
    void fetch(`/api/worlds/${encodeURIComponent(worldId)}/gm-screen`, {
      method: "PATCH",
      keepalive: true,
      headers: {
        "Content-Type": "application/json",
        "X-Atlas-Client-Id": ATLAS_CLIENT_ID,
      },
      body: JSON.stringify(input),
    });
  } catch {
    // Ignore unload flush errors
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Atlas-Client-Id": ATLAS_CLIENT_ID,
      ...(options?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = "Ocorreu um erro inesperado ao comunicar com o Atlas.";
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) {
        message = data.error;
      }
    } catch {
      // Ignore invalid JSON error bodies
    }
    throw new Error(message);
  }

  return (await response.json()) as T;
}

export function listWorlds(): Promise<{
  worlds: WorldSummary[];
  storageInfo: StorageLocationInfo;
}> {
  return request("/api/worlds");
}

export function getWorld(id: string): Promise<WorldSummary> {
  return request(`/api/worlds/${encodeURIComponent(id)}`);
}

export function createWorld(input: CreateWorldInput): Promise<WorldSummary> {
  return request("/api/worlds", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateWorld(id: string, input: UpdateWorldInput): Promise<WorldSummary> {
  return request(`/api/worlds/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteWorld(id: string): Promise<{ deletedId: string; name: string }> {
  return request(`/api/worlds/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export function restoreWorld(id: string): Promise<WorldSummary> {
  return request(`/api/worlds/${encodeURIComponent(id)}/restore`, {
    method: "POST",
  });
}

// Entities
export function listEntities(worldId: string): Promise<{ entities: WorldEntity[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/entities`);
}

export function createEntity(worldId: string, input: CreateEntityInput): Promise<WorldEntity> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/entities`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateEntity(
  worldId: string,
  entityId: string,
  input: UpdateEntityInput
): Promise<WorldEntity> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/entities/${encodeURIComponent(entityId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    }
  );
}

export function deleteEntity(
  worldId: string,
  entityId: string
): Promise<{ deleted: boolean; snapshot: DeletedEntitySnapshot }> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/entities/${encodeURIComponent(entityId)}`,
    {
      method: "DELETE",
    }
  );
}

export function restoreEntity(
  worldId: string,
  snapshot: DeletedEntitySnapshot
): Promise<WorldEntity> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/entities/restore`, {
    method: "POST",
    body: JSON.stringify(snapshot),
  });
}

// Relations
export function listRelations(worldId: string): Promise<{ relations: EntityRelation[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/relations`);
}

export function createRelation(
  worldId: string,
  input: CreateRelationInput
): Promise<EntityRelation> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/relations`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteRelation(worldId: string, relationId: string): Promise<{ deleted: boolean }> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/relations/${encodeURIComponent(relationId)}`,
    {
      method: "DELETE",
    }
  );
}

// Maps & markers
export function listMaps(worldId: string): Promise<{ maps: WorldMap[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/maps`);
}

export function createMap(worldId: string, input: CreateMapInput): Promise<WorldMap> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/maps`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateMap(
  worldId: string,
  mapId: string,
  input: UpdateMapInput
): Promise<WorldMap> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/maps/${encodeURIComponent(mapId)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteMap(worldId: string, mapId: string): Promise<{ deleted: boolean }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/maps/${encodeURIComponent(mapId)}`, {
    method: "DELETE",
  });
}

export function createMarker(
  worldId: string,
  mapId: string,
  input: CreateMarkerInput
): Promise<MapMarker> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/maps/${encodeURIComponent(mapId)}/markers`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

export function updateMarker(
  worldId: string,
  markerId: string,
  input: UpdateMarkerInput
): Promise<MapMarker> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/markers/${encodeURIComponent(markerId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    }
  );
}

export function deleteMarker(worldId: string, markerId: string): Promise<{ deleted: boolean }> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/markers/${encodeURIComponent(markerId)}`,
    {
      method: "DELETE",
    }
  );
}

// Character sheets & templates
export function listSheets(worldId: string): Promise<{ sheets: CharacterSheet[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sheets`);
}

export function getSheet(worldId: string, sheetId: string): Promise<CharacterSheet> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sheets/${encodeURIComponent(sheetId)}`);
}

export function createSheet(worldId: string, input: CreateSheetInput): Promise<CharacterSheet> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sheets`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateSheet(
  worldId: string,
  sheetId: string,
  input: UpdateSheetInput
): Promise<CharacterSheet> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sheets/${encodeURIComponent(sheetId)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteSheet(
  worldId: string,
  sheetId: string
): Promise<{ deleted: boolean; snapshot: DeletedSheetSnapshot }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sheets/${encodeURIComponent(sheetId)}`, {
    method: "DELETE",
  });
}

export function restoreSheet(
  worldId: string,
  snapshot: DeletedSheetSnapshot
): Promise<CharacterSheet> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sheets/restore`, {
    method: "POST",
    body: JSON.stringify(snapshot),
  });
}

export function listSheetTemplates(worldId: string): Promise<{ templates: SheetTemplate[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sheet-templates`);
}

export function createSheetTemplate(
  worldId: string,
  input: CreateSheetTemplateInput
): Promise<SheetTemplate> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sheet-templates`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteSheetTemplate(
  worldId: string,
  templateId: string
): Promise<{ deleted: boolean }> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/sheet-templates/${encodeURIComponent(templateId)}`,
    {
      method: "DELETE",
    }
  );
}

export function getGmScreenState(worldId: string): Promise<GmScreenState> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/gm-screen`);
}

export function updateGmScreenState(
  worldId: string,
  input: UpdateGmScreenInput
): Promise<GmScreenState> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/gm-screen`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function listQuickCreatureTemplates(
  worldId: string
): Promise<{ templates: QuickCreatureTemplate[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/quick-creature-templates`);
}

export function createQuickCreatureTemplate(
  worldId: string,
  input: CreateQuickCreatureTemplateInput
): Promise<QuickCreatureTemplate> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/quick-creature-templates`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteQuickCreatureTemplate(
  worldId: string,
  templateId: string
): Promise<{ deleted: boolean }> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/quick-creature-templates/${encodeURIComponent(templateId)}`,
    {
      method: "DELETE",
    }
  );
}

export function promoteQuickCreatureToEntity(
  worldId: string,
  input: PromoteQuickCreatureInput
): Promise<PromoteQuickCreatureResult> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/gm-screen/promote-creature`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function getRadarReport(worldId: string): Promise<RadarAnalysisResult> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/radar`);
}

export function dismissRadarAlert(
  worldId: string,
  alertKey: string
): Promise<RadarAnalysisResult> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/radar/dismiss`, {
    method: "POST",
    body: JSON.stringify({ alertKey }),
  });
}

export function restoreRadarAlert(
  worldId: string,
  alertKey: string
): Promise<RadarAnalysisResult> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/radar/restore`, {
    method: "POST",
    body: JSON.stringify({ alertKey }),
  });
}

export function listSessions(worldId: string): Promise<{ sessions: SessionLog[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sessions`);
}

export function createSession(worldId: string, input: CreateSessionInput): Promise<SessionLog> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sessions`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateSession(
  worldId: string,
  sessionId: string,
  input: UpdateSessionInput
): Promise<SessionLog> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sessions/${encodeURIComponent(sessionId)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteSession(
  worldId: string,
  sessionId: string
): Promise<{ deleted: boolean; snapshot: SessionLog }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
  });
}

export function restoreSession(worldId: string, snapshot: SessionLog): Promise<SessionLog> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sessions/restore`, {
    method: "POST",
    body: JSON.stringify(snapshot),
  });
}

export function applySessionProposals(
  worldId: string,
  sessionId: string | null,
  proposals: ConfirmedSessionProposalInput[]
): Promise<ApplySessionProposalsResult> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/sessions/apply-proposals`, {
    method: "POST",
    body: JSON.stringify({ sessionId, proposals }),
  });
}

export function listQuickCaptures(worldId: string): Promise<{ captures: QuickCaptureNote[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/quick-captures`);
}

export function createQuickCapture(
  worldId: string,
  input: CreateQuickCaptureInput
): Promise<QuickCaptureNote> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/quick-captures`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateQuickCapture(
  worldId: string,
  captureId: string,
  input: UpdateQuickCaptureInput
): Promise<QuickCaptureNote> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/quick-captures/${encodeURIComponent(captureId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(input),
    }
  );
}

export function deleteQuickCapture(
  worldId: string,
  captureId: string
): Promise<{ deleted: boolean }> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/quick-captures/${encodeURIComponent(captureId)}`,
    {
      method: "DELETE",
    }
  );
}

export function getBackupOverview(worldId?: string): Promise<BackupOverview> {
  const qs = worldId ? `?worldId=${encodeURIComponent(worldId)}` : "";
  return request(`/api/backup${qs}`);
}

export function updateBackupConfig(input: UpdateBackupConfigInput): Promise<BackupConfig> {
  return request("/api/backup/config", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function runBackupNow(
  worldId?: string
): Promise<{ created: BackupSnapshotEntry[]; overview: BackupOverview }> {
  return request("/api/backup/run", {
    method: "POST",
    body: JSON.stringify(worldId ? { worldId } : {}),
  });
}

export function restoreBackupSnapshot(fileName: string): Promise<WorldSummary> {
  return request("/api/backup/restore", {
    method: "POST",
    body: JSON.stringify({ fileName }),
  });
}

export function getWorldExportUrl(worldId: string, format: ExportFormat): string {
  return `/api/worlds/${encodeURIComponent(worldId)}/export?format=${encodeURIComponent(format)}`;
}

export function importWorldFromJson(bundle: WorldExportBundle | unknown): Promise<WorldSummary> {
  return request("/api/worlds/import-json", {
    method: "POST",
    body: JSON.stringify(bundle),
  });
}

export function listWritingDocuments(worldId: string): Promise<{ documents: WritingDocument[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/writing`);
}

export function getWritingStructure(worldId: string): Promise<{ docIds: string[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/writing-structure`);
}

export function updateWritingStructure(
  worldId: string,
  docIds: string[]
): Promise<{ docIds: string[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/writing-structure`, {
    method: "PUT",
    body: JSON.stringify({ docIds }),
  });
}

export function getEscaleta(worldId: string): Promise<{ scenes: EscaletaScene[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/escaleta`);
}

export function updateEscaleta(
  worldId: string,
  scenes: EscaletaScene[]
): Promise<{ scenes: EscaletaScene[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/escaleta`, {
    method: "PUT",
    body: JSON.stringify({ scenes }),
  });
}

export function createWritingDocument(
  worldId: string,
  input: CreateWritingDocumentInput
): Promise<WritingDocument> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/writing`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateWritingDocument(
  worldId: string,
  docId: string,
  input: UpdateWritingDocumentInput
): Promise<WritingDocument> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/writing/${encodeURIComponent(docId)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function reorderWritingDocuments(
  worldId: string,
  orderedIds: string[]
): Promise<{ documents: WritingDocument[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/writing/reorder`, {
    method: "POST",
    body: JSON.stringify({ orderedIds }),
  });
}

export function deleteWritingDocument(
  worldId: string,
  docId: string
): Promise<{ deleted: boolean; snapshot: WritingDocument }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/writing/${encodeURIComponent(docId)}`, {
    method: "DELETE",
  });
}

export function restoreWritingDocument(
  worldId: string,
  snapshot: WritingDocument
): Promise<WritingDocument> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/writing/restore`, {
    method: "POST",
    body: JSON.stringify(snapshot),
  });
}

export function listWritingVersions(
  worldId: string,
  docId: string
): Promise<{ versions: WritingVersionSnapshot[] }> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/writing/${encodeURIComponent(docId)}/versions`
  );
}

export function createWritingVersion(
  worldId: string,
  docId: string,
  label?: string
): Promise<WritingVersionSnapshot> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/writing/${encodeURIComponent(docId)}/versions`,
    {
      method: "POST",
      body: JSON.stringify({ label }),
    }
  );
}

export function restoreWritingVersion(
  worldId: string,
  docId: string,
  versionId: string
): Promise<WritingDocument> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/writing/${encodeURIComponent(docId)}/versions/${encodeURIComponent(versionId)}/restore`,
    {
      method: "POST",
    }
  );
}

export function listEmotions(worldId: string): Promise<{ emotions: EmotionTag[] }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/emotions`);
}

export function createEmotion(worldId: string, input: CreateEmotionInput): Promise<EmotionTag> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/emotions`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateEmotion(
  worldId: string,
  emotionId: string,
  input: UpdateEmotionInput
): Promise<EmotionTag> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/emotions/${encodeURIComponent(emotionId)}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteEmotion(worldId: string, emotionId: string): Promise<{ deleted: boolean }> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/emotions/${encodeURIComponent(emotionId)}`, {
    method: "DELETE",
  });
}

export function getWritingExportUrl(
  worldId: string,
  options: {
    format: DocumentExportFormat;
    scope: DocumentExportScope;
    documentId?: string;
    includeEmotions: boolean;
  }
): string {
  const params = new URLSearchParams({
    format: options.format,
    scope: options.scope,
    includeEmotions: String(options.includeEmotions),
  });
  if (options.documentId) {
    params.set("documentId", options.documentId);
  }
  return `/api/worlds/${encodeURIComponent(worldId)}/writing/export?${params.toString()}`;
}

export function getAiConfig(): Promise<AiConfigView> {
  return request("/api/ai/config");
}

export function updateAiConfig(input: UpdateAiConfigInput): Promise<AiConfigView> {
  return request("/api/ai/config", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function runAiAssist(
  worldId: string,
  payload: AiAssistRequest
): Promise<AiAssistResponse> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/ai/assist`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function generateWorldImage(
  worldId: string,
  payload: AiImageGenerateRequest
): Promise<AiImageGenerateResponse> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/ai/image`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function previewGoogleDocsImport(
  worldId: string,
  payload: GoogleDocsPreviewRequest
): Promise<GoogleDocsPreviewResult> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/import/google-docs/preview`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function confirmGoogleDocsImport(
  worldId: string,
  payload: ConfirmGoogleDocsImportInput
): Promise<GoogleDocsImportBatchResult> {
  return request(`/api/worlds/${encodeURIComponent(worldId)}/import/google-docs/confirm`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function undoGoogleDocsImport(
  worldId: string,
  batchId: string
): Promise<{ undone: boolean; deletedDocs: number; deletedEntities: number; deletedRelations: number }> {
  return request(
    `/api/worlds/${encodeURIComponent(worldId)}/import/google-docs/${encodeURIComponent(batchId)}/undo`,
    {
      method: "POST",
    }
  );
}
