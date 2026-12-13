import type { CharacterSheet } from "./sheets.js";
import type { EntityRelation, WorldEntity, WorldKind, WorldMap } from "./world.js";

export type RadarCategory =
  | "locais"
  | "casas"
  | "personagens"
  | "fichas"
  | "mapa"
  | "relacoes";

export type RadarSeverity = "alta" | "media" | "sugestao";

export const RADAR_CATEGORY_LABELS: Record<RadarCategory, string> = {
  locais: "Locais",
  casas: "Casas e facções",
  personagens: "Personagens",
  fichas: "Fichas",
  mapa: "Mapa",
  relacoes: "Relações",
};

export const RADAR_SEVERITY_LABELS: Record<RadarSeverity, string> = {
  alta: "Prioridade alta",
  media: "Vale preencher",
  sugestao: "Sugestão criativa",
};

export interface RadarQuickFix {
  entityId: string;
  target: "summary" | "data";
  dataKey?: string;
  label: string;
  suggestedValue: string;
}

export interface RadarAlert {
  key: string;
  category: RadarCategory;
  severity: RadarSeverity;
  title: string;
  description: string;
  suggestion: string;
  targetKind: "entity" | "sheet" | "tab";
  targetId?: string;
  targetName?: string;
  targetTab?: string;
  quickFix?: RadarQuickFix;
}

export interface RadarSummary {
  totalEntities: number;
  totalSheets: number;
  totalRelations: number;
  totalMaps: number;
  activeAlertCount: number;
  dismissedCount: number;
  highCount: number;
  mediumCount: number;
  suggestionCount: number;
  depthScore: number;
}

export interface RadarAnalysisResult {
  summary: RadarSummary;
  alerts: RadarAlert[];
  dismissedAlerts: RadarAlert[];
}

export interface RadarAnalysisInput {
  worldKind: WorldKind;
  entities: WorldEntity[];
  relations: EntityRelation[];
  maps: WorldMap[];
  sheets: CharacterSheet[];
  dismissedKeys: string[];
}

function generateDeterministicPhrase(seed: string, options: string[]): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return options[hash % options.length] ?? options[0];
}

function sheetHasAppearanceText(sheet: CharacterSheet): boolean {
  for (const section of sheet.storySections) {
    const titleLower = section.title.trim().toLowerCase();
    if (
      (titleLower.includes("aparência") || titleLower.includes("aparencia")) &&
      section.content.trim().length > 0
    ) {
      return true;
    }
  }
  return false;
}

function sheetHasStoryText(sheet: CharacterSheet): boolean {
  return sheet.storySections.some((section) => section.content.trim().length > 0);
}

