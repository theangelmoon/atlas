import {
  evaluateSheetFormulas,
  isBarValue,
  type CharacterSheet,
  type SheetBarValue,
  type SheetSection,
} from "./sheets.js";
import type { EntityType, WorldEntity } from "./world.js";

export type GmPanelId =
  | "shortcuts"
  | "quick_creatures"
  | "initiative"
  | "notes"
  | "dice";

export type GmPanelSize = "normal" | "wide";

export const DEFAULT_GM_PANEL_ORDER: GmPanelId[] = [
  "shortcuts",
  "quick_creatures",
  "initiative",
  "notes",
  "dice",
];

export const GM_PANEL_LABELS: Record<GmPanelId, string> = {
  shortcuts: "Atalhos de personagens",
  quick_creatures: "Fichas rápidas (monstros e figurantes)",
  initiative: "Rastreador de iniciativa",
  notes: "Notas rápidas",
  dice: "Rolador de dados",
};

export const GM_SITUATION_TAG_PRESETS = [
  "Dia",
  "Noite",
  "Crepúsculo",
  "Chuva",
  "Neblina",
  "Tenso",
  "Pacífico",
  "Em combate",
  "Furtivo",
] as const;

export const GM_CONDITION_PRESETS = [
  "Envenenado",
  "Caído",
  "Atordoado",
  "Inconsciente",
  "Concentrando",
  "Agarrado",
  "Amedrontado",
  "Ferido",
] as const;

export interface QuickCreatureAttributes {
  for: number;
  des: number;
  con: number;
  int: number;
  sab: number;
  car: number;
}

export type QuickAttackMode = "acerto" | "salvaguarda";
export type QuickSaveAttr = "FOR" | "DES" | "CON" | "INT" | "SAB" | "CAR";

export const QUICK_SAVE_ATTRS: QuickSaveAttr[] = ["FOR", "DES", "CON", "INT", "SAB", "CAR"];

export interface QuickCreatureAttack {
  id: string;
  name: string;
  mode?: QuickAttackMode;
  attackBonus: number;
  saveDc?: number;
  saveAttr?: QuickSaveAttr;
  damageExpr: string;
}

