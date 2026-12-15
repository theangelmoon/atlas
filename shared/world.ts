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
    description: "Organize e ordene os textos da obra em blocos numerados.",
    stage: 10,
    defaultFor: ["teatro", "livro"],
  },
  {
    id: "cenarios",
    label: "Cenários",
    description: "Locais da peça e planta opcional do palco.",
    stage: 10,
    defaultFor: ["teatro"],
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
    "estrutura",
    "personagens",
    "locais_mapa",
    "itens",
    "linha_do_tempo",
    "radar",
    "notas",
  ],
};

const VALID_WORLD_TAB_SET = new Set<string>(WORLD_TABS.map((t) => t.id));

export function normalizeEnabledTabs(rawTabs: unknown, kind: WorldKind): WorldTabId[] {
  if (!Array.isArray(rawTabs)) {
    return [...DEFAULT_TABS_BY_KIND[kind]];
  }
  const seen = new Set<WorldTabId>();
  const result: WorldTabId[] = [];
  for (const item of rawTabs) {
    if (typeof item !== "string") continue;
    const mapped = item === "capitulos" ? "estrutura" : item;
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
  imageAssetId: string | null;
  imageUrl: string | null;
  data: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEntityInput {
  type?: EntityType;
  name: string;
  summary?: string;
  imageDataUrl?: string | null;
  data?: Record<string, string>;
}

export interface UpdateEntityInput {
  type?: EntityType;
  name?: string;
  summary?: string;
  imageDataUrl?: string | null;
  data?: Record<string, string>;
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
  mora_em: { label: "Fica / Mora em", color: "#22a2e0", category: "neutro" },
  desconfia_de: { label: "Desconfia de", color: "#e08a3c", category: "rivalidade" },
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
