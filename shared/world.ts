export type WorldKind = "rpg" | "teatro" | "livro";

export type CoverPreset =
  | "atlas"
  | "oceano"
  | "ardosia"
  | "bosque"
  | "carmesim"
  | "crepusculo";

export type WorldTabGroupId = "escrita" | "world_building" | "teatro" | "extras";

export interface WorldTabGroupDefinition {
  id: WorldTabGroupId;
  label: string;
  description: string;
}

export const WORLD_TAB_GROUPS: WorldTabGroupDefinition[] = [
  {
    id: "escrita",
    label: "Escrita",
    description: "Texto, estrutura, personagens e linha do tempo.",
  },
  {
    id: "world_building",
    label: "World Building",
    description: "Locais e mapas, casas, cenários, itens, fichas, dados, escudo, sessões, diário e grafo.",
  },
  {
    id: "teatro",
    label: "Teatro",
    description: "Escaleta de cenas e props (objetos de cena).",
  },
  {
    id: "extras",
    label: "Extras",
    description: "Notas de apoio e Radar de profundidade.",
  },
];

export type WorldTabId =
  | "escrita"
  | "estrutura"
  | "personagens"
  | "linha_do_tempo"
  | "locais_mapa"
  | "casas"
  | "cenarios"
  | "itens"
  | "fichas"
  | "dados"
  | "escudo"
  | "sessoes"
  | "diario"
  | "grafo"
  | "escaleta"
  | "props"
  | "notas"
  | "radar";

export interface WorldTabDefinition {
  id: WorldTabId;
  label: string;
  description: string;
  group: WorldTabGroupId;
  stage: number;
  defaultFor: WorldKind[];
}

export const WORLD_TABS: WorldTabDefinition[] = [
  // Grupo Escrita
  {
    id: "escrita",
    label: "Escrita",
    description: "Editor estilo máquina de escrever para crônicas, roteiro de teatro ou capítulos de livro.",
    group: "escrita",
    stage: 10,
    defaultFor: ["rpg", "teatro", "livro"],
  },
  {
    id: "estrutura",
    label: "Estrutura",
    description: "Organize e ordene os textos da obra em blocos numerados.",
    group: "escrita",
    stage: 10,
    defaultFor: ["rpg", "teatro", "livro"],
  },
  {
    id: "personagens",
    label: "Personagens",
    description: "NPCs, figuras importantes, elenco e personagens da história.",
    group: "escrita",
    stage: 4,
    defaultFor: ["rpg", "teatro", "livro"],
  },
  {
    id: "linha_do_tempo",
    label: "Linha do tempo",
    description: "Eventos do passado, cronologia da história e do projeto.",
    group: "escrita",
    stage: 12,
    defaultFor: ["rpg", "teatro", "livro"],
  },

  // Grupo World Building
  {
    id: "locais_mapa",
    label: "Locais e mapas",
    description: "Lugares do mundo e mapas exploráveis com marcadores ligados a entidades.",
    group: "world_building",
    stage: 3,
    defaultFor: ["rpg"],
  },
  {
    id: "casas",
    label: "Casas e facções",
    description: "Cartas das casas nobres e grupos, com teia de alianças e rivalidades.",
    group: "world_building",
    stage: 4,
    defaultFor: ["rpg"],
  },
  {
    id: "cenarios",
    label: "Cenários",
    description: "Locais e planta opcional de ambientes e palcos.",
    group: "world_building",
    stage: 10,
    defaultFor: ["rpg"],
  },
  {
    id: "itens",
    label: "Itens",
    description: "Objetos importantes, artefatos e relíquias.",
    group: "world_building",
    stage: 12,
    defaultFor: ["rpg"],
  },
  {
    id: "fichas",
    label: "Fichas",
    description: "Gerenciador de fichas individuais (jogadores e NPCs), com rolador de dados integrado.",
    group: "world_building",
    stage: 5,
    defaultFor: ["rpg"],
  },
  {
    id: "dados",
    label: "Dados",
    description: "Rolador de dados para o projeto, também acessível rapidamente de outras telas.",
    group: "world_building",
    stage: 2,
    defaultFor: ["rpg"],
  },
  {
    id: "escudo",
    label: "Escudo do Mestre",
    description: "Painel rápido para usar durante a narração: localização, atalhos, monstros e iniciativa.",
    group: "world_building",
    stage: 6,
    defaultFor: ["rpg"],
  },
  {
    id: "sessoes",
    label: "Sessões",
    description: "Notas soltas e captura rápida durante o jogo.",
    group: "world_building",
    stage: 8,
    defaultFor: ["rpg"],
  },
  {
    id: "diario",
    label: "Diário",
    description: "Cronologia de acontecimentos por sessão conectada às entidades por [[Nome]].",
    group: "world_building",
    stage: 8,
    defaultFor: ["rpg"],
  },
  {
    id: "grafo",
    label: "Grafo",
    description: "Rede de relações entre personagens, casas, locais e eventos.",
    group: "world_building",
    stage: 12,
    defaultFor: ["rpg"],
  },

  // Grupo Teatro
  {
    id: "escaleta",
    label: "Escaleta",
    description: "Lista reordenável de cenas da peça com título e anotações.",
    group: "teatro",
    stage: 10,
    defaultFor: ["teatro"],
  },
  {
    id: "props",
    label: "Props",
    description: "Objetos de cena e adereços (usa os mesmos dados de Itens).",
    group: "teatro",
    stage: 12,
    defaultFor: ["teatro"],
  },

  // Grupo Extras
  {
    id: "notas",
    label: "Notas",
    description: "Pesquisa, ideias soltas e referências do projeto.",
    group: "extras",
    stage: 10,
    defaultFor: [],
  },
  {
    id: "radar",
    label: "Radar",
    description: "O que aprofundar: aponta lacunas no universo com sugestões.",
    group: "extras",
    stage: 7,
    defaultFor: ["rpg"],
  },
];

