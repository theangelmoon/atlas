import { Parser } from "expr-eval";
import { rollDiceExpression, type DiceRollResult } from "./dice.js";

export type SheetRole = "jogador" | "npc";

export type SheetFieldType =
  | "short_text"
  | "long_text"
  | "number"
  | "checkbox"
  | "list"
  | "bar"
  | "calculated";

export const SHEET_FIELD_TYPE_LABELS: Record<SheetFieldType, string> = {
  short_text: "Texto curto",
  long_text: "Texto longo",
  number: "Número",
  checkbox: "Caixa de marcar",
  list: "Lista",
  bar: "Barra (Atual / Máximo)",
  calculated: "Campo calculado (fórmula)",
};

export interface SheetBarValue {
  current: number;
  max: number;
  temp?: number;
}

export type SheetFieldValue = string | number | boolean | string[] | SheetBarValue;

export interface SheetField {
  id: string;
  key: string;
  label: string;
  type: SheetFieldType;
  value: SheetFieldValue;
  formula?: string;
  rollFormula?: string;
}

export interface SheetSection {
  id: string;
  title: string;
  fields: SheetField[];
}

export interface StorySection {
  id: string;
  title: string;
  content: string;
}

export interface SheetPortraitCrop {
  color: string;
  scale: number;
  x: number;
  y: number;
}

export interface CharacterSheet {
  id: string;
  name: string;
  role: SheetRole;
  systemName: string;
  entityId: string | null;
  imageAssetId: string | null;
  imageUrl: string | null;
  portraitCrop: SheetPortraitCrop;
  sections: SheetSection[];
  storySections: StorySection[];
  createdAt: string;
  updatedAt: string;
}

export interface SheetTemplate {
  id: string;
  name: string;
  description: string;
  systemName: string;
  sections: SheetSection[];
  storySections: StorySection[];
  isBuiltIn?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DeletedSheetSnapshot {
  sheet: CharacterSheet;
  imageDataUrl: string | null;
}

export function generateSheetUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function slugifyFieldKey(label: string): string {
  const normalized = label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return normalized || "campo";
}

export function isBarValue(value: unknown): value is SheetBarValue {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "current" in value &&
    "max" in value
  );
}

const mathParser = new Parser({ allowMemberAccess: false });

function normalizeFormulaText(raw: string): string {
  // Allow optional "var = expr" or leading "="
  const trimmed = raw.trim();
  const eqIndex = trimmed.indexOf("=");
  if (eqIndex === 0) {
    return trimmed.slice(1).trim();
  }
  if (eqIndex > 0) {
    const lhs = trimmed.slice(0, eqIndex).trim();
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(lhs)) {
      return trimmed.slice(eqIndex + 1).trim();
    }
  }
  return trimmed;
}

export interface EvaluatedSheetResult {
  values: Record<string, number>;
  errors: Record<string, string>;
}

export function evaluateSheetFormulas(sections: SheetSection[]): EvaluatedSheetResult {
  const values: Record<string, number> = {};
  const errors: Record<string, string> = {};
  const calculatedFields: SheetField[] = [];

  for (const section of sections) {
    for (const field of section.fields) {
      const key = field.key.trim();
      if (!key) continue;

      if (field.type === "number") {
        const num = Number(field.value);
        values[key] = Number.isFinite(num) ? num : 0;
      } else if (field.type === "checkbox") {
        values[key] = field.value ? 1 : 0;
      } else if (field.type === "bar" && isBarValue(field.value)) {
        values[key] = Number.isFinite(field.value.current) ? field.value.current : 0;
        values[`${key}_max`] = Number.isFinite(field.value.max) ? field.value.max : 0;
        values[`${key}_temp`] = Number.isFinite(field.value.temp ?? 0) ? (field.value.temp ?? 0) : 0;
      } else if (field.type === "calculated") {
        values[key] = 0;
        calculatedFields.push(field);
      }
    }
  }

  // Multi-pass evaluation so dependent calculated fields settle cleanly
  const maxPasses = Math.max(2, Math.min(8, calculatedFields.length + 1));
  for (let pass = 0; pass < maxPasses; pass++) {
    let anyChanged = false;
    for (const field of calculatedFields) {
      const key = field.key.trim();
      const exprText = normalizeFormulaText(field.formula ?? "");
      if (!key || !exprText) {
        values[key] = 0;
        delete errors[field.id];
        continue;
      }

      try {
        const parsed = mathParser.parse(exprText);
        const result = parsed.evaluate(values);
        const numeric = typeof result === "number" && Number.isFinite(result) ? Math.trunc(result) : 0;
        if (values[key] !== numeric) {
          values[key] = numeric;
          anyChanged = true;
        }
        delete errors[field.id];
      } catch {
        errors[field.id] = "Fórmula inválida";
      }
    }
    if (!anyChanged && pass > 0) {
      break;
    }
  }

  return { values, errors };
}

