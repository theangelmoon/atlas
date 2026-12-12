export type WorldKind = "rpg" | "teatro" | "livro";

export type CoverPreset =
  | "atlas"
  | "oceano"
  | "ardosia"
  | "bosque"
  | "carmesim"
  | "crepusculo";

export type WorldTabId =
  | "mapa"
  | "casas"
  | "personagens"
  | "escudo"
  | "fichas"
  | "itens"
  | "linha_do_tempo"
  | "radar"
  | "sessoes"
  | "escrita"
  | "dados"
  | "estrutura"
  | "cenarios"
  | "notas"
  | "capitulos"
  | "locais_mapa";

export interface WorldTabDefinition {
  id: WorldTabId;
  label: string;
  description: string;
  stage: number;
  defaultFor: WorldKind[];
}

export const WORLD_TABS: WorldTabDefinition[] = [
  {
    id: "mapa",
    label: "Mapa",
    description: "O mundo explorável, com marcadores ligados a cidades, casas e locais.",
    stage: 3,
    defaultFor: ["rpg"],
  },
  {
    id: "casas",
    label: "Casas e facções",
    description: "Cartas das casas nobres e grupos, com teia de alianças e rivalidades.",
    stage: 4,
    defaultFor: ["rpg"],
  },
  {
    id: "personagens",
    label: "Personagens",
    description: "NPCs, figuras importantes, elenco e personagens da história.",
    stage: 4,
    defaultFor: ["rpg", "teatro", "livro"],
  },
  {
    id: "escudo",
    label: "Escudo do Mestre",
    description: "Painel rápido para usar durante a narração: localização, atalhos, monstros e iniciativa.",
    stage: 6,
    defaultFor: ["rpg"],
  },
  {
    id: "fichas",
    label: "Fichas",
    description: "Gerenciador de fichas individuais (jogadores e NPCs), com rolador de dados integrado.",
    stage: 5,
    defaultFor: ["rpg"],
  },
  {
    id: "dados",
    label: "Dados",
    description: "Rolador de dados para a campanha, também acessível rapidamente de outras telas.",
    stage: 2,
    defaultFor: ["rpg"],
  },
  {
    id: "escrita",
    label: "Escrita",
    description: "Editor estilo máquina de escrever para crônicas, roteiro de teatro ou capítulos de livro.",
    stage: 10,
    defaultFor: ["rpg", "teatro", "livro"],
  },
  {
    id: "estrutura",
    label: "Estrutura",
    description: "Atos e cenas da peça em ordem, com resumo de cada uma.",
    stage: 10,
    defaultFor: ["teatro"],
  },
  {
    id: "cenarios",
    label: "Cenários",
    description: "Locais da peça e planta opcional do palco.",
    stage: 10,
    defaultFor: ["teatro"],
  },
  {
    id: "capitulos",
    label: "Capítulos",
    description: "Lista de capítulos e cenas do livro, com resumo e contagem de palavras.",
    stage: 10,
    defaultFor: ["livro"],
  },
  {
    id: "locais_mapa",
    label: "Locais e mapa",
    description: "Lugares do livro, com mapa opcional.",
    stage: 10,
    defaultFor: ["livro"],
  },
  {
    id: "itens",
    label: "Itens",
    description: "Objetos importantes, artefatos e relíquias.",
    stage: 12,
    defaultFor: ["rpg", "livro"],
  },
  {
    id: "linha_do_tempo",
    label: "Linha do tempo",
    description: "Eventos do passado, cronologia da história e da campanha.",
    stage: 12,
    defaultFor: ["rpg", "teatro", "livro"],
  },
  {
    id: "radar",
    label: "Radar",
    description: "O que aprofundar: aponta lacunas no universo com sugestões.",
    stage: 7,
    defaultFor: ["rpg", "teatro", "livro"],
  },
  {
    id: "sessoes",
    label: "Sessões",
    description: "Notas soltas e captura rápida durante o jogo.",
    stage: 8,
    defaultFor: ["rpg"],
  },
  {
    id: "notas",
    label: "Notas",
    description: "Pesquisa, ideias soltas e referências do projeto.",
    stage: 10,
    defaultFor: ["teatro", "livro"],
  },
];

export const DEFAULT_TABS_BY_KIND: Record<WorldKind, WorldTabId[]> = {
  rpg: [
    "mapa",
    "casas",
    "personagens",
    "escudo",
    "fichas",
    "itens",
    "linha_do_tempo",
    "radar",
    "sessoes",
    "escrita",
    "dados",
  ],
  teatro: [
    "escrita",
    "estrutura",
    "personagens",
    "cenarios",
    "linha_do_tempo",
    "radar",
    "notas",
  ],
  livro: [
    "escrita",
    "capitulos",
    "personagens",
    "locais_mapa",
    "itens",
    "linha_do_tempo",
    "radar",
    "notas",
  ],
};

export interface WorldSummary {
  id: string;
  name: string;
  tagline: string;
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
  kind: WorldKind;
  coverPreset: CoverPreset;
  coverImage?: string | null;
}

export interface UpdateWorldInput {
  name?: string;
  tagline?: string;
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
  rpg: "Campanha de RPG",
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

export interface WorldEntity {
  id: string;
  type: EntityType;
  name: string;
  summary: string;
  data: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEntityInput {
  type?: EntityType;
  name: string;
  summary?: string;
  data?: Record<string, string>;
}

export interface UpdateEntityInput {
  type?: EntityType;
  name?: string;
  summary?: string;
  data?: Record<string, string>;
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