export interface QuickCreature {
  id: string;
  name: string;
  hpCurrent: number;
  hpMax: number;
  ac: number;
  attributes: QuickCreatureAttributes;
  attacks: QuickCreatureAttack[];
  notes: string;
  conditions: string[];
  linkedEntityId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QuickCreatureTemplate {
  id: string;
  name: string;
  description: string;
  hpMax: number;
  ac: number;
  attributes: QuickCreatureAttributes;
  attacks: QuickCreatureAttack[];
  notes: string;
  isBuiltIn: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateQuickCreatureTemplateInput {
  name: string;
  description?: string;
  hpMax: number;
  ac: number;
  attributes: QuickCreatureAttributes;
  attacks: Array<Omit<QuickCreatureAttack, "id"> & { id?: string }>;
  notes?: string;
}

export interface InitiativeEntry {
  id: string;
  name: string;
  initiative: number;
  kind: "sheet" | "creature" | "custom";
  refId: string | null;
}

export interface GmScreenState {
  id: string;
  worldId: string;
  locationEntityIds: string[];
  recentLocationEntityIds: string[];
  situationText: string;
  situationTags: string[];
  pinnedSheetIds: string[];
  sheetConditions: Record<string, string[]>;
  quickCreatures: QuickCreature[];
  initiativeRound: number;
  initiativeActiveIndex: number;
  initiativeEntries: InitiativeEntry[];
  quickNotes: string;
  panelOrder: GmPanelId[];
  panelSizes: Record<GmPanelId, GmPanelSize>;
  narrationMode: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateGmScreenInput {
  locationEntityIds?: string[];
  recentLocationEntityIds?: string[];
  situationText?: string;
  situationTags?: string[];
  pinnedSheetIds?: string[];
  sheetConditions?: Record<string, string[]>;
  quickCreatures?: QuickCreature[];
  initiativeRound?: number;
  initiativeActiveIndex?: number;
  initiativeEntries?: InitiativeEntry[];
  quickNotes?: string;
  panelOrder?: GmPanelId[];
  panelSizes?: Record<GmPanelId, GmPanelSize>;
  narrationMode?: boolean;
}

export interface PromoteQuickCreatureInput {
  creatureId: string;
  entityType?: EntityType;
}

export interface PromoteQuickCreatureResult {
  entity: WorldEntity;
  gmScreen: GmScreenState;
}

export function generateGmUuid(): string {
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  throw new Error("crypto.randomUUID indisponível neste ambiente.");
}

export function createDefaultPanelSizes(): Record<GmPanelId, GmPanelSize> {
  return {
    shortcuts: "wide",
    quick_creatures: "wide",
    initiative: "normal",
    notes: "normal",
    dice: "normal",
  };
}

export function createDefaultGmScreenState(worldId: string, now = new Date().toISOString()): GmScreenState {
  return {
    id: generateGmUuid(),
    worldId,
    locationEntityIds: [],
    recentLocationEntityIds: [],
    situationText: "",
    situationTags: [],
    pinnedSheetIds: [],
    sheetConditions: {},
    quickCreatures: [],
    initiativeRound: 1,
    initiativeActiveIndex: 0,
    initiativeEntries: [],
    quickNotes: "",
    panelOrder: [...DEFAULT_GM_PANEL_ORDER],
    panelSizes: createDefaultPanelSizes(),
    narrationMode: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizePanelOrder(order: unknown): GmPanelId[] {
  const validSet = new Set<GmPanelId>(DEFAULT_GM_PANEL_ORDER);
  const result: GmPanelId[] = [];
  if (Array.isArray(order)) {
    for (const item of order) {
      if (typeof item === "string" && validSet.has(item as GmPanelId) && !result.includes(item as GmPanelId)) {
        result.push(item as GmPanelId);
      }
    }
  }
  for (const fallback of DEFAULT_GM_PANEL_ORDER) {
    if (!result.includes(fallback)) {
      result.push(fallback);
    }
  }
  return result;
}

export function normalizePanelSizes(sizes: unknown): Record<GmPanelId, GmPanelSize> {
  const defaults = createDefaultPanelSizes();
  if (!sizes || typeof sizes !== "object") {
    return defaults;
  }
  const rec = sizes as Record<string, unknown>;
  for (const id of DEFAULT_GM_PANEL_ORDER) {
    if (rec[id] === "normal" || rec[id] === "wide") {
      defaults[id] = rec[id] as GmPanelSize;
    }
  }
  return defaults;
}

export const BUILTIN_SMALL_CREATURE_TEMPLATE_ID = "00000000-0000-4000-8000-000000000101";
export const BUILTIN_MEDIUM_CREATURE_TEMPLATE_ID = "00000000-0000-4000-8000-000000000102";
export const BUILTIN_BOSS_CREATURE_TEMPLATE_ID = "00000000-0000-4000-8000-000000000103";

export const BUILT_IN_QUICK_CREATURE_TEMPLATES: QuickCreatureTemplate[] = [
  {
    id: BUILTIN_SMALL_CREATURE_TEMPLATE_ID,
    name: "Criatura pequena",
    description: "Inimigo ágil ou batedor rápido (ex.: goblin, rato gigante, ladrão comum).",
    hpMax: 7,
    ac: 12,
    attributes: { for: 8, des: 14, con: 10, int: 10, sab: 10, car: 8 },
    attacks: [
      {
        id: "00000000-0000-4000-8000-000000000201",
        name: "Adaga / Garra",
        attackBonus: 4,
        damageExpr: "1d4+2",
      },
      {
        id: "00000000-0000-4000-8000-000000000202",
        name: "Arco curto",
        attackBonus: 4,
        damageExpr: "1d6+2",
      },
    ],
    notes: "Esquiva fácil em cobertura; costuma fugir se ficar em desvantagem.",
    isBuiltIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: BUILTIN_MEDIUM_CREATURE_TEMPLATE_ID,
    name: "Criatura média",
    description: "Combatente padrão ou guarda experiente (ex.: soldado, orc, lobo terrível).",
    hpMax: 24,
    ac: 14,
    attributes: { for: 14, des: 12, con: 14, int: 10, sab: 11, car: 10 },
    attacks: [
      {
        id: "00000000-0000-4000-8000-000000000203",
        name: "Espada / Machado",
        attackBonus: 5,
        damageExpr: "1d8+3",
      },
      {
        id: "00000000-0000-4000-8000-000000000204",
        name: "Azagaia",
        attackBonus: 4,
        damageExpr: "1d6+2",
      },
    ],
    notes: "Linha de frente equilibrada para combates curtos.",
    isBuiltIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: BUILTIN_BOSS_CREATURE_TEMPLATE_ID,
    name: "Chefe",
    description: "Ameaça central do encontro (ex.: comandante, monstro antigo, conjurador rival).",
    hpMax: 96,
    ac: 17,
    attributes: { for: 18, des: 14, con: 18, int: 14, sab: 14, car: 16 },
    attacks: [
      {
        id: "00000000-0000-4000-8000-000000000205",
        name: "Golpe devastador",
        attackBonus: 7,
        damageExpr: "2d8+4",
      },
      {
        id: "00000000-0000-4000-8000-000000000206",
        name: "Rajada arcana / Sopro",
        mode: "salvaguarda",
        attackBonus: 6,
        saveDc: 15,
        saveAttr: "DES",
        damageExpr: "3d6+3",
      },
    ],
    notes: "Age duas vezes por cena se estiver cercado; usa o terreno a seu favor.",
    isBuiltIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
];

export function formatAttributeModifier(score: number): string {
  const mod = Math.floor((score - 10) / 2);
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function getNextNumberedCreatureNames(
  baseName: string,
  existingNames: string[],
  count: number
): string[] {
  const cleanBase = baseName.trim().replace(/\s+\d+$/, "") || "Criatura";
  const normalizedExisting = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const clampedCount = Math.max(1, Math.min(20, Math.trunc(count)));

  if (clampedCount === 1 && !normalizedExisting.has(baseName.trim().toLowerCase())) {
    return [baseName.trim() || cleanBase];
  }

  const escapedBase = cleanBase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const numberRegex = new RegExp(`^${escapedBase}\\s+(\\d+)$`, "i");
  const usedNumbers = new Set<number>();

  for (const name of existingNames) {
    const trimmed = name.trim();
    const match = trimmed.match(numberRegex);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > 0) {
        usedNumbers.add(parsed);
      }
    }
  }

  const results: string[] = [];
  let candidate = 1;
  while (results.length < clampedCount) {
    while (
      usedNumbers.has(candidate) ||
      normalizedExisting.has(`${cleanBase} ${candidate}`.toLowerCase())
    ) {
      candidate += 1;
    }
    const nextName = `${cleanBase} ${candidate}`;
    usedNumbers.add(candidate);
    normalizedExisting.add(nextName.toLowerCase());
    results.push(nextName);
    candidate += 1;
  }

  return results;
}

export interface QuickCreatureDraft {
  name: string;
  hpCurrent: number;
  hpMax: number;
  ac: number;
  attributes: QuickCreatureAttributes;
  attacks: QuickCreatureAttack[];
  notes: string;
  conditions?: string[];
}

export function duplicateCreatureWithNumbering(
  base: QuickCreatureDraft,
  existingNames: string[],
  count: number
): QuickCreature[] {
  const now = new Date().toISOString();
  const names = getNextNumberedCreatureNames(base.name, existingNames, count);

  return names.map((assignedName) => ({
    id: generateGmUuid(),
    name: assignedName,
    hpCurrent: Math.max(0, Math.trunc(base.hpCurrent)),
    hpMax: Math.max(1, Math.trunc(base.hpMax)),
    ac: Math.max(0, Math.trunc(base.ac)),
    attributes: { ...base.attributes },
    attacks: base.attacks.map((attack) => ({
      id: generateGmUuid(),
      name: attack.name.trim() || "Ataque",
      mode: attack.mode === "salvaguarda" ? "salvaguarda" : "acerto",
      attackBonus: Math.trunc(attack.attackBonus),
      saveDc: Math.max(1, Math.trunc(attack.saveDc ?? 13)),
      saveAttr: QUICK_SAVE_ATTRS.includes(attack.saveAttr as QuickSaveAttr)
        ? (attack.saveAttr as QuickSaveAttr)
        : "DES",
      damageExpr: attack.damageExpr.trim() || "1d6",
    })),
    notes: base.notes.trim(),
    conditions: [...(base.conditions ?? [])],
    linkedEntityId: null,
    createdAt: now,
    updatedAt: now,
  }));
}

export function instantiateQuickCreatureFromTemplate(
  template: QuickCreatureTemplate,
  existingNames: string[],
  count = 1,
  customName?: string
): QuickCreature[] {
  return duplicateCreatureWithNumbering(
    {
      name: customName?.trim() || template.name,
      hpCurrent: template.hpMax,
      hpMax: template.hpMax,
      ac: template.ac,
      attributes: { ...template.attributes },
      attacks: template.attacks,
      notes: template.notes,
      conditions: [],
    },
    existingNames,
    count
  );
}

export interface SheetCombatSnapshot {
  hpFieldId: string | null;
  hpLabel: string;
  hpCurrent: number;
  hpMax: number;
  hpTemp: number;
  acFieldId: string | null;
  acEditable: boolean;
  acValue: number;
  initiativeBonus: number;
}

export function parseSheetCombatSnapshot(sheet: CharacterSheet): SheetCombatSnapshot {
  const evaluated = evaluateSheetFormulas(sheet.sections);

  let hpField: SheetSection["fields"][number] | null = null;
  let firstBarField: SheetSection["fields"][number] | null = null;
  let acField: SheetSection["fields"][number] | null = null;
  let initiativeBonus = 0;

  for (const section of sheet.sections) {
    for (const field of section.fields) {
      const keyLower = field.key.trim().toLowerCase();
      const labelLower = field.label.trim().toLowerCase();

      if (field.type === "bar") {
        if (!firstBarField) {
          firstBarField = field;
        }
        if (
          !hpField &&
          (keyLower === "pv" ||
            keyLower === "hp" ||
            keyLower === "vida" ||
            labelLower.includes("pontos de vida") ||
            /\bpv\b|\bhp\b|vida/.test(labelLower))
        ) {
          hpField = field;
        }
      }

      if (
        !acField &&
        (field.type === "number" || field.type === "calculated") &&
        (keyLower === "ca" ||
          keyLower === "ac" ||
          keyLower === "defesa" ||
          labelLower.includes("classe de armadura") ||
          labelLower.includes("defesa") ||
          /\bca\b|\bac\b/.test(labelLower))
      ) {
        acField = field;
      }

      if (keyLower === "iniciativa" || keyLower === "initiative") {
        initiativeBonus =
          field.type === "calculated"
            ? (evaluated.values[field.key] ?? 0)
            : Number(field.value) || 0;
      }
    }
  }

  const chosenHp = hpField ?? firstBarField;
  const barVal: SheetBarValue =
    chosenHp && isBarValue(chosenHp.value)
      ? chosenHp.value
      : { current: 10, max: 10, temp: 0 };

  const acVal = acField
    ? acField.type === "calculated"
      ? (evaluated.values[acField.key] ?? 10)
      : Number(acField.value) || 10
    : 10;

  return {
    hpFieldId: chosenHp?.id ?? null,
    hpLabel: chosenHp?.label ?? "PV",
    hpCurrent: barVal.current,
    hpMax: barVal.max,
    hpTemp: barVal.temp ?? 0,
    acFieldId: acField?.id ?? null,
    acEditable: acField?.type === "number",
    acValue: acVal,
    initiativeBonus,
  };
}

export function applyHpToSheetSections(
  sections: SheetSection[],
  hpFieldId: string | null,
  nextCurrent: number,
  nextMax?: number
): SheetSection[] {
  if (!hpFieldId) return sections;
  return sections.map((section) => ({
    ...section,
    fields: section.fields.map((field) => {
      if (field.id !== hpFieldId || !isBarValue(field.value)) {
        return field;
      }
      const resolvedMax = nextMax !== undefined ? Math.max(1, Math.trunc(nextMax)) : field.value.max;
      return {
        ...field,
        value: {
          ...field.value,
          current: Math.max(0, Math.trunc(nextCurrent)),
          max: resolvedMax,
        },
      };
    }),
  }));
}

export function applyAcToSheetSections(
  sections: SheetSection[],
  acFieldId: string | null,
  nextAc: number
): SheetSection[] {
  if (!acFieldId) return sections;
  return sections.map((section) => ({
    ...section,
    fields: section.fields.map((field) => {
      if (field.id !== acFieldId || field.type !== "number") {
        return field;
      }
      return {
        ...field,
        value: Math.max(0, Math.trunc(nextAc)),
      };
    }),
  }));
}

export function formatQuickAttackShort(attack: QuickCreatureAttack): string {
  if (attack.mode === "salvaguarda") {
    const dc = attack.saveDc ?? 13;
    const attr = attack.saveAttr ?? "DES";
    return `CD ${dc} ${attr} · ${attack.damageExpr}`;
  }
  const bonus = attack.attackBonus >= 0 ? `+${attack.attackBonus}` : `${attack.attackBonus}`;
  return `${bonus} · ${attack.damageExpr}`;
}

export function formatQuickCreatureAsEntitySummary(creature: QuickCreature): string {
  const attacksText =
    creature.attacks.length > 0
      ? `Ataques: ${creature.attacks
          .map((a) => `${a.name} (${formatQuickAttackShort(a)})`)
          .join("; ")}.`
      : "";
  return `PV ${creature.hpMax} · CA ${creature.ac}. ${attacksText}`.trim();
}

export function formatQuickCreatureAsEntityNotes(creature: QuickCreature): string {
  const attrs = creature.attributes;
  const attrsLine = `Atributos — FOR ${attrs.for} (${formatAttributeModifier(attrs.for)}) · DES ${attrs.des} (${formatAttributeModifier(attrs.des)}) · CON ${attrs.con} (${formatAttributeModifier(attrs.con)}) · INT ${attrs.int} (${formatAttributeModifier(attrs.int)}) · SAB ${attrs.sab} (${formatAttributeModifier(attrs.sab)}) · CAR ${attrs.car} (${formatAttributeModifier(attrs.car)})`;
  const attacksLines =
    creature.attacks.length > 0
      ? [
          "Ataques:",
          ...creature.attacks.map((a) =>
            a.mode === "salvaguarda"
              ? `- ${a.name}: Salvaguarda CD ${a.saveDc ?? 13} ${a.saveAttr ?? "DES"}, dano ${a.damageExpr}`
              : `- ${a.name}: +${a.attackBonus} para acertar, dano ${a.damageExpr}`
          ),
        ].join("\n")
      : "";

  return [
    `PV máx.: ${creature.hpMax} | CA: ${creature.ac}`,
    attrsLine,
    attacksLines,
    creature.notes ? `Notas: ${creature.notes}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