export function resolveRollExpression(
  templateExpr: string,
  fieldSelfValue: number,
  scope: Record<string, number>
): string {
  const replaced = templateExpr.replace(/\{([^}]+)\}/g, (_full, inner: string) => {
    const token = inner.trim();
    if (token === "self") {
      return String(fieldSelfValue);
    }
    try {
      const val = mathParser.evaluate(token, scope);
      return String(typeof val === "number" && Number.isFinite(val) ? Math.trunc(val) : 0);
    } catch {
      return "0";
    }
  });

  // Clean up "+ -3" -> "- 3" or "+ 0" cleanly
  return replaced.replace(/\+\s*-(\d+)/g, "- $1").replace(/\s+/g, " ").trim();
}

export function rollFromSheetField(
  field: SheetField,
  evaluated: EvaluatedSheetResult,
  characterName?: string
): DiceRollResult {
  if (!field.rollFormula) {
    throw new Error("Este campo não possui rolagem configurada.");
  }
  const selfVal =
    field.type === "calculated"
      ? (evaluated.values[field.key] ?? 0)
      : Number(field.value) || 0;
  const expr = resolveRollExpression(field.rollFormula, selfVal, evaluated.values);
  const label = characterName ? `${characterName} — ${field.label}` : field.label;
  return rollDiceExpression(expr, label);
}

export function extractDiceTokensFromText(
  text: string,
  scope: Record<string, number>
): Array<{ raw: string; resolved: string }> {
  const matches = text.matchAll(/(\d*d\d+(?:\s*(?:\([^)]+\)|menor\s+\d+|[+-]\s*(?:\{[^}]+\}|\d+)))*)/gi);
  const tokens: Array<{ raw: string; resolved: string }> = [];
  for (const match of matches) {
    const raw = match[1].trim();
    if (!raw) continue;
    const resolved = resolveRollExpression(raw, 0, scope);
    tokens.push({ raw, resolved });
  }
  return tokens;
}

export function createDefaultStorySections(): StorySection[] {
  return [
    {
      id: generateSheetUuid(),
      title: "História do personagem",
      content: "",
    },
    {
      id: generateSheetUuid(),
      title: "Personalidade",
      content: "",
    },
    {
      id: generateSheetUuid(),
      title: "Aparência descrita",
      content: "",
    },
  ];
}

function makeField(
  partial: Omit<SheetField, "id">
): SheetField {
  return {
    id: generateSheetUuid(),
    ...partial,
  };
}

export const BUILTIN_BLANK_TEMPLATE_ID = "00000000-0000-4000-8000-000000000001";
export const BUILTIN_DND5E_TEMPLATE_ID = "00000000-0000-4000-8000-000000000002";

