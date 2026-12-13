import type { WritingDocKind, WritingJsonContent, WritingJsonNode } from "./writing.js";
import type { EntityType, RelationKind, WorldEntity, WorldKind } from "./world.js";

export type GoogleDocsImportSource = "text" | "file" | "url";

export interface ImportedDocumentPreview {
  tempId: string;
  parentTempId: string | null;
  kind: WritingDocKind;
  title: string;
  summary: string;
  contentJson: WritingJsonContent;
  wordCount: number;
  excerpt: string;
  selected: boolean;
}

export interface ImportedEntityPreview {
  tempId: string;
  name: string;
  type: EntityType;
  summary: string;
  existingEntityId: string | null;
  reason: string;
  selected: boolean;
}

export interface ImportedRelationPreview {
  tempId: string;
  fromName: string;
  toName: string;
  relationType: RelationKind;
  note: string;
  selected: boolean;
}

export interface GoogleDocsPreviewRequest {
  url?: string;
  fileName?: string;
  fileBase64?: string;
  rawText?: string;
}

export interface GoogleDocsPreviewResult {
  sourceTitle: string;
  rawWordCount: number;
  documents: ImportedDocumentPreview[];
  entities: ImportedEntityPreview[];
  relations: ImportedRelationPreview[];
  warnings: string[];
}

export interface ConfirmGoogleDocsDocumentItem {
  tempId: string;
  parentTempId: string | null;
  kind: WritingDocKind;
  title: string;
  summary: string;
  contentJson: WritingJsonContent;
}

export interface ConfirmGoogleDocsEntityItem {
  tempId: string;
  name: string;
  type: EntityType;
  summary: string;
  existingEntityId: string | null;
}

export interface ConfirmGoogleDocsRelationItem {
  fromName: string;
  toName: string;
  relationType: RelationKind;
  note: string;
}

export interface ConfirmGoogleDocsImportInput {
  sourceTitle: string;
  documents: ConfirmGoogleDocsDocumentItem[];
  entities: ConfirmGoogleDocsEntityItem[];
  relations: ConfirmGoogleDocsRelationItem[];
}

export interface GoogleDocsImportBatchResult {
  batchId: string;
  createdDocumentIds: string[];
  createdEntityIds: string[];
  createdRelationIds: string[];
  summaryText: string;
}

const STOPWORDS_SPEAKERS = new Set([
  "ATO",
  "CENA",
  "CAPÍTULO",
  "CAPITULO",
  "FIM",
  "INÍCIO",
  "INICIO",
  "ELENCO",
  "PERSONAGENS",
  "CENÁRIO",
  "CENARIO",
  "LOCAL",
  "RUBRICA",
  "PAUSA",
  "SILÊNCIO",
  "SILENCIO",
  "BLACKOUT",
  "LUZ",
  "SOM",
  "VOZ OFF",
  "INT",
  "EXT",
  "PRÓLOGO",
  "PROLOGO",
  "EPÍLOGO",
  "EPILOGO",
]);

function countPlainWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).length;
}

function toTitleCaseName(raw: string): string {
  const clean = raw
    .replace(/\([^)]*\)/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/[:\-–—]+$/, "")
    .trim();
  if (!clean) return "";
  // Preserve mixed-case names if already nicely cased, otherwise Title Case
  const isAllUpper = clean === clean.toUpperCase();
  if (!isAllUpper) return clean;
  const minor = new Set(["da", "de", "do", "das", "dos", "e", "o", "a"]);
  return clean
    .toLowerCase()
    .split(/\s+/)
    .map((word, idx) =>
      idx > 0 && minor.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");
}

function makeParagraph(text: string, scriptRole?: "personagem" | "fala" | "rubrica"): WritingJsonNode {
  return {
    type: "paragraph",
    ...(scriptRole ? { attrs: { scriptRole } } : {}),
    content: text ? [{ type: "text", text }] : [],
  };
}

