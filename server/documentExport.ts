import {
  AlignmentType,
  Document,
  Footer,
  Header,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  TextRun,
  UnderlineType,
} from "docx";
import PDFDocument from "pdfkit";
import { slugifyExportFileName } from "../shared/backup.js";
import type { WorldKind } from "../shared/world.js";
import {
  formatWritingDocsAsMarkdown,
  type DocumentExportFormat,
  type ScriptBlockRole,
  type WritingDocument,
  type WritingJsonNode,
} from "../shared/writing.js";

interface InlineRunSpec {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  colorHex: string | null;
  fontSizePt: number | null;
  emotionName: string | null;
  emotionHex: string | null;
}

function normalizeHex(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const hexMatch = trimmed.match(/^#?([0-9a-f]{6})$/i);
  if (hexMatch) return hexMatch[1].toUpperCase();
  const rgbMatch = trimmed.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    const toHex = (n: string) =>
      Math.max(0, Math.min(255, Number.parseInt(n, 10) || 0))
        .toString(16)
        .padStart(2, "0")
        .toUpperCase();
    return `${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`;
  }
  return null;
}

function softPastelHex(hex6: string): string {
  const r = Number.parseInt(hex6.slice(0, 2), 16);
  const g = Number.parseInt(hex6.slice(2, 4), 16);
  const b = Number.parseInt(hex6.slice(4, 6), 16);
  const blend = (c: number) => Math.round(255 * 0.74 + c * 0.26).toString(16).padStart(2, "0");
  return `${blend(r)}${blend(g)}${blend(b)}`.toUpperCase();
}

function parseFontSizePt(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(8, Math.min(36, Math.round(raw)));
  }
  if (typeof raw === "string") {
    const n = Number.parseFloat(raw.replace("px", "").replace("pt", ""));
    if (Number.isFinite(n)) {
      return Math.max(8, Math.min(36, Math.round(n * 0.75)));
    }
  }
  return null;
}

function extractInlineRuns(node: WritingJsonNode): InlineRunSpec[] {
  const runs: InlineRunSpec[] = [];
  const walk = (curr: WritingJsonNode) => {
    if (typeof curr.text === "string" && curr.text.length > 0) {
      const marks = curr.marks ?? [];
      const textStyle = marks.find((m) => m.type === "textStyle");
      const emotionMark = marks.find((m) => m.type === "emotion");

      runs.push({
        text: curr.text,
        bold: marks.some((m) => m.type === "bold"),
        italic: marks.some((m) => m.type === "italic"),
        underline: marks.some((m) => m.type === "underline"),
        colorHex: normalizeHex(textStyle?.attrs?.color),
        fontSizePt: parseFontSizePt(textStyle?.attrs?.fontSize),
        emotionName:
          typeof emotionMark?.attrs?.emotionName === "string"
            ? emotionMark.attrs.emotionName
            : null,
        emotionHex: normalizeHex(emotionMark?.attrs?.color),
      });
      return;
    }
    if (curr.type === "hardBreak") {
      runs.push({
        text: "\n",
        bold: false,
        italic: false,
        underline: false,
        colorHex: null,
        fontSizePt: null,
        emotionName: null,
        emotionHex: null,
      });
      return;
    }
    if (Array.isArray(curr.content)) {
      for (const child of curr.content) {
        walk(child);
      }
    }
  };
  walk(node);
  return runs;
}