export function createBlankTemplate(): SheetTemplate {
  const now = "2026-01-01T00:00:00.000Z";
  return {
    id: BUILTIN_BLANK_TEMPLATE_ID,
    name: "Ficha livre (sistema próprio)",
    description: "Comece do zero com seções e campos totalmente livres para qualquer sistema de RPG.",
    systemName: "Personalizado",
    isBuiltIn: true,
    createdAt: now,
    updatedAt: now,
    sections: [
      {
        id: generateSheetUuid(),
        title: "Informações básicas",
        fields: [
          makeField({ key: "conceito", label: "Conceito / Papel", type: "short_text", value: "" }),
          makeField({
            key: "vida",
            label: "Pontos de vida",
            type: "bar",
            value: { current: 10, max: 10, temp: 0 },
          }),
          makeField({ key: "defesa", label: "Defesa / CA", type: "number", value: 10 }),
        ],
      },
      {
        id: generateSheetUuid(),
        title: "Atributos e perícias",
        fields: [
          makeField({
            key: "atributo_principal",
            label: "Atributo principal",
            type: "number",
            value: 2,
            rollFormula: "1d20 + {self}",
          }),
        ],
      },
      {
        id: generateSheetUuid(),
        title: "Inventário",
        fields: [
          makeField({ key: "inventario", label: "Itens carregados", type: "list", value: [] }),
        ],
      },
    ],
    storySections: createDefaultStorySections(),
  };
}

const DND5E_ABILITIES = [
  { key: "forca", modKey: "mod_forca", label: "Força" },
  { key: "destreza", modKey: "mod_destreza", label: "Destreza" },
  { key: "constituicao", modKey: "mod_constituicao", label: "Constituição" },
  { key: "inteligencia", modKey: "mod_inteligencia", label: "Inteligência" },
  { key: "sabedoria", modKey: "mod_sabedoria", label: "Sabedoria" },
  { key: "carisma", modKey: "mod_carisma", label: "Carisma" },
] as const;

const DND5E_SKILLS = [
  { key: "acrobacia", label: "Acrobacia (Des)", mod: "mod_destreza" },
  { key: "arcanismo", label: "Arcanismo (Int)", mod: "mod_inteligencia" },
  { key: "atletismo", label: "Atletismo (For)", mod: "mod_forca" },
  { key: "atuacao", label: "Atuação (Car)", mod: "mod_carisma" },
  { key: "enganacao", label: "Enganação (Car)", mod: "mod_carisma" },
  { key: "furtividade", label: "Furtividade (Des)", mod: "mod_destreza" },
  { key: "historia", label: "História (Int)", mod: "mod_inteligencia" },
  { key: "intimidacao", label: "Intimidação (Car)", mod: "mod_carisma" },
  { key: "intuicao", label: "Intuição (Sab)", mod: "mod_sabedoria" },
  { key: "investigacao", label: "Investigação (Int)", mod: "mod_inteligencia" },
  { key: "lidar_animais", label: "Lidar com Animais (Sab)", mod: "mod_sabedoria" },
  { key: "medicina", label: "Medicina (Sab)", mod: "mod_sabedoria" },
  { key: "natureza", label: "Natureza (Int)", mod: "mod_inteligencia" },
  { key: "percepcao", label: "Percepção (Sab)", mod: "mod_sabedoria" },
  { key: "persuasao", label: "Persuasão (Car)", mod: "mod_carisma" },
  { key: "prestidigitacao", label: "Prestidigitação (Des)", mod: "mod_destreza" },
  { key: "religiao", label: "Religião (Int)", mod: "mod_inteligencia" },
  { key: "sobrevivencia", label: "Sobrevivência (Sab)", mod: "mod_sabedoria" },
] as const;