export const DEFAULT_TABS_BY_KIND: Record<WorldKind, WorldTabId[]> = {
  rpg: [
    "escrita",
    "estrutura",
    "personagens",
    "linha_do_tempo",
    "locais_mapa",
    "casas",
    "cenarios",
    "itens",
    "fichas",
    "dados",
    "escudo",
    "sessoes",
    "diario",
    "grafo",
    "radar",
  ],
  teatro: [
    "escrita",
    "estrutura",
    "personagens",
    "linha_do_tempo",
    "escaleta",
    "props",
  ],
  livro: [
    "escrita",
    "estrutura",
    "personagens",
    "linha_do_tempo",
  ],
};

const VALID_WORLD_TAB_SET = new Set<string>(WORLD_TABS.map((t) => t.id));
const LEGACY_TAB_MAP: Record<string, WorldTabId> = {
  capitulos: "estrutura",
  mapa: "locais_mapa",
};

export function normalizeEnabledTabs(rawTabs: unknown, kind: WorldKind): WorldTabId[] {
  if (!Array.isArray(rawTabs)) {
    return [...DEFAULT_TABS_BY_KIND[kind]];
  }
  const seen = new Set<WorldTabId>();
  const result: WorldTabId[] = [];
  for (const item of rawTabs) {
    if (typeof item !== "string") continue;
    const mapped = LEGACY_TAB_MAP[item] ?? item;
    if (!VALID_WORLD_TAB_SET.has(mapped)) continue;
    const tabId = mapped as WorldTabId;
    if (!seen.has(tabId)) {
      seen.add(tabId);
      result.push(tabId);
    }
  }
  return result.length > 0 ? result : [...DEFAULT_TABS_BY_KIND[kind]];
}

export interface WorldSummary {
  id: string;
  name: string;
  tagline: string;
  visualStyle: string;
  kind: WorldKind;
  coverPreset: CoverPreset;
  coverAssetId: string | null;
  coverImage: string | null;
  enabledTabs: WorldTabId[];
  createdAt: string;
  updatedAt: string;
  entityCount: number;
}

export interface CreateWorldInput {
  name: string;
  tagline?: string;
  visualStyle?: string;
  kind: WorldKind;
  coverPreset: CoverPreset;
  coverImage?: string | null;
}

export interface UpdateWorldInput {
  name?: string;
  tagline?: string;
  visualStyle?: string;
  kind?: WorldKind;
  coverPreset?: CoverPreset;
  coverImage?: string | null;
  enabledTabs?: WorldTabId[];
}

export const COVER_PRESETS: Record<
  CoverPreset,
  { label: string; gradient: string }
> = {
  atlas: {
    label: "Azul Atlas",
    gradient: "linear-gradient(135deg, #134e6f 0%, #22a2e0 58%, #0e354d 100%)",
  },
  oceano: {
    label: "Mar Profundo",
    gradient: "linear-gradient(135deg, #0d2538 0%, #19547b 55%, #091824 100%)",
  },
  ardosia: {
    label: "Ardósia & Névoa",
    gradient: "linear-gradient(135deg, #252c38 0%, #445063 55%, #181d26 100%)",
  },
  bosque: {
    label: "Bosque Antigo",
    gradient: "linear-gradient(135deg, #113026 0%, #215946 55%, #0b2019 100%)",
  },
  carmesim: {
    label: "Veludo Carmesim",
    gradient: "linear-gradient(135deg, #33141b 0%, #6b2434 55%, #1d0a0f 100%)",
  },
  crepusculo: {
    label: "Crepúsculo",
    gradient: "linear-gradient(135deg, #23193b 0%, #483278 55%, #150f24 100%)",
  },
};