export function analyzeWorldRadar(input: RadarAnalysisInput): RadarAnalysisResult {
  const { worldKind, entities, relations, maps, sheets, dismissedKeys } = input;
  const dismissedSet = new Set(dismissedKeys);

  const relationCounts = new Map<string, number>();
  const rivalryCounts = new Map<string, number>();

  for (const rel of relations) {
    relationCounts.set(rel.fromEntityId, (relationCounts.get(rel.fromEntityId) ?? 0) + 1);
    relationCounts.set(rel.toEntityId, (relationCounts.get(rel.toEntityId) ?? 0) + 1);

    if (rel.relationType === "rival_de" || rel.relationType === "desconfia_de") {
      rivalryCounts.set(rel.fromEntityId, (rivalryCounts.get(rel.fromEntityId) ?? 0) + 1);
      rivalryCounts.set(rel.toEntityId, (rivalryCounts.get(rel.toEntityId) ?? 0) + 1);
    }
  }

  const pinnedEntityIds = new Set<string>();
  const unlinkedMarkers: Array<{ mapId: string; mapName: string; markerId: string }> = [];

  for (const map of maps) {
    for (const marker of map.markers) {
      if (marker.entityId) {
        pinnedEntityIds.add(marker.entityId);
      } else {
        unlinkedMarkers.push({ mapId: map.id, mapName: map.name, markerId: marker.id });
      }
    }
  }

  const sheetsByEntityId = new Map<string, CharacterSheet>();
  for (const sheet of sheets) {
    if (sheet.entityId && !sheetsByEntityId.has(sheet.entityId)) {
      sheetsByEntityId.set(sheet.entityId, sheet);
    }
  }

  const allAlerts: RadarAlert[] = [];

  // 1. Project-level checks
  if (entities.length === 0) {
    allAlerts.push({
      key: "project:empty_entities",
      category: "locais",
      severity: "alta",
      title: "O mundo ainda não tem entidades registradas",
      description:
        "Crie pelo menos um lugar, personagem ou facção para que o Radar comece a mapear ganchos e conexões.",
      suggestion:
        "Comece marcando uma cidade ou taverna na aba Mapa, ou criando o primeiro personagem na Visão geral.",
      targetKind: "tab",
      targetTab: worldKind === "rpg" ? "mapa" : "personagens",
    });
  }

  if (worldKind !== "teatro" && maps.length === 0) {
    allAlerts.push({
      key: "project:no_maps",
      category: "mapa",
      severity: "media",
      title: "Nenhum mapa importado ainda",
      description:
        "Ter um mapa ajuda a visualizar distâncias e lembrar onde cada cidade, casa nobre ou cena acontece.",
      suggestion:
        "Importe uma imagem de mapa (desenho à mão, foto ou rascunho) na aba Mapa para posicionar pinos.",
      targetKind: "tab",
      targetTab: worldKind === "livro" ? "locais_mapa" : "mapa",
    });
  }

  if (unlinkedMarkers.length > 0) {
    allAlerts.push({
      key: `map:unlinked_pins:${unlinkedMarkers.length}`,
      category: "mapa",
      severity: "media",
      title: `${unlinkedMarkers.length} pino(s) no mapa sem entidade ligada`,
      description: `Há marcador(es) no mapa "${unlinkedMarkers[0].mapName}" que ainda não apontam para nenhuma entidade do mundo.`,
      suggestion:
        "Abra a aba Mapa e vincule esses pinos a locais ou casas para centralizar suas anotações.",
      targetKind: "tab",
      targetTab: worldKind === "livro" ? "locais_mapa" : "mapa",
    });
  }

  // 2. Entity-by-entity depth rules
  for (const entity of entities) {
    const relCount = relationCounts.get(entity.id) ?? 0;
    const summaryText = entity.summary.trim();

    if (entity.type === "local") {
      const climaText = (entity.data.clima ?? "").trim();
      const segredoText = (entity.data.segredo ?? "").trim();

      if (!summaryText && !climaText) {
        const suggestedClima = generateDeterministicPhrase(entity.id + "clima", [
          "Clima úmido e neblina baixa ao amanhecer; ruas movimentadas por mercadores.",
          "Ventos frios constantes e céu cinzento; moradores desconfiam de forasteiros.",
          "Calor seco durante o dia e noites silenciosas sob céu estrelado.",
        ]);
        allAlerts.push({
          key: `local:no_desc_climate:${entity.id}`,
          category: "locais",
          severity: "alta",
          title: `O local "${entity.name}" não tem descrição nem clima`,
          description:
            "Ao improvisar uma cena aqui, uma frase sobre a atmosfera ou o clima já sustenta toda a narração.",
          suggestion: `Ideia rápida para "${entity.name}": "${suggestedClima}"`,
          targetKind: "entity",
          targetId: entity.id,
          targetName: entity.name,
          quickFix: {
            entityId: entity.id,
            target: "data",
            dataKey: "clima",
            label: "Preencher clima/atmosfera sugerido",
            suggestedValue: suggestedClima,
          },
        });
      }

      if (!segredoText) {
        const suggestedSecret = generateDeterministicPhrase(entity.id + "secret", [
          "Há uma passagem antiga fechada abaixo da praça central que poucos ainda lembram.",
          "As autoridades locais escondem um acordo recente com contrabandistas da região.",
          "Um desaparecimento ocorrido no último inverno ainda assombra os moradores.",
        ]);
        allAlerts.push({
          key: `local:no_secret:${entity.id}`,
          category: "locais",
          severity: "sugestao",
          title: `"${entity.name}" ainda não tem um segredo ou gancho`,
          description:
            "Locais com um pequeno mistério escondido criam oportunidades naturais quando o grupo explora o lugar.",
          suggestion: `Sugestão de gancho: "${suggestedSecret}"`,
          targetKind: "entity",
          targetId: entity.id,
          targetName: entity.name,
          quickFix: {
            entityId: entity.id,
            target: "data",
            dataKey: "segredo",
            label: "Usar este segredo como base",
            suggestedValue: suggestedSecret,
          },
        });
      }

      if (maps.length > 0 && !pinnedEntityIds.has(entity.id)) {
        allAlerts.push({
          key: `local:not_on_map:${entity.id}`,
          category: "mapa",
          severity: "sugestao",
          title: `"${entity.name}" ainda não aparece no mapa`,
          description:
            "Este local existe no banco de entidades, mas não está marcado com nenhum pino no mapa.",
          suggestion:
            "Na aba Mapa, dê duplo clique onde ele fica e use 'Ligar a existente' para posicioná-lo.",
          targetKind: "tab",
          targetTab: worldKind === "livro" ? "locais_mapa" : "mapa",
          targetName: entity.name,
        });
      }
    }

    if (entity.type === "casa") {
      const rivals = rivalryCounts.get(entity.id) ?? 0;
      const lema = (entity.data.lema ?? "").trim();
      const objetivo = (entity.data.objetivo ?? "").trim();

      if (rivals === 0) {
        allAlerts.push({
          key: `house:no_rivals:${entity.id}`,
          category: "casas",
          severity: "alta",
          title: `"${entity.name}" não tem rivais nem desconfianças`,
          description:
            "Facções sem conflito ficam estáticas na história. Quem disputa poder, dinheiro ou território com esta casa?",
          suggestion:
            "Abra o card e ligue esta casa a outra entidade usando a relação 'É rival de' ou 'Desconfia de'.",
          targetKind: "entity",
          targetId: entity.id,
          targetName: entity.name,
        });
      }

      if (!lema && !summaryText) {
        const suggestedLema = generateDeterministicPhrase(entity.id + "lema", [
          "Nem o inverno apaga o que juramos guardar.",
          "Ouro se ganha; lealdade se cobra.",
          "Na dúvida, a palavra dada vale mais que a espada.",
        ]);
        allAlerts.push({
          key: `house:no_motto:${entity.id}`,
          category: "casas",
          severity: "media",
          title: `"${entity.name}" ainda não tem lema nem resumo`,
          description:
            "Um lema curto resume em segundos como os membros desta casa pensam e agem em cena.",
          suggestion: `Sugestão de lema: "${suggestedLema}"`,
          targetKind: "entity",
          targetId: entity.id,
          targetName: entity.name,
          quickFix: {
            entityId: entity.id,
            target: "data",
            dataKey: "lema",
            label: "Aplicar lema sugerido",
            suggestedValue: suggestedLema,
          },
        });
      }

      if (!objetivo) {
        const suggestedGoal = generateDeterministicPhrase(entity.id + "objetivo", [
          "Controlar a principal rota comercial da região antes do próximo conselho.",
          "Recuperar um título ou relíquia perdida há duas gerações.",
          "Manter a paz frágil da província mesmo que precise negociar em segredo.",
        ]);
        allAlerts.push({
          key: `house:no_goal:${entity.id}`,
          category: "casas",
          severity: "sugestao",
          title: `"${entity.name}" sem objetivo imediato`,
          description: "Saber o que a facção quer agora facilita gerar missões e rumores.",
          suggestion: `Ideia de objetivo: "${suggestedGoal}"`,
          targetKind: "entity",
          targetId: entity.id,
          targetName: entity.name,
          quickFix: {
            entityId: entity.id,
            target: "data",
            dataKey: "objetivo",
            label: "Usar objetivo sugerido",
            suggestedValue: suggestedGoal,
          },
        });
      }
    }

    if (entity.type === "personagem") {
      const linkedSheet = sheetsByEntityId.get(entity.id);
      const hasAppearance =
        Boolean((entity.data.aparencia ?? "").trim()) ||
        (linkedSheet ? sheetHasAppearanceText(linkedSheet) : false);
      const hasDesire = Boolean((entity.data.desejo ?? "").trim());
      const hasSecret = Boolean((entity.data.segredo ?? "").trim());

      if (!hasAppearance) {
        const suggestedAppearance = generateDeterministicPhrase(entity.id + "ap", [
          "Olhar atento, casaco gasto de viagem e um detalhe marcante fácil de lembrar (cicatriz no punho ou anel antigo).",
          "Postura firme, voz calma e vestes discretas que escondem mais experiência do que aparenta.",
          "Gestos rápidos, sorriso breve e sempre carregando um objeto pessoal à vista.",
        ]);
        allAlerts.push({
          key: `char:no_appearance:${entity.id}`,
          category: "personagens",
          severity: "media",
          title: `O personagem "${entity.name}" não tem aparência descrita`,
          description:
            "Ter 1 ou 2 traços visuais prontos torna a entrada do personagem em cena muito mais vívida.",
          suggestion: `Descrição base: "${suggestedAppearance}"`,
          targetKind: "entity",
          targetId: entity.id,
          targetName: entity.name,
          quickFix: {
            entityId: entity.id,
            target: "data",
            dataKey: "aparencia",
            label: "Preencher aparência sugerida",
            suggestedValue: suggestedAppearance,
          },
        });
      }

      if (!hasDesire && !hasSecret) {
        const suggestedDesire = generateDeterministicPhrase(entity.id + "desejo", [
          "Quitar uma dívida antiga sem que seus aliados descubram.",
          "Proteger alguém próximo acima das ordens de sua facção.",
          "Descobrir quem estava por trás de um incidente do passado.",
        ]);
        allAlerts.push({
          key: `char:no_motivation:${entity.id}`,
          category: "personagens",
          severity: "alta",
          title: `"${entity.name}" sem objetivo nem segredo`,
          description:
            worldKind === "teatro"
              ? "Sem um objetivo claro em cena, o diálogo perde tensão dramática."
              : "Sem desejo ou segredo, fica mais difícil improvisar como este NPC reage aos jogadores.",
          suggestion: `Sugestão de motivação: "${suggestedDesire}"`,
          targetKind: "entity",
          targetId: entity.id,
          targetName: entity.name,
          quickFix: {
            entityId: entity.id,
            target: "data",
            dataKey: "desejo",
            label: "Aplicar objetivo sugerido",
            suggestedValue: suggestedDesire,
          },
        });
      }

      if (relCount === 0) {
        allAlerts.push({
          key: `char:isolated:${entity.id}`,
          category: "relacoes",
          severity: entities.length > 1 ? "media" : "sugestao",
          title:
            worldKind === "teatro"
              ? `"${entity.name}" não tem relações nem cena ligada ainda`
              : `"${entity.name}" ainda está isolado(a) — nenhuma relação`,
          description:
            "Ligue este personagem a pelo menos um lugar, casa ou outro personagem (pode usar [[Nome]] nas notas).",
          suggestion:
            "Abra o painel do personagem e adicione uma relação como 'Mora em', 'É aliado de' ou 'É rival de'.",
          targetKind: "entity",
          targetId: entity.id,
          targetName: entity.name,
        });
      }
    }

    if ((entity.type === "item" || entity.type === "evento") && relCount === 0) {
      allAlerts.push({
        key: `entity:isolated:${entity.id}`,
        category: "relacoes",
        severity: "sugestao",
        title: `"${entity.name}" não está ligado(a) a ninguém no mundo`,
        description:
          "Quem possui este item, ou quem participou deste evento? Conectar cria contexto imediato.",
        suggestion:
          "Abra o painel desta entidade e vincule-a a um personagem, casa ou local.",
        targetKind: "entity",
        targetId: entity.id,
        targetName: entity.name,
      });
    }
  }

  // 3. Character sheets checks
  for (const sheet of sheets) {
    if (!sheet.entityId) {
      allAlerts.push({
        key: `sheet:unlinked:${sheet.id}`,
        category: "fichas",
        severity: "media",
        title: `Ficha "${sheet.name}" não está vinculada ao mundo`,
        description:
          "Vincular a ficha a um personagem do mundo garante que história, aparência e relações fiquem compartilhadas.",
        suggestion:
          "Abra a ficha na aba História ou Fichas e conecte-a a um personagem.",
        targetKind: "sheet",
        targetId: sheet.id,
        targetName: sheet.name,
      });
    }

    if (!sheetHasStoryText(sheet)) {
      allAlerts.push({
        key: `sheet:empty_story:${sheet.id}`,
        category: "fichas",
        severity: "sugestao",
        title: `Aba História da ficha "${sheet.name}" está vazia`,
        description:
          "Escrever ao menos algumas linhas de personalidade ou história alimenta o Radar e futuras sugestões.",
        suggestion:
          "Abra a ficha, clique na aba interna História e preencha 2 ou 3 frases rápidas com links [[Nome]].",
        targetKind: "sheet",
        targetId: sheet.id,
        targetName: sheet.name,
      });
    }
  }

  const severityWeight: Record<RadarSeverity, number> = {
    alta: 0,
    media: 1,
    sugestao: 2,
  };
  allAlerts.sort((a, b) => severityWeight[a.severity] - severityWeight[b.severity]);

  const activeAlerts = allAlerts.filter((a) => !dismissedSet.has(a.key));
  const dismissedAlerts = allAlerts.filter((a) => dismissedSet.has(a.key));

  const highCount = activeAlerts.filter((a) => a.severity === "alta").length;
  const mediumCount = activeAlerts.filter((a) => a.severity === "media").length;
  const suggestionCount = activeAlerts.filter((a) => a.severity === "sugestao").length;

  // Compute an intuitive 0-100 depth score based on filled vs missing checks
  let depthScore = 100;
  if (entities.length === 0 && sheets.length === 0) {
    depthScore = 0;
  } else {
    const totalChecks = Math.max(entities.length * 3 + sheets.length, allAlerts.length);
    const unresolvedWeight = highCount * 1.4 + mediumCount * 1.0 + suggestionCount * 0.5;
    const ratio = 1 - unresolvedWeight / Math.max(1, totalChecks);
    depthScore = Math.max(10, Math.min(100, Math.round(ratio * 100)));
  }

  return {
    summary: {
      totalEntities: entities.length,
      totalSheets: sheets.length,
      totalRelations: relations.length,
      totalMaps: maps.length,
      activeAlertCount: activeAlerts.length,
      dismissedCount: dismissedAlerts.length,
      highCount,
      mediumCount,
      suggestionCount,
      depthScore,
    },
    alerts: activeAlerts,
    dismissedAlerts,
  };
}