export function createDnd5eTemplate(): SheetTemplate {
  const now = "2026-01-01T00:00:00.000Z";

  const abilityFields: SheetField[] = [];
  for (const ab of DND5E_ABILITIES) {
    abilityFields.push(
      makeField({
        key: ab.key,
        label: ab.label,
        type: "number",
        value: 10,
      }),
      makeField({
        key: ab.modKey,
        label: `Mod. ${ab.label}`,
        type: "calculated",
        value: 0,
        formula: `floor((${ab.key} - 10) / 2)`,
        rollFormula: "1d20 + {self}",
      })
    );
  }

  const savingThrowFields: SheetField[] = [];
  for (const ab of DND5E_ABILITIES) {
    const profKey = `prof_salv_${ab.key}`;
    savingThrowFields.push(
      makeField({
        key: profKey,
        label: `Prof. ${ab.label}`,
        type: "checkbox",
        value: false,
      }),
      makeField({
        key: `salv_${ab.key}`,
        label: `Salvaguarda ${ab.label}`,
        type: "calculated",
        value: 0,
        formula: `${ab.modKey} + (${profKey} * bonus_prof)`,
        rollFormula: "1d20 + {self}",
      })
    );
  }

  const skillFields: SheetField[] = [];
  for (const sk of DND5E_SKILLS) {
    const profKey = `prof_${sk.key}`;
    skillFields.push(
      makeField({
        key: profKey,
        label: `Prof. ${sk.label}`,
        type: "checkbox",
        value: false,
      }),
      makeField({
        key: sk.key,
        label: sk.label,
        type: "calculated",
        value: 0,
        formula: `${sk.mod} + (${profKey} * bonus_prof)`,
        rollFormula: "1d20 + {self}",
      })
    );
  }

  return {
    id: BUILTIN_DND5E_TEMPLATE_ID,
    name: "D&D 5e (SRD 5.1)",
    description:
      "Ficha completa baseada no SRD 5.1 (licença aberta) com atributos, bônus de proficiência, salvaguardas, 18 perícias e rolagem integrada.",
    systemName: "D&D 5e (SRD 5.1)",
    isBuiltIn: true,
    createdAt: now,
    updatedAt: now,
    sections: [
      {
        id: generateSheetUuid(),
        title: "Informações básicas",
        fields: [
          makeField({ key: "classe", label: "Classe", type: "short_text", value: "" }),
          makeField({ key: "raca", label: "Raça / Espécie", type: "short_text", value: "" }),
          makeField({ key: "antecedente", label: "Antecedente", type: "short_text", value: "" }),
          makeField({ key: "alinhamento", label: "Alinhamento", type: "short_text", value: "" }),
          makeField({ key: "nivel", label: "Nível", type: "number", value: 1 }),
          makeField({ key: "experiencia", label: "Experiência (XP)", type: "number", value: 0 }),
          makeField({
            key: "bonus_prof",
            label: "Bônus de proficiência",
            type: "calculated",
            value: 2,
            formula: "floor((nivel - 1) / 4) + 2",
          }),
        ],
      },
      {
        id: generateSheetUuid(),
        title: "Combate e vitalidade",
        fields: [
          makeField({
            key: "pv",
            label: "Pontos de vida",
            type: "bar",
            value: { current: 10, max: 10, temp: 0 },
          }),
          makeField({ key: "ca", label: "Classe de Armadura (CA)", type: "number", value: 10 }),
          makeField({
            key: "iniciativa",
            label: "Iniciativa",
            type: "calculated",
            value: 0,
            formula: "mod_destreza",
            rollFormula: "1d20 + {self}",
          }),
          makeField({ key: "deslocamento", label: "Deslocamento", type: "short_text", value: "9 m" }),
          makeField({ key: "dados_vida", label: "Dados de vida", type: "short_text", value: "1d8" }),
          makeField({ key: "morte_sucessos", label: "Morte: sucessos (0–3)", type: "number", value: 0 }),
          makeField({ key: "morte_falhas", label: "Morte: falhas (0–3)", type: "number", value: 0 }),
        ],
      },
      {
        id: generateSheetUuid(),
        title: "Atributos",
        fields: abilityFields,
      },
      {
        id: generateSheetUuid(),
        title: "Salvaguardas",
        fields: savingThrowFields,
      },
      {
        id: generateSheetUuid(),
        title: "Perícias",
        fields: skillFields,
      },
      {
        id: generateSheetUuid(),
        title: "Ataques e ações",
        fields: [
          makeField({
            key: "ataques",
            label: "Ataques (ex.: Espada Longa 1d20+{mod_forca+bonus_prof} | 1d8+{mod_forca})",
            type: "list",
            value: ["Adaga — Acerto: 1d20+{mod_destreza+bonus_prof} | Dano: 1d4+{mod_destreza}"],
          }),
        ],
      },
      {
        id: generateSheetUuid(),
        title: "Magias",
        fields: [
          makeField({ key: "conjuracao_atributo", label: "Atributo de conjuração", type: "short_text", value: "" }),
          makeField({
            key: "cd_magia",
            label: "CD de resistência de magia",
            type: "calculated",
            value: 10,
            formula: "8 + bonus_prof + max(mod_inteligencia, mod_sabedoria, mod_carisma)",
          }),
          makeField({
            key: "ataque_magia",
            label: "Bônus de ataque mágico",
            type: "calculated",
            value: 2,
            formula: "bonus_prof + max(mod_inteligencia, mod_sabedoria, mod_carisma)",
            rollFormula: "1d20 + {self}",
          }),
          makeField({ key: "espacos_magia", label: "Espaços de magia por nível", type: "short_text", value: "" }),
          makeField({ key: "truques", label: "Truques", type: "list", value: [] }),
          makeField({ key: "lista_magias", label: "Magias preparadas / conhecidas", type: "list", value: [] }),
        ],
      },
      {
        id: generateSheetUuid(),
        title: "Equipamento e moedas",
        fields: [
          makeField({ key: "po", label: "Peças de Ouro (PO)", type: "number", value: 0 }),
          makeField({ key: "pp", label: "Peças de Prata (PP)", type: "number", value: 0 }),
          makeField({ key: "pc", label: "Peças de Cobre (PC)", type: "number", value: 0 }),
          makeField({ key: "pe", label: "Peças de Electro (PE)", type: "number", value: 0 }),
          makeField({ key: "pl", label: "Peças de Platina (PL)", type: "number", value: 0 }),
          makeField({ key: "equipamento", label: "Equipamento", type: "list", value: [] }),
        ],
      },
      {
        id: generateSheetUuid(),
        title: "Características e talentos",
        fields: [
          makeField({ key: "caracteristicas", label: "Traços, talentos e proficiências", type: "list", value: [] }),
        ],
      },
    ],
    storySections: createDefaultStorySections(),
  };
}