export const WORLD_KIND_LABELS: Record<WorldKind, string> = {
  rpg: "World Building",
  teatro: "Peça de teatro",
  livro: "Livro",
};

export type EntityType = "local" | "casa" | "personagem" | "item" | "evento";

export const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  local: "Local",
  casa: "Casa / Facção",
  personagem: "Personagem",
  item: "Item",
  evento: "Evento",
};

export type VisibilityLevel = "privado" | "mestre" | "jogadores" | "público";

export const VISIBILITY_OPTIONS: VisibilityLevel[] = [
  "privado",
  "mestre",
  "jogadores",
  "público",
];

export const VISIBILITY_LABELS: Record<VisibilityLevel, string> = {
  privado: "Privado",
  mestre: "Só mestre",
  jogadores: "Jogadores",
  público: "Público",
};

export function normalizeVisibility(raw: unknown): VisibilityLevel {
  switch (raw) {
    case "mestre":
    case "jogadores":
    case "público":
      return raw;
    case "publico":
      return "público";
    default:
      return "privado";
  }
}

export type EventOrigin = "manual" | "gm_screen" | "session_extract";

export const EVENT_ORIGIN_OPTIONS: EventOrigin[] = [
  "manual",
  "gm_screen",
  "session_extract",
];

export const EVENT_ORIGIN_LABELS: Record<EventOrigin, string> = {
  manual: "Escrito à mão",
  gm_screen: "Registrado pelo Escudo",
  session_extract: "Extraído de notas",
};

export function normalizeEventOrigin(raw: unknown): EventOrigin {
  if (raw === "gm_screen" || raw === "session_extract") {
    return raw;
  }
  return "manual";
}

export interface EventMetadata {
  sessionId: string;
  worldDate: string;
  timeLabel: string;
  text: string;
  consequence: string;
  era: string;
  sortOrder: number | null;
  origin: EventOrigin;
}

export function readEventMetadata(entity: WorldEntity): EventMetadata {
  const data = entity.data ?? {};
  const ordRaw = Number.parseFloat(data.ordem ?? "");
  return {
    sessionId: (data.sessao_id ?? "").trim(),
    worldDate: (data.quando ?? "").trim(),
    timeLabel: (data.hora ?? "").trim(),
    text: (data.texto ?? data.notas ?? "").trim(),
    consequence: (data.consequencia ?? "").trim(),
    era: (data.era ?? "Presente").trim() || "Presente",
    sortOrder: Number.isFinite(ordRaw) ? ordRaw : null,
    origin: normalizeEventOrigin(data.origem),
  };
}