function buildDocxParagraphsForDocument(
  doc: WritingDocument,
  worldKind: WorldKind,
  includeEmotions: boolean,
  isFirstDoc: boolean
): Paragraph[] {
  const paragraphs: Paragraph[] = [];

  if (!isFirstDoc && worldKind === "livro" && doc.kind === "capitulo") {
    paragraphs.push(new Paragraph({ children: [new PageBreak()] }));
  }

  paragraphs.push(
    new Paragraph({
      spacing: { before: isFirstDoc ? 120 : 320, after: 140 },
      children: [
        new TextRun({
          text: doc.title,
          bold: true,
          font: "Courier New",
          size: doc.kind === "cena" ? 28 : 34,
          color: "1E293B",
        }),
      ],
    })
  );

  if (doc.summary.trim()) {
    paragraphs.push(
      new Paragraph({
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: doc.summary.trim(),
            italics: true,
            font: "Courier New",
            size: 22,
            color: "475569",
          }),
        ],
      })
    );
  }

  const blocks = doc.contentJson?.content ?? [];
  for (const block of blocks) {
    const role = (block.attrs?.scriptRole as ScriptBlockRole | undefined) ?? "normal";
    const runs = extractInlineRuns(block);

    const blockAlign = block.attrs?.textAlign as string | undefined;
    const alignment =
      blockAlign === "center"
        ? AlignmentType.CENTER
        : blockAlign === "right"
          ? AlignmentType.RIGHT
          : blockAlign === "justify"
            ? AlignmentType.JUSTIFIED
            : blockAlign === "left"
              ? AlignmentType.LEFT
              : worldKind === "teatro" && role === "personagem"
                ? AlignmentType.CENTER
                : AlignmentType.LEFT;

    const indentLeft =
      worldKind === "teatro"
        ? role === "rubrica"
          ? 720
          : role === "fala"
            ? 360
            : 0
        : 0;

    if (runs.length === 0) {
      paragraphs.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [new TextRun({ text: "", font: "Courier New", size: 24 })],
        })
      );
      continue;
    }

    const textRuns = runs.map((run) => {
      const basePt = run.fontSizePt ?? (role === "personagem" ? 12 : 12);
      const shading =
        includeEmotions && run.emotionHex
          ? {
              type: ShadingType.CLEAR,
              fill: softPastelHex(run.emotionHex),
              color: "auto",
            }
          : undefined;

      return new TextRun({
        text: role === "personagem" ? run.text.toUpperCase() : run.text,
        font: "Courier New",
        size: basePt * 2,
        bold: run.bold || role === "personagem",
        italics: run.italic || role === "rubrica",
        underline: run.underline ? { type: UnderlineType.SINGLE } : undefined,
        color: run.colorHex ?? (role === "rubrica" ? "475569" : "111827"),
        shading,
      });
    });

    paragraphs.push(
      new Paragraph({
        alignment,
        indent: indentLeft > 0 ? { left: indentLeft } : undefined,
        spacing: {
          before: role === "personagem" ? 180 : 0,
          after: role === "personagem" ? 60 : 140,
          line: 300,
        },
        children: textRuns,
      })
    );
  }

  return paragraphs;
}

async function generateWordBuffer(
  worldName: string,
  worldKind: WorldKind,
  docs: WritingDocument[],
  includeEmotions: boolean
): Promise<Buffer> {
  const allParagraphs: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 280 },
      children: [
        new TextRun({
          text: worldName,
          bold: true,
          font: "Courier New",
          size: 40,
          color: "0F172A",
        }),
      ],
    }),
  ];

  docs.forEach((doc, idx) => {
    allParagraphs.push(
      ...buildDocxParagraphsForDocument(doc, worldKind, includeEmotions, idx === 0)
    );
  });

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: worldName,
                    font: "Courier New",
                    size: 18,
                    color: "64748B",
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    children: ["Página ", PageNumber.CURRENT],
                    font: "Courier New",
                    size: 18,
                    color: "64748B",
                  }),
                ],
              }),
            ],
          }),
        },
        children: allParagraphs,
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(wordDoc));
}

function pdfFontForStyle(bold: boolean, italic: boolean): string {
  if (bold && italic) return "Courier-BoldOblique";
  if (bold) return "Courier-Bold";
  if (italic) return "Courier-Oblique";
  return "Courier";
}

