import type { SessionExtractionProposal } from "./sessions.js";
import type { CharacterSheet } from "./sheets.js";
import {
  ENTITY_TYPE_LABELS,
  WORLD_KIND_LABELS,
  type EntityRelation,
  type WorldEntity,
  type WorldSummary,
} from "./world.js";

export type AiProviderKind = "ollama" | "gemini" | "openai" | "custom_openai";

export const AI_PROVIDER_LABELS: Record<AiProviderKind, string> = {
  ollama: "Ollama (modelo local no computador)",
  gemini: "Google Gemini",
  openai: "OpenAI (ChatGPT)",
  custom_openai: "Outro provedor compatível com OpenAI",
};

export const DEFAULT_MODELS_BY_PROVIDER: Record<AiProviderKind, string> = {
  ollama: "llama3.2",
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  custom_openai: "gpt-4o-mini",
};

export const DEFAULT_URLS_BY_PROVIDER: Record<AiProviderKind, string> = {
  ollama: "http://127.0.0.1:11434",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  openai: "https://api.openai.com/v1",
  custom_openai: "http://127.0.0.1:1234/v1",
};

export interface AiConfigView {
  id: string;
  provider: AiProviderKind;
  model: string;
  baseUrl: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  updatedAt: string;
}

export interface UpdateAiConfigInput {
  provider?: AiProviderKind;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  clearApiKey?: boolean;
}

export type AiAssistAction =
  | "improv_place"
  | "improv_npc"
  | "radar_suggestion"
  | "writing_continue"
  | "writing_dialogue"
  | "session_extract"
  | "custom_prompt";

export interface AiImprovPlaceSuggestion {
  placeName: string;
  climate: string;
  secret: string;
  npcName: string;
  npcRole: string;
  npcSummary: string;
}

export interface AiAssistRequest {
  action: AiAssistAction;
  prompt: string;
  contextExcerpt?: string;
  targetName?: string;
}

export interface AiAssistResponse {
  suggestionText: string;
  provider: AiProviderKind;
  model: string;
  improvPlace?: AiImprovPlaceSuggestion;
  extractedProposals?: SessionExtractionProposal[];
}

export function buildWorldContextSummary(input: {
  world: WorldSummary;
  entities: WorldEntity[];
  relations: EntityRelation[];
  sheets?: CharacterSheet[];
  situationText?: string;
}): string {
  const { world, entities, relations, sheets = [], situationText = "" } = input;
  const nameById = new Map(entities.map((e) => [e.id, e.name]));

  const lines: string[] = [
    `PROJETO: ${world.name} (${WORLD_KIND_LABELS[world.kind]})`,
    world.tagline ? `PREMISSA: ${world.tagline}` : "",
    situationText.trim() ? `SITUAÇÃO ATUAL NA MESA: ${situationText.trim()}` : "",
  ].filter(Boolean);

  if (entities.length > 0) {
    lines.push("", "ENTIDADES DO MUNDO (use para manter coerência e nunca contradizer):");
    for (const entity of entities.slice(0, 40)) {
      const details = Object.entries(entity.data)
        .filter(([k, v]) => v.trim() && !k.startsWith("imagem_") && k !== "cor")
        .slice(0, 4)
        .map(([k, v]) => `${k}: ${v.trim()}`)
        .join(" | ");
      lines.push(
        `- ${entity.name} [${ENTITY_TYPE_LABELS[entity.type]}]${
          entity.summary ? `: ${entity.summary}` : ""
        }${details ? ` (${details})` : ""}`
      );
    }
  }

  if (relations.length > 0) {
    lines.push("", "RELAÇÕES EXISTENTES:");
    for (const rel of relations.slice(0, 35)) {
      const fromName = nameById.get(rel.fromEntityId);
      const toName = nameById.get(rel.toEntityId);
      if (fromName && toName) {
        lines.push(`- ${fromName} -> ${rel.relationType} -> ${toName}`);
      }
    }
  }

  if (sheets.length > 0) {
    const storySnippets: string[] = [];
    for (const sheet of sheets.slice(0, 12)) {
      const filled = sheet.storySections
        .filter((s) => s.content.trim())
        .map((s) => `${s.title}: ${s.content.trim().slice(0, 140)}`)
        .join("; ");
      if (filled) {
        storySnippets.push(`- ${sheet.name}: ${filled}`);
      }
    }
    if (storySnippets.length > 0) {
      lines.push("", "TRAÇOS E HISTÓRIA DAS FICHAS:", ...storySnippets);
    }
  }

  return lines.join("\n");
}
