import type { GmScreenState } from "./gmScreen.js";
import type { CharacterSheet } from "./sheets.js";
import type { QuickCaptureNote, SessionLog } from "./sessions.js";
import type { EmotionTag, EscaletaScene, WritingDocument } from "./writing.js";
import {
  ENTITY_TYPE_LABELS,
  RELATION_KIND_INFO,
  WORLD_KIND_LABELS,
  type EntityRelation,
  type EntityType,
  type RelationKind,
  type WorldEntity,
  type WorldMap,
  type WorldSummary,
} from "./world.js";

export type ExportFormat = "markdown" | "txt" | "json" | "sqlite";

export interface BackupConfig {
  id: string;
  enabled: boolean;
  backupDir: string;
  keepVersions: number;
  intervalMinutes: number;
  lastBackupAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateBackupConfigInput {
  enabled?: boolean;
  backupDir?: string;
  keepVersions?: number;
  intervalMinutes?: number;
}

export interface BackupSnapshotEntry {
  id: string;
  fileName: string;
  worldId: string;
  worldName: string;
  sizeBytes: number;
  createdAt: string;
}

export interface BackupFolderSuggestion {
  label: string;
  path: string;
}

export interface BackupOverview {
  config: BackupConfig;
  snapshots: BackupSnapshotEntry[];
  suggestions: BackupFolderSuggestion[];
}

export interface WorldExportBundle {
  exportedAt: string;
  atlasVersion: string;
  world: WorldSummary;
  entities: WorldEntity[];
  relations: EntityRelation[];
  maps: WorldMap[];
  sheets: CharacterSheet[];
  sessions: SessionLog[];
  quickCaptures: QuickCaptureNote[];
  gmScreen: GmScreenState;
  writingDocuments?: WritingDocument[];
  emotionTags?: EmotionTag[];
  structureDocIds?: string[];
  escaletaScenes?: EscaletaScene[];
}

const ENTITY_EXPORT_ORDER: EntityType[] = ["local", "casa", "personagem", "item", "evento"];

function formatPtDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function slugifyExportFileName(name: string): string {
  const ascii = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return ascii || "projeto-atlas";
}

export function formatWorldAsMarkdown(bundle: WorldExportBundle): string {
  const { world, entities, relations, maps, sheets, sessions, quickCaptures, gmScreen } = bundle;
  const entityNameById = new Map(entities.map((e) => [e.id, e.name]));

  const lines: string[] = [];
  lines.push(`# ${world.name}`);
  lines.push("");
  lines.push(`- **Tipo de projeto:** ${WORLD_KIND_LABELS[world.kind]}`);
  if (world.tagline.trim()) {
    lines.push(`- **Resumo:** ${world.tagline.trim()}`);
  }
  lines.push(`- **Exportado em:** ${formatPtDate(bundle.exportedAt)}`);
  lines.push(`- **Total de entidades:** ${entities.length}`);
  lines.push("");

  // Entidades por categoria
  for (const type of ENTITY_EXPORT_ORDER) {
    const group = entities.filter((e) => e.type === type);
    if (group.length === 0) continue;

    lines.push(`## ${ENTITY_TYPE_LABELS[type]} (${group.length})`);
    lines.push("");

    for (const entity of group) {
      lines.push(`### ${entity.name}`);
      if (entity.summary.trim()) {
        lines.push("");
        lines.push(entity.summary.trim());
      }

      const dataEntries = Object.entries(entity.data).filter(
        ([k, v]) =>
          v.trim().length > 0 &&
          !k.startsWith("imagem_") &&
          k !== "cor"
      );
      if (dataEntries.length > 0) {
        lines.push("");
        for (const [key, value] of dataEntries) {
          lines.push(`- **${key}:** ${value.trim()}`);
        }
      }

      const rels = relations.filter(
        (r) => r.fromEntityId === entity.id || r.toEntityId === entity.id
      );
      if (rels.length > 0) {
        lines.push("");
        lines.push("**Relações:**");
        for (const rel of rels) {
          const otherId = rel.fromEntityId === entity.id ? rel.toEntityId : rel.fromEntityId;
          const otherName = entityNameById.get(otherId) ?? "Entidade";
          const label =
            RELATION_KIND_INFO[rel.relationType as RelationKind]?.label ?? rel.relationType;
          lines.push(`- ${label}: [[${otherName}]]${rel.notes ? ` (${rel.notes})` : ""}`);
        }
      }
      lines.push("");
    }
  }

  // Mapas
  if (maps.length > 0) {
    lines.push(`## Mapas (${maps.length})`);
    lines.push("");
    for (const map of maps) {
      lines.push(`### ${map.name}`);
      if (map.markers.length === 0) {
        lines.push("- Sem marcadores posicionados.");
      } else {
        for (const marker of map.markers) {
          const targetName = marker.entity?.name ?? "Pino sem vínculo";
          const pctX = Math.round(marker.x * 100);
          const pctY = Math.round(marker.y * 100);
          lines.push(`- ${targetName} (${marker.pinType} — posição ${pctX}%, ${pctY}%)`);
        }
      }
      lines.push("");
    }
  }

  // Fichas
  if (sheets.length > 0) {
    lines.push(`## Fichas de personagem (${sheets.length})`);
    lines.push("");
    for (const sheet of sheets) {
      lines.push(`### ${sheet.name} (${sheet.role === "npc" ? "NPC" : "Jogador"} · ${sheet.systemName})`);
      lines.push("");
      for (const section of sheet.sections) {
        lines.push(`#### ${section.title}`);
        for (const field of section.fields) {
          const val = field.value;
          if (typeof val === "object" && val !== null && !Array.isArray(val)) {
            lines.push(`- **${field.label}:** ${val.current}/${val.max}`);
          } else if (Array.isArray(val)) {
            lines.push(`- **${field.label}:** ${val.join("; ") || "(vazio)"}`);
          } else if (typeof val === "boolean") {
            lines.push(`- **${field.label}:** ${val ? "Sim" : "Não"}`);
          } else if (String(val).trim()) {
            lines.push(`- **${field.label}:** ${val}`);
          }
        }
        lines.push("");
      }
      const nonEmptyStory = sheet.storySections.filter((s) => s.content.trim().length > 0);
      if (nonEmptyStory.length > 0) {
        lines.push("#### História e aparência");
        for (const st of nonEmptyStory) {
          lines.push(`**${st.title}:** ${st.content.trim()}`);
          lines.push("");
        }
      }
    }
  }

  // Sessões / Notas
  if (sessions.length > 0) {
    lines.push(`## Sessões e notas (${sessions.length})`);
    lines.push("");
    for (const sess of sessions) {
      const numPrefix = sess.sessionNumber !== null ? `#${sess.sessionNumber} — ` : "";
      lines.push(`### ${numPrefix}${sess.title}`);
      if (sess.playedDate) lines.push(`- **Data:** ${sess.playedDate}`);
      if (sess.summary.trim()) lines.push(`- **Resumo:** ${sess.summary.trim()}`);
      if (sess.hooksText.trim()) {
        lines.push("");
        lines.push("**Promessas e ganchos:**");
        lines.push(sess.hooksText.trim());
      }
      if (sess.content.trim()) {
        lines.push("");
        lines.push(sess.content.trim());
      }
      lines.push("");
    }
  }

  // Capturas rápidas
  if (quickCaptures.length > 0) {
    lines.push(`## Capturas rápidas (${quickCaptures.length})`);
    lines.push("");
    for (const cap of quickCaptures) {
      lines.push(`- [${cap.category}] ${cap.text}`);
    }
    lines.push("");
  }

  // Situação do Escudo do Mestre
  if (gmScreen.situationText.trim() || gmScreen.quickNotes.trim()) {
    lines.push("## Escudo do Mestre");
    lines.push("");
    if (gmScreen.situationText.trim()) {
      lines.push(`- **Situação atual:** ${gmScreen.situationText.trim()}`);
    }
    if (gmScreen.quickNotes.trim()) {
      lines.push("");
      lines.push("**Notas do Escudo:**");
      lines.push(gmScreen.quickNotes.trim());
    }
    lines.push("");
  }

  // Textos escritos
  if (bundle.writingDocuments && bundle.writingDocuments.length > 0) {
    lines.push(`## Textos escritos (${bundle.writingDocuments.length})`);
    lines.push("");
    for (const doc of bundle.writingDocuments) {
      lines.push(`### ${doc.title} (${doc.format === "roteiro" ? "Roteiro" : "Livro"} · ${doc.kind})`);
      if (doc.plainText.trim()) {
        lines.push("");
        lines.push(doc.plainText.trim());
      }
      lines.push("");
    }
  }

  return lines.join("\n");
}

export function formatWorldAsPlainText(bundle: WorldExportBundle): string {
  const md = formatWorldAsMarkdown(bundle);
  return md
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\[\[(.+?)\]\]/g, "$1");
}
