export type WorldKind = "rpg" | "teatro" | "outro";

export type CoverPreset =
  | "cartografia"
  | "obsidiana"
  | "esmeralda"
  | "carmesim"
  | "crepusculo"
  | "oceano";

export type WorldTabId =
  | "mapa"
  | "casas"
  | "personagens"
  | "itens"
  | "linha_do_tempo"
  | "radar"
  | "sessoes"
  | "cenas"
  | "atos"
  | "cenarios";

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
    stage: 2,
    defaultFor: ["rpg", "outro"],
  },
  {
    id: "casas",
    label: "Casas e facções",
    description: "Cartas das casas nobres e grupos, com alianças e rivalidades.",
    stage: 3,
    defaultFor: ["rpg", "outro"],
  },
  {
    id: "personagens",
    label: "Personagens",
    description: "NPCs, figuras importantes e elenco do universo.",
    stage: 8,
    defaultFor: ["rpg", "teatro", "outro"],
  },
  {
    id: "itens",
    label: "Itens",
    description: "Objetos marcantes, artefatos e relíquias.",
    stage: 8,
    defaultFor: ["rpg", "outro"],
  },
  {
    id: "linha_do_tempo",
    label: "Linha do tempo",
    description: "Eventos do passado e acontecimentos da campanha.",
    stage: 8,
    defaultFor: ["rpg", "outro"],
  },
  {
    id: "radar",
    label: "Radar",
    description: "O que aprofundar: aponta lacunas do mundo com sugestões.",
    stage: 4,
    defaultFor: ["rpg", "teatro", "outro"],
  },
  {
    id: "sessoes",
    label: "Sessões",
    description: "Notas soltas e captura rápida durante o jogo.",
    stage: 5,
    defaultFor: ["rpg"],
  },
  {
    id: "atos",
    label: "Atos",
    description: "Estrutura dramática dos atos da peça.",
    stage: 9,
    defaultFor: ["teatro"],
  },
  {
    id: "cenas",
    label: "Cenas",
    description: "Cenas da peça com personagens e acontecimentos.",
    stage: 9,
    defaultFor: ["teatro"],
  },
  {
    id: "cenarios",
    label: "Cenários",
    description: "Ambientes e espaços cênicos compartilhados.",
    stage: 9,
    defaultFor: ["teatro"],
  },
];

export interface WorldSummary {
  id: string;
  fileName: string;
  filePath: string;
  name: string;
  tagline: string;
  kind: WorldKind;
  coverPreset: CoverPreset;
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
  { label: string; gradient: string; accent: string }
> = {
  cartografia: {
    label: "Pergaminho & Ouro",
    gradient: "linear-gradient(135deg, #2d2317 0%, #5c4324 50%, #1d1711 100%)",
    accent: "#e2b04a",
  },
  obsidiana: {
    label: "Noite & Bronze",
    gradient: "linear-gradient(135deg, #131722 0%, #262f45 50%, #0d1018 100%)",
    accent: "#d6a456",
  },
  esmeralda: {
    label: "Bosque Antigo",
    gradient: "linear-gradient(135deg, #10241c 0%, #1d4a38 50%, #0a1812 100%)",
    accent: "#6ec498",
  },
  carmesim: {
    label: "Trono Carmesim",
    gradient: "linear-gradient(135deg, #2b1116 0%, #5c1e2a 50%, #17090c 100%)",
    accent: "#e57a84",
  },
  crepusculo: {
    label: "Crepúsculo Arcano",
    gradient: "linear-gradient(135deg, #1d142b 0%, #3d2859 50%, #120c1c 100%)",
    accent: "#b58ee8",
  },
  oceano: {
    label: "Mar de Bruma",
    gradient: "linear-gradient(135deg, #0f202c 0%, #1b3d54 50%, #0a151d 100%)",
    accent: "#6ab8e0",
  },
};

export const WORLD_KIND_LABELS: Record<WorldKind, string> = {
  rpg: "Campanha de RPG",
  teatro: "Peça / Teatro",
  outro: "Outro universo",
};