export interface WorldEntity {
  id: string;
  type: EntityType;
  name: string;
  summary: string;
  imageAssetId: string | null;
  imageUrl: string | null;
  data: Record<string, string>;
  visibility: VisibilityLevel;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEntityInput {
  type?: EntityType;
  name: string;
  summary?: string;
  imageDataUrl?: string | null;
  data?: Record<string, string>;
  visibility?: VisibilityLevel;
}

export interface UpdateEntityInput {
  type?: EntityType;
  name?: string;
  summary?: string;
  imageDataUrl?: string | null;
  data?: Record<string, string>;
  visibility?: VisibilityLevel;
}

export type RelationKind =
  | "aliada_de"
  | "rival_de"
  | "governa"
  | "subordinada_a"
  | "mora_em"
  | "desconfia_de"
  | "ligada_a";

export const RELATION_KIND_INFO: Record<
  RelationKind,
  { label: string; color: string; category: "aliança" | "rivalidade" | "neutro" }
> = {
  aliada_de: { label: "É aliada de", color: "#2ea86f", category: "aliança" },
  rival_de: { label: "É rival de", color: "#e05363", category: "rivalidade" },
  governa: { label: "Governa", color: "#e5a93c", category: "aliança" },
  subordinada_a: { label: "Responde a", color: "#22a2e0", category: "aliança" },
  mora_em: { label: "Fica / Mora em", color: "#d958a6", category: "neutro" },
  desconfia_de: { label: "Desconfia de", color: "#f07c3e", category: "rivalidade" },
  ligada_a: { label: "Ligada a", color: "#9b72e8", category: "neutro" },
};

export interface EntityRelation {
  id: string;
  fromEntityId: string;
  toEntityId: string;
  relationType: RelationKind | string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRelationInput {
  fromEntityId: string;
  toEntityId: string;
  relationType: RelationKind | string;
  notes?: string;
}

export interface DeletedEntitySnapshot {
  entity: WorldEntity;
  imageDataUrl: string | null;
  relations: EntityRelation[];
  markerIds: string[];
}

export interface EntityPromptField {
  key: string;
  label: string;
  placeholder: string;
}

export const ENTITY_PROMPTS_BY_TYPE: Record<EntityType, EntityPromptField[]> = {
  casa: [
    {
      key: "lema",
      label: "Lema ou frase da casa",
      placeholder: "Ex.: Nossa palavra não se quebra",
    },
    {
      key: "quem_trairia",
      label: "Quem essa casa trairia?",
      placeholder: "Ex.: O próprio rei, se as minas secarem",
    },
    {
      key: "objetivo",
      label: "O que ela mais quer agora?",
      placeholder: "Ex.: Controlar a estrada de sal ao norte",
    },
    {
      key: "segredo",
      label: "Que segredo ela esconde?",
      placeholder: "Ex.: Os cofres estão vazios há dois invernos",
    },
  ],
  local: [
    {
      key: "clima",
      label: "Como é o clima e a atmosfera?",
      placeholder: "Ex.: Neblina fria, cheiro de sal e madeira úmida",
    },
    {
      key: "quem_manda",
      label: "Quem manda aqui?",
      placeholder: "Ex.: O conselho dos barqueiros",
    },
    {
      key: "segredo",
      label: "Que segredo existe aqui?",
      placeholder: "Ex.: Há túneis antigos sob a estalagem",
    },
  ],
  personagem: [
    {
      key: "aparencia",
      label: "O que chama atenção à primeira vista?",
      placeholder: "Ex.: Capa azul gasta e olhar atento",
    },
    {
      key: "objetivo",
      label: "O que essa pessoa quer?",
      placeholder: "Ex.: Encontrar o irmão desaparecido",
    },
    {
      key: "segredo",
      label: "O que ela esconde?",
      placeholder: "Ex.: Passa informações para uma casa rival",
    },
  ],
  item: [
    {
      key: "aparencia",
      label: "Como é esse objeto?",
      placeholder: "Ex.: Anel de prata escurecida com selo partido",
    },
    {
      key: "origem",
      label: "De onde veio ou quem procura por ele?",
      placeholder: "Ex.: Pertencia ao último guardião da torre",
    },
  ],
  evento: [
    {
      key: "quando",
      label: "Quando aconteceu?",
      placeholder: "Ex.: Na noite da lua vermelha, há dez anos",
    },
    {
      key: "consequencia",
      label: "O que mudou depois disso?",
      placeholder: "Ex.: As duas casas romperam a aliança",
    },
  ],
};

export function extractWikiMentions(text: string): string[] {
  const matches = text.matchAll(/\[\[([^\[\]]+?)\]\]/g);
  const seen = new Set<string>();
  const names: string[] = [];
  for (const match of matches) {
    const clean = match[1].trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      names.push(clean);
    }
  }
  return names;
}

export type PinType =
  | "cidade"
  | "casa"
  | "regiao"
  | "masmorra"
  | "taverna"
  | "porto"
  | "ponto";

export const PIN_TYPE_LABELS: Record<PinType, string> = {
  cidade: "Cidade / Vila",
  casa: "Sede de Casa / Castelo",
  regiao: "Região / Reino",
  masmorra: "Masmorra / Ruína",
  taverna: "Taverna / Estabelecimento",
  porto: "Porto / Passagem",
  ponto: "Ponto de interesse",
};

export const MARKER_COLORS = [
  { id: "azul", label: "Azul Atlas", hex: "#22a2e0" },
  { id: "ouro", label: "Âmbar", hex: "#e5a93c" },
  { id: "carmesim", label: "Carmesim", hex: "#e05363" },
  { id: "esmeralda", label: "Esmeralda", hex: "#2ea86f" },
  { id: "violeta", label: "Arcano", hex: "#9b72e8" },
  { id: "claro", label: "Prata", hex: "#e5e7ea" },
] as const;

export interface MapMarker {
  id: string;
  mapId: string;
  entityId: string | null;
  x: number;
  y: number;
  pinType: PinType;
  color: string;
  pinScale: number;
  locked: boolean;
  createdAt: string;
  updatedAt: string;
  entity: WorldEntity | null;
}

export interface WorldMap {
  id: string;
  name: string;
  imageAssetId: string;
  imageUrl: string;
  width: number;
  height: number;
  markers: MapMarker[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateMapInput {
  name: string;
  imageDataUrl: string;
  width: number;
  height: number;
}

export interface UpdateMapInput {
  name?: string;
  imageDataUrl?: string;
  width?: number;
  height?: number;
}

export interface CreateMarkerInput {
  x: number;
  y: number;
  pinType?: PinType;
  color?: string;
  pinScale?: number;
  locked?: boolean;
  entityId?: string;
  newEntity?: CreateEntityInput;
}

export interface UpdateMarkerInput {
  x?: number;
  y?: number;
  pinType?: PinType;
  color?: string;
  pinScale?: number;
  locked?: boolean;
  entityId?: string | null;
}