async function generatePdfBuffer(
  worldName: string,
  worldKind: WorldKind,
  docs: WritingDocument[],
  includeEmotions: boolean
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({
      size: "A4",
      margins: { top: 64, bottom: 64, left: 64, right: 64 },
      bufferPages: true,
      info: {
        Title: worldName,
        Creator: "Atlas",
      },
    });

    const chunks: Buffer[] = [];
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);

    // Title banner on page 1
    pdf
      .font("Courier-Bold")
      .fontSize(20)
      .fillColor("#0F172A")
      .text(worldName, { align: "center" });
    pdf.moveDown(1);

    docs.forEach((doc, idx) => {
      if (idx > 0 && worldKind === "livro" && doc.kind === "capitulo") {
        pdf.addPage();
      } else if (idx > 0) {
        pdf.moveDown(1.2);
      }

      pdf
        .font("Courier-Bold")
        .fontSize(doc.kind === "cena" ? 14 : 16)
        .fillColor("#1E293B")
        .text(doc.title);

      if (doc.summary.trim()) {
        pdf.moveDown(0.3);
        pdf
          .font("Courier-Oblique")
          .fontSize(10.5)
          .fillColor("#475569")
          .text(doc.summary.trim());
      }
      pdf.moveDown(0.7);

      for (const block of doc.contentJson?.content ?? []) {
        const role = (block.attrs?.scriptRole as ScriptBlockRole | undefined) ?? "normal";
        const runs = extractInlineRuns(block);

        if (runs.length === 0) {
          pdf.moveDown(0.5);
          continue;
        }

        const xIndent =
          worldKind === "teatro"
            ? role === "rubrica"
              ? 40
              : role === "fala"
                ? 20
                : 0
            : 0;
        const blockAlign = block.attrs?.textAlign as string | undefined;
        const align: "left" | "center" | "right" | "justify" =
          blockAlign === "center" ||
          blockAlign === "right" ||
          blockAlign === "justify" ||
          blockAlign === "left"
            ? blockAlign
            : worldKind === "teatro" && role === "personagem"
              ? "center"
              : "left";

        if (role === "personagem") {
          pdf.moveDown(0.35);
        }

        runs.forEach((run, rIdx) => {
          const isLast = rIdx === runs.length - 1;
          const bold = run.bold || role === "personagem";
          const italic = run.italic || role === "rubrica";
          const fontSize = run.fontSizePt ?? 11.5;
          const textVal = role === "personagem" ? run.text.toUpperCase() : run.text;

          const colorStr =
            run.colorHex !== null
              ? `#${run.colorHex}`
              : role === "rubrica"
                ? "#475569"
                : "#111827";

          // For PDF emotion highlight if enabled: tint or clear readable tag when color chosen
          pdf
            .font(pdfFontForStyle(bold, italic))
            .fontSize(fontSize)
            .fillColor(colorStr);

          const prefix =
            includeEmotions && run.emotionName && rIdx === 0
              ? `[${run.emotionName}] `
              : "";

          pdf.text(`${prefix}${textVal}`, pdf.page.margins.left + xIndent, undefined, {
            continued: !isLast,
            underline: run.underline,
            align,
            width:
              pdf.page.width - pdf.page.margins.left - pdf.page.margins.right - xIndent,
            lineGap: 3,
          });
        });

        pdf.moveDown(role === "personagem" ? 0.2 : 0.45);
      }
    });

    // Page numbers & subtle running header across all buffered pages
    const range = pdf.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      pdf.switchToPage(i);
      pdf
        .font("Courier")
        .fontSize(9)
        .fillColor("#64748B")
        .text(
          `${worldName}  ·  Página ${i + 1} de ${range.count}`,
          pdf.page.margins.left,
          pdf.page.height - 40,
          {
            align: "center",
            width: pdf.page.width - pdf.page.margins.left - pdf.page.margins.right,
          }
        );
    }

    pdf.end();
  });
}

export async function exportWritingDocumentsFile(options: {
  worldName: string;
  worldKind: WorldKind;
  docs: WritingDocument[];
  format: DocumentExportFormat;
  includeEmotions: boolean;
}): Promise<{ fileName: string; mimeType: string; content: string | Buffer }> {
  const { worldName, worldKind, docs, format, includeEmotions } = options;
  const baseName =
    docs.length === 1
      ? slugifyExportFileName(`${worldName}-${docs[0].title}`)
      : slugifyExportFileName(worldName);

  if (format === "markdown") {
    return {
      fileName: `${baseName}.md`,
      mimeType: "text/markdown; charset=utf-8",
      content: formatWritingDocsAsMarkdown(docs, worldName, includeEmotions),
    };
  }

  if (format === "docx") {
    return {
      fileName: `${baseName}.docx`,
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      content: await generateWordBuffer(worldName, worldKind, docs, includeEmotions),
    };
  }

  return {
    fileName: `${baseName}.pdf`,
    mimeType: "application/pdf",
    content: await generatePdfBuffer(worldName, worldKind, docs, includeEmotions),
  };
}
