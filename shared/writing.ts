import type { VisibilityLevel } from "./world.js";

export type WritingDocKind =
  | "sem_classificacao"
  | "capitulo"
  | "ato"
  | "cena"
  | "cronica"
  | "nota"
  | "anotacao";

export type WritingDocFormat = "prosa" | "roteiro";

export const WRITING_DOC_FORMAT_LABELS: Record<WritingDocFormat, string> = {
  prosa: "Livro",
  roteiro: "Roteiro",
};

export type ScriptBlockRole = "normal" | "personagem" | "fala" | "rubrica";

export const WRITING_DOC_KIND_LABELS: Record<WritingDocKind, string> = {
  sem_classificacao: "Sem classificação",
  capitulo: "Capítulo",
  ato: "Ato",
  cena: "Cena",
  cronica: "Crônica / Lore",
  nota: "Texto livre",
  anotacao: "Anotação",
};

export function resolveWritingDocFormat(
  rawFormat: string | null | undefined,
  worldKind: "rpg" | "teatro" | "livro" = "livro"
): WritingDocFormat {
  if (rawFormat === "prosa" || rawFormat === "roteiro") {
    return rawFormat;
  }
  return worldKind === "teatro" ? "roteiro" : "prosa";
}

export interface EmotionTag {
  id: string;
  name: string;
  color: string;
  isDefault: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEmotionInput {
  name: string;
  color: string;
}

export interface UpdateEmotionInput {
  name?: string;
  color?: string;
}

export interface WritingJsonMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface WritingJsonNode {
  type: string;
  attrs?: Record<string, unknown>;
  marks?: WritingJsonMark[];
  text?: string;
  content?: WritingJsonNode[];
}

export interface WritingJsonContent {
  type: "doc";
  content: WritingJsonNode[];
}

export interface WritingDocument {
  id: string;
  parentId: string | null;
  kind: WritingDocKind;
  format: WritingDocFormat;
  visibility: VisibilityLevel;
  title: string;
  summary: string;
  sortOrder: number;
  contentJson: WritingJsonContent;
  plainText: string;
  wordCount: number;
  dailyWordGoal: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWritingDocumentInput {
  parentId?: string | null;
  kind?: WritingDocKind;
  format?: WritingDocFormat;
  visibility?: VisibilityLevel;
  title: string;
  summary?: string;
  sortOrder?: number;
  contentJson?: WritingJsonContent;
  dailyWordGoal?: number;
}

export interface UpdateWritingDocumentInput {
  parentId?: string | null;
  kind?: WritingDocKind;
  format?: WritingDocFormat;
  visibility?: VisibilityLevel;
  title?: string;
  summary?: string;
  sortOrder?: number;
  contentJson?: WritingJsonContent;
  dailyWordGoal?: number;
}

export interface WritingVersionSnapshot {
  id: string;
  documentId: string;
  label: string;
  title: string;
  contentJson: WritingJsonContent;
  plainText: string;
  wordCount: number;
  createdAt: string;
}

export interface EmotionSegment {
  emotionId: string;
  emotionName: string;
  color: string;
  text: string;
  blockIndex: number;
}

export interface EmotionSummaryItem {
  emotionId: string;
  emotionName: string;
  color: string;
  wordCount: number;
  excerptCount: number;
  percentage: number;
}

export type DocumentExportFormat = "pdf" | "docx" | "markdown";
export type DocumentExportScope = "document" | "all";

export const DEFAULT_EMOTION_PRESETS: Array<{ id: string; name: string; color: string }> = [
  { id: "00000000-0000-4000-8000-000000000501", name: "Alegria", color: "#eab308" },
  { id: "00000000-0000-4000-8000-000000000502", name: "Tristeza", color: "#3b82f6" },
  { id: "00000000-0000-4000-8000-000000000503", name: "Raiva", color: "#ef4444" },
  { id: "00000000-0000-4000-8000-000000000504", name: "Medo", color: "#a855f7" },
  { id: "00000000-0000-4000-8000-000000000505", name: "Surpresa", color: "#f97316" },
  { id: "00000000-0000-4000-8000-000000000506", name: "Nojo", color: "#22c55e" },
  { id: "00000000-0000-4000-8000-000000000507", name: "Amor", color: "#ec4899" },
];

export function createEmptyTipTapDoc(initialText = ""): WritingJsonContent {
  if (!initialText.trim()) {
    return {
      type: "doc",
      content: [{ type: "paragraph", content: [] }],
    };
  }
  const paragraphs = initialText.split(/\r?\n/).map((line) => ({
    type: "paragraph",
    content: line ? [{ type: "text", text: line }] : [],
  }));
  return {
    type: "doc",
    content: paragraphs.length > 0 ? paragraphs : [{ type: "paragraph", content: [] }],
  };
}

function collectNodeText(node: WritingJsonNode): string {
  if (typeof node.text === "string") {
    return node.text;
  }
  if (!Array.isArray(node.content)) {
    return node.type === "hardBreak" ? "\n" : "";
  }
  return node.content.map(collectNodeText).join("");
}

export function extractPlainTextFromTipTap(doc: WritingJsonContent): string {
  if (!doc || !Array.isArray(doc.content)) return "";
  return doc.content
    .map((block) => collectNodeText(block))
    .join("\n")
    .trimEnd();
}

export function countWords(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export function extractEmotionSegments(doc: WritingJsonContent): EmotionSegment[] {
  if (!doc || !Array.isArray(doc.content)) return [];
  const segments: EmotionSegment[] = [];

  doc.content.forEach((block, blockIndex) => {
    const walk = (node: WritingJsonNode) => {
      if (typeof node.text === "string" && node.text.length > 0 && Array.isArray(node.marks)) {
        const emotionMark = node.marks.find((m) => m.type === "emotion");
        if (emotionMark?.attrs) {
          const emotionId = String(emotionMark.attrs.emotionId ?? "");
          const emotionName = String(emotionMark.attrs.emotionName ?? "Emoção");
          const color = String(emotionMark.attrs.color ?? "#22a2e0");
          if (emotionId) {
            segments.push({
              emotionId,
              emotionName,
              color,
              text: node.text,
              blockIndex,
            });
          }
        }
      }
      if (Array.isArray(node.content)) {
        for (const child of node.content) {
          walk(child);
        }
      }
    };
    walk(block);
  });

  return segments;
}

export function summarizeEmotionsInDoc(doc: WritingJsonContent): EmotionSummaryItem[] {
  const segments = extractEmotionSegments(doc);
  if (segments.length === 0) return [];

  const grouped = new Map<
    string,
    { emotionId: string; emotionName: string; color: string; wordCount: number; excerptCount: number }
  >();
  let totalWords = 0;

  for (const seg of segments) {
    const words = Math.max(1, countWords(seg.text));
    totalWords += words;
    const prev = grouped.get(seg.emotionId);
    if (prev) {
      prev.wordCount += words;
      prev.excerptCount += 1;
    } else {
      grouped.set(seg.emotionId, {
        emotionId: seg.emotionId,
        emotionName: seg.emotionName,
        color: seg.color,
        wordCount: words,
        excerptCount: 1,
      });
    }
  }

  return Array.from(grouped.values())
    .map((item) => ({
      ...item,
      percentage: totalWords > 0 ? Math.round((item.wordCount / totalWords) * 100) : 0,
    }))
    .sort((a, b) => b.wordCount - a.wordCount);
}

export function stripEmotionFromTipTapDoc(
  doc: WritingJsonContent,
  emotionId: string
): WritingJsonContent {
  const cleanNode = (node: WritingJsonNode): WritingJsonNode => {
    const next: WritingJsonNode = { ...node };
    if (Array.isArray(node.marks)) {
      const remaining = node.marks.filter(
        (m) => !(m.type === "emotion" && String(m.attrs?.emotionId ?? "") === emotionId)
      );
      if (remaining.length > 0) {
        next.marks = remaining;
      } else {
        delete next.marks;
      }
    }
    if (Array.isArray(node.content)) {
      next.content = node.content.map(cleanNode);
    }
    return next;
  };

  return {
    type: "doc",
    content: Array.isArray(doc.content) ? doc.content.map(cleanNode) : [],
  };
}

export function syncEmotionInTipTapDoc(
  doc: WritingJsonContent,
  emotion: EmotionTag
): WritingJsonContent {
  const updateNode = (node: WritingJsonNode): WritingJsonNode => {
    const next: WritingJsonNode = { ...node };
    if (Array.isArray(node.marks)) {
      next.marks = node.marks.map((m) =>
        m.type === "emotion" && String(m.attrs?.emotionId ?? "") === emotion.id
          ? {
              ...m,
              attrs: {
                ...m.attrs,
                emotionName: emotion.name,
                color: emotion.color,
              },
            }
          : m
      );
    }
    if (Array.isArray(node.content)) {
      next.content = node.content.map(updateNode);
    }
    return next;
  };

  return {
    type: "doc",
    content: Array.isArray(doc.content) ? doc.content.map(updateNode) : [],
  };
}

export function formatWritingDocsAsMarkdown(
  docs: WritingDocument[],
  worldName: string,
  includeEmotions: boolean
): string {
  const lines: string[] = [`# ${worldName}`, ""];

  for (const doc of docs) {
    const heading = doc.kind === "cena" ? "###" : "##";
    lines.push(`${heading} ${doc.title}`);
    if (doc.summary.trim()) {
      lines.push(`> ${doc.summary.trim()}`);
    }
    lines.push("");

    for (const block of doc.contentJson.content ?? []) {
      const role = String(block.attrs?.scriptRole ?? "normal") as ScriptBlockRole;
      const text = collectNodeTextWithMarks(block, includeEmotions);
      if (!text && block.type === "paragraph") {
        lines.push("");
        continue;
      }
      if (role === "personagem") {
        lines.push(`**${text.toUpperCase()}**`);
      } else if (role === "rubrica") {
        lines.push(`*(${text})*`);
      } else {
        lines.push(text);
      }
    }
    lines.push("");
  }

  return lines.join("\n");
}

function collectNodeTextWithMarks(node: WritingJsonNode, includeEmotions: boolean): string {
  if (typeof node.text === "string") {
    let txt = node.text;
    const marks = node.marks ?? [];
    if (marks.some((m) => m.type === "bold")) txt = `**${txt}**`;
    if (marks.some((m) => m.type === "italic")) txt = `*${txt}*`;
    if (marks.some((m) => m.type === "underline")) txt = `<u>${txt}</u>`;
    if (includeEmotions) {
      const em = marks.find((m) => m.type === "emotion");
      if (em?.attrs?.emotionName) {
        txt = `[${em.attrs.emotionName}: ${txt}]`;
      }
    }
    return txt;
  }
  if (!Array.isArray(node.content)) return "";
  return node.content.map((c) => collectNodeTextWithMarks(c, includeEmotions)).join("");
}

export interface EscaletaScene {
  id: string;
  title: string;
  notes: string;
  visibility: VisibilityLevel;
  createdAt: string;
  updatedAt: string;
}