function buildTipTapContentFromLines(lines: string[], worldKind: WorldKind): WritingJsonContent {
  const nodes: WritingJsonNode[] = [];
  let expectingSpeech = false;

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      expectingSpeech = false;
      continue;
    }

    if (worldKind === "teatro") {
      // Stage direction line [like this] or (like this)
      if (
        (trimmed.startsWith("(") && trimmed.endsWith(")")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
        /^(?:rubrica|cen[aá]rio|luz|som)\s*:/i.test(trimmed)
      ) {
        nodes.push(makeParagraph(trimmed, "rubrica"));
        expectingSpeech = false;
        continue;
      }

      // Pattern: SPEAKER (note): line  or  SPEAKER: line
      const inlineSpeakerMatch = trimmed.match(/^([A-ZÀ-Ý][A-ZÀ-Ýa-zà-ÿ0-9 .'-]{1,36})(?:\s*\(([^)]+)\))?\s*:\s*(.*)$/);
      if (inlineSpeakerMatch) {
        const speakerRaw = inlineSpeakerMatch[1].trim();
        const upperKey = speakerRaw.toUpperCase();
        if (!STOPWORDS_SPEAKERS.has(upperKey) && speakerRaw.split(/\s+/).length <= 4) {
          const notePart = inlineSpeakerMatch[2] ? ` (${inlineSpeakerMatch[2].trim()})` : "";
          const speechRest = (inlineSpeakerMatch[3] ?? "").trim();
          nodes.push(makeParagraph(`${speakerRaw.toUpperCase()}${notePart}`, "personagem"));
          if (speechRest) {
            nodes.push(makeParagraph(speechRest, "fala"));
            expectingSpeech = false;
          } else {
            expectingSpeech = true;
          }
          continue;
        }
      }

      // Standalone UPPERCASE speaker line (like standard script format)
      if (
        trimmed.length >= 2 &&
        trimmed.length <= 36 &&
        trimmed === trimmed.toUpperCase() &&
        /[A-ZÀ-Ý]/.test(trimmed) &&
        !STOPWORDS_SPEAKERS.has(trimmed.replace(/[^A-ZÀ-Ý0-9 ]/g, "").trim()) &&
        trimmed.split(/\s+/).length <= 4
      ) {
        nodes.push(makeParagraph(trimmed, "personagem"));
        expectingSpeech = true;
        continue;
      }

      nodes.push(makeParagraph(trimmed, expectingSpeech ? "fala" : undefined));
      expectingSpeech = false;
      continue;
    }

    // Book / RPG regular paragraphs
    nodes.push(makeParagraph(trimmed));
  }

  return {
    type: "doc",
    content: nodes.length > 0 ? nodes : [makeParagraph("")],
  };
}

function isActHeading(line: string): boolean {
  return /^(?:#{1,2}\s*)?(?:ato|act)\s+(?:[ivxlcdm]+|\d+|único|unico)\b/i.test(line.trim());
}

function isSceneOrChapterHeading(line: string): boolean {
  const clean = line.trim();
  return (
    /^(?:#{1,3}\s*)?(?:cena|scene|cap[ií]tulo|chapter|pr[oó]logo|ep[ií]logo|sess[aã]o)\s*(?:[ivxlcdm]+|\d+|única|unica)?(?:\s*[-–—:.].*)?$/i.test(
      clean
    ) || /^#{1,2}\s+\S+/.test(clean)
  );
}

function cleanHeadingTitle(line: string): string {
  return line.replace(/^#{1,4}\s*/, "").trim();
}

export function parseImportedTextForProject(input: {
  rawText: string;
  sourceTitle: string;
  worldKind: WorldKind;
  existingEntities: WorldEntity[];
}): GoogleDocsPreviewResult {
  const normalizedText = input.rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  const lines = normalizedText.split("\n");
  const existingByName = new Map<string, WorldEntity>();
  for (const e of input.existingEntities) {
    existingByName.set(e.name.trim().toLowerCase(), e);
  }

  const warnings: string[] = [];
  const rawWordCount = countPlainWords(normalizedText);

  interface RawSection {
    tempId: string;
    parentTempId: string | null;
    kind: WritingDocKind;
    title: string;
    lines: string[];
  }

  const sections: RawSection[] = [];
  let currentActId: string | null = null;
  let currentSection: RawSection | null = null;
  let sectionSeq = 1;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (input.worldKind === "teatro" && isActHeading(trimmed)) {
      const actTempId = `doc-${sectionSeq++}`;
      currentActId = actTempId;
      const actSection: RawSection = {
        tempId: actTempId,
        parentTempId: null,
        kind: "ato",
        title: cleanHeadingTitle(trimmed),
        lines: [],
      };
      sections.push(actSection);
      currentSection = actSection;
      continue;
    }

    if (isSceneOrChapterHeading(trimmed)) {
      const docKind: WritingDocKind =
        input.worldKind === "teatro"
          ? "cena"
          : input.worldKind === "livro"
            ? "capitulo"
            : "cronica";
      const sec: RawSection = {
        tempId: `doc-${sectionSeq++}`,
        parentTempId: input.worldKind === "teatro" ? currentActId : null,
        kind: docKind,
        title: cleanHeadingTitle(trimmed),
        lines: [],
      };
      sections.push(sec);
      currentSection = sec;
      continue;
    }

    if (!currentSection) {
      const defaultKind: WritingDocKind =
        input.worldKind === "teatro"
          ? "cena"
          : input.worldKind === "livro"
            ? "capitulo"
            : "cronica";
      currentSection = {
        tempId: `doc-${sectionSeq++}`,
        parentTempId: null,
        kind: defaultKind,
        title: input.sourceTitle.trim() || "Texto importado",
        lines: [],
      };
      sections.push(currentSection);
    }

    currentSection.lines.push(rawLine);
  }

  // Build document previews + collect speakers/locations per section
  const characterStats = new Map<string, { name: string; count: number; sections: Set<string>; roleHint: string }>();
  const locationStats = new Map<string, { name: string; sections: Set<string>; reason: string }>();
  const sectionSpeakers = new Map<string, string[]>();
  const sectionLocations = new Map<string, string[]>();

  function recordCharacter(rawName: string, sectionTitle: string, roleHint: string) {
    const name = toTitleCaseName(rawName);
    if (!name || name.length < 2 || name.length > 42) return;
    if (STOPWORDS_SPEAKERS.has(name.toUpperCase())) return;
    const key = name.toLowerCase();
    const existing = characterStats.get(key) ?? {
      name,
      count: 0,
      sections: new Set<string>(),
      roleHint,
    };
    existing.count += 1;
    existing.sections.add(sectionTitle);
    characterStats.set(key, existing);

    const list = sectionSpeakers.get(sectionTitle) ?? [];
    if (!list.includes(existing.name)) list.push(existing.name);
    sectionSpeakers.set(sectionTitle, list);
  }

  function recordLocation(rawPlace: string, sectionTitle: string, reason: string) {
    const cleaned = rawPlace
      .replace(/^(?:cen[aá]rio|local|ambiente|passa-se em|int\.?|ext\.?|interior|exterior)\s*[:\-–—]\s*/i, "")
      .replace(/\.$/, "")
      .trim();
    if (!cleaned || cleaned.length < 3 || cleaned.length > 70) return;
    const key = cleaned.toLowerCase();
    const existing = locationStats.get(key) ?? {
      name: cleaned,
      sections: new Set<string>(),
      reason,
    };
    existing.sections.add(sectionTitle);
    locationStats.set(key, existing);

    const list = sectionLocations.get(sectionTitle) ?? [];
    if (!list.includes(existing.name)) list.push(existing.name);
    sectionLocations.set(sectionTitle, list);
  }

  const documents: ImportedDocumentPreview[] = sections.map((sec) => {
    // Check title for embedded location (e.g. "Cena 1 - No Café Central")
    const titleLocMatch = sec.title.match(/(?:-|–|—|:)\s*(?:n[ao]s?\s+|em\s+)?(.+)$/i);
    if (titleLocMatch && !/^(?:ato|cena|cap[ií]tulo)/i.test(titleLocMatch[1])) {
      const candidate = titleLocMatch[1].trim();
      if (candidate.length >= 3 && candidate.length <= 50 && /^(?:[A-ZÀ-Ý]|o\s|a\s|um\s|uma\s)/i.test(candidate)) {
        recordLocation(candidate, sec.title, `Local sugerido no título "${sec.title}".`);
      }
    }

    for (const line of sec.lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Explicit scenario / location marker
      const locMatch = trimmed.match(
        /^(?:cen[aá]rio|local|ambiente|passa-se em|int\.|ext\.|interior\s*[-–—]|exterior\s*[-–—])\s*:?\s*(.+)$/i
      );
      if (locMatch) {
        recordLocation(locMatch[1], sec.title, `Marcado no texto em "${sec.title}".`);
        continue;
      }

      // Explicit cast list line "Personagens: Ana, Bruno, Carlos"
      const castMatch = trimmed.match(/^(?:elenco|personagens)\s*:\s*(.+)$/i);
      if (castMatch) {
        for (const item of castMatch[1].split(/[,;]/)) {
          recordCharacter(item, sec.title, "Listado no elenco do texto.");
        }
        continue;
      }

      // Dialogue speaker format: "NOME:" or "NOME (nota):"
      const speakerColon = trimmed.match(/^([A-ZÀ-Ý][A-ZÀ-Ýa-zà-ÿ0-9 .'-]{1,36})(?:\s*\([^)]+\))?\s*:/);
      if (speakerColon) {
        const candidate = speakerColon[1].trim();
        if (
          candidate.split(/\s+/).length <= 4 &&
          !STOPWORDS_SPEAKERS.has(candidate.toUpperCase())
        ) {
          recordCharacter(candidate, sec.title, `Tem fala direta em "${sec.title}".`);
          continue;
        }
      }

      // Standalone UPPERCASE character cue
      if (
        input.worldKind === "teatro" &&
        trimmed.length >= 2 &&
        trimmed.length <= 36 &&
        trimmed === trimmed.toUpperCase() &&
        /[A-ZÀ-Ý]/.test(trimmed) &&
        !STOPWORDS_SPEAKERS.has(trimmed.replace(/[^A-ZÀ-Ý0-9 ]/g, "").trim()) &&
        trimmed.split(/\s+/).length <= 4 &&
        !trimmed.startsWith("(") &&
        !trimmed.startsWith("[")
      ) {
        recordCharacter(trimmed, sec.title, `Marcado em destaque de roteiro em "${sec.title}".`);
      }
    }

    const contentJson = buildTipTapContentFromLines(sec.lines, input.worldKind);
    const bodyPlain = sec.lines.join(" ").replace(/\s+/g, " ").trim();
    const wordCount = countPlainWords(bodyPlain);
    const excerpt = bodyPlain.slice(0, 160) + (bodyPlain.length > 160 ? "..." : "");
    const firstNonEmpty = sec.lines.find((l) => l.trim().length > 0)?.trim() ?? "";

    return {
      tempId: sec.tempId,
      parentTempId: sec.parentTempId,
      kind: sec.kind,
      title: sec.title,
      summary: sec.kind === "ato" && !firstNonEmpty ? "Ato principal da peça." : firstNonEmpty.slice(0, 120),
      contentJson,
      wordCount,
      excerpt,
      selected: true,
    };
  });

  const entities: ImportedEntityPreview[] = [];
  let entitySeq = 1;

  for (const ch of characterStats.values()) {
    const existing = existingByName.get(ch.name.toLowerCase()) ?? null;
    const sectionSample = Array.from(ch.sections).slice(0, 2).join(", ");
    entities.push({
      tempId: `ent-${entitySeq++}`,
      name: existing ? existing.name : ch.name,
      type: existing ? existing.type : "personagem",
      summary: existing
        ? existing.summary
        : `Importado de "${input.sourceTitle}". Aparece em: ${sectionSample}.`,
      existingEntityId: existing?.id ?? null,
      reason: `${ch.roleHint} (${ch.count} ocorrência${ch.count > 1 ? "s" : ""})`,
      selected: true,
    });
  }

  for (const loc of locationStats.values()) {
    const existing = existingByName.get(loc.name.toLowerCase()) ?? null;
    entities.push({
      tempId: `ent-${entitySeq++}`,
      name: existing ? existing.name : loc.name,
      type: existing ? existing.type : "local",
      summary: existing
        ? existing.summary
        : `Cenário/local importado de "${input.sourceTitle}".`,
      existingEntityId: existing?.id ?? null,
      reason: loc.reason,
      selected: true,
    });
  }

  // Suggest co-occurrence relations within scenes/chapters
  const relations: ImportedRelationPreview[] = [];
  const seenRelationKey = new Set<string>();
  let relSeq = 1;

  for (const [secTitle, speakers] of sectionSpeakers.entries()) {
    for (let i = 0; i < speakers.length; i += 1) {
      for (let j = i + 1; j < speakers.length; j += 1) {
        const a = speakers[i];
        const b = speakers[j];
        const pairKey = [a.toLowerCase(), b.toLowerCase()].sort().join("::rel::");
        if (seenRelationKey.has(pairKey)) continue;
        seenRelationKey.add(pairKey);
        relations.push({
          tempId: `rel-${relSeq++}`,
          fromName: a,
          toName: b,
          relationType: "ligada_a",
          note: `Contracena em "${secTitle}"`,
          selected: true,
        });
      }
    }

    const locs = sectionLocations.get(secTitle) ?? [];
    for (const speaker of speakers) {
      for (const loc of locs) {
        const pairKey = `${speaker.toLowerCase()}::loc::${loc.toLowerCase()}`;
        if (seenRelationKey.has(pairKey)) continue;
        seenRelationKey.add(pairKey);
        relations.push({
          tempId: `rel-${relSeq++}`,
          fromName: speaker,
          toName: loc,
          relationType: "ligada_a",
          note: `Presente neste cenário em "${secTitle}"`,
          selected: true,
        });
      }
    }
  }

  if (entities.length === 0) {
    warnings.push(
      "Nenhum personagem no formato NOME: fala ou cenário explícito (Cenário: ...) foi detectado automaticamente; o texto ainda será importado inteiro."
    );
  }

  return {
    sourceTitle: input.sourceTitle.trim() || "Documento do Google Docs",
    rawWordCount,
    documents,
    entities,
    relations: relations.slice(0, 30),
    warnings,
  };
}
