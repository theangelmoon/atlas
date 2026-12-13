import { extractWikiMentions, type EntityType, type WorldEntity } from "./world.js";

export type QuickCaptureCategory =
  | "ideia"
  | "npc"
  | "local"
  | "promessa"
  | "cena"
  | "nota";

export const QUICK_CAPTURE_CATEGORY_LABELS: Record<QuickCaptureCategory, string> = {
  ideia: "Ideia",
  npc: "NPC",
  local: "Local",
  promessa: "Promessa / Gancho",
  cena: "Cena",
  nota: "Nota rápida",
};

export interface QuickCaptureNote {
  id: string;
  text: string;
  category: QuickCaptureCategory;
  pinned: boolean;
  sessionId: string | null;
  linkedEntityId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateQuickCaptureInput {
  text: string;
  category?: QuickCaptureCategory;
  pinned?: boolean;
  sessionId?: string | null;
  linkedEntityId?: string | null;
}

export interface UpdateQuickCaptureInput {
  text?: string;
  category?: QuickCaptureCategory;
  pinned?: boolean;
  sessionId?: string | null;
  linkedEntityId?: string | null;
}

export interface SessionLog {
  id: string;
  sessionNumber: number | null;
  title: string;
  playedDate: string;
  summary: string;
  content: string;
  hooksText: string;
  moodTags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateSessionInput {
  sessionNumber?: number | null;
  title: string;
  playedDate?: string;
  summary?: string;
  content?: string;
  hooksText?: string;
  moodTags?: string[];
}

export interface UpdateSessionInput {
  sessionNumber?: number | null;
  title?: string;
  playedDate?: string;
  summary?: string;
  content?: string;
  hooksText?: string;
  moodTags?: string[];
}

export interface SessionExtractionProposal {
  id: string;
  name: string;
  suggestedType: EntityType;
  action: "create_entity" | "update_entity" | "add_promise";
  reason: string;
  excerpt: string;
  existingEntityId: string | null;
}

export interface ConfirmedSessionProposalInput {
  name: string;
  entityType: EntityType;
  action: "create_entity" | "update_entity" | "add_promise";
  excerpt: string;
  existingEntityId?: string | null;
}

export interface ApplySessionProposalsResult {
  createdEntities: WorldEntity[];
  updatedEntities: WorldEntity[];
  addedPromises: string[];
}

function generateSessionUuid(): string {
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  throw new Error("crypto.randomUUID indisponível neste ambiente.");
}

function guessTypeFromHint(label: string): EntityType {
  const lower = label.toLowerCase();
  if (/casa|fac[cç][aã]o|guilda|ordem|cl[aã]|reino/.test(lower)) return "casa";
  if (/local|cidade|vila|taverna|masmorra|porto|floresta|castelo|lugar|cen[aá]rio/.test(lower)) {
    return "local";
  }
  if (/item|rel[ií]quia|espada|anel|arte|artefato|arma|livro/.test(lower)) return "item";
  if (/evento|batalha|cerim[oô]nia|incidente|guerra/.test(lower)) return "evento";
  return "personagem";
}

/**
 * Extracts proposed new entities, entity updates, and player promises from raw session notes.
 * Rule-based for Etapa 8; Etapa 11 will optionally enhance these proposals with AI.
 */
export function extractSessionProposals(
  rawText: string,
  existingEntities: WorldEntity[]
): SessionExtractionProposal[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const byLowerName = new Map<string, WorldEntity>();
  for (const entity of existingEntities) {
    byLowerName.set(entity.name.trim().toLowerCase(), entity);
  }

  const seenKeys = new Set<string>();
  const proposals: SessionExtractionProposal[] = [];

  // 1. Wiki mentions [[Name]]
  for (const mention of extractWikiMentions(trimmed)) {
    const clean = mention.trim();
    if (!clean) continue;
    const key = `entity:${clean.toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const existing = byLowerName.get(clean.toLowerCase()) ?? null;
    proposals.push({
      id: generateSessionUuid(),
      name: clean,
      suggestedType: existing ? existing.type : guessTypeFromHint(clean),
      action: existing ? "update_entity" : "create_entity",
      reason: existing
        ? `Citado com [[${clean}]] — adicionar resumo desta sessão à entidade.`
        : `Mencionado com [[${clean}]] e ainda não existe no mundo.`,
      excerpt: `Mencionado nas notas da sessão.`,
      existingEntityId: existing?.id ?? null,
    });
  }

  // 2. Existing entity names mentioned even without [[...]]
  const lowerFullText = trimmed.toLowerCase();
  for (const entity of existingEntities) {
    const nameClean = entity.name.trim();
    if (nameClean.length < 3) continue;
    const key = `entity:${nameClean.toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    if (lowerFullText.includes(nameClean.toLowerCase())) {
      seenKeys.add(key);
      proposals.push({
        id: generateSessionUuid(),
        name: nameClean,
        suggestedType: entity.type,
        action: "update_entity",
        reason: `"${nameClean}" já existe no mundo e apareceu nestas notas.`,
        excerpt: `Citado durante a sessão.`,
        existingEntityId: entity.id,
      });
    }
  }

  // 3. Explicit structured clues line by line (e.g. "NPC: Lyra", "Local: Taverna...", "Promessa: ...")
  const lines = trimmed.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.replace(/^[-*•\d.)\s]+/, "").trim();
    if (!line) continue;

    const promiseMatch = line.match(
      /^(?:promessa|prometeram|gancho|d[ií]vida|juramento|combinado|missão|missao)\s*[:\-]\s*(.+)$/i
    );
    if (promiseMatch) {
      const promiseBody = promiseMatch[1].trim();
      const key = `promise:${promiseBody.toLowerCase()}`;
      if (promiseBody && !seenKeys.has(key)) {
        seenKeys.add(key);
        proposals.push({
          id: generateSessionUuid(),
          name: promiseBody,
          suggestedType: "evento",
          action: "add_promise",
          reason: "Promessa ou gancho aberto detectado na linha.",
          excerpt: line,
          existingEntityId: null,
        });
      }
      continue;
    }

    const entityPrefixMatch = line.match(
      /^(npc|personagem|local|cidade|vila|taverna|casa|fac[cç][aã]o|item|evento)\s*[:\-]\s*(.+)$/i
    );
    if (entityPrefixMatch) {
      const prefix = entityPrefixMatch[1].trim();
      const rest = entityPrefixMatch[2].trim();
      const [candidateNameRaw, ...descParts] = rest.split(/\s+[—–-]\s+|\s*[:;]\s*/);
      const candidateName = candidateNameRaw.replace(/^\[+|\]+$/g, "").trim();
      if (!candidateName) continue;

      const key = `entity:${candidateName.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const existing = byLowerName.get(candidateName.toLowerCase()) ?? null;
      proposals.push({
        id: generateSessionUuid(),
        name: candidateName,
        suggestedType: existing ? existing.type : guessTypeFromHint(prefix),
        action: existing ? "update_entity" : "create_entity",
        reason: existing
          ? `Já existe como ${prefix}; atualizar notas com este trecho.`
          : `Detectado pelo marcador "${prefix}:" nas notas.`,
        excerpt: descParts.join(" — ").trim() || line,
        existingEntityId: existing?.id ?? null,
      });
    }
  }

  return proposals;
}
