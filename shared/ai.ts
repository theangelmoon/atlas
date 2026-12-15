import type { SessionExtractionProposal } from "./sessions.js";
import type { CharacterSheet } from "./sheets.js";
import {
  ENTITY_TYPE_LABELS,
  WORLD_KIND_LABELS,
  type EntityRelation,
  type WorldEntity,
  type WorldSummary,
} from "./world.js";

export type AiProviderKind = "ollama" | "claude" | "gemini" | "openai" | "custom_openai";

export const AI_PROVIDER_LABELS: Record<AiProviderKind, string> = {
  ollama: "Ollama (modelo local no computador)",
  claude: "Claude (Anthropic)",
  gemini: "Google Gemini",
  openai: "OpenAI (ChatGPT)",
  custom_openai: "Outro provedor compatível com OpenAI",
};

export const DEFAULT_MODELS_BY_PROVIDER: Record<AiProviderKind, string> = {
  ollama: "llama3.2",
  claude: "claude-sonnet-5-5",
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  custom_openai: "gpt-4o-mini",
};

export const DEFAULT_URLS_BY_PROVIDER: Record<AiProviderKind, string> = {
  ollama: "http://127.0.0.1:11434",
  claude: "https://api.anthropic.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  openai: "https://api.openai.com/v1",
  custom_openai: "http://127.0.0.1:1234/v1",
};

export type AiImageProviderKind = "openai" | "gemini" | "custom_openai";

export const AI_IMAGE_PROVIDER_LABELS: Record<AiImageProviderKind, string> = {
  openai: "OpenAI (gpt-image-1 / DALL-E)",
  gemini: "Google Gemini (Imagen / Flash Image)",
  custom_openai: "Gerador local / outro compatível com OpenAI Images",
};

export const DEFAULT_IMAGE_MODELS_BY_PROVIDER: Record<AiImageProviderKind, string> = {
  openai: "gpt-image-1",
  gemini: "imagen-3.0-generate-002",
  custom_openai: "sdxl",
};

export const DEFAULT_IMAGE_URLS_BY_PROVIDER: Record<AiImageProviderKind, string> = {
  openai: "https://api.openai.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta",
  custom_openai: "http://127.0.0.1:7860/v1",
};

export const IMAGE_STYLE_PRESETS = [
  "Pintura digital de fantasia sombria com iluminação dramática e texturas ricas",
  "Cartografia e gravura clássica em aquarela envelhecida sobre pergaminho limpo",
  "Ilustração teatral expressionista com foco em contraste e cores quentes",
  "Arte de livro ilustrado clássico com traços de nanquim e aquarela suave",
  "Estilo realista cinematográfico de alta fantasia medieval",
] as const;

export interface AiConfigView {
  id: string;
  provider: AiProviderKind;
  model: string;
  baseUrl: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  imageProvider: AiImageProviderKind;
  imageModel: string;
  imageBaseUrl: string;
  hasImageApiKey: boolean;
  imageApiKeyMasked: string;
  updatedAt: string;
}

export interface UpdateAiConfigInput {
  provider?: AiProviderKind;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  imageProvider?: AiImageProviderKind;
  imageModel?: string;
  imageBaseUrl?: string;
  imageApiKey?: string;
  clearImageApiKey?: boolean;
}

export type AiImageTargetKind = "crest" | "portrait" | "item" | "location" | "map";

export const AI_IMAGE_TARGET_LABELS: Record<AiImageTargetKind, string> = {
  crest: "Brasão ou emblema",
  portrait: "Retrato de personagem",
  item: "Item ou relíquia",
  location: "Cenário ou lugar",
  map: "Mapa visto de cima",
};

export interface AiImageGenerateRequest {
  targetKind: AiImageTargetKind;
  prompt: string;
  entityId?: string;
  visualStyleOverride?: string;
  aspectRatio?: "1:1" | "16:9";
}

export interface AiImageGenerateResponse {
  imageDataUrl: string;
  promptUsed: string;
  visualStyleUsed: string;
  provider: AiImageProviderKind;
  model: string;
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

export function getDefaultWorldVisualStyle(kind: WorldSummary["kind"]): string {
  if (kind === "teatro") {
    return "Ilustração teatral atmosférica, luz de palco dramática, composição limpa e expressiva";
  }
  if (kind === "livro") {
    return "Ilustração editorial detalhada em nanquim e aquarela, atmosfera literária elegante";
  }
  return "Pintura digital de fantasia rica em detalhes, iluminação atmosférica e acabamento pictórico consistente";
}

export function buildWorldImagePrompt(input: {
  world: WorldSummary;
  targetKind: AiImageTargetKind;
  userPrompt: string;
  entity?: WorldEntity | null;
  visualStyleOverride?: string;
}): { prompt: string; visualStyleUsed: string } {
  const visualStyleUsed =
    (input.visualStyleOverride ?? input.world.visualStyle ?? "").trim() ||
    getDefaultWorldVisualStyle(input.world.kind);

  const parts: string[] = [];

  if (input.targetKind === "crest") {
    parts.push(
      "Create a clean heraldic coat of arms or faction emblem centered inside the frame on a flat dark or solid contrasting background, crisp silhouette suitable for a circular badge, no random text letters."
    );
  } else if (input.targetKind === "portrait") {
    parts.push(
      "Create an expressive character bust portrait, centered head and shoulders suitable for a circular token/portrait crop, evocative lighting, no text or watermarks."
    );
  } else if (input.targetKind === "item") {
    parts.push(
      "Create a detailed fantasy/story artifact or item illustration centered on a clean uncluttered background, dramatic studio rim light, no text."
    );
  } else if (input.targetKind === "map") {
    parts.push(
      "Create a top-down cartographic fantasy/world map with clear geography (coasts, mountains, forests, roads, landmarks), rich readability, clean parchment edges, no illegible gibberish labels or UI chrome."
    );
  } else {
    parts.push(
      "Create an atmospheric wide scene or location establishing illustration showing architecture, weather, and mood, no text or interface borders."
    );
  }

  const entityLabel = input.entity ? `${input.entity.name} (${ENTITY_TYPE_LABELS[input.entity.type]})` : "";
  const userSubject = input.userPrompt.trim();
  if (entityLabel && userSubject && !userSubject.toLowerCase().includes(input.entity!.name.toLowerCase())) {
    parts.push(`Subject: ${entityLabel} — ${userSubject}.`);
  } else {
    parts.push(`Subject: ${userSubject || entityLabel || input.world.name}.`);
  }

  if (input.entity) {
    if (input.entity.summary.trim()) {
      parts.push(`Lore context: ${input.entity.summary.trim()}.`);
    }
    const visualHints = [
      input.entity.data.aparencia,
      input.entity.data.lema,
      input.entity.data.origem,
      input.entity.data.cor ? `Main theme color accent: ${input.entity.data.cor}` : "",
    ]
      .filter((v) => v && v.trim())
      .join(" | ");
    if (visualHints) {
      parts.push(`Visual details: ${visualHints}.`);
    }
  }

  if (input.world.tagline.trim()) {
    parts.push(`World mood (${input.world.name}): ${input.world.tagline.trim()}.`);
  }

  parts.push(`Consistent world art style: ${visualStyleUsed}.`);

  return {
    prompt: parts.join("\n"),
    visualStyleUsed,
  };
}