export function getBuiltInSheetTemplates(): SheetTemplate[] {
  return [createDnd5eTemplate(), createBlankTemplate()];
}

export function cloneSectionsWithFreshIds(sections: SheetSection[]): SheetSection[] {
  return sections.map((sec) => ({
    id: generateSheetUuid(),
    title: sec.title,
    fields: sec.fields.map((field) => ({
      ...field,
      id: generateSheetUuid(),
      value: Array.isArray(field.value)
        ? [...field.value]
        : isBarValue(field.value)
          ? { ...field.value }
          : field.value,
    })),
  }));
}

export function cloneStorySectionsWithFreshIds(storySections: StorySection[]): StorySection[] {
  return storySections.map((sec) => ({
    id: generateSheetUuid(),
    title: sec.title,
    content: sec.content,
  }));
}

export function instantiateSheetFromTemplate(
  template: SheetTemplate,
  options: {
    name: string;
    role: SheetRole;
    entityId?: string | null;
  }
): Omit<CharacterSheet, "imageAssetId" | "imageUrl"> {
  const now = new Date().toISOString();
  return {
    id: generateSheetUuid(),
    name: options.name.trim(),
    role: options.role,
    systemName: template.systemName,
    entityId: options.entityId ?? null,
    portraitCrop: {
      color: "#22a2e0",
      scale: 1,
      x: 0,
      y: 0,
    },
    sections: cloneSectionsWithFreshIds(template.sections),
    storySections: cloneStorySectionsWithFreshIds(
      template.storySections.length > 0 ? template.storySections : createDefaultStorySections()
    ),
    createdAt: now,
    updatedAt: now,
  };
}
